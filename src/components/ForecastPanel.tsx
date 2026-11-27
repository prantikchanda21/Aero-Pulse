import { memo, useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Clock3 } from 'lucide-react';
import { MS } from '../config/constants';
import type { AirData, City } from '../types/airQuality';
import { windows } from '../utils/aqiEngine';
import { formatLocalTime } from '../utils/format';

const CHART = {
  height: 210,
  accent: '#10b981',
  pm: '#f59e0b',
  axis: '#94a3b8',
  grid: '#64748b33',
} as const;

interface ForecastPanelProps {
  air: AirData;
  city: City;
}

/** 24-hour AQI outlook chart with best/worst exposure windows and a data table. */
function ForecastPanel({ air, city }: ForecastPanelProps) {
  const { best, worst } = useMemo(() => windows(air.hours), [air.hours]);
  const data = useMemo(
    () =>
      air.hours.map((h) => ({
        ...h,
        label: formatLocalTime(h.time, city),
        pm25: Math.round(h.pm25 * 10) / 10,
      })),
    [air.hours, city],
  );
  const t = (iso: string) => formatLocalTime(iso, city);
  const bestLastHour = new Date(Date.parse(best.end) - MS.HOUR).toISOString();

  return (
    <section className="panel" aria-labelledby="forecast-title">
      <div className="eyebrow">
        <Clock3 size={15} aria-hidden="true" /> NEXT 24 HOURS
      </div>
      <h2 id="forecast-title">Air quality outlook</h2>
      <small>
        {air.source === 'live' ? 'Open-Meteo model forecast' : 'Simulated diurnal forecast'} · local city time
      </small>

      <figure
        className="chart"
        style={{ height: CHART.height }}
        aria-label={`AQI forecast chart. Lowest window ${t(best.start)} to ${t(best.end)}, highest ${t(worst.start)} to ${t(worst.end)}. Full values in the table below.`}
      >
        <ResponsiveContainer>
          <AreaChart data={data}>
            <defs>
              <linearGradient id="aq" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={CHART.accent} stopOpacity={0.4} />
                <stop offset="100%" stopColor={CHART.accent} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} />
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: CHART.axis }} interval={5} />
            <YAxis tick={{ fontSize: 10, fill: CHART.axis }} width={32} />
            <Tooltip contentStyle={{ background: '#111827', border: '1px solid #334155', color: 'white' }} />
            <ReferenceArea x1={t(best.start)} x2={t(bestLastHour)} fill={CHART.accent} fillOpacity={0.15} />
            <Area
              dataKey="aqi"
              name="PM AQI proxy"
              stroke={CHART.accent}
              fill="url(#aq)"
              isAnimationActive={false}
            />
            <Area dataKey="pm25" name="PM2.5 µg/m³" stroke={CHART.pm} fill="none" isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </figure>

      <div className="window good">
        <b>Lowest-exposure window</b>
        <strong>
          {t(best.start)}–{t(best.end)}
        </strong>
        <small>Mean AQI {best.avg.toFixed(0)} · not a safety guarantee</small>
      </div>
      <div className="window amber">
        <b>High-exposure window</b>
        <strong>
          {t(worst.start)}–{t(worst.end)}
        </strong>
        <small>Mean AQI {worst.avg.toFixed(0)}</small>
      </div>

      <details>
        <summary>Hourly forecast data table</summary>
        <table>
          <caption>Indicative hourly estimates</caption>
          <thead>
            <tr>
              <th scope="col">Local time</th>
              <th scope="col">PM AQI</th>
              <th scope="col">PM2.5 µg/m³</th>
            </tr>
          </thead>
          <tbody>
            {data.map((h) => (
              <tr key={h.time}>
                <th scope="row">{h.label}</th>
                <td>{h.aqi}</td>
                <td>{h.pm25}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

export default memo(ForecastPanel);
