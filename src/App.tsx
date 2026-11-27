import { useCallback, useMemo, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import AirAssistant from './components/AirAssistant';
import AqiLegend from './components/AqiLegend';
import ErrorBoundary from './components/ErrorBoundary';
import ForecastPanel from './components/ForecastPanel';
import HazardModal from './components/HazardModal';
import HealthProfilePanel from './components/HealthProfilePanel';
import Hero from './components/Hero';
import MapCanvas from './components/MapCanvas';
import MobileTabs from './components/MobileTabs';
import Navbar from './components/Navbar';
import NeighborhoodTable from './components/NeighborhoodTable';
import RoutePlanner from './components/RoutePlanner';
import SiteFooter from './components/SiteFooter';
import SmogActionPlan from './components/SmogActionPlan';
import StatsGrid from './components/StatsGrid';
import ZoneInspector from './components/ZoneInspector';
import { UI } from './config/constants';
import { cities, findCity } from './data/cityPresets';
import { useAirQuality } from './hooks/useAirQuality';
import { useHazardReports } from './hooks/useHazardReports';
import { useLifestyle } from './hooks/useLifestyle';
import { useRouteCandidates } from './hooks/useRouteCandidates';
import { useTheme } from './hooks/useTheme';
import { clearCache } from './services/apiClient';
import type {
  City,
  Coord,
  DashboardTab,
  HazardKind,
  Mode,
  PickTarget,
  Profile,
  Zone,
} from './types/airQuality';
import { buildActionPlan } from './utils/actionPlan';
import { advice, aqi, assess, distance, field } from './utils/aqiEngine';
import { buildAnswers, buildContext } from './utils/insights';
import { chooseRoutes } from './utils/routing';
import { coord } from './utils/security';

const DEFAULT_CITY = cities[0];

/** Default selection for a city: first zone selected, route from zone 2 to zone 3. */
function defaultsFor(city: City) {
  return { selected: city.zones[0], origin: city.zones[1].coord, destination: city.zones[2].coord };
}

/** Root dashboard: owns selection state and wires data hooks to presentational components. */
export default function App() {
  const [city, setCity] = useState<City>(DEFAULT_CITY);
  const [profile, setProfile] = useState<Profile>('General Adult');
  const [selected, setSelected] = useState<Zone>(() => defaultsFor(DEFAULT_CITY).selected);
  const [origin, setOrigin] = useState<Coord>(() => defaultsFor(DEFAULT_CITY).origin);
  const [destination, setDestination] = useState<Coord>(() => defaultsFor(DEFAULT_CITY).destination);
  const [mode, setMode] = useState<Mode>('Commute');
  const [pick, setPick] = useState<PickTarget>('');
  const [hazardPoint, setHazardPoint] = useState<Coord | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [refreshLocked, setRefreshLocked] = useState(false);
  const [tab, setTab] = useState<DashboardTab>('Map');
  const [notice, setNotice] = useState('');
  const lastRefresh = useRef(0);

  const { light, toggle: toggleTheme } = useTheme();
  const air = useAirQuality(city, refreshToken);
  const paths = useRouteCandidates(city, origin, destination, refreshToken);
  const { active: hazards, report } = useHazardReports(city.id);
  const [lifestyle, updateLifestyle] = useLifestyle();

  const routes = useMemo(
    () => chooseRoutes(paths.map((p) => assess(p, city, air.pollutants, hazards, mode, profile))),
    [paths, city, air.pollutants, hazards, mode, profile],
  );

  const pollutants = useMemo(
    () => field(city, air.pollutants, selected.coord, hazards),
    [city, air.pollutants, selected.coord, hazards],
  );
  const index = aqi(pollutants);
  const recommendation = advice(pollutants, profile);

  const plan = useMemo(
    () =>
      buildActionPlan({
        city,
        hours: air.hours,
        index,
        profile,
        lifestyle,
        fast: routes.fast,
        clean: routes.clean,
      }),
    [city, air.hours, index, profile, lifestyle, routes.fast, routes.clean],
  );

  const answers = useMemo(
    () =>
      buildAnswers({
        city,
        zone: selected,
        pollutants,
        recommendation,
        hours: air.hours,
        fast: routes.fast,
        clean: routes.clean,
        plan,
      }),
    [city, selected, pollutants, recommendation, air.hours, routes.fast, routes.clean, plan],
  );
  const context = useMemo(
    () => buildContext(city, profile, air.source, answers, lifestyle),
    [city, profile, air.source, answers, lifestyle],
  );

  const changeCity = useCallback((id: string) => {
    const next = findCity(id);
    if (!next) return;
    const d = defaultsFor(next);
    setCity(next);
    setSelected(d.selected);
    setOrigin(d.origin);
    setDestination(d.destination);
    setPick('');
    setHazardPoint(null);
  }, []);

  /** Apply a map click (or table selection) according to the current pick mode. */
  const handlePick = useCallback(
    (c: Coord) => {
      if (!coord(c) || distance(c, city.center) > UI.MAX_PICK_DISTANCE_KM) return;
      if (pick === 'origin') setOrigin(c);
      else if (pick === 'destination') setDestination(c);
      else if (pick === 'hazard') setHazardPoint(c);
      else setSelected({ name: 'Custom map location', coord: c, factor: 1 });
      setPick('');
    },
    [city.center, pick],
  );

  const handleZoneSelect = useCallback(
    (zone: Zone) => (pick ? handlePick(zone.coord) : setSelected(zone)),
    [pick, handlePick],
  );

  const startPick = useCallback((target: Exclude<PickTarget, ''>) => {
    setPick(target);
    setTab('Map');
  }, []);

  const refresh = useCallback(() => {
    const now = Date.now();
    if (now - lastRefresh.current < UI.REFRESH_COOLDOWN_MS) return;
    lastRefresh.current = now;
    setRefreshLocked(true);
    window.setTimeout(() => setRefreshLocked(false), UI.REFRESH_COOLDOWN_MS);
    clearCache();
    setRefreshToken((v) => v + 1);
  }, []);

  const saveHazard = useCallback(
    (kind: HazardKind, note: string): string => {
      if (!hazardPoint) return 'Invalid point.';
      const result = report(hazardPoint, kind, note);
      if (result.notice) setNotice(result.notice);
      return result.error;
    },
    [hazardPoint, report],
  );

  return (
    <div className={light ? 'app light' : 'app'}>
      <a className="skip-link" href="#main">
        Skip to dashboard
      </a>
      <Navbar
        cityId={city.id}
        onCityChange={changeCity}
        profile={profile}
        onProfileChange={setProfile}
        live={air.source === 'live'}
        routing={routes.fast?.source === 'live'}
        onRefresh={refresh}
        busy={refreshLocked}
        light={light}
        onToggleTheme={toggleTheme}
      />

      <main id="main" tabIndex={-1}>
        <Hero cityName={city.name} onReport={() => startPick('hazard')} />
        <StatsGrid
          zoneName={selected.name}
          index={index}
          pollutants={pollutants}
          weather={air.weather}
          weatherLive={air.weatherLive}
          activeReports={hazards.length}
        />
        <MobileTabs tab={tab} onChange={setTab} />

        <div className="dashboard">
          <aside className={`left ${tab === 'Routes' ? 'shown' : ''}`} aria-label="Route planning">
            <RoutePlanner
              city={city}
              origin={origin}
              destination={destination}
              onOriginChange={setOrigin}
              onDestinationChange={setDestination}
              mode={mode}
              onModeChange={setMode}
              fast={routes.fast}
              clean={routes.clean}
              pick={pick}
              onPick={startPick}
            />
            <HealthProfilePanel profile={profile} recommendation={recommendation} />
          </aside>

          <section className={`center ${tab === 'Map' ? 'shown' : ''}`} aria-label="Map and zone details">
            <div className="panel map-panel">
              <div className="map-head">
                <div>
                  <div className="eyebrow">
                    <MapPin size={15} aria-hidden="true" /> SPATIAL INTELLIGENCE
                  </div>
                  <h2>{city.name} air map</h2>
                </div>
                <span className="tag">{city.zones.length} modeled zones</span>
              </div>

              {pick && (
                <div className="pick-banner" role="status">
                  Click map to {pick === 'hazard' ? 'locate hazard' : `set ${pick}`}.
                  <button type="button" onClick={() => setPick('')}>
                    Cancel
                  </button>
                </div>
              )}

              <ErrorBoundary name="Map">
                <MapCanvas
                  city={city}
                  pollutants={air.pollutants}
                  hazards={hazards}
                  fast={routes.fast}
                  clean={routes.clean}
                  selected={selected}
                  onSelect={setSelected}
                  onPick={handlePick}
                  light={light}
                />
              </ErrorBoundary>
              <NeighborhoodTable
                city={city}
                pollutants={air.pollutants}
                hazards={hazards}
                onSelect={handleZoneSelect}
              />
              <AqiLegend />
            </div>

            <ZoneInspector
              zoneName={selected.name}
              index={index}
              pollutants={pollutants}
              weather={air.weather}
              recommendation={recommendation}
            />
          </section>

          <aside className={`right ${tab === 'Forecast' ? 'shown' : ''}`} aria-label="Forecast and assistant">
            <ErrorBoundary name="Forecast">
              <ForecastPanel air={air} city={city} />
            </ErrorBoundary>
            <ErrorBoundary name="Assistant">
              <AirAssistant context={context} answers={answers} />
            </ErrorBoundary>
          </aside>
        </div>

        <SmogActionPlan
          cityName={city.name}
          lifestyle={lifestyle}
          onLifestyleChange={updateLifestyle}
          plan={plan}
        />

        <p className="notice" role="status" aria-live="polite">
          {notice}
        </p>
        <SiteFooter />
      </main>

      {hazardPoint && (
        <HazardModal point={hazardPoint} onClose={() => setHazardPoint(null)} onSave={saveHazard} />
      )}
    </div>
  );
}
