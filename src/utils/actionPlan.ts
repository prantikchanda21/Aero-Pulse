/**
 * Smog Action Plan engine.
 *
 * Turns the forecast, local air estimate, health profile and household
 * lifestyle into three groups of personalised actions:
 *   1. Low-emission daily routine
 *   2. Indoor air-quality hacks
 *   3. Sustainable alternatives
 * Every action carries a plain-language explanation of its direct impact.
 *
 * Pure and deterministic, so the plan works offline and is fully testable.
 * Impact figures are indicative averages (see docs/METHODOLOGY.md §8).
 */
import type { City, Hour, Profile, Route } from '../types/airQuality';
import { windows } from './aqiEngine';
import { formatLocalTime } from './format';
import { doseSavings } from './routing';

export type Household = 'Adults only' | 'Family with children' | 'Living with elderly';
export type CommuteMode =
  | 'Car'
  | 'Two-wheeler'
  | 'Bus'
  | 'Metro / train'
  | 'Cycle'
  | 'Walk'
  | 'Work from home';
export type CookingFuel = 'LPG / gas' | 'Induction / electric' | 'Biomass / wood' | 'Kerosene';
export type Heating = 'None' | 'Electric heater' | 'Gas heater' | 'Wood / coal fire';

/** Household lifestyle used to tailor the plan. */
export interface Lifestyle {
  household: Household;
  commute: CommuteMode;
  /** One-way commute distance in km. */
  commuteKm: number;
  cooking: CookingFuel;
  heating: Heating;
  hasPurifier: boolean;
  smokerAtHome: boolean;
}

export const HOUSEHOLDS: readonly Household[] = [
  'Adults only',
  'Family with children',
  'Living with elderly',
];
export const COMMUTE_MODES: readonly CommuteMode[] = [
  'Car',
  'Two-wheeler',
  'Bus',
  'Metro / train',
  'Cycle',
  'Walk',
  'Work from home',
];
export const COOKING_FUELS: readonly CookingFuel[] = [
  'LPG / gas',
  'Induction / electric',
  'Biomass / wood',
  'Kerosene',
];
export const HEATING_TYPES: readonly Heating[] = [
  'None',
  'Electric heater',
  'Gas heater',
  'Wood / coal fire',
];

export const DEFAULT_LIFESTYLE: Lifestyle = {
  household: 'Family with children',
  commute: 'Car',
  commuteKm: 8,
  cooking: 'LPG / gas',
  heating: 'None',
  hasPurifier: false,
  smokerAtHome: false,
};

export const MAX_COMMUTE_KM = 100;

/**
 * Indicative tailpipe/upstream CO₂ per passenger-km (kg). Real values vary
 * with vehicle, occupancy and electricity grid.
 */
export const CO2_KG_PER_KM: Record<CommuteMode, number> = {
  Car: 0.17,
  'Two-wheeler': 0.06,
  Bus: 0.05,
  'Metro / train': 0.03,
  Cycle: 0,
  Walk: 0,
  'Work from home': 0,
};

/** Commuting days per week assumed for weekly totals. */
const COMMUTE_DAYS = 5;
/** Longest one-way trip suggested for walking or cycling (km). */
const ACTIVE_TRAVEL_MAX_KM = { Walk: 2, Cycle: 6 } as const;
/** AQI above which outdoor exertion is discouraged for active travel. */
const ACTIVE_TRAVEL_AQI_LIMIT = 150;
/** AQI above which respirators are recommended outdoors. */
const MASK_AQI = 150;

export type ActionCategory = 'routine' | 'indoor' | 'sustainable';

export interface Action {
  id: string;
  category: ActionCategory;
  /** 1 = do first. */
  priority: 1 | 2 | 3;
  title: string;
  detail: string;
  /** Plain-language explanation of the direct impact of this choice. */
  impact: string;
  /** Weekly CO₂ avoided (kg), when quantifiable. */
  co2KgPerWeek?: number;
}

export interface PlanInput {
  city: City;
  hours: readonly Hour[];
  /** Current PM AQI at the selected location. */
  index: number;
  profile: Profile;
  lifestyle: Lifestyle;
  fast?: Route;
  clean?: Route;
  now?: Date;
}

export interface ActionPlan {
  smogSeason: boolean;
  actions: Action[];
  /** Total weekly CO₂ avoided if every sustainable action is adopted (kg). */
  co2KgPerWeek: number;
  /** Exposure reduction from timing outdoor activity to the best window (%). */
  timingReductionPct: number;
  /** Inhaled-dose reduction from taking the cleanest route (%). */
  routeReductionPct: number;
}

