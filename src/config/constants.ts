/**
 * Centralised tunables for AeroPulse.
 *
 * Keeping every threshold in one place avoids "magic numbers" scattered
 * through the UI and makes the model assumptions easy to audit.
 */
import type { HazardKind, Mode, Profile } from '../types/airQuality';

/** Milliseconds in common time units. */
export const MS = {
  SECOND: 1_000,
  MINUTE: 60_000,
  HOUR: 3_600_000,
  DAY: 86_400_000,
} as const;

/** Local hazard report lifecycle and abuse limits. */
export const HAZARD = {
  /** Reports expire after this long. */
  TTL_MS: MS.DAY,
  /** Minimum gap between two reports from this device. */
  COOLDOWN_MS: 10 * MS.SECOND,
  /** Maximum number of concurrently active reports. */
  MAX_ACTIVE: 20,
  /** Maximum length of the free-text note. */
  NOTE_MAX_LENGTH: 140,
  /** Radius within which a hazard influences modelled concentrations (km). */
  INFLUENCE_RADIUS_KM: 0.8,
  /** How often expired reports are pruned from state. */
  PRUNE_INTERVAL_MS: MS.MINUTE,
} as const;

/** Supported hazard categories (ordered as shown in the report form). */
export const HAZARD_KINDS: readonly HazardKind[] = [
  'Heavy Traffic',
  'Construction Dust',
  'Open Waste Burning',
  'Industrial Smoke',
];

/** Health profiles offered in the navbar. */
export const PROFILES: readonly Profile[] = [
  'General Adult',
  'Asthma / Respiratory Condition',
  'Outdoor Runner / Cyclist',
  'Elderly / Children',
];

/** Travel modes offered in the route planner. */
export const MODES: readonly Mode[] = ['Walking', 'Cycling', 'Commute'];

/** UI interaction throttles. */
export const UI = {
  /** Manual refresh is ignored if pressed more often than this. */
  REFRESH_COOLDOWN_MS: 5 * MS.SECOND,
  /** Debounce before requesting new route candidates. */
  ROUTE_DEBOUNCE_MS: 300,
  /** Map picks further than this from the city centre are ignored (km). */
  MAX_PICK_DISTANCE_KM: 60,
  /** Endpoints closer than this are treated as identical (km). */
  MIN_ROUTE_DISTANCE_KM: 0.01,
  /** Maximum characters accepted by the assistant input. */
  QUESTION_MAX_LENGTH: 300,
  /** Must not exceed the server's context limit (api/assistant.js). */
  CONTEXT_MAX_LENGTH: 6_000,
  /** Maximum characters of an assistant answer that are rendered. */
  ANSWER_MAX_LENGTH: 1_500,
  /** Client-side timeout for the optional Gemini call. */
  ASSISTANT_TIMEOUT_MS: 10_000,
} as const;

/** Network client behaviour. */
export const NETWORK = {
  REQUEST_TIMEOUT_MS: 4_000,
  CACHE_TTL_MS: 5 * MS.MINUTE,
  CACHE_MAX_ENTRIES: 100,
  /** Upper bound for exponential back-off after repeated failures. */
  MAX_BACKOFF_MS: 5 * MS.MINUTE,
  FORECAST_HOURS: 24,
} as const;

/** Browser storage keys. */
export const STORAGE_KEYS = {
  HAZARDS: 'aero-hazards',
  THEME: 'aero-theme',
  LIFESTYLE: 'aero-lifestyle',
} as const;

/** AQI bands used for the colour legend (lower bound of each band). */
export const AQI_LEGEND_BANDS = [0, 51, 101, 151, 201, 301] as const;

/** Human-readable pollutant labels. */
export const POLLUTANT_LABELS = {
  pm25: 'PM2.5',
  pm10: 'PM10',
  no2: 'NO₂',
  o3: 'O₃',
  co: 'CO',
} as const;
