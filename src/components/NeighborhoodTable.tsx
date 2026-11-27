import { memo } from 'react';
import type { City, Hazard, Pollutants, Zone } from '../types/airQuality';
import { aqi, category, field } from '../utils/aqiEngine';

interface NeighborhoodTableProps {
  city: City;
  pollutants: Pollutants;
  hazards: readonly Hazard[];
  onSelect: (zone: Zone) => void;
}

/**
 * Keyboard- and screen-reader-accessible alternative to the map markers.
 */
function NeighborhoodTable({ city, pollutants, hazards, onSelect }: NeighborhoodTableProps) {
  return (
    <details className="panel">
      <summary>Accessible neighborhood readings</summary>
      <table>
        <caption>Estimated PM AQI by neighborhood</caption>
        <thead>
          <tr>
            <th scope="col">Zone</th>
            <th scope="col">AQI</th>
            <th scope="col">PM2.5 µg/m³</th>
          </tr>
        </thead>
        <tbody>
          {city.zones.map((zone) => {
            const values = field(city, pollutants, zone.coord, hazards);
            const index = aqi(values);
            return (
              <tr key={zone.name}>
                <th scope="row">
                  <button type="button" onClick={() => onSelect(zone)}>
                    {zone.name}
                  </button>
                </th>
                <td>
                  {index} <span className="sr-only">({category(index)})</span>
                </td>
                <td>{values.pm25.toFixed(1)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </details>
  );
}

export default memo(NeighborhoodTable);
