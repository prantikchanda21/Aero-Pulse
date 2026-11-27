/**
 * Pure rules for local hazard reports (expiry, cooldown, capacity).
 */
import { HAZARD } from '../config/constants';
import type { Hazard } from '../types/airQuality';

/** Remove reports older than the TTL. */
export function pruneExpired(hazards: readonly Hazard[], now = Date.now()): Hazard[] {
  return hazards.filter((h) => now - h.created < HAZARD.TTL_MS);
}

/**
 * Validate a new report against cooldown and capacity limits.
 * Returns an empty string when the report is allowed, otherwise an error message.
 */
export function checkReportLimits(current: readonly Hazard[], lastReportAt: number, now: number): string {
  const latest = Math.max(lastReportAt, 0, ...current.map((h) => h.created));
  if (now - latest < HAZARD.COOLDOWN_MS) return 'Wait 10 seconds between reports.';
  if (current.length >= HAZARD.MAX_ACTIVE) return `Maximum ${HAZARD.MAX_ACTIVE} active reports reached.`;
  return '';
}
