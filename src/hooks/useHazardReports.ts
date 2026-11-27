import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HAZARD } from '../config/constants';
import type { Coord, Hazard, HazardKind } from '../types/airQuality';
import { checkReportLimits, pruneExpired } from '../utils/hazards';
import { coord, readHazards, sanitize, saveHazards } from '../utils/security';

export interface HazardReportResult {
  /** Empty string on success, otherwise a user-facing error. */
  error: string;
  /** Status message to announce on success. */
  notice: string;
}

/**
 * Device-local hazard reports with expiry, rate limiting and persistence.
 *
 * @param cityId Only reports for this city are returned as `active`.
 */
export function useHazardReports(cityId: string) {
  const [hazards, setHazards] = useState<Hazard[]>(readHazards);
  const lastReport = useRef(0);

  // Periodically drop reports older than the TTL.
  useEffect(() => {
    const timer = setInterval(() => setHazards((h) => pruneExpired(h)), HAZARD.PRUNE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  const active = useMemo(() => pruneExpired(hazards).filter((h) => h.cityId === cityId), [hazards, cityId]);

  const report = useCallback(
    (point: Coord, kind: HazardKind, note: string): HazardReportResult => {
      if (!coord(point)) return { error: 'Invalid point.', notice: '' };
      const now = Date.now();
      const current = pruneExpired(hazards, now);
      const error = checkReportLimits(current, lastReport.current, now);
      if (error) return { error, notice: '' };

      const next: Hazard[] = [
        ...current,
        {
          id: crypto.randomUUID(),
          cityId,
          coord: point,
          kind,
          note: sanitize(note, HAZARD.NOTE_MAX_LENGTH),
          created: now,
        },
      ];
      lastReport.current = now;
      setHazards(next);
      return {
        error: '',
        notice: saveHazards(next)
          ? 'Report added to local pollution model.'
          : 'Report added for this session; device storage unavailable.',
      };
    },
    [hazards, cityId],
  );

  return { active, report };
}
