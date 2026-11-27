import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import handler, { geminiConfig, pingGemini } from '../api/health.js';

const ENV_KEYS = ['GEMINI_API_KEY', 'GEMINI_MODEL'];
const realFetch = global.fetch;
let saved;

function mockRes() {
  return {
    code: 0,
    headers: {},
    body: undefined,
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(c) {
      this.code = c;
      return this;
    },
    json(v) {
      this.body = v;
      return this;
    },
  };
}

async function call(req) {
  const res = mockRes();
  await handler({ headers: {}, query: {}, ...req }, res);
  return res;
}

const okGemini = async () => ({
  ok: true,
  status: 200,
  json: async () => ({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }),
});

beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  process.env.GEMINI_API_KEY = 'secret-key';
  process.env.GEMINI_MODEL = 'gemini-test';
});

afterEach(() => {
  global.fetch = realFetch;
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

describe('geminiConfig', () => {
  it('reports a valid configuration', () => {
    assert.deepEqual(geminiConfig({ GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-x' }), {
      configured: true,
      apiKeySet: true,
      model: 'gemini-x',
      problem: null,
    });
  });

  it('explains what is missing', () => {
    assert.equal(geminiConfig({}).problem, 'GEMINI_API_KEY is not set');
    assert.equal(geminiConfig({ GEMINI_API_KEY: 'k' }).problem, 'GEMINI_MODEL is not set');
    const bad = geminiConfig({ GEMINI_API_KEY: 'k', GEMINI_MODEL: '../evil' });
    assert.equal(bad.configured, false);
    assert.equal(bad.model, null);
  });
});

describe('pingGemini', () => {
  it('reports success with latency', async () => {
    const r = await pingGemini('k', 'gemini-x', okGemini);
    assert.equal(r.reachable, true);
    assert.ok(r.latencyMs >= 0);
  });

  it('maps HTTP errors to helpful hints', async () => {
    const status = (s) => async () => ({ ok: false, status: s, json: async () => ({}) });
    assert.match((await pingGemini('k', 'gemini-x', status(403))).error, /API key/);
    assert.match((await pingGemini('k', 'gemini-x', status(404))).error, /Model not found/);
    assert.match((await pingGemini('k', 'gemini-x', status(429))).error, /quota/);
    assert.match((await pingGemini('k', 'gemini-x', status(500))).error, /error/);
  });

  it('handles network failures and empty answers', async () => {
    const fail = async () => {
      throw new Error('down');
    };
    assert.match((await pingGemini('k', 'gemini-x', fail)).error, /Network/);
    const empty = async () => ({ ok: true, status: 200, json: async () => ({}) });
    assert.match((await pingGemini('k', 'gemini-x', empty)).error, /Empty/);
  });
});

describe('GET /api/health', () => {
  it('returns ok and configuration without calling Gemini or leaking the key', async () => {
    let called = false;
    global.fetch = async () => {
      called = true;
    };
    const res = await call({ method: 'GET' });
    assert.equal(res.code, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.gemini.configured, true);
    assert.equal(called, false);
    assert.ok(!JSON.stringify(res.body).includes('secret-key'));
    assert.equal(res.headers['Cache-Control'], 'no-store');
  });

  it('runs a live check when asked', async () => {
    global.fetch = okGemini;
    const res = await call({ method: 'GET', query: { check: 'gemini' } });
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.gemini.live.reachable, true);
  });

  it('reports degraded when not configured', async () => {
    delete process.env.GEMINI_API_KEY;
    const res = await call({ method: 'GET', query: { check: 'gemini' } });
    assert.equal(res.body.status, 'degraded');
    assert.equal(res.body.gemini.live.error, 'GEMINI_API_KEY is not set');
  });

  it('rejects other methods', async () => {
    const res = await call({ method: 'POST' });
    assert.equal(res.code, 405);
    assert.equal(res.headers.Allow, 'GET, HEAD');
  });

  it('rate-limits live checks', async () => {
    global.fetch = okGemini;
    let last;
    for (let i = 0; i < 5; i++) last = await call({ method: 'GET', query: { check: 'gemini' } });
    assert.equal(last.code, 429);
  });
});
