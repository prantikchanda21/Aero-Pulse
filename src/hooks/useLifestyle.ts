import { useCallback, useState } from 'react';
import { STORAGE_KEYS } from '../config/constants';
import { type Lifestyle, parseLifestyle } from '../utils/actionPlan';

/** Load the saved lifestyle, validating every field. */
function readLifestyle(): Lifestyle {
  try {
    return parseLifestyle(JSON.parse(localStorage.getItem(STORAGE_KEYS.LIFESTYLE) || 'null'));
  } catch {
    return parseLifestyle(null);
  }
}

/** Household lifestyle answers, persisted only on this device. */
export function useLifestyle(): [Lifestyle, (patch: Partial<Lifestyle>) => void] {
  const [lifestyle, setLifestyle] = useState<Lifestyle>(readLifestyle);

  const update = useCallback((patch: Partial<Lifestyle>) => {
    setLifestyle((current) => {
      const next = parseLifestyle({ ...current, ...patch });
      try {
        localStorage.setItem(STORAGE_KEYS.LIFESTYLE, JSON.stringify(next));
      } catch {
        /* storage unavailable: keep for this session only */
      }
      return next;
    });
  }, []);

  return [lifestyle, update];
}
