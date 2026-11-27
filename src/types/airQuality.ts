/**
 * Shared domain types for AeroPulse.
 */

/** Geographic coordinate as `[latitude, longitude]` in decimal degrees. */
export type Coord = [number, number];

/** Pollutant concentrations in µg/m³. */
export interface Pollutants {
  pm25: number;
  pm10: number;
  no2: number;
  o3: number;
  co: number;
}

/** A named neighbourhood with a relative pollution multiplier. */
export interface Zone {
  name: string;
  coord: Coord;
  /** Multiplier applied to the regional concentration (1 = city average). */
  factor: number;
}

/** A supported city and its illustrative monitoring zones. */
export interface City {
  id: string;
  name: string;
  center: Coord;
  /** IANA time zone used to label forecast hours. */
  timezone: string;
  /** Baseline PM2.5 (µg/m³) used by the offline simulation. */
  base: number;
  zones: Zone[];
}

export type HazardKind = 'Heavy Traffic' | 'Construction Dust' | 'Open Waste Burning' | 'Industrial Smoke';

/** A user-submitted, unverified local pollution report. */
export interface Hazard {
  id: string;
  cityId: string;
  coord: Coord;
  kind: HazardKind;
  note: string;
  /** Epoch milliseconds when the report was created. */
  created: number;
}

export type Profile =
  | 'General Adult'
  | 'Asthma / Respiratory Condition'
  | 'Outdoor Runner / Cyclist'
  | 'Elderly / Children';

export type Mode = 'Walking' | 'Cycling' | 'Commute';

export type DataSource = 'live' | 'simulation';

/** A single forecast hour. */
export interface Hour {
  /** ISO-8601 UTC timestamp. */
  time: string;
  aqi: number;
  pm25: number;
  pollutants: Pollutants;
}

export interface Weather {
  temp: number;
  humidity: number;
  wind: number;
}

/** Everything the dashboard needs about current and forecast air. */
export interface AirData {
  source: DataSource;
  pollutants: Pollutants;
  hours: Hour[];
  weather: Weather;
  weatherLive: boolean;
}

/** A raw geometric path between two points, before exposure scoring. */
export interface Path {
  points: Coord[];
  km: number;
  minutes: number;
  source: DataSource;
}

/** A path enriched with exposure estimates. */
export interface Route extends Path {
  /** Distance-weighted mean PM2.5 along the route (µg/m³). */
  pm25: number;
  /** Estimated inhaled PM2.5 dose (µg). */
  dose: number;
  /** Number of distinct hazards passed within their influence radius. */
  hazards: number;
}

/** Map interaction mode: what the next map click will set. */
export type PickTarget = '' | 'origin' | 'destination' | 'hazard';

/** Dashboard section shown on small screens. */
export type DashboardTab = 'Routes' | 'Map' | 'Forecast';
