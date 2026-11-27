import { useEffect, useMemo, useState } from 'react';
import { getAir } from '../services/apiClient';
import type { AirData, City } from '../types/airQuality';
import { simulate } from '../utils/aqiEngine';

interface Loaded {
  cityId: string;
  data: AirData;
}

/**
 * Air-quality data for a city. The offline simulation is shown immediately
 * (including right after a city switch), then replaced by live data when it
 * arrives. Responses for a previous city or an unmounted component are ignored.
 *
 * @param city         City to load.
 * @param refreshToken Increment to force a reload.
 */
export function useAirQuality(city: City, refreshToken: number): AirData {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const placeholder = useMemo(() => simulate(city), [city]);

  useEffect(() => {
    let active = true;
    void getAir(city).then((data) => {
      if (active) setLoaded({ cityId: city.id, data });
    });
    return () => {
      active = false;
    };
  }, [city, refreshToken]);

  return loaded && loaded.cityId === city.id ? loaded.data : placeholder;
}
