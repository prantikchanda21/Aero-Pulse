/**
 * Vercel serverless function: health check.
 *
 *   GET /api/health               -> configuration status (no external calls)
 *   GET /api/health?check=gemini  -> also sends a tiny test prompt to Gemini
 *
 * Never returns the API key. The live check is rate-limited because it uses
 * Gemini quota.
 */
import { allow, extractAnswer, LIMITS } from './assistant.js';

const MODEL_PATTERN = /^gemini-[a-zA-Z0-9._-]+$/;
const LIVE_CHECKS_PER_WINDOW = 3;

/**
 * Configuration status without secrets.
 * @param {NodeJS.ProcessEnv} env
 */
export function geminiConfig(env) {
  const hasKey = Boolean(env.GEMINI_API_KEY);
  const model = env.GEMINI_MODEL || '';
  const modelValid = MODEL_PATTERN.test(model);
  return {
    configured: hasKey && modelValid,
    apiKeySet: hasKey,
    model: modelValid ? model : null,
    problem: !hasKey
      ? 'GEMINI_API_KEY is not set'
      : !model
        ? 'GEMINI_MODEL is not set'
        : !modelValid
          ? 'GEMINI_MODEL must look like gemini-...'
          : null,
  };
}

/**
 * Send a minimal prompt to Gemini and report reachability and latency.
 * @returns {Promise<{reachable: boolean, latencyMs: number, status?: number, error?: string}>}
 */
export async function pingGemini(key, model, fetchImpl = fetch) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIMITS.UPSTREAM_TIMEOUT_MS);
  try {
    const response = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Reply with the single word: ok' }] }],
          generationConfig: { maxOutputTokens: 512, temperature: 0 },
        }),
      },
    );
    const latencyMs = Date.now() - started;
    if (!response.ok) {
      const hint =
        response.status === 400 || response.status === 403
          ? 'API key rejected or invalid'
          : response.status === 404
            ? 'Model not found: check GEMINI_MODEL'
            : response.status === 429
              ? 'Gemini quota or rate limit exceeded'
              : 'Gemini returned an error';
      return { reachable: false, latencyMs, status: response.status, error: hint };
    }
    const text = extractAnswer(await response.json());
    return text
      ? { reachable: true, latencyMs, status: response.status }
      : {
          reachable: false,
          latencyMs,
          status: response.status,
          error: 'Empty response from Gemini (model may have used its whole budget thinking)',
        };
  } catch (error) {
    return {
      reachable: false,
      latencyMs: Date.now() - started,
      error: error?.name === 'AbortError' ? 'Timed out' : 'Network error reaching Gemini',
    };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const config = geminiConfig(process.env);
  const body = {
    status: 'ok',
    service: 'aeropulse',
    time: new Date().toISOString(),
    gemini: config,
  };

  if (req.query?.check === 'gemini') {
    if (!config.configured) {
      body.gemini = { ...config, live: { reachable: false, error: config.problem } };
    } else if (!allow('health-live', Date.now(), LIVE_CHECKS_PER_WINDOW)) {
      res.setHeader('Retry-After', String(LIMITS.RATE_WINDOW_MS / 1000));
      return res.status(429).json({ error: 'Live check rate limited; try again in a minute' });
    } else {
      body.gemini = {
        ...config,
        live: await pingGemini(process.env.GEMINI_API_KEY, config.model),
      };
    }
    if (!body.gemini.live.reachable) body.status = 'degraded';
  }

  return res.status(200).json(body);
}
