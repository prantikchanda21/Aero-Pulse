const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./_load.cjs');

const { cities } = load('data/cityPresets.js');
const { simulate, assess, simulatedPaths } = load('utils/aqiEngine.js');
const { chooseRoutes } = load('utils/routing.js');
const {
  buildActionPlan,
  parseLifestyle,
  isSmogSeason,
  weeklyCommuteCo2,
  suggestCommute,
  summarise,
  DEFAULT_LIFESTYLE,
  CO2_KG_PER_KM,
} = load('utils/actionPlan.js');

const delhi = cities.find((c) => c.id === 'del');
const air = simulate(delhi);
const routes = chooseRoutes(
  simulatedPaths(delhi, delhi.zones[1].coord, delhi.zones[2].coord).map((p) =>
    assess(p, delhi, air.pollutants, [], 'Commute', 'General Adult'),
  ),
);
const WINTER = new Date('2026-12-15T06:00:00Z');
const SUMMER = new Date('2026-06-15T06:00:00Z');

function plan(lifestyle = {}, overrides = {}) {
  return buildActionPlan({
    city: delhi,
    hours: air.hours,
    index: 120,
    profile: 'General Adult',
    lifestyle: { ...DEFAULT_LIFESTYLE, ...lifestyle },
    fast: routes.fast,
    clean: routes.clean,
    now: WINTER,
    ...overrides,
  });
}
const ids = (p) => p.actions.map((a) => a.id);

describe('parseLifestyle', () => {
  it('returns defaults for missing or invalid input', () => {
    assert.deepEqual(parseLifestyle(null), DEFAULT_LIFESTYLE);
    assert.deepEqual(parseLifestyle('x'), DEFAULT_LIFESTYLE);
  });

  it('keeps valid fields and replaces invalid ones', () => {
    const out = parseLifestyle({ commute: 'Bus', cooking: 'Plutonium', commuteKm: 12, hasPurifier: 'yes' });
    assert.equal(out.commute, 'Bus');
    assert.equal(out.cooking, DEFAULT_LIFESTYLE.cooking);
    assert.equal(out.commuteKm, 12);
    assert.equal(out.hasPurifier, DEFAULT_LIFESTYLE.hasPurifier);
  });

  it('clamps commute distance to 0–100 km', () => {
    assert.equal(parseLifestyle({ commuteKm: -5 }).commuteKm, 0);
    assert.equal(parseLifestyle({ commuteKm: 5000 }).commuteKm, 100);
    assert.equal(parseLifestyle({ commuteKm: NaN }).commuteKm, DEFAULT_LIFESTYLE.commuteKm);
  });
});

describe('isSmogSeason', () => {
  it('is true November–February and false in summer', () => {
    assert.equal(isSmogSeason(delhi, WINTER), true);
    assert.equal(isSmogSeason(delhi, new Date('2026-02-10T12:00:00Z')), true);
    assert.equal(isSmogSeason(delhi, SUMMER), false);
  });
});

describe('commute emissions', () => {
  it('computes weekly CO₂ for a round trip, five days a week', () => {
    assert.ok(Math.abs(weeklyCommuteCo2('Car', 10) - 0.17 * 10 * 2 * 5) < 1e-9);
    assert.equal(weeklyCommuteCo2('Cycle', 10), 0);
  });

  it('every mode has a non-negative factor and active modes are zero', () => {
    for (const v of Object.values(CO2_KG_PER_KM)) assert.ok(v >= 0);
    assert.equal(CO2_KG_PER_KM.Walk, 0);
  });

  it('suggests walking or cycling for short trips when air allows', () => {
    assert.equal(suggestCommute('Car', 1.5, 90), 'Walk');
    assert.equal(suggestCommute('Car', 5, 90), 'Cycle');
  });

  it('suggests transit instead of active travel on very polluted days or long trips', () => {
    assert.equal(suggestCommute('Car', 5, 250), 'Metro / train');
    assert.equal(suggestCommute('Two-wheeler', 20, 50), 'Metro / train');
  });

  it('returns null when already zero-emission or already on the cleanest transit', () => {
    assert.equal(suggestCommute('Walk', 3, 50), null);
    assert.equal(suggestCommute('Metro / train', 20, 50), null);
  });
});

