# Accessibility

AeroPulse targets **WCAG 2.2 AA**.

## Structure and navigation

- "Skip to dashboard" link is the first focusable element.
- Landmarks: `header`, `main`, labelled `aside`/`section` regions and a labelled mobile `nav`.
- One `h1`; each panel has an `h2` referenced by `aria-labelledby`.
- Every interactive element is a native `button`, `select`, `input`, `textarea` or `a`, so it is reachable and
  operable by keyboard without custom key handling.

## Map alternative

The Leaflet map is not fully keyboard operable, so the same information is available in the **"Accessible
neighborhood readings"** table (zone, AQI and category, PM2.5). Each zone name is a button that selects it or,
in pick mode, sets the route endpoint. The forecast chart likewise has a full hourly data table and a
descriptive label summarising the best and worst windows.

## Forms and dialogs

- All controls have visible or screen-reader labels (`label for`, `aria-label`).
- The hazard report uses the native `<dialog>` modal, giving focus trapping, Escape to close and an inert
  background. Focus returns to the triggering control on close.
- Errors are announced with `role="alert"`; the note field shows a live character count.

## Dynamic content

- Assistant replies use `aria-live="polite"` with `aria-busy` while loading.
- Route results, status notices, telemetry and pick-mode banners use polite live regions.
- Toggle buttons (theme, travel mode, mobile tabs, map pick) expose state through `aria-pressed`.

## Visual design

- AQI colours are always paired with a number and a text category (also exposed to screen readers), so colour
  is never the only signal.
- Light-theme accent colours are darkened to meet 4.5:1 contrast.
- Visible 3 px focus outlines on all interactive elements.
- Respects `prefers-reduced-motion` and `prefers-color-scheme`; supports Windows forced-colours mode.
- Layout reflows to a single column with section tabs below 700 px.
