import { useEffect, useState } from 'react';
import { UI } from '../config/constants';
import { getPaths } from '../services/apiClient';
import type { City, Coord, Path } from '../types/airQuality';
import { distance, simulatedPaths } from '../utils/aqiEngine';

/**
 * Candidate paths between two points. Debounced so rapid endpoint changes do
 * not flood the routing API; illustrative paths are shown while loading.
 */
export function useRouteCandidates(
  city: City,
  origin: Coord,
  destination: Coord,
  refreshToken: number,
): Path[] {
  const [paths, setPaths] = useState<Path[]>(() => simulatedPaths(city, origin, destination));

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (distance(origin, destination) < UI.MIN_ROUTE_DISTANCE_KM) {
        setPaths([]);
        return;
      }
      setPaths(simulatedPaths(city, origin, destination));
      void getPaths(city, origin, destination).then((result) => {
        if (active) setPaths(result);
      });
    }, UI.ROUTE_DEBOUNCE_MS);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [city, origin, destination, refreshToken]);

  return paths;
}
