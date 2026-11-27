# AeroPulse — Urban Air Intelligence

> **Breathe better. Move smarter.** AeroPulse turns regional air-quality forecasts into street-level,
> personalised decisions: _where_ the air is cleaner, _which route_ lowers what you inhale, and _when_
> it is better to go outside.

[![CI](https://img.shields.io/badge/CI-typecheck%20%7C%20tests%20%7C%20build%20%7C%20audit-10b981)](.github/workflows/ci.yml)
![Tests](https://img.shields.io/badge/tests-104%20passing-10b981)
![Coverage](https://img.shields.io/badge/core%20coverage-99%25-10b981)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)

---

## 1. Problem

City air quality is usually published as a single number for an entire metro area. That hides the
facts that matter to a person deciding what to do right now:

- Pollution varies sharply **between neighbourhoods** (a park vs. a traffic junction).
- The **route** you take changes how much you inhale, and the fastest route is often the dirtiest.
- Pollution follows a **daily cycle**; timing outdoor activity can cut exposure substantially.
- **Sensitive groups** (asthma, elderly, children, athletes) need different guidance.
- People notice **local events** (waste burning, construction dust) long before any sensor network does.

## 2. Solution

| Need                     | AeroPulse feature                                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Street-level picture     | Interactive map with an interpolated AQI heat grid and 9 modelled zones per city                                               |
| Lower-exposure travel    | Route planner comparing **fastest vs. cleanest** candidates by inhaled PM2.5 dose, using a Pareto filter (time, dose, hazards) |
| Better timing            | 24-hour outlook highlighting the lowest- and highest-exposure two-hour windows                                                 |
| Personalised guidance    | Health profiles adjust sensitivity thresholds and breathing rates                                                              |
| Community signal         | Report local hazards; they immediately raise modelled pollution and re-rank routes                                             |
| Plain-language answers   | Offline assistant grounded in the dashboard numbers, with optional server-side Gemini rephrasing                               |
| Works on bad connections | Every live source has a deterministic simulated fallback; the UI never blocks on the network                                   |

Cities: **Bengaluru, Delhi, Mumbai, London, New York.**

## 3. Architecture

```
src/
├── App.tsx                 # State container: wires hooks to presentational components
├── main.tsx                # Entry point (StrictMode + top-level error boundary)
├── config/constants.ts     # Every threshold and limit in one auditable place
├── types/airQuality.ts     # Domain types
├── data/cityPresets.ts     # Cities and illustrative zones
├── hooks/                  # useAirQuality, useRouteCandidates, useHazardReports, useTheme
├── services/apiClient.ts   # Open-Meteo + OSRM client: cache, de-dup, back-off, validation, fallback
├── utils/                  # Pure, framework-free logic (100% unit-tested)
│   ├── aqiEngine.ts        #   AQI, spatial field, simulation, exposure dose
│   ├── routing.ts          #   Pareto frontier and route choice
│   ├── insights.ts         #   Grounded assistant answers
│   ├── hazards.ts          #   Report expiry, cooldown, capacity rules
│   ├── security.ts         #   Sanitisation, validation, safe storage
│   └── format.ts           #   Time-zone-aware formatting
└── components/             # Small, memoised, accessible UI components
api/assistant.js            # Vercel function: hardened Gemini proxy (key never reaches the browser)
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

## 5. Quality

| Area              | What we do                                                                                                                                                                                                                                                     |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Testing**       | 85 unit tests (`node:test`) over the compiled TypeScript core, ~99.7 % line coverage; 19 server tests for the API (guards, origin checks, rate limiting, upstream errors, key isolation). CI runs on Node 20 and 22.                                           |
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
