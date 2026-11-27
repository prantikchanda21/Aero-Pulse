import { AQI_LEGEND_BANDS } from '../config/constants';
import { category, color } from '../utils/aqiEngine';

function bandLabel(lower: number): string {
  if (lower === 0) return '0–50';
  if (lower === 301) return '301+';
  return `${lower}+`;
}

/** Colour key for the AQI bands; each swatch also carries a text label. */
export default function AqiLegend() {
  return (
    <ul className="legend-scale" aria-label="AQI colour legend">
      {AQI_LEGEND_BANDS.map((lower) => (
        <li key={lower} title={category(lower)}>
          <i aria-hidden="true" style={{ background: color(lower) }} />
          {bandLabel(lower)}
          <span className="sr-only"> {category(lower)}</span>
        </li>
      ))}
    </ul>
  );
}
