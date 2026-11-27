const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./_load.cjs');

const { cities } = load('data/cityPresets.js');
const engine = load('utils/aqiEngine.js');
const {
  aqi,
  category,
  color,
  distance,
  scale,
  field,
  simulate,
  windows,
  advice,
  assess,
  simulatedPaths,
  pathLength,
} = engine;

const ZERO = { pm25: 0, pm10: 0, no2: 0, o3: 0, co: 0 };
const hazardAt = (city, coord, kind = 'Open Waste Burning') => ({
  id: `h-${kind}`,
  cityId: city.id,
  coord,
  kind,
  note: '',
  created: Date.now(),
});

describe('aqi (US PM proxy)', () => {
  it('matches EPA PM2.5 breakpoint boundaries exactly', () => {
    const cases = [
      [0, 0],
      [9, 50],
      [9.1, 51],
      [35.4, 100],
      [35.5, 101],
      [55.4, 150],
      [55.5, 151],
      [125.4, 200],
      [225.4, 300],
      [325.4, 500],
    ];
    for (const [pm25, expected] of cases) assert.equal(aqi({ ...ZERO, pm25 }), expected, `PM2.5 ${pm25}`);
  });

  it('truncates PM2.5 to one decimal as EPA specifies', () => {
    assert.equal(aqi({ ...ZERO, pm25: 9.09 }), 50);
  });

  it('uses PM10 when it dominates', () => {
    assert.equal(aqi({ ...ZERO, pm10: 154 }), 100);
    assert.equal(aqi({ ...ZERO, pm25: 5, pm10: 255 }), 151);
  });

  it('caps beyond the scale at 500', () => {
    assert.equal(aqi({ ...ZERO, pm25: 9999 }), 500);
  });

  it('never returns a negative index for negative input', () => {
    assert.equal(aqi({ ...ZERO, pm25: -5 }), 0);
  });
});

describe('aqi (India CPCB)', () => {
  it('applies CPCB PM2.5 bands', () => {
    assert.equal(aqi({ ...ZERO, pm25: 30 }, 'India'), 50);
    assert.equal(aqi({ ...ZERO, pm25: 60 }, 'India'), 100);
    assert.equal(aqi({ ...ZERO, pm25: 90 }, 'India'), 200);
  });
});

