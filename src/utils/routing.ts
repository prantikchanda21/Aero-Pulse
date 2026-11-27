import type {Route} from '../types/airQuality';
/** Non-dominated candidates across duration, inhaled dose and hazard count. */
export function pareto(routes:Route[]):Route[]{return routes.filter(a=>!routes.some(b=>b!==a&&b.minutes<=a.minutes&&b.dose<=a.dose&&b.hazards<=a.hazards&&(b.minutes<a.minutes||b.dose<a.dose||b.hazards<a.hazards)));}
export function chooseRoutes(routes:Route[]){const frontier=pareto(routes);return {fast:[...frontier].sort((a,b)=>a.minutes-b.minutes||a.dose-b.dose)[0],clean:[...frontier].sort((a,b)=>a.hazards-b.hazards||a.dose-b.dose||a.minutes-b.minutes)[0],frontier};}
