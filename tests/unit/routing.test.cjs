const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./_load.cjs');

const { pareto, chooseRoutes, doseSavings } = load('utils/routing.js');

const route = (minutes, dose, hazards = 0) => ({
  points: [
    [0, 0],
    [0, 1],
  ],
  km: 1,
  minutes,
  pm25: 20,
  dose,
  hazards,
  source: 'simulation',
});

describe('pareto', () => {
  it('removes dominated candidates', () => {
    const fast = route(10, 5);
    const clean = route(20, 3);
    const dominated = route(30, 5);
    assert.deepEqual(pareto([fast, clean, dominated]), [fast, clean]);
  });

  it('keeps exact duplicates (neither strictly dominates)', () => {
    const a = route(10, 5);
    const b = route(10, 5);
    assert.equal(pareto([a, b]).length, 2);
  });

  it('treats hazard count as an objective', () => {
    const risky = route(10, 5, 2);
    const safer = route(12, 6, 0);
    assert.equal(pareto([risky, safer]).length, 2);
  });

  it('handles empty input', () => {
    assert.deepEqual(pareto([]), []);
  });
});

describe('chooseRoutes', () => {
  it('picks fastest and cleanest from the frontier', () => {
    const fast = route(10, 5);
    const clean = route(20, 3);
    const choice = chooseRoutes([fast, clean]);
    assert.equal(choice.fast, fast);
    assert.equal(choice.clean, clean);
    assert.equal(choice.frontier.length, 2);
  });

  it('prioritises fewer hazards over dose for the clean pick', () => {
    const lowDoseHazard = route(15, 2, 1);
    const noHazard = route(18, 4, 0);
    assert.equal(chooseRoutes([lowDoseHazard, noHazard]).clean, noHazard);
  });

  it('returns undefined picks when there are no candidates', () => {
    const choice = chooseRoutes([]);
    assert.equal(choice.fast, undefined);
    assert.equal(choice.clean, undefined);
  });

  it('does not mutate the input array order', () => {
    const input = [route(20, 3), route(10, 5)];
    const copy = [...input];
    chooseRoutes(input);
    assert.deepEqual(input, copy);
  });
});

describe('doseSavings', () => {
  it('computes percentage reduction', () => {
    assert.ok(Math.abs(doseSavings(route(10, 10), route(12, 7)) - 30) < 1e-9);
  });

  it('returns 0 for missing or zero-dose routes', () => {
    assert.equal(doseSavings(undefined, route(1, 1)), 0);
    assert.equal(doseSavings(route(1, 0), route(1, 0)), 0);
  });
});
