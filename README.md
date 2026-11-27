# AeroPulse — Urban Air Quality Assistant

> **PromptWars Challenge 6: Urban Air Quality Assistant.**
> _"Create a GenAI-powered assistant that helps families and communities navigate severe winter smog and urban air
> pollution. The application should suggest low-emission daily routines, indoor air quality hacks, and sustainable
> alternatives tailored to their location and lifestyle, while clearly explaining the direct impact of their
> choices."_

[![CI](https://img.shields.io/badge/CI-typecheck%20%7C%20tests%20%7C%20build%20%7C%20audit-10b981)](.github/workflows/ci.yml)
![Tests](https://img.shields.io/badge/tests-141%20passing-10b981)
![Coverage](https://img.shields.io/badge/core%20coverage-99%25-10b981)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)

---

## 1. How AeroPulse answers the brief

| Requirement in the brief              | Where it lives in AeroPulse                                                                                                                                                                                                                                                |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **GenAI-powered assistant**           | _Ask AeroPulse_ panel: grounded local answers from the live dashboard, optionally rephrased by **Google Gemini** through a hardened server proxy (`api/assistant.js`). The prompt is given the household profile and every estimate, so answers stay specific and factual. |
| **Families and communities**          | Household types (adults, family with children, living with elderly) and health profiles change thresholds and advice; community hazard reports (open burning, construction dust, traffic, smoke) feed back into everyone's map on the device.                              |
| **Severe winter smog**                | Automatic smog-season detection (Nov–Feb) with inversion guidance, a 24-hour outlook that flags the worst smog window, and Delhi/Mumbai/Bengaluru plus London and New York presets.                                                                                        |
| **Low-emission daily routines**       | _Smog Action Plan → Daily routine_: best outdoor window, smart ventilation timing, cleanest-route travel, respirator guidance, winter dawn/dusk advice.                                                                                                                    |
| **Indoor air-quality hacks**          | _Smog Action Plan → Indoor air_: clean-room HEPA sizing (CADR rule), DIY Corsi-Rosenthal box, cooking-fuel and exhaust tips, smoke-free home, no incense/coils on smog days, wet cleaning, recirculation mode.                                                             |
| **Sustainable alternatives**          | _Smog Action Plan → Greener choices_: commute switch chosen by distance and air quality (walk / cycle / metro), carpooling, replacing wood/coal heating, no open burning, engine-off when waiting.                                                                         |
| **Tailored to location**              | Five cities × nine neighbourhoods, live Open-Meteo air and weather per city, neighbourhood-level estimates, real road routes (OSRM) and city-local time.                                                                                                                   |
| **Tailored to lifestyle**             | Lifestyle form: household, commute mode and distance, cooking fuel, heating, purifier ownership, smoking at home. The plan rebuilds instantly and is saved only on the device.                                                                                             |
| **Clearly explain the direct impact** | Every action has an **Impact** line. Headline totals show the % less PM inhaled by timing outdoor activity, the % lower dose on the cleanest route and the **kg of CO₂ avoided per week**.                                                                                 |

## 2. Feature tour

1. **Pick your city and health profile** in the top bar; live data loads automatically (with an offline simulation fallback).
2. **Fill in "About your household"** to get a prioritised plan (_Do first → Recommended → Good habit_).
3. **Plan a trip**: compare the fastest and the cleanest route by inhaled PM2.5 dose.
4. **Check the 24-hour outlook** for the cleanest and smoggiest two-hour windows.
5. **Ask the assistant**: "Plan my family's day", "Indoor air hacks", "Greener alternatives", or anything in your own words.
6. **Report local hazards** like waste burning; they immediately raise modelled pollution nearby and re-rank routes.

## 3. Architecture

```
src/
├── App.tsx                 # State container: wires hooks to presentational components
├── main.tsx                # Entry point (StrictMode + top-level error boundary)
├── config/constants.ts     # Every threshold and limit in one auditable place
├── types/airQuality.ts     # Domain types
├── data/cityPresets.ts     # Cities and illustrative zones
├── hooks/                  # useAirQuality, useRouteCandidates, useHazardReports, useLifestyle, useTheme
├── services/apiClient.ts   # Open-Meteo + OSRM client: cache, de-dup, back-off, validation, fallback
├── utils/                  # Pure, framework-free logic (100% unit-tested)
│   ├── actionPlan.ts       #   Smog Action Plan: routines, indoor hacks, alternatives + impact
│   ├── aqiEngine.ts        #   AQI, spatial field, simulation, exposure dose
│   ├── routing.ts          #   Pareto frontier and route choice
│   ├── insights.ts         #   Grounded assistant answers
│   ├── hazards.ts          #   Report expiry, cooldown, capacity rules
│   ├── security.ts         #   Sanitisation, validation, safe storage
│   └── format.ts           #   Time-zone-aware formatting
└── components/             # Small, memoised, accessible UI components
api/assistant.js            # Vercel function: hardened Gemini proxy (key never reaches the browser)
api/health.js               # GET /api/health (config status) and ?check=gemini (live test call)
```

**Design principles**

- **Separation of concerns** — all science and validation lives in pure functions; React only renders.
- **Local-first** — the app is fully usable offline; AI and live APIs are progressive enhancements.
- **Defensive by default** — every external value is validated, clamped or sanitised at the boundary.

## 4. Running locally

Requires Node.js 20+.

```bash
npm ci
npm run dev          # http://localhost:5173
npm run check        # typecheck + all tests + production build
npm run test:coverage
```

### Deploying to Vercel

Import the repository (framework: Vite, build `npm run build`, output `dist`). No environment variables are
required. To enable the optional AI enhancement set `GEMINI_API_KEY` and `GEMINI_MODEL` (e.g. a current
`gemini-*` model id) in Project Settings and redeploy. Never prefix the key with `VITE_`. See `.env.example`.

Check the deployment at `/api/health`, or `/api/health?check=gemini` to make a live test call to Gemini (rate-limited, never exposes the key).

## 5. Quality

| Area              | What we do                                                                                                                                                                                                                                                     |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Testing**       | 112 unit tests (`node:test`) over the compiled TypeScript core, ~99.8 % line coverage; 29 server tests for the API and health check (guards, origin checks, rate limiting, upstream errors, key isolation). CI runs on Node 20 and 22.                         |
| **Security**      | Strict CSP and HSTS, COOP/CORP, no secrets client-side, input sanitisation, schema-validated API responses, rate limiting, generic error messages. Details: [docs/SECURITY.md](docs/SECURITY.md).                                                              |
| **Accessibility** | Skip link, landmarks, labelled controls, native modal dialog, live regions, keyboard-accessible table alternative to the map, text alongside colour, AA-contrast light theme, reduced-motion support. Details: [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md). |
| **Efficiency**    | Memoised derived data and components, debounced routing, 5-minute response cache with in-flight de-duplication, exponential back-off, vendor chunk splitting, immutable asset caching.                                                                         |
| **Code quality**  | TypeScript `strict` + `noUnused*`, no `any` in app code, centralised constants, JSDoc on public functions, Prettier + EditorConfig.                                                                                                                            |

## 6. Scientific notes and limitations

See [docs/METHODOLOGY.md](docs/METHODOLOGY.md). In short: the AQI shown is an indicative **PM-only proxy**
from hourly model data, not an official regulatory AQI; neighbourhood factors are illustrative; walking and
cycling directions reuse road geometry; hazard reports are unverified and stored only on the device. AeroPulse
provides educational estimates, **not medical or navigation advice**.

## 7. Data sources

[Open-Meteo](https://open-meteo.com/) air-quality and weather APIs · [OSRM](https://project-osrm.org/) routing ·
[OpenStreetMap](https://www.openstreetmap.org/copyright) tiles (subject to the
[tile usage policy](https://operations.osmfoundation.org/policies/tiles/)).

## License

See [LICENSE](LICENSE).
