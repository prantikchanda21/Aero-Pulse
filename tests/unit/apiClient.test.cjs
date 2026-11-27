const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./_load.cjs');

const { cities } = load('data/cityPresets.js');
const { getAir, getPaths, clearCache, parseForecast, parseOsrmRoute } = load('services/apiClient.js');

const HOUR = 3_600_000;
const realFetch = global.fetch;

/** Build an Open-Meteo-like hourly payload starting at the current hour. */
function hourlyPayload(count = 30, start = Math.floor(Date.now() / HOUR) * HOUR) {
  const time = Array.from({ length: count }, (_, i) => new Date(start + i * HOUR).toISOString().slice(0, 16));
  const fill = (v) => Array.from({ length: count }, () => v);
  return {
    time,
    pm2_5: fill(12),
    pm10: fill(20),
    nitrogen_dioxide: fill(15),
    ozone: fill(40),
    carbon_monoxide: fill(200),
  };
}

const osrmRoute = {
  distance: 5200,
  duration: 900,
  geometry: {
    coordinates: [
      [77.59, 12.97],
      [77.6, 12.98],
      [77.61, 12.99],
    ],
  },
};

function jsonResponse(body, ok = true) {
  return { ok, status: ok ? 200 : 500, json: async () => body };
}

beforeEach(() => clearCache());
afterEach(() => {
  global.fetch = realFetch;
});

describe('parseForecast', () => {
  it('returns exactly 24 contiguous validated hours', () => {
    const hours = parseForecast(hourlyPayload());
    assert.equal(hours.length, 24);
    assert.equal(hours[0].pollutants.pm25, 12);
    assert.equal(hours[0].aqi, 56);
  });

  it('clamps out-of-range concentrations', () => {
    const payload = hourlyPayload();
    payload.pm2_5 = payload.pm2_5.map(() => -10);
    assert.equal(parseForecast(payload)[0].pm25, 0);
  });

  it('rejects missing, oversized, short or gappy payloads', () => {
    assert.throws(() => parseForecast(null));
    assert.throws(() => parseForecast({ time: 'x' }));
    assert.throws(() => parseForecast(hourlyPayload(201)));
    assert.throws(() => parseForecast(hourlyPayload(10)));
    const gappy = hourlyPayload();
    gappy.time.splice(5, 1);
    assert.throws(() => parseForecast(gappy));
  });

  it('rejects non-numeric pollutant values', () => {
    const payload = hourlyPayload();
    payload.ozone[0] = 'bad';
    assert.throws(() => parseForecast(payload));
  });
});

describe('parseOsrmRoute', () => {
  it('converts [lng, lat] to [lat, lng] and units to km/min', () => {
    const path = parseOsrmRoute(osrmRoute);
    assert.deepEqual(path.points[0], [12.97, 77.59]);
    assert.equal(path.km, 5.2);
    assert.equal(path.minutes, 15);
    assert.equal(path.source, 'live');
  });

  it('rejects invalid geometry and coordinates', () => {
    assert.throws(() => parseOsrmRoute({}));
    assert.throws(() => parseOsrmRoute({ ...osrmRoute, geometry: { coordinates: [[0, 0]] } }));
    assert.throws(() =>
      parseOsrmRoute({
        ...osrmRoute,
        geometry: {
          coordinates: [
            [0, 0],
            [500, 500],
          ],
        },
      }),
    );
  });
});

describe('getAir', () => {
  it('uses live data when both APIs respond', async () => {
    global.fetch = async (url) =>
      String(url).includes('air-quality')
        ? jsonResponse({ hourly: hourlyPayload() })
        : jsonResponse({ current: { temperature_2m: 21, relative_humidity_2m: 50, wind_speed_10m: 8 } });
    const air = await getAir(cities[2]);
    assert.equal(air.source, 'live');
    assert.equal(air.weatherLive, true);
    assert.equal(air.weather.temp, 21);
    assert.equal(air.hours.length, 24);
  });

  it('falls back per source: live air with simulated weather', async () => {
    global.fetch = async (url) =>
      String(url).includes('air-quality')
        ? jsonResponse({ hourly: hourlyPayload() })
        : jsonResponse({}, false);
    const air = await getAir(cities[3]);
    assert.equal(air.source, 'live');
    assert.equal(air.weatherLive, false);
  });

  it('deduplicates concurrent requests and caches the simulated fallback', async () => {
    let calls = 0;
    global.fetch = async () => {
      calls++;
      throw new Error('offline');
    };
    const [x, y] = await Promise.all([getAir(cities[0]), getAir(cities[0])]);
    assert.equal(x.source, 'simulation');
    assert.equal(x, y);
    assert.equal(calls, 2, 'one air + one weather request');
    await getAir(cities[0]);
    assert.equal(calls, 2, 'served from cache');
  });

  it('clearCache forces a fresh live attempt', async () => {
    let calls = 0;
    global.fetch = async () => {
      calls++;
      throw new Error('offline');
    };
    await getAir(cities[4]);
    clearCache();
    await getAir(cities[4]);
    assert.equal(calls, 4);
  });
});

describe('getPaths', () => {
  const city = cities[0];
  const [a, b] = [city.zones[0].coord, city.zones[1].coord];

  it('returns validated OSRM alternatives', async () => {
    global.fetch = async () => jsonResponse({ code: 'Ok', routes: [osrmRoute, osrmRoute] });
    const paths = await getPaths(city, a, b);
    assert.equal(paths.length, 2);
    assert.ok(paths.every((p) => p.source === 'live'));
  });

  it('falls back to simulated paths on error responses', async () => {
    global.fetch = async () => jsonResponse({ code: 'NoRoute', routes: [] });
    const paths = await getPaths(city, b, a);
    assert.ok(paths.length > 0 && paths.every((p) => p.source === 'simulation'));
  });

  it('returns [] for invalid endpoints without calling the network', async () => {
    let called = false;
    global.fetch = async () => {
      called = true;
    };
    assert.deepEqual(await getPaths(city, [91, 0], b), []);
    assert.equal(called, false);
  });
});
