import { memo } from 'react';
import type { Pollutants, Weather } from '../types/airQuality';
import { category, color } from '../utils/aqiEngine';

interface StatsGridProps {
  zoneName: string;
  index: number;
  pollutants: Pollutants;
  weather: Weather;
  weatherLive: boolean;
  activeReports: number;
}

/** Four headline metrics shown above the dashboard. */
function StatsGrid({ zoneName, index, pollutants, weather, weatherLive, activeReports }: StatsGridProps) {
  return (
    <section className="stats" aria-label="Key metrics">
      <div className="stat">
        <small>SELECTED ZONE · PM AQI ESTIMATE</small>
        <strong style={{ color: color(index) }}>
          {index} <em>{category(index)}</em>
        </strong>
        <span>{zoneName}</span>
      </div>
      <div className="stat">
        <small>PM2.5 CONCENTRATION</small>
        <strong>
          {pollutants.pm25.toFixed(1)} <em>µg/m³</em>
        </strong>
        <span>Modelled neighborhood estimate</span>
      </div>
      <div className="stat">
        <small>LOCAL WEATHER {weatherLive ? '· LIVE' : '· SIMULATED'}</small>
        <strong>
          {weather.temp.toFixed(0)}° <em>Celsius</em>
        </strong>
        <span>
          {weather.wind.toFixed(0)} km/h wind · {weather.humidity.toFixed(0)}% humidity
        </span>
      </div>
      <div className="stat">
        <small>ACTIVE LOCAL REPORTS</small>
        <strong>{activeReports}</strong>
        <span>Unverified · device only</span>
      </div>
    </section>
  );
}

export default memo(StatsGrid);
