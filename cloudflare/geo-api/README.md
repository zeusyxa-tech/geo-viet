# GEO Viet API — Cloudflare Worker

This is the isolated backend foundation for Phase 2. It does not change the GitHub Pages site and does not yet implement Google OAuth or analytics endpoints.

## What exists

- Worker entry point with a minimal `/` response and `/health` check.
- Exact-origin CORS allowlist for `https://zeusyxa-tech.github.io`.
- D1 binding and initial schema for short-lived OAuth state and encrypted Google refresh-token storage.
- Node.js tests for health, CORS rejection, and unimplemented routes.

## Prerequisites

- A Cloudflare account.
- Node.js 22 or newer.
- A D1 database named `geo-viet-analytics`.

## Create the D1 database

From this directory:

```bash
npx wrangler@latest d1 create geo-viet-analytics
```

Copy the returned database ID into `wrangler.toml`, replacing `REPLACE_WITH_D1_DATABASE_ID`. Do not commit account credentials or API tokens.

Apply the migration locally first:

```bash
npx wrangler@latest d1 migrations apply geo-viet-analytics --local
```

Run tests:

```bash
npm test
```

Deploy only after the database ID has been configured and the owner has reviewed and approved the deployment:

```bash
npx wrangler@latest d1 migrations apply geo-viet-analytics --remote
npx wrangler@latest deploy
```

## Security status and limitations

- No OAuth routes are implemented yet.
- No Google client ID, client secret, encryption key, API token, or refresh token belongs in this repository.
- D1 currently has schema only; the Worker does not read or write OAuth records.
- `/health` checks the D1 binding and should not be treated as proof of Google connectivity.
- The current CORS allowlist is the production GitHub Pages origin. Add a separate explicit origin only when a reviewed staging site is introduced.
- Do not expose analytics data until an authenticated session and CSRF protections are implemented.

Next implementation step: add Google OAuth authorization-code flow with PKCE, hashed state, encrypted verifier/token storage, secure session cookies, and disconnect/revocation; then add read-only GSC and GA4 endpoints.