/** Validate an unknown value (e.g. from localStorage) as a Lifestyle. */
export function parseLifestyle(value: unknown): Lifestyle {
  if (!value || typeof value !== 'object') return { ...DEFAULT_LIFESTYLE };
  const v = value as Partial<Record<keyof Lifestyle, unknown>>;
  const pick = <T extends string>(x: unknown, options: readonly T[], fallback: T): T =>
    typeof x === 'string' && (options as readonly string[]).includes(x) ? (x as T) : fallback;
  const km =
    typeof v.commuteKm === 'number' && Number.isFinite(v.commuteKm)
      ? Math.min(MAX_COMMUTE_KM, Math.max(0, v.commuteKm))
      : DEFAULT_LIFESTYLE.commuteKm;
  return {
    household: pick(v.household, HOUSEHOLDS, DEFAULT_LIFESTYLE.household),
    commute: pick(v.commute, COMMUTE_MODES, DEFAULT_LIFESTYLE.commute),
    commuteKm: km,
    cooking: pick(v.cooking, COOKING_FUELS, DEFAULT_LIFESTYLE.cooking),
    heating: pick(v.heating, HEATING_TYPES, DEFAULT_LIFESTYLE.heating),
    hasPurifier: typeof v.hasPurifier === 'boolean' ? v.hasPurifier : DEFAULT_LIFESTYLE.hasPurifier,
    smokerAtHome: typeof v.smokerAtHome === 'boolean' ? v.smokerAtHome : DEFAULT_LIFESTYLE.smokerAtHome,
  };
}

/** True from November to February in the city's local time (all supported cities are northern-hemisphere). */
export function isSmogSeason(city: Pick<City, 'timezone'>, now = new Date()): boolean {
  const month = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: city.timezone, month: 'numeric' }).format(now),
  );
  return month >= 11 || month <= 2;
}

/** Weekly CO₂ (kg) for a commute mode and one-way distance. */
export function weeklyCommuteCo2(mode: CommuteMode, oneWayKm: number): number {
  return CO2_KG_PER_KM[mode] * oneWayKm * 2 * COMMUTE_DAYS;
}

/** Lowest-emission realistic alternative for a commute, given distance and air quality. */
export function suggestCommute(current: CommuteMode, oneWayKm: number, index: number): CommuteMode | null {
  if (CO2_KG_PER_KM[current] === 0) return null;
  const activeOk = index <= ACTIVE_TRAVEL_AQI_LIMIT;
  if (activeOk && oneWayKm <= ACTIVE_TRAVEL_MAX_KM.Walk) return 'Walk';
  if (activeOk && oneWayKm <= ACTIVE_TRAVEL_MAX_KM.Cycle) return 'Cycle';
  const transit: CommuteMode = 'Metro / train';
  return CO2_KG_PER_KM[transit] < CO2_KG_PER_KM[current] ? transit : null;
}

const round = (n: number, digits = 1) => Number(n.toFixed(digits));
const sensitiveHousehold = (l: Lifestyle) => l.household !== 'Adults only';

function routineActions(input: PlanInput, smogSeason: boolean): Action[] {
  const { city, hours, index, profile, lifestyle, fast, clean } = input;
  const t = (iso: string) => formatLocalTime(iso, city);
  const { best, worst } = windows(hours);
  const timingPct = worst.avg > 0 ? Math.max(0, (1 - best.avg / worst.avg) * 100) : 0;
  const actions: Action[] = [
    {
      id: 'outdoor-window',
      category: 'routine',
      priority: 1,
      title: `Schedule outdoor time for ${t(best.start)}–${t(best.end)}`,
      detail: `Walks, play, exercise and errands fit best in the cleanest forecast window (mean AQI ${best.avg.toFixed(0)}). Avoid ${t(worst.start)}–${t(worst.end)} (mean AQI ${worst.avg.toFixed(0)}).`,
      impact: `The same activity at the best time means breathing about ${timingPct.toFixed(0)}% less particulate pollution than at the worst time.`,
    },
    {
      id: 'ventilate-smart',
      category: 'routine',
      priority: 2,
      title: 'Ventilate briefly, then seal',
      detail: `Open windows for 10–15 minutes around ${t(best.start)} to flush indoor air, then keep them shut, especially ${t(worst.start)}–${t(worst.end)}.`,
      impact: 'Keeps the stale indoor air out without letting the peak smog in.',
    },
  ];

  if (smogSeason) {
    actions.push({
      id: 'winter-inversion',
      category: 'routine',
      priority: 2,
      title: 'Skip early-morning and late-evening outdoor exercise',
      detail:
        'In winter, cold still air near the ground (a temperature inversion) traps smoke and exhaust around dawn and after sunset.',
      impact:
        'Shifting a morning walk to the afternoon usually avoids the most concentrated smog of the day.',
    });
  }

  if (fast && clean && lifestyle.commute !== 'Work from home') {
    const pct = doseSavings(fast, clean);
    const extra = clean.minutes - fast.minutes;
    actions.push({
      id: 'clean-route',
      category: 'routine',
      priority: pct >= 10 ? 1 : 3,
      title: 'Take the cleaner route on your trips',
      detail: `The cleanest candidate on the map adds ${Math.max(0, extra).toFixed(0)} min compared with the fastest.`,
      impact:
        pct > 0
          ? `Cuts the PM2.5 you inhale on this trip by about ${pct.toFixed(0)}%.`
          : 'The fastest route is already the cleanest available today.',
    });
  }

  const sensitive = sensitiveHousehold(lifestyle) || profile !== 'General Adult';
  if (index > MASK_AQI || (sensitive && index > 100)) {
    actions.push({
      id: 'respirator',
      category: 'routine',
      priority: 1,
      title: 'Wear a well-fitted N95/FFP2 outdoors',
      detail: sensitive
        ? 'Prioritise children, older relatives and anyone with asthma. Cloth and surgical masks do little against fine smog particles.'
        : 'Cloth and surgical masks do little against fine smog particles; fit matters more than brand.',
      impact:
        'A sealed N95/FFP2 filters at least 95% of fine particles, protecting you on unavoidable trips.',
    });
  }

  return actions;
}