describe('buildActionPlan', () => {
  it('covers all three categories the brief asks for', () => {
    const p = plan();
    for (const c of ['routine', 'indoor', 'sustainable']) {
      assert.ok(
        p.actions.some((a) => a.category === c),
        `missing ${c}`,
      );
    }
  });

  it('gives every action a non-empty impact explanation', () => {
    for (const a of plan().actions) assert.ok(a.impact.length > 20, a.id);
  });

  it('sorts actions by priority', () => {
    const priorities = plan().actions.map((a) => a.priority);
    assert.deepEqual(
      priorities,
      [...priorities].sort((a, b) => a - b),
    );
  });

  it('uses unique ids', () => {
    const list = ids(plan({ smokerAtHome: true, heating: 'Wood / coal fire' }));
    assert.equal(new Set(list).size, list.length);
  });

  it('adds winter-inversion advice only in smog season', () => {
    assert.ok(ids(plan()).includes('winter-inversion'));
    assert.ok(!ids(plan({}, { now: SUMMER })).includes('winter-inversion'));
    assert.equal(plan({}, { now: SUMMER }).smogSeason, false);
  });

  it('quantifies CO₂ saved by a commute switch', () => {
    const p = plan({ commute: 'Car', commuteKm: 10 });
    const sw = p.actions.find((a) => a.id === 'commute-switch');
    assert.ok(sw);
    assert.ok(Math.abs(sw.co2KgPerWeek - (0.17 - 0.03) * 10 * 2 * 5) < 0.1);
    assert.equal(p.co2KgPerWeek, sw.co2KgPerWeek);
    assert.match(sw.impact, /kg of CO₂ a week/);
  });

  it('suggests no commute switch for walkers or remote workers', () => {
    assert.ok(!ids(plan({ commute: 'Walk' })).includes('commute-switch'));
    const wfh = plan({ commute: 'Work from home' });
    assert.ok(!ids(wfh).includes('commute-switch'));
    assert.ok(!ids(wfh).includes('clean-route'));
    assert.equal(wfh.co2KgPerWeek, 0);
  });

  it('tailors indoor hacks to purifier ownership', () => {
    assert.ok(ids(plan({ hasPurifier: false })).includes('purifier-get'));
    assert.ok(ids(plan({ hasPurifier: false })).includes('diy-filter'));
    assert.ok(ids(plan({ hasPurifier: true })).includes('purifier-use'));
    assert.ok(!ids(plan({ hasPurifier: true })).includes('purifier-get'));
  });

  it('prioritises switching away from solid fuels and wood heating', () => {
    const p = plan({ cooking: 'Biomass / wood', heating: 'Wood / coal fire' });
    assert.equal(p.actions.find((a) => a.id === 'cooking-switch').priority, 1);
    assert.equal(p.actions.find((a) => a.id === 'heating-switch').priority, 1);
    assert.ok(!ids(plan({ cooking: 'LPG / gas' })).includes('cooking-switch'));
  });

  it('adds smoke-free home advice only when someone smokes', () => {
    assert.ok(ids(plan({ smokerAtHome: true })).includes('smoke-free'));
    assert.ok(!ids(plan({ smokerAtHome: false })).includes('smoke-free'));
  });

  it('recommends respirators for sensitive households at lower AQI', () => {
    assert.ok(ids(plan({ household: 'Family with children' }, { index: 120 })).includes('respirator'));
    assert.ok(!ids(plan({ household: 'Adults only' }, { index: 120 })).includes('respirator'));
    assert.ok(ids(plan({ household: 'Adults only' }, { index: 180 })).includes('respirator'));
  });

  it('reports timing and route reductions as bounded percentages', () => {
    const p = plan();
    assert.ok(p.timingReductionPct >= 0 && p.timingReductionPct <= 100);
    assert.ok(p.routeReductionPct >= 0 && p.routeReductionPct <= 100);
  });

  it('works without route candidates', () => {
    const p = plan({}, { fast: undefined, clean: undefined });
    assert.equal(p.routeReductionPct, 0);
    assert.ok(!ids(p).includes('clean-route'));
  });
});

describe('summarise', () => {
  it('lists the top actions of a category with their impact', () => {
    const text = summarise(plan(), 'indoor', 2);
    assert.match(text, /^1\. .+: .+ 2\. /);
  });

  it('handles an empty category', () => {
    assert.equal(summarise({ actions: [] }, 'indoor'), 'No actions needed in this area today.');
  });
});
