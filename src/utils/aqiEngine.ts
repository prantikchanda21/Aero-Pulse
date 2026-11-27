/**
 * Air-quality and exposure engine.
 *
 * Pure, dependency-free functions so they can be unit-tested in Node and
 * reused by any UI. See docs/METHODOLOGY.md for the scientific assumptions.
 */
import { HAZARD, MS, NETWORK } from '../config/constants';
import type {
  AirData,
  City,
  Coord,
  Hazard,
  Hour,
  Mode,
  Path,
  Pollutants,
  Profile,
  Route,
} from '../types/airQuality';

export type { Path } from '../types/airQuality';

export type AqiStandard = 'US' | 'India';

/** Breakpoint row: `[concentrationLow, concentrationHigh, indexLow, indexHigh]`. */
type Breakpoint = readonly [number, number, number, number];

/** US EPA PM2.5 breakpoints (2024 revision). */
const US_PM25: readonly Breakpoint[] = [
  [0, 9, 0, 50],
  [9.1, 35.4, 51, 100],
  [35.5, 55.4, 101, 150],
  [55.5, 125.4, 151, 200],
  [125.5, 225.4, 201, 300],
  [225.5, 325.4, 301, 500],
];

/** US EPA PM10 breakpoints. */
const US_PM10: readonly Breakpoint[] = [
  [0, 54, 0, 50],
  [55, 154, 51, 100],
  [155, 254, 101, 150],
  [255, 354, 151, 200],
  [355, 424, 201, 300],
  [425, 604, 301, 500],
];

/** India CPCB PM2.5 breakpoints. */
const IN_PM25: readonly Breakpoint[] = [
  [0, 30, 0, 50],
  [31, 60, 51, 100],
  [61, 90, 101, 200],
  [91, 120, 201, 300],
  [121, 250, 301, 400],
  [251, 500, 401, 500],
];

/** India CPCB PM10 breakpoints. */
const IN_PM10: readonly Breakpoint[] = [
  [0, 50, 0, 50],
  [51, 100, 51, 100],
  [101, 250, 101, 200],
  [251, 350, 201, 300],
  [351, 430, 301, 400],
  [431, 600, 401, 500],
];

const MAX_INDEX = 500;
const EARTH_RADIUS_KM = 6371;
/** Minimum distance used for inverse-distance weighting (km), avoids division by ~0. */
const IDW_FLOOR_KM = 0.12;
/** Spacing used when sampling concentrations along a route (km). */
const ROUTE_SAMPLE_KM = 0.15;
/** Average urban driving speed used for offline paths (km/h). */
const SIMULATED_DRIVE_KMH = 24;

/** Travel speeds in km/h for self-powered modes. */
const SPEED_KMH: Record<Exclude<Mode, 'Commute'>, number> = {
  Walking: 4.8,
  Cycling: 15,
};

/** Relative breathing (ventilation) rate by travel mode. */
const VENTILATION: Record<Mode, number> = {
  Walking: 1.2,
  Cycling: 2,
  Commute: 0.6,
};

/** Extra ventilation multiplier for athletes. */
const ATHLETE_VENTILATION = 2.5;

/** Hazard concentration increments at the hazard centre (µg/m³). */
const HAZARD_PM25 = { burning: 55, other: 25 } as const;
const HAZARD_PM10 = { dust: 100, other: 40 } as const;
const HAZARD_NO2 = 20;

/** Linear interpolation of a concentration onto an index scale. */
function interpolate(value: number, table: readonly Breakpoint[]): number {
  for (const [lo, hi, indexLo, indexHi] of table) {
    if (value <= hi) {
      return Math.round(indexLo + ((indexHi - indexLo) * Math.max(0, value - lo)) / (hi - lo));
    }
  }
  return MAX_INDEX;
}

/**
 * Indicative particulate-only AQI: the maximum of the PM2.5 and PM10 sub-indices.
 * This is a proxy, not an official regulatory AQI.
 */
export function aqi(p: Pollutants, standard: AqiStandard = 'US'): number {
  const isUS = standard === 'US';
  const pm25 = isUS ? Math.floor(p.pm25 * 10) / 10 : Math.round(p.pm25);
  const pm10 = Math.floor(p.pm10);
  return Math.max(interpolate(pm25, isUS ? US_PM25 : IN_PM25), interpolate(pm10, isUS ? US_PM10 : IN_PM10));
}

