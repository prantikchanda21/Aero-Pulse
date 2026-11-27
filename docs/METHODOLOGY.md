# Scientific methodology

All formulas live in `src/utils/aqiEngine.ts` and are unit-tested.

## 1. Air-quality index (PM proxy)

The displayed index is an **indicative, particulate-only** AQI computed from hourly concentrations:

```
AQI = max( I(PM2.5), I(PM10) )
I(C) = I_lo + (I_hi − I_lo) · (C − C_lo) / (C_hi − C_lo)
```

using the US EPA breakpoints (2024 PM2.5 revision; PM2.5 truncated to 0.1 µg/m³, PM10 to 1 µg/m³). Indian CPCB
breakpoints are also implemented. This is **not** an official regulatory AQI, which requires 24-hour averaging,
more pollutants and validated monitor data. See EPA AirNow technical documents and the CPCB National AQI.

## 2. Neighbourhood field

The regional Open-Meteo concentration `P` is downscaled at point `x` with inverse-distance-squared weighting of
zone multipliers `f_i`:

```
w_i = 1 / max(0.12 km, d(x, z_i))²
P(x) = P · Σ w_i f_i / Σ w_i        (ozone is regional and not scaled)
```

Zone multipliers are illustrative assumptions (green space < 1 < traffic hubs), not measurements.

## 3. Local hazards

A report within `r = 0.8 km` adds a linearly decaying increment `(1 − d/r) · Δ`, with Δ depending on category
(e.g. waste burning +55 µg/m³ PM2.5; construction dust +100 µg/m³ PM10; all +20 µg/m³ NO₂). Values are
illustrative and only affect the reporting device.

## 4. Route exposure

Each path is sampled at segment midpoints roughly every 150 m. Distance-weighted mean PM2.5 `C̄` and travel time
`t` give the inhaled-dose index:

```
dose = C̄ · t(h) · V_mode · V_profile
V_mode: walking 1.2, cycling 2.0, commute 0.6     V_profile: runner/cyclist 2.5, otherwise 1
```

Walking (4.8 km/h) and cycling (15 km/h) times are derived from path length; commute uses OSRM's driving time.

## 5. Route selection

Candidates are filtered to the **Pareto frontier** over (time, dose, hazard count). The _fastest_ choice minimises
time; the _cleanest_ minimises hazards, then dose, then time. OSRM supplies driving alternatives only; offline
paths (direct, via each zone, lateral offsets) are illustrative and not navigable.

## 6. Forecast and timing

Hourly forecasts come from the Open-Meteo regional model, or a deterministic diurnal scenario with morning
(09:00) and evening (19:00) peaks when offline. The best/worst windows are the two-hour pairs with the lowest and
highest mean AQI.

## 7. Health guidance

Sensitivity multipliers (asthma 1.5, elderly/children 1.4) scale the index before thresholds at 100 and 150 are
applied; NO₂ above 100 µg/m³ (scaled) also triggers caution. Guidance is educational, not medical advice.

## 8. Smog Action Plan impact estimates

Implemented in `src/utils/actionPlan.ts`.

- **Timing:** `1 − mean AQI(best window) / mean AQI(worst window)`, the relative particulate exposure for the same
  activity done at the best time instead of the worst.
- **Route:** `1 − dose(cleanest) / dose(fastest)` from §4.
- **Commute CO₂:** `factor(mode) × one-way km × 2 × 5 days`, using indicative per-passenger-km factors (car 0.17,
  two-wheeler 0.06, bus 0.05, metro/train 0.03, walk/cycle 0 kg CO₂). The suggested alternative is walking for trips
  of 2 km or less and cycling up to 6 km when AQI ≤ 150, otherwise metro/train.
- **Indoor measures:** qualitative or typical published ranges (e.g. a correctly sized HEPA purifier in a closed room
  typically reduces PM2.5 by 50–80%; N95/FFP2 respirators filter ≥ 95% of fine particles when well fitted).
- **Smog season:** November–February in the city's local time; winter temperature inversions trap pollutants near
  the ground around dawn and after sunset.

These figures help compare choices; they are not personal measurements.

## Limitations

No calibrated uncertainty intervals; no validation against local monitors; hazard reports re-rank candidates but
do not reroute over a full road graph.
