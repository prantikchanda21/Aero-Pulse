# Security model

## Threat summary

AeroPulse is a static single-page app plus one optional serverless function. It has no accounts and no shared
database, so the main risks are: injected markup, malicious or malformed third-party API responses, abuse of the
AI proxy (cost and prompt injection) and leakage of the API key.

## Controls

### Browser / transport (vercel.json)

| Header                                            | Purpose                                                                           |
| ------------------------------------------------- | --------------------------------------------------------------------------------- |
| `Content-Security-Policy`                         | `script-src 'self'`, allow-listed `connect-src`/`img-src`, no objects, no framing |
| `Strict-Transport-Security`                       | 2-year HSTS with subdomains and preload                                           |
| `X-Frame-Options` / `frame-ancestors`             | Clickjacking protection                                                           |
| `Cross-Origin-Opener-Policy` / `-Resource-Policy` | Process isolation and cross-origin read protection                                |
| `Permissions-Policy`                              | Camera, microphone, geolocation, payment, USB disabled                            |
| `Referrer-Policy`, `nosniff`                      | Minimise leakage and MIME confusion                                               |

### Client

- **No secrets in the bundle.** Only the server function reads `GEMINI_API_KEY`.
- **Sanitisation** (`utils/security.ts`): free text strips tags and control characters and is length-capped.
  React escapes all rendered text; there is no `dangerouslySetInnerHTML`.
- **Validated storage**: `localStorage` hazards are schema-checked (types, coordinate range, known category,
  not future-dated, not expired), capped at 20 and re-sanitised on every read.
- **Validated network data** (`services/apiClient.ts`): every numeric field passes `numeric()` (finite, clamped
  to physical bounds), coordinates pass `coord()`, payload sizes are bounded, and responses are fetched with
  `credentials: 'omit'` and a 4 s timeout.
- **Abuse limits**: 10 s cooldown and 20 active reports per device; manual refresh throttled to once per 5 s.

### Server (`api/assistant.js`)

- Accepts only `POST` with `application/json`, body ≤ 16 KB, and an `Origin` that exactly matches the host
  (parsed with `URL`, so look-alike domains fail).
- Strict schema: question ≤ 300 chars, context ≤ 6 000 chars, control characters stripped.
- Model id must match `^gemini-[A-Za-z0-9._-]+$` and is URL-encoded.
- Rate limits: 5 requests/min per client (client IP is SHA-256 hashed, never stored raw) and 30/min globally,
  with `Retry-After` on 429.
- 4 s upstream timeout, output capped at 1 500 chars, "thought" parts dropped.
- Generic error bodies only; upstream error details are never returned.
- System prompt instructs the model to treat all user and context content as data, not instructions.

## Known limitations

- Rate limiting is per warm serverless instance, not distributed. Use Vercel Firewall or a durable store for a
  public launch.
- The dashboard context sent to Gemini is client-supplied and not independently authenticated. Prompt-level
  defences reduce but cannot eliminate prompt injection.
- Map tile requests reveal IP address and viewed area to the OpenStreetMap tile servers.
- Hazard reports are unverified and device-local.
