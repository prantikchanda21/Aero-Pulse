const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./_load.cjs');

const { cities, findCity } = load('data/cityPresets.js');
const { simulate, advice, assess, simulatedPaths } = load('utils/aqiEngine.js');
const { buildAnswers, answerIndexFor, buildContext, ANSWER } = load('utils/insights.js');
const { formatLocalTime, fixed, signedMinutes } = load('utils/format.js');
const { pruneExpired, checkReportLimits } = load('utils/hazards.js');

describe('city presets', () => {
  it('ships five cities with nine unique zones each', () => {
    assert.equal(cities.length, 5);
    assert.equal(new Set(cities.map((c) => c.id)).size, 5);
    for (const c of cities) {
      assert.equal(c.zones.length, 9);
      assert.equal(new Set(c.zones.map((z) => z.name)).size, 9);
      for (const z of c.zones) assert.ok(z.factor > 0);
    }
  });

  it('findCity looks up by id', () => {
    assert.equal(findCity('del').name, 'Delhi');
    assert.equal(findCity('nope'), undefined);
  });
});

describe('format', () => {
  it('formats in the city time zone', () => {
    const iso = '2026-01-01T00:00:00.000Z';
    assert.equal(formatLocalTime(iso, { timezone: 'Asia/Kolkata' }), '05:30');
    assert.equal(formatLocalTime(iso, { timezone: 'America/New_York' }), '19:00');
  });

  it('fixed handles non-finite values', () => {
    assert.equal(fixed(1.234), '1.2');
    assert.equal(fixed(NaN), '—');
  });

  it('signedMinutes adds explicit sign', () => {
    assert.equal(signedMinutes(3.21), '+3.2');
    assert.equal(signedMinutes(0), '+0.0');
    assert.equal(signedMinutes(-1), '-1.0');
  });
});

describe('answerIndexFor', () => {
  it('routes questions to the right canned answer', () => {
    assert.equal(answerIndexFor('Compare my routes'), ANSWER.ROUTES);
    assert.equal(answerIndexFor('Can I WALK to work?'), ANSWER.ROUTES);
    assert.equal(answerIndexFor('Best time to exercise?'), ANSWER.TIMING);
    assert.equal(answerIndexFor('what about PM2.5 levels'), ANSWER.POLLUTANTS);
    assert.equal(answerIndexFor('Is it safe outside?'), ANSWER.SAFETY);
    assert.equal(answerIndexFor('Plan my family’s day'), ANSWER.ROUTINE);
    assert.equal(answerIndexFor('How do I keep my kids safe indoors?'), ANSWER.INDOOR);
    assert.equal(answerIndexFor('Greener alternatives to driving'), ANSWER.SUSTAINABLE);
    assert.equal(answerIndexFor('What is my carbon impact?'), ANSWER.SUSTAINABLE);
  });
});

describe('buildAnswers', () => {
  const city = cities[1];
  const air = simulate(city);
  const zone = city.zones[0];
  const recommendation = advice(air.pollutants, 'General Adult');
  const path = simulatedPaths(city, city.zones[1].coord, city.zones[2].coord)[0];
  const route = assess(path, city, air.pollutants, [], 'Commute', 'General Adult');

  it('produces grounded answers with real numbers', () => {
    const answers = buildAnswers({
      city,
      zone,
      pollutants: air.pollutants,
      recommendation,
      hours: air.hours,
      fast: route,
      clean: route,
    });
    assert.equal(answers.length, 7);
    assert.ok(answers[ANSWER.SAFETY].includes(zone.name) && answers[ANSWER.SAFETY].includes(recommendation));
    assert.match(answers[ANSWER.ROUTES], /Fastest candidate: \d+\.\d min/);
    assert.match(answers[ANSWER.TIMING], /\d{2}:\d{2}–\d{2}:\d{2}/);
    assert.match(answers[ANSWER.POLLUTANTS], /PM2\.5 \d+\.\d/);
  });

  it('asks for endpoints when no routes are available', () => {
    const answers = buildAnswers({
      city,
      zone,
      pollutants: air.pollutants,
      recommendation,
      hours: air.hours,
    });
    assert.equal(answers[ANSWER.ROUTES], 'Select distinct route endpoints.');
  });

  it('adds plan-based routine, indoor and sustainable answers', () => {
    const { buildActionPlan, DEFAULT_LIFESTYLE } = load('utils/actionPlan.js');
    const plan = buildActionPlan({
      city,
      hours: air.hours,
      index: 120,
      profile: 'General Adult',
      lifestyle: DEFAULT_LIFESTYLE,
      fast: route,
      clean: route,
    });
    const answers = buildAnswers({
      city,
      zone,
      pollutants: air.pollutants,
      recommendation,
      hours: air.hours,
      plan,
    });
    assert.equal(answers.length, 7);
    assert.match(answers[ANSWER.ROUTINE], /low-emission routine: 1\./);
    assert.match(answers[ANSWER.INDOOR], /Indoor air hacks/);
    assert.match(answers[ANSWER.SUSTAINABLE], /kg of CO₂ a week/);
  });

  it('prompts for household details when no plan is available', () => {
    const answers = buildAnswers({
      city,
      zone,
      pollutants: air.pollutants,
      recommendation,
      hours: air.hours,
    });
    assert.match(answers[ANSWER.INDOOR], /household details/);
  });

  it('buildContext includes household lifestyle and respects the length cap', () => {
    const { DEFAULT_LIFESTYLE } = load('utils/actionPlan.js');
    const ctx = buildContext(city, 'General Adult', 'live', ['x'.repeat(10_000)], DEFAULT_LIFESTYLE);
    assert.match(ctx, /Household: Family with children; commute Car 8 km/);
    assert.equal(ctx.length, 6000);
  });

  it('buildContext joins all parts on new lines', () => {
    const ctx = buildContext(city, 'General Adult', 'simulation', ['a', 'b']);
    assert.equal(ctx, `${city.name}\nGeneral Adult\nsimulation\na\nb`);
  });
});

describe('hazard rules', () => {
  const now = 1_000_000_000;
  const h = (created) => ({
    id: String(created),
    cityId: 'blr',
    coord: [0, 0],
    kind: 'Heavy Traffic',
    note: '',
    created,
  });

  it('prunes reports older than 24 h', () => {
    const kept = h(now - 1000);
    assert.deepEqual(pruneExpired([kept, h(now - 86_400_000)], now), [kept]);
  });

  it('enforces a 10 s cooldown from both state and last submit', () => {
    assert.match(checkReportLimits([h(now - 5000)], 0, now), /Wait 10 seconds/);
    assert.match(checkReportLimits([], now - 5000, now), /Wait 10 seconds/);
    assert.equal(checkReportLimits([h(now - 11_000)], 0, now), '');
  });

  it('caps active reports at 20', () => {
    const many = Array.from({ length: 20 }, (_, i) => h(now - 60_000 - i));
    assert.match(checkReportLimits(many, 0, now), /Maximum 20/);
  });
});
