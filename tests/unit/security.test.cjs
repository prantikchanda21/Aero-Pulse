const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./_load.cjs');

const { sanitize, coord, numeric, isValidHazard, readHazards, saveHazards, readLightTheme, saveLightTheme } =
  load('utils/security.js');

/** Minimal in-memory Storage mock. */
function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    data,
  };
}

const validHazard = (overrides = {}) => ({
  id: 'a',
  cityId: 'blr',
  coord: [12.9, 77.6],
  kind: 'Heavy Traffic',
  note: 'jam',
  created: Date.now() - 1000,
  ...overrides,
});

describe('sanitize', () => {
  it('strips tags and control characters', () => {
    assert.equal(sanitize('<b>hello</b>\u0000', 140), 'hello');
    assert.equal(sanitize('<script>alert(1)</script>ok', 140), 'alert(1)ok');
  });

  it('removes stray angle brackets and treats bracketed text as markup', () => {
    assert.equal(sanitize('5 > 3', 140), '5  3');
    assert.equal(sanitize('x < y', 140), 'x  y');
    assert.equal(sanitize('a < b > c', 140), 'a  c');
  });

  it('trims and truncates', () => {
    assert.equal(sanitize('   abcdef   ', 3), 'abc');
  });

  it('returns empty string for non-strings', () => {
    for (const v of [null, undefined, 42, {}, []]) assert.equal(sanitize(v, 10), '');
  });
});

describe('coord', () => {
  it('accepts valid pairs and boundary values', () => {
    assert.equal(coord([0, 0]), true);
    assert.equal(coord([90, 180]), true);
    assert.equal(coord([-90, -180]), true);
  });

  it('rejects out-of-range, non-finite and malformed values', () => {
    for (const v of [[91, 0], [0, 181], [NaN, 0], [0, Infinity], [1], [1, 2, 3], ['1', 2], null, 'x']) {
      assert.equal(coord(v), false, JSON.stringify(v));
    }
  });
});

describe('numeric', () => {
  it('clamps to range', () => {
    assert.equal(numeric(-5, 0, 10), 0);
    assert.equal(numeric(50, 0, 10), 10);
    assert.equal(numeric(5, 0, 10), 5);
  });

  it('throws on non-numeric payloads', () => {
    for (const v of [NaN, Infinity, '5', null, undefined]) assert.throws(() => numeric(v, 0, 10));
  });
});

describe('isValidHazard', () => {
  it('accepts a well-formed recent report', () => {
    assert.equal(isValidHazard(validHazard()), true);
  });

  it('rejects unknown kinds, future timestamps, expired and malformed reports', () => {
    const now = Date.now();
    assert.equal(isValidHazard(validHazard({ kind: 'Aliens' })), false);
    assert.equal(isValidHazard(validHazard({ created: now + 60_000 }), now), false);
    assert.equal(isValidHazard(validHazard({ created: now - 90_000_000 }), now), false);
    assert.equal(isValidHazard(validHazard({ coord: [200, 0] })), false);
    assert.equal(isValidHazard(validHazard({ note: 5 })), false);
    assert.equal(isValidHazard(null), false);
  });
});

describe('hazard storage', () => {
  beforeEach(() => {
    global.localStorage = memoryStorage();
  });

  it('round-trips valid reports', () => {
    const h = validHazard();
    assert.equal(saveHazards([h]), true);
    assert.deepEqual(readHazards(), [h]);
  });

  it('returns [] for corrupt JSON or non-array data', () => {
    global.localStorage = memoryStorage({ 'aero-hazards': '{bad' });
    assert.deepEqual(readHazards(), []);
    global.localStorage = memoryStorage({ 'aero-hazards': '{"a":1}' });
    assert.deepEqual(readHazards(), []);
  });

  it('filters invalid entries, sanitises notes and caps at 20', () => {
    const many = Array.from({ length: 30 }, (_, i) => validHazard({ id: String(i), note: '<i>x</i>' }));
    global.localStorage = memoryStorage({ 'aero-hazards': JSON.stringify([{ bogus: true }, ...many]) });
    const out = readHazards();
    assert.equal(out.length, 20);
    assert.ok(out.every((h) => h.note === 'x'));
  });

  it('reports failure when storage throws', () => {
    global.localStorage = {
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('quota');
      },
    };
    assert.equal(saveHazards([validHazard()]), false);
    assert.deepEqual(readHazards(), []);
  });
});

describe('theme storage', () => {
  it('persists light/dark preference', () => {
    global.localStorage = memoryStorage();
    assert.equal(readLightTheme(), false);
    saveLightTheme(true);
    assert.equal(readLightTheme(), true);
    saveLightTheme(false);
    assert.equal(readLightTheme(), false);
  });

  it('survives unavailable storage', () => {
    global.localStorage = {
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('denied');
      },
    };
    assert.doesNotThrow(() => saveLightTheme(true));
    assert.equal(readLightTheme(), false);
  });
});