function indoorActions(input: PlanInput): Action[] {
  const { lifestyle } = input;
  const actions: Action[] = [];

  if (lifestyle.hasPurifier) {
    actions.push({
      id: 'purifier-use',
      category: 'indoor',
      priority: 2,
      title: 'Run your purifier where people sleep',
      detail:
        'Keep the door closed, run it on high during smog peaks and replace the HEPA filter on schedule.',
      impact: 'In a closed room a correctly sized HEPA purifier typically lowers PM2.5 by 50–80%.',
    });
  } else {
    actions.push(
      {
        id: 'purifier-get',
        category: 'indoor',
        priority: 1,
        title: 'Create one clean room with a HEPA purifier',
        detail:
          'Choose a unit whose CADR (in cfm) is at least two-thirds of the room area in sq ft, and use it in the bedroom.',
        impact:
          'Sleeping in clean air gives the household 8+ hours a day of much lower exposure (typically 50–80% less PM2.5).',
      },
      {
        id: 'diy-filter',
        category: 'indoor',
        priority: 2,
        title: 'Budget option: a DIY box-fan filter',
        detail: 'Tape four MERV-13 filters into a cube around a box fan (a "Corsi-Rosenthal box").',
        impact:
          'Tests show these clean air about as well as many commercial purifiers, at a fraction of the cost.',
      },
    );
  }

  if (lifestyle.cooking === 'Biomass / wood' || lifestyle.cooking === 'Kerosene') {
    actions.push({
      id: 'cooking-switch',
      category: 'indoor',
      priority: 1,
      title: `Move away from ${lifestyle.cooking.toLowerCase()} for cooking`,
      detail:
        'Switch to LPG or an induction cooktop; until then, cook with doors and windows open and keep children away.',
      impact:
        'Solid fuels and kerosene are among the largest sources of indoor smoke; cleaner fuel removes it at the source.',
    });
  } else {
    actions.push({
      id: 'cooking-vent',
      category: 'indoor',
      priority: 3,
      title: 'Use a lid and the exhaust fan while cooking',
      detail: 'Frying and high-heat cooking release fine particles even on gas or induction.',
      impact: 'Extracting fumes at the stove stops a short spike from spreading through the home.',
    });
  }

  if (lifestyle.smokerAtHome) {
    actions.push({
      id: 'smoke-free',
      category: 'indoor',
      priority: 1,
      title: 'Make the home smoke-free',
      detail: 'Smoke only outdoors, away from doors and windows, and never in a car with children.',
      impact: 'Indoor smoking can push room PM2.5 well above even severe outdoor smog levels.',
    });
  }

  actions.push(
    {
      id: 'no-combustion',
      category: 'indoor',
      priority: 2,
      title: 'Skip incense, candles and mosquito coils on smog days',
      detail: 'Use plug-in or net-based mosquito protection instead of coils.',
      impact: 'Removes everyday indoor smoke sources that add to what seeps in from outside.',
    },
    {
      id: 'wet-clean',
      category: 'indoor',
      priority: 3,
      title: 'Damp-dust and wet-mop instead of sweeping',
      detail: 'Wipe window sills and floors with a damp cloth every day or two in smog season.',
      impact: 'Traps settled dust instead of throwing it back into the air you breathe.',
    },
  );

  if (sensitiveHousehold(lifestyle)) {
    actions.push({
      id: 'recirculate',
      category: 'indoor',
      priority: 2,
      title: 'Use recirculation mode in the car and AC',
      detail: 'Keep car windows up in traffic and set the air to recirculate.',
      impact: 'Can noticeably cut the exhaust fumes children and older relatives breathe in traffic.',
    });
  }

  return actions;
}

