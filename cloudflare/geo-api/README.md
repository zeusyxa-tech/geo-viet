# GEO Viet API — Cloudflare Worker

Backend foundation for GEO Viet Phase 2. The Worker is isolated from the public GitHub Pages frontend.

## Implemented

- `GET /health`: checks the D1 binding.
- `GET /auth/google/start`: starts Google OAuth authorization-code flow with PKCE S256 and a short-lived, hashed state.
- `GET /auth/google/callback`: validates state, exchanges the code, checks the Google identity against `ALLOWED_USERS`, then encrypts and stores only an approved refresh token in D1.
- `POST /auth/google/exchange`: exchanges a short-lived, single-use callback code for a one-hour API bearer token.
- `GET /auth/session`: validates the bearer token.
- `POST /auth/disconnect`: revokes the Google refresh token when possible and always removes local connection, session, and exchange-code records.
- `GET /api/gsc/performance`: returns aggregate Search Console totals separately from the top 25 query rows.
- `GET /api/ga4/report`: returns source rows and GA4 `TOTAL` metric aggregation.
- Exact-origin CORS allowlist for `https://zeusyxa-tech.github.io`.

Only read-only Search Console and Analytics scopes are requested, plus OpenID identity scopes. Google refresh tokens are encrypted at rest; one-time exchange codes and API bearer tokens are stored as SHA-256 hashes.

## D1 migrations

The database must have both migrations applied, in order:

1. `0001_initial.sql`
2. `0002_oauth_sessions.sql`

For the existing Cloudflare D1 database, apply the new migration from the Cloudflare D1 Console by running the statements in `migrations/0002_oauth_sessions.sql` (or use Wrangler migrations after configuring the database).

## Required Worker secrets and variables

Configure these in Cloudflare Worker Settings, not in GitHub:

- Secret `GOOGLE_CLIENT_ID`: OAuth Web application client ID.
- Secret `GOOGLE_CLIENT_SECRET`: OAuth Web application client secret.
- Secret `TOKEN_ENCRYPTION_KEY`: base64-encoded cryptographically random 32-byte key.
- Variable `GOOGLE_REDIRECT_URI`: `https://geo-viet-api.tranducanh-quanta.workers.dev/auth/google/callback`.
- Variable `ALLOWED_USERS`: comma-separated exact Google email addresses and/or Google `sub` identifiers allowed to connect. Email entries require Google to report `email_verified: true`. **This variable is required; OAuth fails closed when it is missing.** Add only the account(s) you control.

Generate a key securely in a trusted local terminal with:

```bash
openssl rand -base64 32
```

Paste its output directly into the Cloudflare secret field. Never paste it into chat, GitHub, source files, or screenshots. Keep a secure backup because losing the key makes stored refresh tokens undecryptable.

## OAuth client configuration

Create a Google OAuth Client ID of type **Web application** only after the Worker code and migrations are deployed. Add the exact redirect URI above under Authorized redirect URIs. Keep the consent screen in Testing and add each intended personal Google account as a test user. The OAuth account must also match `ALLOWED_USERS` in Cloudflare.

## Browser flow and current limitations

The callback redirects to the dashboard with a one-time code in the URL fragment. The frontend must POST that code to `/auth/google/exchange`, keep the returned bearer token in memory, and send it as `Authorization: Bearer ...` for protected API calls. Do not persist bearer tokens in localStorage. A reload requires reconnecting until a same-site session architecture is introduced.

The bearer token is short-lived (one hour). Refresh-token storage is encrypted using AES-GCM. OAuth exchange codes are consumed atomically with `DELETE ... RETURNING`, so a code can create at most one session. The dashboard includes a Google disconnect control.

## Local tests

Node.js 22+:

```bash
npm test
node --check src/index.js
```
