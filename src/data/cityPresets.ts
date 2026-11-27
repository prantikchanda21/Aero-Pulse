/**
 * Supported cities with nine illustrative neighbourhood zones each.
 *
 * Zone factors are assumed relative multipliers (1 = city average), chosen to
 * reflect typical traffic/green-space contrasts. They are not measurements.
 */
import type { City, Coord } from '../types/airQuality';

/** `[name, latitude, longitude, factor]` */
type ZoneRow = [string, number, number, number];

function city(
  id: string,
  name: string,
  center: Coord,
  timezone: string,
  base: number,
  rows: ZoneRow[],
): City {
  return {
    id,
    name,
    center,
    timezone,
    base,
    zones: rows.map(([zoneName, lat, lng, factor]) => ({ name: zoneName, coord: [lat, lng], factor })),
  };
}

export const cities: readonly City[] = [
  city('blr', 'Bengaluru', [12.9716, 77.5946], 'Asia/Kolkata', 38, [
    ['Cubbon Park', 12.976, 77.592, 0.56],
    ['Indiranagar', 12.978, 77.64, 1],
    ['Koramangala', 12.935, 77.624, 1.12],
    ['Silk Board Junction', 12.917, 77.623, 1.65],
    ['Whitefield', 12.969, 77.75, 1.25],
    ['Hebbal', 13.035, 77.597, 1.35],
    ['MG Road', 12.975, 77.607, 1.25],
    ['Electronic City', 12.845, 77.66, 1.2],
    ['Jayanagar', 12.93, 77.583, 0.8],
  ]),
  city('del', 'Delhi', [28.6139, 77.209], 'Asia/Kolkata', 95, [
    ['Lodhi Garden', 28.593, 77.219, 0.58],
    ['Connaught Place', 28.632, 77.219, 1.1],
    ['Anand Vihar', 28.646, 77.316, 1.65],
    ['Dwarka', 28.592, 77.047, 0.9],
    ['Rohini', 28.72, 77.11, 1.2],
    ['ITO', 28.628, 77.242, 1.4],
    ['Saket', 28.524, 77.21, 0.85],
    ['Nehru Place', 28.55, 77.25, 1.2],
    ['Civil Lines', 28.68, 77.225, 0.9],
  ]),
  city('bom', 'Mumbai', [19.076, 72.8777], 'Asia/Kolkata', 48, [
    ['Bandra', 19.06, 72.83, 0.9],
    ['Colaba', 18.91, 72.81, 0.7],
    ['Worli', 19.01, 72.82, 0.9],
    ['Andheri', 19.12, 72.85, 1.4],
    ['Powai', 19.12, 72.91, 0.85],
    ['Dadar', 19.02, 72.84, 1.3],
    ['Chembur', 19.05, 72.9, 1.6],
    ['Aarey', 19.16, 72.87, 0.55],
    ['BKC', 19.067, 72.87, 1.2],
  ]),
  city('lon', 'London', [51.5074, -0.1278], 'Europe/London', 13, [
    ['Hyde Park', 51.507, -0.166, 0.55],
    ['Westminster', 51.499, -0.125, 1.3],
    ['Camden', 51.54, -0.143, 1.1],
    ['Greenwich', 51.48, -0.003, 0.75],
    ['Soho', 51.514, -0.13, 1.25],
    ['Stratford', 51.54, -0.002, 1.1],
    ['Brixton', 51.46, -0.115, 1.2],
    ['Regent’s Park', 51.53, -0.155, 0.6],
    ['City of London', 51.515, -0.09, 1.3],
  ]),
  city('nyc', 'New York', [40.735, -73.98], 'America/New_York', 17, [
    ['Central Park', 40.782, -73.966, 0.55],
    ['Times Square', 40.758, -73.985, 1.4],
    ['Harlem', 40.81, -73.95, 1.1],
    ['Brooklyn Heights', 40.696, -73.993, 0.85],
    ['Long Island City', 40.744, -73.948, 1.2],
    ['Chelsea', 40.746, -74.001, 1.1],
    ['Lower East Side', 40.715, -73.985, 1.2],
    ['Prospect Park', 40.66, -73.97, 0.6],
    ['Astoria', 40.77, -73.92, 1],
  ]),
];

/** Look up a city by id. */
export function findCity(id: string): City | undefined {
  return cities.find((c) => c.id === id);
}