function sustainableActions(input: PlanInput): Action[] {
  const { lifestyle, index } = input;
  const actions: Action[] = [];
  const current = weeklyCommuteCo2(lifestyle.commute, lifestyle.commuteKm);
  const alternative = suggestCommute(lifestyle.commute, lifestyle.commuteKm, index);

  if (alternative && lifestyle.commuteKm > 0) {
    const saved = round(current - weeklyCommuteCo2(alternative, lifestyle.commuteKm));
    const healthNote =
      alternative === 'Walk' || alternative === 'Cycle'
        ? ' Use the cleanest route on the map and the best time window.'
        : '';
    actions.push({
      id: 'commute-switch',
      category: 'sustainable',
      priority: 1,
      title: `Switch your ${lifestyle.commuteKm} km commute from ${lifestyle.commute.toLowerCase()} to ${alternative.toLowerCase()}`,
      detail: `Even two or three days a week makes a difference.${healthNote}`,
      impact: `Avoids about ${saved} kg of CO₂ a week (${round(saved * 52, 0)} kg a year) and removes one vehicle's exhaust from your neighbourhood's streets.`,
      co2KgPerWeek: saved,
    });
  }

  if (lifestyle.commute === 'Car' && lifestyle.commuteKm > 0) {
    const saved = round(current / 2);
    actions.push({
      id: 'carpool',
      category: 'sustainable',
      priority: 2,
      title: 'Carpool with a neighbour or colleague',
      detail: 'Sharing a ride with one other person on the days you still drive.',
      impact: `Halves your share of trip emissions: about ${saved} kg of CO₂ a week if you share every day.`,
      co2KgPerWeek: alternative ? undefined : saved,
    });
  }

  if (lifestyle.heating === 'Wood / coal fire') {
    actions.push({
      id: 'heating-switch',
      category: 'sustainable',
      priority: 1,
      title: 'Replace wood or coal heating',
      detail: 'Use an electric heater or heat pump, and insulate gaps around doors and windows.',
      impact:
        'Household wood and coal burning is a major local source of winter smog; switching cleans the air for your whole street.',
    });
  }

  actions.push(
    {
      id: 'no-burning',
      category: 'sustainable',
      priority: 2,
      title: 'Never burn leaves or waste, and report it',
      detail:
        'Compost garden waste and use municipal collection. Use "Report local hazard" when you see open burning.',
      impact:
        'Open burning releases dense smoke right where people live; one report warns everyone using AeroPulse on this device.',
    },
    {
      id: 'idle-off',
      category: 'sustainable',
      priority: 3,
      title: 'Switch the engine off when waiting',
      detail:
        'At school gates, long signals and pickups, turn the engine off if stopped for more than a minute.',
      impact: 'Cuts exhaust exactly where children and pedestrians gather.',
    },
  );

  return actions;
}

/** Build the full, prioritised action plan. */
export function buildActionPlan(input: PlanInput): ActionPlan {
  const smogSeason = isSmogSeason(input.city, input.now);
  const actions = [
    ...routineActions(input, smogSeason),
    ...indoorActions(input),
    ...sustainableActions(input),
  ];
  actions.sort((a, b) => a.priority - b.priority);

  const { best, worst } = windows(input.hours);
  return {
    smogSeason,
    actions,
    co2KgPerWeek: round(actions.reduce((sum, a) => sum + (a.co2KgPerWeek ?? 0), 0)),
    timingReductionPct: worst.avg > 0 ? Math.max(0, round((1 - best.avg / worst.avg) * 100, 0)) : 0,
    routeReductionPct: Math.max(0, round(doseSavings(input.fast, input.clean), 0)),
  };
}

/** One-paragraph summary of the top actions in a category (used by the assistant). */
export function summarise(plan: ActionPlan, category: ActionCategory, limit = 3): string {
  const items = plan.actions.filter((a) => a.category === category).slice(0, limit);
  if (items.length === 0) return 'No actions needed in this area today.';
  return items.map((a, i) => `${i + 1}. ${a.title}: ${a.impact}`).join(' ');
}
