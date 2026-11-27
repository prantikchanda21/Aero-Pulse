import { useCallback, useEffect, useState } from 'react';
import { STORAGE_KEYS } from '../config/constants';
import { readLightTheme, saveLightTheme } from '../utils/security';

/** Initial theme: saved preference, otherwise the OS `prefers-color-scheme`. */
function initialLight(): boolean {
  try {
    if (localStorage.getItem(STORAGE_KEYS.THEME) !== null) return readLightTheme();
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ?? false;
  } catch {
    return false;
  }
}

/** Light/dark theme state, persisted on this device. */
export function useTheme(): { light: boolean; toggle: () => void } {
  const [light, setLight] = useState(initialLight);

  useEffect(() => {
    saveLightTheme(light);
    document.documentElement.style.colorScheme = light ? 'light' : 'dark';
  }, [light]);

  const toggle = useCallback(() => setLight((v) => !v), []);
  return { light, toggle };
}