describe('category and color', () => {
  it('labels every US band', () => {
    assert.deepEqual(
      [0, 51, 101, 151, 201, 301].map((n) => category(n)),
      ['Good', 'Moderate', 'Unhealthy for sensitive groups', 'Unhealthy', 'Very unhealthy', 'Hazardous'],
    );
  });

  it('labels every Indian band', () => {
    assert.deepEqual(
      [0, 51, 101, 201, 301, 401].map((n) => category(n, 'India')),
      ['Good', 'Satisfactory', 'Moderately polluted', 'Poor', 'Very poor', 'Severe'],
    );
  });

  it('gives a distinct hex colour per band', () => {
    const colours = [0, 51, 101, 151, 201, 301].map(color);
    assert.equal(new Set(colours).size, 6);
    for (const c of colours) assert.match(c, /^#[0-9a-f]{6}$/);
  });
});

describe('distance', () => {
  it('is zero for identical points and symmetric', () => {
    const a = [12.97, 77.59];
    const b = [28.61, 77.21];
    assert.equal(distance(a, a), 0);
    assert.equal(distance(a, b), distance(b, a));
  });

  it('approximates Bengaluru–Delhi (~1740 km)', () => {
    const km = distance([12.9716, 77.5946], [28.6139, 77.209]);
    assert.ok(km > 1700 && km < 1780, `got ${km}`);
  });

  it('pathLength sums segments', () => {
    const pts = [
      [0, 0],
      [0, 1],
      [0, 2],
    ];
    assert.ok(Math.abs(pathLength(pts) - 2 * distance([0, 0], [0, 1])) < 1e-9);
    assert.equal(pathLength([[0, 0]]), 0);
  });
});

describe('scale', () => {
  it('scales primary pollutants but leaves regional ozone untouched', () => {
    const out = scale({ pm25: 10, pm10: 20, no2: 30, o3: 40, co: 50 }, 2);
    assert.deepEqual(out, { pm25: 20, pm10: 40, no2: 60, o3: 40, co: 100 });
  });
});

describe('field', () => {
  const city = cities[0];
  const base = simulate(city).pollutants;

  it('reflects zone multipliers (park cleaner than junction)', () => {
    const park = city.zones.find((z) => z.factor < 0.7);
    const junction = city.zones.find((z) => z.factor > 1.5);
    assert.ok(field(city, base, park.coord, []).pm25 < field(city, base, junction.coord, []).pm25);
  });

  it('adds hazard increments that decay with distance', () => {
    const at = city.zones[0].coord;
    const clean = field(city, base, at, []).pm25;
    const near = field(city, base, at, [hazardAt(city, at)]).pm25;
    const farPoint = [at[0] + 0.05, at[1]];
    const far = field(city, base, farPoint, [hazardAt(city, at)]).pm25;
    assert.ok(near > clean);
    assert.ok(Math.abs(far - field(city, base, farPoint, []).pm25) < 1e-9, 'no effect beyond radius');
  });

  it('weights construction dust towards PM10', () => {
    const at = city.zones[0].coord;
    const dust = field(city, base, at, [hazardAt(city, at, 'Construction Dust')]);
    const traffic = field(city, base, at, [hazardAt(city, at, 'Heavy Traffic')]);
    assert.ok(dust.pm10 > traffic.pm10);
  });

  it('ignores hazards from other cities', () => {
    const at = city.zones[0].coord;
    const other = { ...hazardAt(city, at), cityId: 'other' };
    assert.deepEqual(field(city, base, at, []), field(city, base, at, [other]));
  });
});

describe('simulate', () => {
  for (const city of cities) {
    it(`produces 24 contiguous hours for ${city.name}`, () => {
      const air = simulate(city);
      assert.equal(air.source, 'simulation');
      assert.equal(air.hours.length, 24);
      assert.equal(air.weatherLive, false);
      for (let i = 1; i < 24; i++) {
        assert.equal(Date.parse(air.hours[i].time) - Date.parse(air.hours[i - 1].time), 3_600_000);
      }
      for (const h of air.hours) assert.ok(h.pm25 > 0 && Number.isFinite(h.aqi));
    });
  }
});

describe('windows', () => {
  it('finds best and worst two-hour windows', () => {
    const t0 = Date.UTC(2026, 0, 1);
    const values = [50, 10, 12, 90, 95, 40];
    const hours = values.map((v, i) => ({
      time: new Date(t0 + i * 3_600_000).toISOString(),
      aqi: v,
      pm25: v,
      pollutants: ZERO,
    }));
    const { best, worst } = windows(hours);
    assert.equal(best.avg, 11);
    assert.equal(best.start, hours[1].time);
    assert.equal(best.end, new Date(t0 + 3 * 3_600_000).toISOString());
    assert.equal(worst.avg, 92.5);
  });
});

describe('advice', () => {
  const clean = { ...ZERO, pm25: 5 };
  const moderate = { ...ZERO, pm25: 30 };
  const bad = { ...ZERO, pm25: 120 };

  it('escalates with pollution', () => {
    assert.match(advice(clean, 'General Adult'), /may be reasonable/);
    assert.match(advice(bad, 'General Adult'), /Reduce prolonged/);
  });

  it('is stricter for sensitive profiles', () => {
    assert.match(advice(moderate, 'General Adult'), /may be reasonable/);
    assert.match(advice(moderate, 'Asthma / Respiratory Condition'), /lower-traffic/);
  });

  it('flags high NO₂ even with low particulates', () => {
    assert.match(advice({ ...clean, no2: 150 }, 'General Adult'), /lower-traffic/);
  });
});

describe('assess and simulatedPaths', () => {
  for (const city of cities) {
    it(`scores every candidate with a finite positive dose in ${city.name}`, () => {
      const air = simulate(city);
      const [a, b] = [city.zones[0].coord, city.zones[1].coord];
      const paths = simulatedPaths(city, a, b);
      assert.equal(paths.length, 1 + city.zones.length + 4);
      for (const p of paths) {
        const walk = assess(p, city, air.pollutants, [], 'Walking', 'General Adult');
        const athlete = assess(p, city, air.pollutants, [], 'Walking', 'Outdoor Runner / Cyclist');
        assert.ok(Number.isFinite(walk.dose) && walk.dose > 0);
        assert.ok(Math.abs(athlete.dose / walk.dose - 2.5) < 1e-8);
      }
    });
  }

  it('derives mode-specific travel times', () => {
    const city = cities[0];
    const air = simulate(city);
    const path = simulatedPaths(city, city.zones[0].coord, city.zones[1].coord)[0];
    const walk = assess(path, city, air.pollutants, [], 'Walking', 'General Adult');
    const cycle = assess(path, city, air.pollutants, [], 'Cycling', 'General Adult');
    const drive = assess(path, city, air.pollutants, [], 'Commute', 'General Adult');
    assert.ok(walk.minutes > cycle.minutes);
    assert.equal(drive.minutes, path.minutes);
  });

  it('counts each nearby hazard once', () => {
    const city = cities[0];
    const air = simulate(city);
    const [a, b] = [city.zones[0].coord, city.zones[1].coord];
    const path = simulatedPaths(city, a, b)[0];
    const r = assess(path, city, air.pollutants, [hazardAt(city, a)], 'Walking', 'General Adult');
    assert.equal(r.hazards, 1);
  });

  it('falls back to the base concentration for a zero-length path', () => {
    const city = cities[0];
    const air = simulate(city);
    const p = { points: [city.center, city.center], km: 0, minutes: 0, source: 'simulation' };
    const r = assess(p, city, air.pollutants, [], 'Walking', 'General Adult');
    assert.equal(r.pm25, air.pollutants.pm25);
    assert.equal(r.dose, 0);
  });
});
