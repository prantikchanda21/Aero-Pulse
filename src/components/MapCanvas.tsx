import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Circle,
  CircleMarker,
  MapContainer,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { HAZARD } from '../config/constants';
import type { City, Coord, Hazard, Pollutants, Route, Zone } from '../types/airQuality';
import { aqi, color, field } from '../utils/aqiEngine';
import { coord } from '../utils/security';

/** Heat-grid resolution (cells per side). */
const GRID_SIZE = 15;
const GRID_CELL_RADIUS_M = 700;
/** Delay distinguishing a single click from a double-click zoom. */
const CLICK_DELAY_MS = 300;
const DEFAULT_ZOOM = 11;
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';

const COLORS = { fast: '#ef4444', clean: '#10b981', hazard: '#f97316' } as const;

interface GridCell {
  point: Coord;
  color: string;
}

/** Interpolated AQI grid covering the bounding box of the city's zones. */
export function buildHeatGrid(city: City, pollutants: Pollutants, hazards: readonly Hazard[]): GridCell[] {
  const lats = city.zones.map((z) => z.coord[0]);
  const lngs = city.zones.map((z) => z.coord[1]);
  const [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)];
  const [minLng, maxLng] = [Math.min(...lngs), Math.max(...lngs)];
  const steps = GRID_SIZE - 1;

  return Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, i) => {
    const point: Coord = [
      minLat + ((maxLat - minLat) * Math.floor(i / GRID_SIZE)) / steps,
      minLng + ((maxLng - minLng) * (i % GRID_SIZE)) / steps,
    ];
    return { point, color: color(aqi(field(city, pollutants, point, hazards))) };
  });
}

/** Handles fly-to on city change, resize observation and debounced click picks. */
function MapEvents({ city, onPick }: { city: City; onPick: (c: Coord) => void }) {
  const map = useMap();
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    map.flyTo(city.center, DEFAULT_ZOOM, { duration: 0.7 });
  }, [city, map]);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);

  useMapEvents({
    click: (e) => {
      clearTimeout(timer.current);
      const c: Coord = [e.latlng.lat, e.latlng.lng];
      if (coord(c)) timer.current = setTimeout(() => onPick(c), CLICK_DELAY_MS);
    },
    dblclick: () => clearTimeout(timer.current),
  });

  return null;
}

interface MapCanvasProps {
  city: City;
  pollutants: Pollutants;
  hazards: readonly Hazard[];
  fast?: Route;
  clean?: Route;
  selected: Zone;
  onSelect: (z: Zone) => void;
  onPick: (c: Coord) => void;
  light: boolean;
}

function routeStyle(route: Route, colour: string, weight: number, opacity: number) {
  return {
    color: colour,
    weight,
    opacity,
    dashArray: route.source === 'simulation' ? '8 8' : undefined,
  };
}

/** Interactive Leaflet map with AQI heat grid, zone markers, routes and hazards. */
function MapCanvas({
  city,
  pollutants,
  hazards,
  fast,
  clean,
  selected,
  onSelect,
  onPick,
  light,
}: MapCanvasProps) {
  const [tilesFailed, setTilesFailed] = useState(false);
  const grid = useMemo(() => buildHeatGrid(city, pollutants, hazards), [city, pollutants, hazards]);
  const zoneReadings = useMemo(
    () => city.zones.map((zone) => ({ zone, index: aqi(field(city, pollutants, zone.coord, hazards)) })),
    [city, pollutants, hazards],
  );
  const onTileError = useCallback(() => setTilesFailed(true), []);
  const onTileLoad = useCallback(() => setTilesFailed(false), []);

  return (
    <div
      className={`map-wrap ${light ? 'map-light' : 'map-dark'}`}
      role="region"
      aria-label={`${city.name} air quality map. Use the neighborhood readings table below for a keyboard-accessible list.`}
    >
      <MapContainer
        center={city.center}
        zoom={DEFAULT_ZOOM}
        minZoom={4}
        maxZoom={18}
        doubleClickZoom
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution={TILE_ATTRIBUTION}
          url={TILE_URL}
          maxNativeZoom={19}
          eventHandlers={{ tileerror: onTileError, tileload: onTileLoad }}
        />
        <MapEvents city={city} onPick={onPick} />

        {grid.map((cell, i) => (
          <Circle
            key={i}
            center={cell.point}
            radius={GRID_CELL_RADIUS_M}
            interactive={false}
            pathOptions={{ stroke: false, fillColor: cell.color, fillOpacity: 0.1 }}
          />
        ))}

        {fast && <Polyline positions={fast.points} pathOptions={routeStyle(fast, COLORS.fast, 5, 0.85)} />}
        {clean && (
          <Polyline positions={clean.points} pathOptions={routeStyle(clean, COLORS.clean, 4, 0.95)} />
        )}

        {zoneReadings.map(({ zone, index }) => {
          const isSelected = selected.name === zone.name;
          const fill = color(index);
          return (
            <CircleMarker
              key={zone.name}
              center={zone.coord}
              radius={isSelected ? 10 : 7}
              pathOptions={{ color: fill, fillColor: fill, fillOpacity: 0.95, weight: 2 }}
              eventHandlers={{ click: () => onSelect(zone) }}
            >
              <Tooltip
                key={`${zone.name}-${isSelected}`}
                permanent={isSelected}
                direction="top"
                className="aqi-label"
              >
                {index} · {zone.name}
              </Tooltip>
            </CircleMarker>
          );
        })}

        {hazards.map((h) => (
          <Circle
            key={h.id}
            center={h.coord}
            radius={HAZARD.INFLUENCE_RADIUS_KM * 1000}
            pathOptions={{ color: COLORS.hazard, fillOpacity: 0.15, dashArray: '5 5' }}
          >
            <Tooltip>
              {h.kind}: {h.note || 'No note'}
            </Tooltip>
          </Circle>
        ))}
      </MapContainer>

      {tilesFailed && (
        <div className="map-warning" role="status">
          Base map may be unavailable · estimated layers remain visible
        </div>
      )}
      <div className="map-legend" aria-hidden="true">
        <span>
          <i style={{ background: COLORS.clean }} /> Cleanest candidate
        </span>
        <span>
          <i style={{ background: COLORS.fast }} /> Fastest candidate
        </span>
        <span>Dashed = simulated</span>
      </div>
    </div>
  );
}

export default memo(MapCanvas);
