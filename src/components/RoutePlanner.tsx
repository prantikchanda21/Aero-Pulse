import { Bike, CarFront, Footprints, Navigation, type LucideIcon } from 'lucide-react';
import { MODES } from '../config/constants';
import type { City, Coord, Mode, PickTarget, Route } from '../types/airQuality';
import { signedMinutes } from '../utils/format';
import { doseSavings } from '../utils/routing';

type Endpoint = 'origin' | 'destination';

const ENDPOINTS: readonly Endpoint[] = ['origin', 'destination'];
const ENDPOINT_LABEL: Record<Endpoint, string> = { origin: 'Starting point', destination: 'Destination' };
const MODE_ICON: Record<Mode, LucideIcon> = { Walking: Footprints, Cycling: Bike, Commute: CarFront };

interface RoutePlannerProps {
  city: City;
  origin: Coord;
  destination: Coord;
  onOriginChange: (c: Coord) => void;
  onDestinationChange: (c: Coord) => void;
  mode: Mode;
  onModeChange: (m: Mode) => void;
  fast?: Route;
  clean?: Route;
  pick: PickTarget;
  onPick: (target: Endpoint) => void;
}

/** Index of the zone matching a coordinate, or -1 for a custom map point. */
function zoneIndex(city: City, c: Coord): number {
  return city.zones.findIndex((z) => z.coord[0] === c[0] && z.coord[1] === c[1]);
}

function RouteCard({ tone, title, route }: { tone: 'red' | 'green'; title: string; route: Route }) {
  return (
    <div className={`route-card ${tone}`}>
      <b>{title}</b>
      <strong>{route.minutes.toFixed(0)} min</strong>
      <small>
        {route.km.toFixed(1)} km · {route.dose.toFixed(1)} µg dose · {route.hazards} hazards
      </small>
    </div>
  );
}

/** Origin/destination selection, travel mode and fastest-vs-cleanest comparison. */
export default function RoutePlanner({
  city,
  origin,
  destination,
  onOriginChange,
  onDestinationChange,
  mode,
  onModeChange,
  fast,
  clean,
  pick,
  onPick,
}: RoutePlannerProps) {
  const value: Record<Endpoint, Coord> = { origin, destination };
  const setter: Record<Endpoint, (c: Coord) => void> = {
    origin: onOriginChange,
    destination: onDestinationChange,
  };

  return (
    <section className="panel" aria-labelledby="route-planner-title">
      <div className="eyebrow">
        <Navigation size={15} aria-hidden="true" /> ROUTE INTELLIGENCE
      </div>
      <h2 id="route-planner-title">Plan your commute</h2>

      {ENDPOINTS.map((key) => (
        <div key={key} className="field">
          <label htmlFor={key}>{ENDPOINT_LABEL[key]}</label>
          <div className="inline">
            <select
              id={key}
              value={zoneIndex(city, value[key])}
              onChange={(e) => {
                const zone = city.zones[Number(e.target.value)];
                if (zone) setter[key](zone.coord);
              }}
            >
              <option value={-1} disabled>
                Custom map point
              </option>
              {city.zones.map((z, i) => (
                <option value={i} key={z.name}>
                  {z.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label={`Pick ${ENDPOINT_LABEL[key].toLowerCase()} on map`}
              aria-pressed={pick === key}
              className={pick === key ? 'active' : ''}
              onClick={() => onPick(key)}
            >
              <Navigation size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      ))}

      <div className="segments" role="group" aria-label="Travel mode">
        {MODES.map((m) => {
          const Icon = MODE_ICON[m];
          return (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              className={mode === m ? 'active' : ''}
              onClick={() => onModeChange(m)}
            >
              <Icon size={17} aria-hidden="true" />
              {m}
            </button>
          );
        })}
      </div>

      <p className="muted">
        {pick ? `Click map to set ${pick}.` : 'Select a landmark or pick directly on the map.'}
      </p>

      <div aria-live="polite">
        {fast && clean ? (
          <>
            <RouteCard tone="red" title="Fastest candidate" route={fast} />
            <RouteCard tone="green" title="Cleanest candidate" route={clean} />
            <div className="trade">
              <strong>{doseSavings(fast, clean).toFixed(0)}% estimated dose reduction</strong>
              <p>{signedMinutes(clean.minutes - fast.minutes)} min travel time</p>
            </div>
            <small>
              {fast.source === 'simulation'
                ? 'Illustrative paths, not navigable directions.'
                : 'OSRM road candidates; walking/cycling times are estimates, not mode-specific directions.'}{' '}
              Cleanest is selected from available candidates, prioritizing fewer nearby hazards, then lower
              dose; alternatives may be identical.
            </small>
          </>
        ) : (
          <p>Choose distinct valid endpoints.</p>
        )}
      </div>
    </section>
  );
}
