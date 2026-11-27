/**
 * Deterministic, offline assistant answers built from dashboard estimates.
 *
 * The local assistant always works without AI. The optional Gemini call only
 * rephrases this same context.
 */
import type { City, Hour, Pollutants, Profile, Route, Zone } from '../types/airQuality';
import { type ActionPlan, type Lifestyle, summarise } from './actionPlan';
import { aqi, category, windows } from './aqiEngine';
import { UI } from '../config/constants';
import { formatLocalTime } from './format';

/** Index of each answer in the array returned by {@link buildAnswers}. */
export const ANSWER = {
  SAFETY: 0,
  ROUTES: 1,
  TIMING: 2,
  POLLUTANTS: 3,
  ROUTINE: 4,
  INDOOR: 5,
  SUSTAINABLE: 6,
} as const;

export interface InsightInput {
  city: City;
  zone: Zone;
  pollutants: Pollutants;
  recommendation: string;
  hours: readonly Hour[];
  fast?: Route;
  clean?: Route;
  plan?: ActionPlan;
}

/** Build the canned answers shown by the assistant (indexed by {@link ANSWER}). */
export function buildAnswers(input: InsightInput): string[] {
  const { city, zone, pollutants: p, recommendation, hours, fast, clean, plan } = input;
  const index = aqi(p);
  const { best, worst } = windows(hours);
  const t = (iso: string) => formatLocalTime(iso, city);

  const safety = `${zone.name}, ${city.name}: estimated PM-based AQI ${index} (${category(index)}). ${recommendation}`;

  const routes =
    fast && clean
      ? `Fastest candidate: ${fast.minutes.toFixed(1)} min, ${fast.dose.toFixed(1)} µg inhaled PM2.5. ` +
        `Cleanest candidate: ${clean.minutes.toFixed(1)} min, ${clean.dose.toFixed(1)} µg. ` +
        'These are exposure estimates, not guaranteed navigation.'
      : 'Select distinct route endpoints.';

  const timing =
    `Lowest forecast two-hour window: ${t(best.start)}–${t(best.end)} (mean AQI ${best.avg.toFixed(0)}). ` +
    `Highest: ${t(worst.start)}–${t(worst.end)}. Lower exposure does not mean safe.`;

  const pollutants =
    `Estimated concentrations at ${zone.name}: PM2.5 ${p.pm25.toFixed(1)}, PM10 ${p.pm10.toFixed(1)}, ` +
    `NO₂ ${p.no2.toFixed(1)}, O₃ ${p.o3.toFixed(1)}, CO ${p.co.toFixed(1)} µg/m³. ` +
    'Fine particles can penetrate deep into lungs.';

  const pending = 'Fill in your household details to get a tailored plan.';
  const routine = plan
    ? `${plan.smogSeason ? 'Winter smog season. ' : ''}Your low-emission routine: ${summarise(plan, 'routine')}`
    : pending;
  const indoor = plan ? `Indoor air hacks for your home: ${summarise(plan, 'indoor')}` : pending;
  const sustainable = plan
    ? `Sustainable alternatives: ${summarise(plan, 'sustainable')}` +
      (plan.co2KgPerWeek > 0 ? ` Together these avoid about ${plan.co2KgPerWeek} kg of CO₂ a week.` : '')
    : pending;

  return [safety, routes, timing, pollutants, routine, indoor, sustainable];
}

/** Map a free-text question to the most relevant canned answer. */
export function answerIndexFor(question: string): number {
  const q = question.toLowerCase();
  if (/green|sustain|emission|carbon|co2|\beco|climate|carpool|alternative/.test(q))
    return ANSWER.SUSTAINABLE;
  if (/indoor|home|house|purif|window|cook|room|inside|kid|child/.test(q)) return ANSWER.INDOOR;
  if (/plan|routine|today|daily|schedule|family/.test(q)) return ANSWER.ROUTINE;
  if (/route|commute|walk|cycl/.test(q)) return ANSWER.ROUTES;
  if (/time|forecast|exercise|run/.test(q)) return ANSWER.TIMING;
  if (/pollut|pm2|no2/.test(q)) return ANSWER.POLLUTANTS;
  return ANSWER.SAFETY;
}

/** Context string sent to the optional AI enhancement. */
export function buildContext(
  city: City,
  profile: Profile,
  source: string,
  answers: readonly string[],
  lifestyle?: Lifestyle,
): string {
  const household = lifestyle
    ? `Household: ${lifestyle.household}; commute ${lifestyle.commute} ${lifestyle.commuteKm} km; ` +
      `cooking ${lifestyle.cooking}; heating ${lifestyle.heating}; ` +
      `purifier ${lifestyle.hasPurifier ? 'yes' : 'no'}; smoker at home ${lifestyle.smokerAtHome ? 'yes' : 'no'}`
    : '';
  return [city.name, profile, source, household, ...answers]
    .filter(Boolean)
    .join('\n')
    .slice(0, UI.CONTEXT_MAX_LENGTH);
}
