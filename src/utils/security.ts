/**
 * Input validation, sanitisation and safe browser-storage helpers.
 *
 * Every value that crosses a trust boundary (user input, localStorage,
 * network responses) passes through one of these functions.
 */
import { HAZARD, HAZARD_KINDS, STORAGE_KEYS } from '../config/constants';
import type { Coord, Hazard } from '../types/airQuality';

const HTML_TAG = /<[^>]*>/g;
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS = /[<>\u0000-\u001f\u007f-\u009f]/g;

/**
 * Strip markup and control characters, trim, and truncate to `max` characters.
 * Non-string input yields an empty string.
 */
export function sanitize(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(HTML_TAG, '').replace(UNSAFE_CHARS, '').trim().slice(0, max);
}

/** Type guard for a finite, in-range `[lat, lng]` pair. */
export function coord(value: unknown): value is Coord {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((x) => typeof x === 'number' && Number.isFinite(x)) &&
    Math.abs(value[0] as number) <= 90 &&
    Math.abs(value[1] as number) <= 180
  );
}

/** Validate a numeric payload and clamp it to `[min, max]`. Throws on non-finite input. */
export function numeric(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Invalid numeric payload');
  return Math.min(max, Math.max(min, value));
}

/** True when a report is well-formed, not from the future and not expired. */
export function isValidHazard(value: unknown, now = Date.now()): value is Hazard {
  if (!value || typeof value !== 'object') return false;
  const h = value as Partial<Hazard>;
  return (
    typeof h.id === 'string' &&
    typeof h.cityId === 'string' &&
    coord(h.coord) &&
    typeof h.kind === 'string' &&
    HAZARD_KINDS.includes(h.kind) &&
    typeof h.note === 'string' &&
    typeof h.created === 'number' &&
    Number.isFinite(h.created) &&
    h.created <= now &&
    now - h.created < HAZARD.TTL_MS
  );
}

/** Load stored hazard reports, discarding anything malformed or expired. */
export function readHazards(): Hazard[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEYS.HAZARDS) || '[]');
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed
      .filter((h): h is Hazard => isValidHazard(h, now))
      .slice(0, HAZARD.MAX_ACTIVE)
      .map((h) => ({ ...h, note: sanitize(h.note, HAZARD.NOTE_MAX_LENGTH) }));
  } catch {
    return [];
  }
}

/** Persist hazard reports. Returns `false` if storage is unavailable or full. */
export function saveHazards(hazards: readonly Hazard[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEYS.HAZARDS, JSON.stringify(hazards));
    return true;
  } catch {
    return false;
  }
}

/** Read the persisted theme preference (`true` = light). */
export function readLightTheme(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.THEME) === 'light';
  } catch {
    return false;
  }
}

/** Persist the theme preference; failures are ignored. */
export function saveLightTheme(light: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.THEME, light ? 'light' : 'dark');
  } catch {
    /* storage unavailable: preference lasts for this session only */
  }
}
