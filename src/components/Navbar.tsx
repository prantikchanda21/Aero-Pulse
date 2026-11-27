import { Moon, RefreshCw, Sun, Wind } from 'lucide-react';
import { PROFILES } from '../config/constants';
import { cities } from '../data/cityPresets';
import type { Profile } from '../types/airQuality';

interface NavbarProps {
  cityId: string;
  onCityChange: (id: string) => void;
  profile: Profile;
  onProfileChange: (p: Profile) => void;
  /** Air data came from the live API. */
  live: boolean;
  /** Routes came from the live routing API. */
  routing: boolean;
  onRefresh: () => void;
  busy: boolean;
  light: boolean;
  onToggleTheme: () => void;
}

function telemetryLabel(live: boolean, routing: boolean): string {
  if (!live) return 'Offline Simulation Grid';
  return routing ? 'Live Open-Meteo + OSRM' : 'Live Open-Meteo · estimated routes';
}

/** Top bar: brand, data-source status, city/profile selectors and theme toggle. */
export default function Navbar({
  cityId,
  onCityChange,
  profile,
  onProfileChange,
  live,
  routing,
  onRefresh,
  busy,
  light,
  onToggleTheme,
}: NavbarProps) {
  return (
    <header>
      <div className="brand">
        <div className="brand-icon" aria-hidden="true">
          <Wind />
        </div>
        <div>
          <b>
            Aero<span>Pulse</span>
          </b>
          <small>URBAN AIR INTELLIGENCE</small>
        </div>
      </div>

      <div className="global">
        <span className={`telemetry ${live ? 'good' : 'amber'}`} role="status">
          <i aria-hidden="true" />
          {telemetryLabel(live, routing)}
        </span>
        <button
          type="button"
          aria-label="Refresh data"
          title="Refresh data"
          disabled={busy}
          aria-busy={busy}
          onClick={onRefresh}
        >
          <RefreshCw size={16} aria-hidden="true" />
        </button>
        <select aria-label="City" value={cityId} onChange={(e) => onCityChange(e.target.value)}>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Health profile"
          value={profile}
          onChange={(e) => onProfileChange(e.target.value as Profile)}
        >
          {PROFILES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <button
          type="button"
          aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'}
          aria-pressed={light}
          title="Toggle theme"
          onClick={onToggleTheme}
        >
          {light ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}