/** Category label for an index value. */
export function category(n: number, standard: AqiStandard = 'US'): string {
  if (standard === 'India') {
    if (n <= 50) return 'Good';
    if (n <= 100) return 'Satisfactory';
    if (n <= 200) return 'Moderately polluted';
    if (n <= 300) return 'Poor';
    if (n <= 400) return 'Very poor';
    return 'Severe';
  }
  if (n <= 50) return 'Good';
  if (n <= 100) return 'Moderate';
  if (n <= 150) return 'Unhealthy for sensitive groups';
  if (n <= 200) return 'Unhealthy';
  if (n <= 300) return 'Very unhealthy';
  return 'Hazardous';
}

/** Display colour for an index value (US bands). */
export function color(n: number): string {
  if (n <= 50) return '#10b981';
  if (n <= 100) return '#eab308';
  if (n <= 150) return '#f97316';
  if (n <= 200) return '#ef4444';
  if (n <= 300) return '#a855f7';
  return '#be123c';
}

/** Great-circle distance in kilometres (haversine). */
export function distance(a: Coord, b: Coord): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}

/** Scale primary pollutants by a factor. Ozone is regional and left unscaled. */
export function scale(p: Pollutants, factor: number): Pollutants {
  return {
    pm25: p.pm25 * factor,
    pm10: p.pm10 * factor,
    no2: p.no2 * factor,
    o3: p.o3,
    co: p.co * factor,
  };
}

/**
 * Estimate pollutant concentrations at an arbitrary point.
 *
 * Neighbourhood multipliers are blended using inverse-distance-squared weights,
 * then nearby hazard reports for the same city add a linearly decaying increment.
 */
export function field(city: City, p: Pollutants, c: Coord, hazards: readonly Hazard[]): Pollutants {
  let weightSum = 0;
  let factorSum = 0;
  for (const zone of city.zones) {
    const weight = 1 / Math.max(IDW_FLOOR_KM, distance(zone.coord, c)) ** 2;
    weightSum += weight;
    factorSum += weight * zone.factor;
  }
  const q = scale(p, factorSum / weightSum);

  for (const h of hazards) {
    if (h.cityId !== city.id) continue;
    const d = distance(h.coord, c);
    if (d >= HAZARD.INFLUENCE_RADIUS_KM) continue;
    const strength = 1 - d / HAZARD.INFLUENCE_RADIUS_KM;
    q.pm25 += strength * (h.kind === 'Open Waste Burning' ? HAZARD_PM25.burning : HAZARD_PM25.other);
    q.pm10 += strength * (h.kind === 'Construction Dust' ? HAZARD_PM10.dust : HAZARD_PM10.other);
    q.no2 += strength * HAZARD_NO2;
  }
  return q;
}

/** Local clock hour (0–23) of a date in the given IANA time zone. */
function localHour(date: Date, timeZone: string): number {
  return Number(
    new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(date),
  );
}

/** Typical urban diurnal multiplier with morning and evening rush-hour peaks. */
function diurnalFactor(hour: number): number {
  return 0.72 + 0.65 * Math.exp(-((hour - 9) ** 2) / 6) + 0.8 * Math.exp(-((hour - 19) ** 2) / 8);
}

/** Default offline temperature by city (°C). */
function simulatedTemperature(cityId: string): number {
  if (cityId === 'lon') return 12;
  if (cityId === 'nyc') return 16;
  return 26;
}

/**
 * Deterministic 24-hour offline scenario used when live data is unavailable.
 */
export function simulate(city: City): AirData {
  const start = new Date();
  start.setUTCMinutes(0, 0, 0);

  const hours: Hour[] = Array.from({ length: NETWORK.FORECAST_HOURS }, (_, i) => {
    const date = new Date(start.getTime() + i * MS.HOUR);
    const hour = localHour(date, city.timezone);
    const pm25 = city.base * diurnalFactor(hour);
    const pollutants: Pollutants = {
      pm25,
      pm10: pm25 * 1.8,
      no2: pm25 * 0.8,
      o3: 35 + 15 * Math.sin((hour * Math.PI) / 24),
      co: pm25 * 12,
    };
    return { time: date.toISOString(), pm25, aqi: aqi(pollutants), pollutants };
  });

  return {
    source: 'simulation',
    pollutants: hours[0].pollutants,
    hours,
    weather: { temp: simulatedTemperature(city.id), humidity: 65, wind: 12 },
    weatherLive: false,
  };
}

