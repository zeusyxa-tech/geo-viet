# Phase 2 — Secure analytics integration architecture

## Status

Architecture proposal only. No Google account is connected, no credentials are stored, and no live analytics data is available yet. The existing GitHub Pages dashboard remains unchanged and continues to work with CSV imports.

## Recommended deployment

Keep the public website on GitHub Pages. Add a small server-side API on **Cloudflare Workers** and Cloudflare D1:

- GitHub Pages: public bilingual UI; never stores OAuth client secrets or refresh tokens.
- Cloudflare Worker: OAuth callback, token refresh, read-only Google API requests, and JSON responses to the dashboard.
- Cloudflare secrets: Google OAuth client secret and token-encryption key. Never commit these values.
- Cloudflare D1: encrypted refresh-token records and minimal connection metadata. Do not store raw analytics exports.
- Browser: receives short-lived application session state and aggregated metrics only.

This is the proposed default because it avoids migrating the existing static site. It requires a Cloudflare account and a small one-time setup.

## Data sources and permissions

### Google Search Console

Use the Search Console API with read-only scope:

- `https://www.googleapis.com/auth/webmasters.readonly`
- Query search analytics for the verified property that the user explicitly selects.
- Display clicks, impressions, CTR, and average position by date/query/page/device/country where available.
- Search Console API data is not a guarantee of complete or real-time coverage.

### Google Analytics 4

Use the Google Analytics Data API with:

- `https://www.googleapis.com/auth/analytics.readonly`
- Query sessions, users, landing pages, source/medium, and referral traffic for the selected GA4 property.
- Classify AI referrals heuristically from source/medium values (for example chatgpt, perplexity, copilot); show the source values so the user can correct classification.
- Do not claim that referral sessions represent every AI answer or citation.

### Bing Webmaster Tools

Treat as a later connector. Use the official API and a separate user-authorized credential flow only after Google integration is stable. Do not scrape account pages.

## Proposed API contract

All routes are served from the Worker origin and require an authenticated dashboard session:

- `GET /auth/google/start` — begin OAuth authorization with state + PKCE.
- `GET /auth/google/callback` — validate state, exchange code server-side, encrypt refresh token.
- `GET /api/status` — return connected/disconnected status and selected property names, never tokens.
- `GET /api/gsc/summary?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD` — aggregated Search Console metrics.
- `GET /api/ga4/summary?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD` — aggregated Analytics metrics.
- `POST /auth/disconnect` — revoke/delete stored credentials and session.
- `GET /health` — non-sensitive service health.

The Worker must validate dates, allow only configured origins, apply rate limits, avoid reflecting arbitrary Google API URLs, and return sanitized error messages. No endpoint may accept Google access tokens from arbitrary browser requests.

## Security requirements

- OAuth authorization code flow with PKCE and validated `state`; exact redirect URI allowlist.
- Request only read-only scopes. No Search Console or Analytics write permissions.
- Store client secret and encryption key as Worker secrets; never in GitHub Pages, repository files, HTML, or JavaScript.
- Encrypt refresh tokens at rest; never log access/refresh tokens or authorization codes.
- Secure, HttpOnly, SameSite cookies; CSRF protection; short session lifetime.
- Restrict CORS to the production site origin.
- Provide disconnect/revoke and data deletion behavior.
- Never commit real credentials, service-account JSON, cookies, or exported personal data.
- Do not expose private query data in public pages or shared dashboard URLs.

## AI bot visits vs AI citations

These are different measurements:

- Bot visits require server/CDN request logs or a controlled edge logging layer. Browser JavaScript cannot reliably see crawlers that do not execute JavaScript. Verify bot identity before counting it; user-agent strings alone can be spoofed.
- AI referrals can be estimated from GA4 source/medium data.
- AI citations require a separate repeatable prompt/query monitoring process and manual or externally verified evidence. A bot visit is not a citation, and a referral is not proof of a citation.

## Implementation sequence

1. Confirm that a Cloudflare account is available and approve Cloudflare Workers + D1 as the backend.
2. Create the Worker and D1 schema; deploy a health endpoint with no secrets.
3. Configure a Google Cloud project, enable Search Console API and Google Analytics Data API, and create OAuth credentials.
4. Add OAuth callback, encrypted token storage, session protection, and disconnect.
5. Add read-only GSC and GA4 summary endpoints.
6. Add dashboard connection status, date range, property selection, and charts.
7. Add tests for OAuth state/PKCE, authorization failures, date validation, CORS, rate limiting, and token redaction.
8. Add Bing and verified edge bot analytics only after the Google path is stable.

## Current limitation / required owner action

No Google OAuth credentials or Cloudflare account access have been supplied. Therefore this branch intentionally contains architecture and security requirements only. Do not label the dashboard as connected until a real OAuth flow succeeds and live API data is returned.
