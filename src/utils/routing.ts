/**
 * Multi-objective route selection.
 */
import type { Route } from '../types/airQuality';

/** True when `b` is at least as good as `a` on every objective and strictly better on one. */
function dominates(b: Route, a: Route): boolean {
  const noWorse = b.minutes <= a.minutes && b.dose <= a.dose && b.hazards <= a.hazards;
  const better = b.minutes < a.minutes || b.dose < a.dose || b.hazards < a.hazards;
  return noWorse && better;
}

/** Non-dominated candidates across duration, inhaled dose and hazard count. */
export function pareto(routes: readonly Route[]): Route[] {
  return routes.filter((a) => !routes.some((b) => b !== a && dominates(b, a)));
}

export interface RouteChoice {
  /** Shortest-duration Pareto candidate (ties broken by lower dose). */
  fast?: Route;
  /** Fewest hazards, then lowest dose, then shortest duration. */
  clean?: Route;
  frontier: Route[];
}

/** Pick the fastest and cleanest candidates from the Pareto frontier. */
export function chooseRoutes(routes: readonly Route[]): RouteChoice {
  const frontier = pareto(routes);
  const fast = [...frontier].sort((a, b) => a.minutes - b.minutes || a.dose - b.dose)[0];
  const clean = [...frontier].sort(
    (a, b) => a.hazards - b.hazards || a.dose - b.dose || a.minutes - b.minutes,
  )[0];
  return { fast, clean, frontier };
}

/** Percentage dose reduction of the clean route relative to the fast route. */
export function doseSavings(fast?: Route, clean?: Route): number {
  if (!fast || !clean || fast.dose <= 0) return 0;
  return (1 - clean.dose / fast.dose) * 100;
}
