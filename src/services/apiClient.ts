/**
 * Network client for Open-Meteo (air quality + weather) and OSRM (routing).
 *
 * Resilience features:
 * - 5-minute in-memory cache with bounded size
 * - in-flight request de-duplication
 * - per-endpoint exponential back-off after failures
 * - strict schema validation and clamping of every numeric field
 * - automatic fallback to the deterministic offline simulation
 */
import { MS, NETWORK } from '../config/constants';
import type { AirData, City, Coord, Hour, Path, Pollutants, Weather } from '../types/airQuality';
import { aqi, simulate, simulatedPaths } from '../utils/aqiEngine';
import { coord, numeric } from '../utils/security';

const AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
const OSRM_URL = 'https://router.project-osrm.org/route/v1/driving';

/** Defensive upper bounds on response sizes. */
const MAX_FORECAST_POINTS = 200;
const MAX_ROUTE_POINTS = 20_000;
const MAX_ROUTES = 4;

interface CacheEntry {
  expires: number;
  value: unknown;
}

/** Narrow an unknown JSON value to a plain object (or an empty one). */
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Read index `i` of an unknown array-like field. */
function at(value: unknown, i: number): unknown {
  return Array.isArray(value) ? value[i] : undefined;
}

const cache = new Map<string, CacheEntry>();
const pending = new Map<string, Promise<unknown>>();
const failures = new Map<string, { count: number; until: number }>();

/** Return a cached value, join an in-flight request, or run `fn` and cache it. */
async function cached<T>(key: string, fn: () => Promise<T>, refresh = false): Promise<T> {
  const hit = cache.get(key);
  if (!refresh && hit && hit.expires > Date.now()) return hit.value as T;

  const running = pending.get(key);
  if (running) return running as Promise<T>;

  const task = fn()
    .then((value) => {
      if (cache.size >= NETWORK.CACHE_MAX_ENTRIES) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
      }
      cache.set(key, { expires: Date.now() + NETWORK.CACHE_TTL_MS, value });
      return value;
    })
    .finally(() => pending.delete(key));

  pending.set(key, task);
  return task;
}

/** GET JSON with a hard timeout and no credentials. */
async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NETWORK.REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, credentials: 'omit' });
    if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Run `live`; on failure, record back-off and return `fallback()` instead. */
async function resilient<T>(key: string, live: () => Promise<T>, fallback: () => T): Promise<T> {
  const failure = failures.get(key);
  if (failure && failure.until > Date.now()) return fallback();
  try {
    const value = await live();
    failures.delete(key);
    return value;
  } catch {
    const count = (failure?.count ?? 0) + 1;
    const backoff = Math.min(NETWORK.MAX_BACKOFF_MS, MS.SECOND * 2 ** Math.min(count, 8));
    failures.set(key, { count, until: Date.now() + backoff });
    return fallback();
  }
}

/** Parse and validate the Open-Meteo hourly payload into exactly 24 contiguous hours. */
export function parseForecast(payload: unknown, now = Date.now()): Hour[] {
  const hourly = record(payload);
  const times = hourly.time;
  if (!Array.isArray(times) || times.length > MAX_FORECAST_POINTS) {
    throw new Error('Invalid forecast');
  }
  const start = now - MS.HOUR;
  const hours: Hour[] = [];

  for (let i = 0; i < times.length && hours.length < NETWORK.FORECAST_HOURS; i++) {
    const stamp: unknown = times[i];
    if (typeof stamp !== 'string') continue;
    const time = new Date(`${stamp}Z`);
    if (!Number.isFinite(time.getTime()) || time.getTime() < start) continue;

    const pollutants: Pollutants = {
      pm25: numeric(at(hourly.pm2_5, i), 0, 2_000),
      pm10: numeric(at(hourly.pm10, i), 0, 3_000),
      no2: numeric(at(hourly.nitrogen_dioxide, i), 0, 3_000),
      o3: numeric(at(hourly.ozone, i), 0, 2_000),
      co: numeric(at(hourly.carbon_monoxide, i), 0, 100_000),
    };
    hours.push({ time: time.toISOString(), aqi: aqi(pollutants), pm25: pollutants.pm25, pollutants });
  }

  const contiguous = hours.every(
    (h, i) => i === 0 || Date.parse(h.time) - Date.parse(hours[i - 1].time) === MS.HOUR,
  );
  if (hours.length !== NETWORK.FORECAST_HOURS || !contiguous) throw new Error('Incomplete forecast');
  return hours;
}