export interface ExposureWindow {
  start: string;
  end: string;
  avg: number;
}

/** Lowest and highest mean-AQI two-hour windows in a forecast. */
export function windows(hours: readonly Hour[]): { best: ExposureWindow; worst: ExposureWindow } {
  const pairs: ExposureWindow[] = hours.slice(0, -1).map((h, i) => ({
    start: h.time,
    end: new Date(Date.parse(hours[i + 1].time) + MS.HOUR).toISOString(),
    avg: (h.aqi + hours[i + 1].aqi) / 2,
  }));
  return {
    best: pairs.reduce((a, b) => (a.avg <= b.avg ? a : b)),
    worst: pairs.reduce((a, b) => (a.avg >= b.avg ? a : b)),
  };
}

/** Multiplier reflecting higher sensitivity of some groups. */
function sensitivity(profile: Profile): number {
  if (profile === 'Asthma / Respiratory Condition') return 1.5;
  if (profile === 'Elderly / Children') return 1.4;
  return 1;
}

/** Plain-language activity guidance for a location and health profile. */
export function advice(p: Pollutants, profile: Profile): string {
  const s = sensitivity(profile);
  const adjusted = aqi(p) * s;
  if (adjusted > 150) {
    return 'Reduce prolonged outdoor exertion; choose indoor activity and follow your clinician’s advice.';
  }
  if (adjusted > 100 || p.no2 * s > 100) {
    return 'Prefer lower-traffic streets and shorter outdoor sessions.';
  }
  return 'Outdoor activity may be reasonable; monitor symptoms and changing conditions.';
}

/**
 * Score a path for exposure: samples PM2.5 roughly every 150 m, derives travel
 * time for the chosen mode and estimates inhaled dose.
 */
export function assess(
  path: Path,
  city: City,
  p: Pollutants,
  hazards: readonly Hazard[],
  mode: Mode,
  profile: Profile,
): Route {
  let weightedPm = 0;
  let km = 0;
  const passed = new Set<string>();

  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i - 1];
    const b = path.points[i];
    const segmentKm = distance(a, b);
    const samples = Math.max(1, Math.ceil(segmentKm / ROUTE_SAMPLE_KM));
    for (let j = 0; j < samples; j++) {
      const t = (j + 0.5) / samples;
      const c: Coord = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      weightedPm += (field(city, p, c, hazards).pm25 * segmentKm) / samples;
      for (const h of hazards) {
        if (h.cityId === city.id && distance(c, h.coord) < HAZARD.INFLUENCE_RADIUS_KM) passed.add(h.id);
      }
    }
    km += segmentKm;
  }

  const pm25 = km ? weightedPm / km : p.pm25;
  const minutes = mode === 'Commute' ? path.minutes : (path.km / SPEED_KMH[mode]) * 60;
  const ventilation = VENTILATION[mode] * (profile === 'Outdoor Runner / Cyclist' ? ATHLETE_VENTILATION : 1);

  return { ...path, minutes, pm25, dose: ((pm25 * minutes) / 60) * ventilation, hazards: passed.size };
}

/** Sum of segment lengths along a polyline (km). */
export function pathLength(points: readonly Coord[]): number {
  let km = 0;
  for (let i = 1; i < points.length; i++) km += distance(points[i - 1], points[i]);
  return km;
}

/**
 * Illustrative offline candidates: direct line, a detour via each zone and
 * four small lateral offsets. Not navigable directions.
 */
export function simulatedPaths(city: City, a: Coord, b: Coord): Path[] {
  const mid: Coord = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const offsets = [0.01, -0.01, 0.02, -0.02];
  const candidates: Coord[][] = [
    [a, b],
    ...city.zones.map((z) => [a, z.coord, b]),
    ...offsets.map((x) => [a, [mid[0] + x, mid[1] - x] as Coord, b]),
  ];
  return candidates.map((points) => {
    const km = pathLength(points);
    return { points, km, minutes: (km / SIMULATED_DRIVE_KMH) * 60, source: 'simulation' };
  });
}
