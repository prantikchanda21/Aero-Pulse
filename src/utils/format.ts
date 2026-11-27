/**
 * Display formatting helpers.
 */
import type { City } from '../types/airQuality';

const formatterCache = new Map<string, Intl.DateTimeFormat>();

/** Cached 24-hour `HH:MM` formatter per time zone (Intl construction is costly). */
function timeFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

/** Format an ISO timestamp as local `HH:MM` in the city's time zone. */
export function formatLocalTime(iso: string, city: Pick<City, 'timezone'>): string {
  return timeFormatter(city.timezone).format(new Date(iso));
}

/** Format a number with fixed decimals, returning an em dash for non-finite values. */
export function fixed(value: number, digits = 1): string {
  return Number.isFinite(value) ? value.toFixed(digits) : '—';
}

/** Signed minutes difference, e.g. `+3.2` or `-1.0`. */
export function signedMinutes(delta: number): string {
  return `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}`;
}
