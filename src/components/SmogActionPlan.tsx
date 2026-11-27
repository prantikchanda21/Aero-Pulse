import { memo, useId, useState } from 'react';
import { HeartPulse, House, Leaf, ListChecks, Snowflake } from 'lucide-react';
import {
  type ActionCategory,
  type ActionPlan,
  COMMUTE_MODES,
  COOKING_FUELS,
  HEATING_TYPES,
  HOUSEHOLDS,
  type Lifestyle,
  MAX_COMMUTE_KM,
} from '../utils/actionPlan';

interface SmogActionPlanProps {
  cityName: string;
  lifestyle: Lifestyle;
  onLifestyleChange: (patch: Partial<Lifestyle>) => void;
  plan: ActionPlan;
}

type Filter = 'all' | ActionCategory;

const FILTERS: readonly { id: Filter; label: string }[] = [
  { id: 'all', label: 'All actions' },
  { id: 'routine', label: 'Daily routine' },
  { id: 'indoor', label: 'Indoor air' },
  { id: 'sustainable', label: 'Greener choices' },
];

const CATEGORY_META: Record<ActionCategory, { label: string; Icon: typeof House }> = {
  routine: { label: 'Low-emission routine', Icon: ListChecks },
  indoor: { label: 'Indoor air hack', Icon: House },
  sustainable: { label: 'Sustainable alternative', Icon: Leaf },
};

const PRIORITY_LABEL = { 1: 'Do first', 2: 'Recommended', 3: 'Good habit' } as const;

/** Labelled `<select>` bound to one lifestyle field. */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </div>
  );
}

/**
 * Personalised winter-smog plan: household lifestyle form plus prioritised
 * routines, indoor hacks and sustainable alternatives, each explaining its impact.
 */
function SmogActionPlan({ cityName, lifestyle, onLifestyleChange, plan }: SmogActionPlanProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const kmId = useId();
  const visible = plan.actions.filter((a) => filter === 'all' || a.category === filter);

  return (
    <section className="panel action-plan" aria-labelledby="action-plan-title">
      <div className="eyebrow">
        <HeartPulse size={15} aria-hidden="true" /> SMOG ACTION PLAN
      </div>
      <h2 id="action-plan-title">Your household plan for {cityName}</h2>
      {plan.smogSeason && (
        <p className="season-banner" role="note">
          <Snowflake size={15} aria-hidden="true" /> Winter smog season: cold, still air traps pollution near
          the ground, especially at dawn and after sunset.
        </p>
      )}

      <div className="plan-layout">
        <form className="lifestyle" onSubmit={(e) => e.preventDefault()} aria-describedby="lifestyle-note">
          <fieldset>
            <legend>About your household</legend>
            <Choice
              label="Who lives with you"
              value={lifestyle.household}
              options={HOUSEHOLDS}
              onChange={(household) => onLifestyleChange({ household })}
            />
            <Choice
              label="Usual commute"
              value={lifestyle.commute}
              options={COMMUTE_MODES}
              onChange={(commute) => onLifestyleChange({ commute })}
            />
            <div className="field">
              <label htmlFor={kmId}>One-way commute distance (km)</label>
              <input
                id={kmId}
                type="number"
                inputMode="decimal"
                min={0}
                max={MAX_COMMUTE_KM}
                step={0.5}
                value={lifestyle.commuteKm}
                disabled={lifestyle.commute === 'Work from home'}
                onChange={(e) => onLifestyleChange({ commuteKm: Number(e.target.value) || 0 })}
              />
            </div>
            <Choice
              label="Cooking fuel"
              value={lifestyle.cooking}
              options={COOKING_FUELS}
              onChange={(cooking) => onLifestyleChange({ cooking })}
            />
            <Choice
              label="Winter heating"
              value={lifestyle.heating}
              options={HEATING_TYPES}
              onChange={(heating) => onLifestyleChange({ heating })}
            />
            <label className="check">
              <input
                type="checkbox"
                checked={lifestyle.hasPurifier}
                onChange={(e) => onLifestyleChange({ hasPurifier: e.target.checked })}
              />{' '}
              We have an air purifier
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={lifestyle.smokerAtHome}
                onChange={(e) => onLifestyleChange({ smokerAtHome: e.target.checked })}
              />{' '}
              Someone smokes at home
            </label>
          </fieldset>
          <small id="lifestyle-note">Saved only on this device. The plan updates instantly.</small>
        </form>

        <div className="plan-results">
          <ul className="impact-summary" aria-label="Impact of following this plan">
            <li>
              <strong>{plan.timingReductionPct}%</strong>
              <span>less PM inhaled by timing outdoor activity</span>
            </li>
            <li>
              <strong>{plan.routeReductionPct}%</strong>
              <span>lower dose on the cleanest route</span>
            </li>
            <li>
              <strong>{plan.co2KgPerWeek} kg</strong>
              <span>CO₂ avoided per week with greener choices</span>
            </li>
          </ul>

          <div className="chips" role="group" aria-label="Filter actions">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                className={filter === f.id ? 'active' : ''}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <ol className="actions" aria-live="polite">
            {visible.map((a) => {
              const { label, Icon } = CATEGORY_META[a.category];
              return (
                <li key={a.id} className={`action priority-${a.priority}`}>
                  <div className="action-head">
                    <span className="action-tag">
                      <Icon size={13} aria-hidden="true" /> {label}
                    </span>
                    <span className="action-priority">{PRIORITY_LABEL[a.priority]}</span>
                  </div>
                  <h3>{a.title}</h3>
                  <p>{a.detail}</p>
                  <p className="impact">
                    <b>Impact: </b>
                    {a.impact}
                  </p>
                </li>
              );
            })}
          </ol>
          <small>Impact figures are indicative estimates to help compare choices, not medical advice.</small>
        </div>
      </div>
    </section>
  );
}

export default memo(SmogActionPlan);
