import type { DashboardTab } from '../types/airQuality';

const TABS: readonly DashboardTab[] = ['Routes', 'Map', 'Forecast'];

interface MobileTabsProps {
  tab: DashboardTab;
  onChange: (tab: DashboardTab) => void;
}

/** Section switcher shown only on narrow screens (see style.css). */
export default function MobileTabs({ tab, onChange }: MobileTabsProps) {
  return (
    <nav className="mobile-tabs" aria-label="Dashboard sections">
      {TABS.map((t) => (
        <button
          key={t}
          type="button"
          aria-pressed={tab === t}
          className={tab === t ? 'active' : ''}
          onClick={() => onChange(t)}
        >
          {t}
        </button>
      ))}
    </nav>
  );
}
