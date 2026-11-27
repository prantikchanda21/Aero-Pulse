import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import handler, { allow, extractAnswer, isAllowedOrigin, LIMITS, validate } from '../api/assistant.js';

const realFetch = global.fetch;
const ENV_KEYS = ['GEMINI_API_KEY', 'GEMINI_MODEL'];
let savedEnv;
let ipCounter = 0;

/** Minimal Vercel/Express-style response mock. */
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

/** A valid POST request; each call uses a fresh client address unless overridden. */
function validReq(extraHeaders = {}) {
  ipCounter++;
  return {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'content-length': '64',
      host: 'aeropulse.test',
      origin: 'https://aeropulse.test',
      'x-vercel-forwarded-for': `10.0.0.${ipCounter}`,
      ...extraHeaders,
    },
    body: { question: 'Is it safe?', context: 'Delhi AQI 150' },
  };
}

async function call(req) {
  const res = mockRes();
  await handler(req, res);
  return res;
}

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_MODEL = 'gemini-test-model';
});

afterEach(() => {
  global.fetch = realFetch;
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
});

describe('validate', () => {
  it('rejects wrong shapes and oversize input', () => {
    assert.equal(validate(null), null);
    assert.equal(validate([]), null);
    assert.equal(validate({ question: 'x'.repeat(LIMITS.QUESTION_MAX + 1), context: 'a' }), null);
    assert.equal(validate({ question: 'a', context: 'x'.repeat(LIMITS.CONTEXT_MAX + 1) }), null);
    assert.equal(validate({ question: 'a', context: [] }), null);
    assert.equal(validate({ question: '   ', context: 'a' }), null);
  });

  it('strips markup characters and control codes', () => {
    assert.deepEqual(validate({ question: '<hi>\u0001', context: 'test' }), {
      question: 'hi',
      context: 'test',
    });
  });
});

describe('allow (rate limiter)', () => {
  it('allows N requests per window then blocks until expiry', () => {
    for (let i = 0; i < LIMITS.RATE_PER_WINDOW; i++) assert.equal(allow('rl-test', 1000), true);
    assert.equal(allow('rl-test', 1000), false);
    assert.equal(allow('rl-test', 1000 + LIMITS.RATE_WINDOW_MS), true);
  });

  it('supports a custom limit per key', () => {
    for (let i = 0; i < 2; i++) assert.equal(allow('rl-custom', 5000, 2), true);
    assert.equal(allow('rl-custom', 5000, 2), false);
  });
});

describe('isAllowedOrigin', () => {
  it('accepts missing origin and exact host match', () => {
    assert.equal(isAllowedOrigin(undefined, 'a.test'), true);
    assert.equal(isAllowedOrigin('https://a.test', 'a.test'), true);
    assert.equal(isAllowedOrigin('http://localhost:3000', 'localhost:3000'), true);
  });

  it('rejects other hosts, look-alikes, bad schemes and garbage', () => {
    assert.equal(isAllowedOrigin('https://evil.test', 'a.test'), false);
    assert.equal(isAllowedOrigin('https://a.test.evil.test', 'a.test'), false);
    assert.equal(isAllowedOrigin('javascript:alert(1)', 'a.test'), false);
    assert.equal(isAllowedOrigin('not a url', 'a.test'), false);
    assert.equal(isAllowedOrigin('https://a.test', undefined), false);
  });
});

describe('extractAnswer', () => {
  it('joins text parts and skips thoughts', () => {
    const data = {
      candidates: [
        { content: { parts: [{ text: 'secret', thought: true }, { text: 'Hello' }, { text: 'world' }] } },
      ],
    };
    assert.equal(extractAnswer(data), 'Hello world');
  });

  it('returns empty string for malformed responses', () => {
    assert.equal(extractAnswer(null), '');
    assert.equal(extractAnswer({ candidates: [] }), '');
  });
});

describe('handler: request guards', () => {
  const cases = [
    ['non-POST method', { method: 'GET', headers: {} }, 405],
    ['missing JSON content type', { method: 'POST', headers: {} }, 415],
    [
      'oversized body',
      { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': '999999' } },
      413,
    ],
    [
      'foreign origin',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'https://evil.test', host: 'example.com' },
      },
      403,
    ],
    ['invalid body', { method: 'POST', headers: { 'content-type': 'application/json' }, body: {} }, 400],
  ];

  for (const [name, req, code] of cases) {
    it(`returns ${code} for ${name}`, async () => {
      const res = await call(req);
      assert.equal(res.code, code);
      assert.equal(res.headers['Cache-Control'], 'no-store');
      assert.equal(res.headers['X-Content-Type-Options'], 'nosniff');
    });
  }

  it('sets Allow header on 405', async () => {
    const res = await call({ method: 'GET', headers: {} });
    assert.equal(res.headers.Allow, 'POST');
  });

  it('returns 503 when not configured or model id is unsafe', async () => {
    delete process.env.GEMINI_API_KEY;
    assert.equal((await call(validReq())).code, 503);
    process.env.GEMINI_API_KEY = 'k';
    process.env.GEMINI_MODEL = '../../evil';
    assert.equal((await call(validReq())).code, 503);
  });
});

describe('handler: upstream', () => {
  it('returns a trimmed answer and never forwards the key to the client', async () => {
    let sentHeaders;
    global.fetch = async (_url, init) => {
      sentHeaders = init.headers;
      return {
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'Air is moderate.' }] } }] }),
      };
    };
    const res = await call(validReq());
    assert.equal(res.code, 200);
    assert.deepEqual(res.body, { answer: 'Air is moderate.' });
    assert.equal(sentHeaders['x-goog-api-key'], 'test-key');
    assert.ok(!JSON.stringify(res.body).includes('test-key'));
  });

  it('hides upstream failures behind a generic 503', async () => {
    global.fetch = async () => ({ ok: false, json: async () => ({ error: 'internal detail' }) });
    const res = await call(validReq());
    assert.equal(res.code, 503);
    assert.deepEqual(res.body, { error: 'Enhancement unavailable' });
  });

  it('rejects empty upstream answers', async () => {
    global.fetch = async () => ({ ok: true, json: async () => ({ candidates: [] }) });
    assert.equal((await call(validReq())).code, 503);
  });

  it('rate-limits a single client with 429 and Retry-After', async () => {
    global.fetch = async () => ({
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }),
    });
    const headers = { 'x-vercel-forwarded-for': '192.0.2.99' };
    let last;
    for (let i = 0; i <= LIMITS.RATE_PER_WINDOW; i++) last = await call(validReq(headers));
    assert.equal(last.code, 429);
    assert.equal(last.headers['Retry-After'], String(LIMITS.RATE_WINDOW_MS / 1000));
  });
});