async function fetchForecast(city: City): Promise<Hour[]> {
  const query = new URLSearchParams({
    latitude: String(city.center[0]),
    longitude: String(city.center[1]),
    hourly: 'pm2_5,pm10,nitrogen_dioxide,ozone,carbon_monoxide',
    forecast_days: '3',
    timezone: 'GMT',
  });
  const json = await fetchJson(`${AIR_QUALITY_URL}?${query}`);
  return parseForecast(record(json).hourly);
}

async function fetchWeather(city: City): Promise<Weather> {
  const query = new URLSearchParams({
    latitude: String(city.center[0]),
    longitude: String(city.center[1]),
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m',
  });
  const json = await fetchJson(`${WEATHER_URL}?${query}`);
  const current = record(record(json).current);
  return {
    temp: numeric(current.temperature_2m, -90, 65),
    humidity: numeric(current.relative_humidity_2m, 0, 100),
    wind: numeric(current.wind_speed_10m, 0, 400),
  };
}

/** Live air quality and weather for a city, falling back to simulation per source. */
export function getAir(city: City, refresh = false): Promise<AirData> {
  return cached<AirData>(
    `air:${city.id}`,
    async () => {
      const fallback = simulate(city);
      const [hours, weather] = await Promise.all([
        resilient<Hour[] | null>(
          `air:${city.id}`,
          () => fetchForecast(city),
          () => null,
        ),
        resilient<Weather | null>(
          `weather:${city.id}`,
          () => fetchWeather(city),
          () => null,
        ),
      ]);
      return {
        source: hours ? 'live' : 'simulation',
        hours: hours ?? fallback.hours,
        pollutants: hours ? hours[0].pollutants : fallback.pollutants,
        weather: weather ?? fallback.weather,
        weatherLive: weather !== null,
      };
    },
    refresh,
  );
}

/** Convert one OSRM route into a validated {@link Path}. */
export function parseOsrmRoute(payload: unknown): Path {
  const route = record(payload);
  const coordinates = record(route.geometry).coordinates;
  if (!Array.isArray(coordinates) || coordinates.length < 2 || coordinates.length > MAX_ROUTE_POINTS) {
    throw new Error('Invalid geometry');
  }
  const points: Coord[] = coordinates.map((pair: unknown) => {
    // OSRM returns [lng, lat]; the app uses [lat, lng].
    const latLng: unknown = Array.isArray(pair) ? [pair[1], pair[0]] : null;
    if (!coord(latLng)) throw new Error('Invalid coordinates');
    return latLng;
  });
  return {
    points,
    km: numeric(route.distance, 1, 100_000) / 1_000,
    minutes: numeric(route.duration, 1, 86_400) / 60,
    source: 'live',
  };
}

/** Road route candidates from OSRM, falling back to illustrative offline paths. */
export function getPaths(city: City, a: Coord, b: Coord, refresh = false): Promise<Path[]> {
  if (!coord(a) || !coord(b)) return Promise.resolve([]);
  const key = `route:${city.id}:${[...a, ...b].map((x) => x.toFixed(5)).join(',')}`;

  return cached<Path[]>(
    key,
    () =>
      resilient(
        key,
        async () => {
          const url = `${OSRM_URL}/${a[1]},${a[0]};${b[1]},${b[0]}?alternatives=3&overview=full&geometries=geojson`;
          const json = record(await fetchJson(url));
          const routes = json.routes;
          if (json.code !== 'Ok' || !Array.isArray(routes) || routes.length === 0) {
            throw new Error('No routes');
          }
          return routes.slice(0, MAX_ROUTES).map(parseOsrmRoute);
        },
        () => simulatedPaths(city, a, b),
      ),
    refresh,
  );
}

/** Drop cached responses and failure back-off so the next request goes live (manual refresh). */
export function clearCache(): void {
  cache.clear();
  failures.clear();
}
