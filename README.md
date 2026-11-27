# AeroPulse
A Vercel-targeted React 18 / TypeScript / Vite dashboard for indicative urban pollution and exposure comparisons. No required API keys.

## Start locally
Install Node.js 22 and run `npm install`, then `npm run dev`. Run `npm run build` for production compilation and `npm run preview` to preview the build.

## Deploy on Vercel
1. Extract this ZIP. Upload the **contents** of the AeroPulse folder to a GitHub repository (package.json must be in its root).
2. In Vercel choose Add New > Project and import the repository.
3. Select Vite, install command `npm install`, build command `npm run build`, output `dist`. No environment variables required.
4. Deploy. Alternatively use `npx vercel --prod` from the project folder after installing dependencies.

## What works in the source
Five city presets with nine named zones each, a local-first pollution grid, PM2.5/PM10 indicative AQI, Open-Meteo hourly and current weather data, OSRM driving alternatives, mode-adjusted exposure dose, 24-hour activity windows, contextual offline assistant, optional OpenAI/Gemini requests, device-local hazard reports with expiry and submission limits, theme and mobile tabs. Public API requests have 4s timeouts, caching, deduplication and failure backoff. The map remains usable as an overlay if tiles fail. Internet is needed for the first download of the website; no service worker is included.

## Scientific and deployment limitations
- Open-Meteo provides modelled regional pollution, not street-level measurements. Neighborhood factors and IDW estimates are illustrative assumptions. Offline values are deterministic scenarios, not observed conditions or validated forecasts.
- The displayed US particulate AQI proxy applies PM breakpoints to hourly concentrations; official AQI requires pollutant-specific averaging and additional subindices. CPCB particulate breakpoints are available in the engine but not surfaced in the UI. Gas pollutant concentrations are shown separately.
- OSRM public demo routing returns driving alternatives, not pedestrian/cycle-specific routes. Walking and cycling times use estimated speeds. Simulated routes are straight waypoint segments and must never be used for navigation. Hazard changes re-rank available candidates, not a road-network-wide reroute. Clean and fast may coincide, and hazard penalties may select a path with higher dose. The signed dose difference is shown.
- Reports are local to the browser, not shared across users. Client-side cooldown/storage limits are not server-side abuse controls. A production shared deployment needs authenticated ingestion, moderation, geospatial storage, server-enforced limits and privacy controls.
- Optional API keys use sessionStorage, which is not a secure vault. Provider CORS, model access and billing may prevent requests; deterministic answers remain available. A production deployment should use an authenticated server-side proxy, and enforce server-side quotas. Questions and dashboard context go to the chosen provider only when enhancement is enabled and a question is submitted.
- Public endpoint terms, quotas, availability, medical advice and scientific validity must be reviewed before production/public health use. No zero-failure guarantee is possible.

## Verification performed
The dependency-free TypeScript engine, city data, API client and security utilities passed strict compilation with TypeScript 5.8.3. Core smoke tests ran for all five cities. Full Vite build, React/Leaflet type checking with real dependencies, browser interaction, API reachability and Vercel deployment were not verified in the offline authoring environment. After npm install run `npm run build` and test the online/offline workflows on mobile and desktop.

To repeat core tests on Linux/macOS from the project directory:
```
npx tsc --strict --target ES2022 --module commonjs --lib ES2022,DOM --outDir /tmp/aeropulse-core src/types/airQuality.ts src/data/cityPresets.ts src/utils/aqiEngine.ts src/utils/security.ts src/services/apiClient.ts
node tests/core.cjs /tmp/aeropulse-core
```

### Basemap update
Uses standard OpenStreetMap tiles without a key; only the selected zone label is permanently visible. Public tiles are best-effort and subject to https://operations.osmfoundation.org/policies/tiles/ ; use a suitable provider or self-hosted tiles for high traffic.
