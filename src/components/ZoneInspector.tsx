import { memo } from 'react';
import { Droplets, Thermometer, Wind } from 'lucide-react';
import { POLLUTANT_LABELS } from '../config/constants';
import type { Pollutants, Weather } from '../types/airQuality';
import { category, color } from '../utils/aqiEngine';

interface ZoneInspectorProps {
  zoneName: string;
  index: number;
  pollutants: Pollutants;
  weather: Weather;
  recommendation: string;
}

/** Detailed pollutant breakdown for the selected location. */
function ZoneInspector({ zoneName, index, pollutants, weather, recommendation }: ZoneInspectorProps) {
  const entries = Object.entries(pollutants) as [keyof Pollutants, number][];
  return (
    <section className="panel" aria-labelledby="zone-inspector-title">
      <div className="map-head">
        <div>
          <div className="eyebrow">ZONE INSPECTOR</div>
          <h2 id="zone-inspector-title">{zoneName}</h2>
        </div>
        <div className="aqi-big" style={{ color: color(index) }}>
          {index}
          <small>PM AQI proxy · {category(index)}</small>
        </div>
      </div>

      <dl className="pollutants">
        {entries.map(([key, value]) => (
          <div key={key}>
            <dt>
              <small>{POLLUTANT_LABELS[key]}</small>
            </dt>
            <dd>
              <b>{value.toFixed(1)}</b>
              <small>µg/m³</small>
            </dd>
          </div>
        ))}
      </dl>

      <div className="weather">
        <span>
          <Thermometer size={15} aria-hidden="true" />
          <span className="sr-only">Temperature</span>
          {weather.temp.toFixed(0)}°C
        </span>
        <span>
          <Droplets size={15} aria-hidden="true" />
          <span className="sr-only">Humidity</span>
          {weather.humidity.toFixed(0)}%
        </span>
        <span>
          <Wind size={15} aria-hidden="true" />
          <span className="sr-only">Wind</span>
          {weather.wind.toFixed(0)} km/h
        </span>
      </div>
      <p>{recommendation}</p>
    </section>
  );
}

export default memo(ZoneInspector);
