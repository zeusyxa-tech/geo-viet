const ALLOWED_ORIGINS = new Set(["https://zeusyxa-tech.github.io"]);
const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO = "https://openidconnect.googleapis.com/v1/userinfo";
const SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/webmasters.readonly",
  "https://www.googleapis.com/auth/analytics.readonly",
];
const FRONTEND_CALLBACK = "https://zeusyxa-tech.github.io/geo-viet/growth-dashboard.html";
const GOOGLE_REVOKE = "https://oauth2.googleapis.com/revoke";

export function isAllowedGoogleProfile(profile, allowlist = "") {
  const entries = String(allowlist || "").split(",").map(value => value.trim()).filter(Boolean);
  if (!entries.length || !profile?.sub) return false;
  if (entries.includes(profile.sub)) return true;
  const email = String(profile.email || "").trim().toLowerCase();
  return profile.email_verified === true && Boolean(email) && entries.some(value => value.includes("@") && value.toLowerCase() === email);
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}
function corsHeaders(origin) {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type, authorization",
    "access-control-allow-credentials": "true",
    "access-control-max-age": "86400",
    "vary": "Origin",
  };
}
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
export function fromB64(value) {
  // Stored ciphertext uses unpadded Base64URL, not standard Base64.
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}
async function sha256(value) {
  return b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}
async function encryptionKey(env) {
  if (!env.TOKEN_ENCRYPTION_KEY) throw new Error("encryption_not_configured");
  const raw = fromB64(env.TOKEN_ENCRYPTION_KEY);
  if (raw.length !== 32) throw new Error("invalid_encryption_key");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function encrypt(value, env) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await encryptionKey(env);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(value));
  return `${b64url(iv)}.${b64url(ciphertext)}`;
}
async function decrypt(value, env) {
  const [iv, ciphertext] = value.split(".");
  const key = await encryptionKey(env);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(iv) }, key, fromB64(ciphertext));
  return new TextDecoder().decode(plain);
}
function randomToken(bytes = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}
async function saveSession(db, userId) {
  const token = randomToken();
  const now = Math.floor(Date.now() / 1000);
  await db.prepare("INSERT INTO api_sessions (session_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256(token), userId, now + 3600, now).run();
  return token;
}
async function authenticate(request, env) {
  const match = /^Bearer ([A-Za-z0-9_-]{40,})$/.exec(request.headers.get("Authorization") || "");
  if (!match) return null;
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare("SELECT user_id FROM api_sessions WHERE session_hash = ? AND expires_at > ?")
    .bind(await sha256(match[1]), now).first();
  return row?.user_id || null;
}
async function startGoogleOAuth(env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_REDIRECT_URI || !env.TOKEN_ENCRYPTION_KEY || !env.ALLOWED_USERS) {
    return json({ error: "oauth_not_configured" }, 503);
  }
  const state = randomToken();
  const verifier = randomToken(48);
  const challenge = await sha256(verifier);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare("INSERT INTO oauth_states (state_hash, code_verifier_ciphertext, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256(state), await encrypt(verifier, env), now + 600, now).run();
  const url = new URL(GOOGLE_AUTH);
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.GOOGLE_REDIRECT_URI,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  return Response.redirect(url.toString(), 302);
}
async function googleCallback(request, env) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  if (!state || !code || url.searchParams.has("error")) return json({ error: "oauth_callback_invalid" }, 400);
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare("SELECT state_hash, code_verifier_ciphertext FROM oauth_states WHERE state_hash = ? AND expires_at > ?")
    .bind(await sha256(state), now).first();
  if (!row) return json({ error: "oauth_state_invalid_or_expired" }, 400);
  await env.DB.prepare("DELETE FROM oauth_states WHERE state_hash = ?").bind(row.state_hash).run();
  const verifier = await decrypt(row.code_verifier_ciphertext, env);
  const tokenResponse = await fetch(GOOGLE_TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: env.GOOGLE_REDIRECT_URI, grant_type: "authorization_code", code_verifier: verifier,
    }),
  });
  if (!tokenResponse.ok) return json({ error: "google_token_exchange_failed" }, 502);
  const tokens = await tokenResponse.json();
  if (!tokens.refresh_token || !tokens.access_token) return json({ error: "google_refresh_token_missing_revoke_and_reconnect" }, 400);
  const profileResponse = await fetch(GOOGLE_USERINFO, { headers: { Authorization: `Bearer ${tokens.access_token}` } });
  if (!profileResponse.ok) return json({ error: "google_profile_fetch_failed" }, 502);
  const profile = await profileResponse.json();
  if (!profile.sub) return json({ error: "google_account_id_missing" }, 502);
  if (!isAllowedGoogleProfile(profile, env.ALLOWED_USERS)) {
    try { await fetch(GOOGLE_REVOKE, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: tokens.refresh_token || tokens.access_token }) }); } catch { /* Best-effort revocation; never persist an unapproved account. */ }
    return json({ error: "google_account_not_allowed" }, 403);
  }
  const now2 = Math.floor(Date.now() / 1000);
  await env.DB.prepare(`INSERT INTO google_connections (id, user_id, refresh_token_ciphertext, token_key_version, scopes, connected_at, updated_at)
    VALUES (?, ?, ?, 'v1', ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET refresh_token_ciphertext=excluded.refresh_token_ciphertext,
    scopes=excluded.scopes, updated_at=excluded.updated_at`)
    .bind(crypto.randomUUID(), profile.sub, await encrypt(tokens.refresh_token, env), SCOPES.join(" "), now2, now2).run();
  const exchangeCode = randomToken();
  await env.DB.prepare("INSERT INTO oauth_exchange_codes (code_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256(exchangeCode), profile.sub, now2 + 120, now2).run();
  return Response.redirect(`${FRONTEND_CALLBACK}#google_oauth_code=${encodeURIComponent(exchangeCode)}`, 302);
}

async function getGoogleAccessToken(env, userId) {
  const connection = await env.DB.prepare(
    "SELECT refresh_token_ciphertext FROM google_connections WHERE user_id = ?"
  ).bind(userId).first();
  if (!connection?.refresh_token_ciphertext) throw new Error("google_not_connected");
  const refreshToken = await decrypt(connection.refresh_token_ciphertext, env);
  const response = await fetch(GOOGLE_TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!response.ok) {
    // Do not expose Google's response body or token-related details to the browser.
    throw new Error(response.status === 400 || response.status === 401
      ? "google_reauthorization_required" : "google_token_refresh_failed");
  }
  const tokens = await response.json();
  if (!tokens.access_token) throw new Error("google_access_token_missing");
  return tokens.access_token;
}

function validDate(value) {
  if (typeof value !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function toSearchConsoleDate(value, now = new Date()) {
  if (validDate(value)) return value;
  const match = /^(today|yesterday|([0-9]+)daysAgo)$/.exec(value);
  if (!match) throw new Error("invalid_search_console_date");
  const offset = match[1] === "today" ? 0 : match[1] === "yesterday" ? 1 : Number(match[2]);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const get = (type) => Number(parts.find(part => part.type === type).value);
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day") - offset)).toISOString().slice(0, 10);
}

function reportDates(url) {
  const startDate = url.searchParams.get("startDate") || "28daysAgo";
  const endDate = url.searchParams.get("endDate") || "yesterday";
  const relative = (value) => /^(today|yesterday|[0-9]+daysAgo)$/.test(value);
  if (!(validDate(startDate) || relative(startDate)) || !(validDate(endDate) || relative(endDate))) {
    return null;
  }
  return { startDate, endDate };
}
async function googleApiJson(url, accessToken, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error("google_api_access_denied");
    if (response.status === 400) throw new Error("google_api_invalid_request");
    throw new Error("google_api_unavailable");
  }
  return response.json();
}
async function googleDataRoute(request, env, headers, kind) {
  const userId = await authenticate(request, env);
  if (!userId) return json({ error: "unauthorized" }, 401, headers);
  const url = new URL(request.url);
  const dates = reportDates(url);
  if (!dates) return json({ error: "invalid_date_range" }, 400, headers);
  if (kind === "gsc") {
    const siteUrl = url.searchParams.get("siteUrl") || "";
    if (!siteUrl || siteUrl.length > 2048 || !(siteUrl.startsWith("https://") || siteUrl.startsWith("sc-domain:")) || /\s/.test(siteUrl)) {
      return json({ error: "invalid_site_url" }, 400, headers);
    }
    const accessToken = await getGoogleAccessToken(env, userId);
    const endpoint = "https://www.googleapis.com/webmasters/v3/sites/" +
      encodeURIComponent(siteUrl) + "/searchAnalytics/query";
    // Search Console requires absolute YYYY-MM-DD dates; unlike GA4 it does not accept
    // relative values such as 28daysAgo or yesterday.
    const searchDates = {
      startDate: toSearchConsoleDate(dates.startDate),
      endDate: toSearchConsoleDate(dates.endDate),
    };
    const [aggregateData, queryData] = await Promise.all([
      googleApiJson(endpoint, accessToken, { ...searchDates, type: "web" }),
      googleApiJson(endpoint, accessToken, { ...searchDates, dimensions: ["query"], rowLimit: 25, type: "web" }),
    ]);
    const aggregate = (aggregateData.rows || [])[0] || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
    return json({ ok: true, source: "google_search_console", ...searchDates, totals: aggregate, rows: queryData.rows || [] }, 200, headers);
  }
  const propertyId = url.searchParams.get("propertyId") || "";
  if (!/^[0-9]{4,20}$/.test(propertyId)) return json({ error: "invalid_property_id" }, 400, headers);
  const accessToken = await getGoogleAccessToken(env, userId);
  const endpoint = "https://analyticsdata.googleapis.com/v1beta/properties/" +
    propertyId + ":runReport";
  const dateRanges = [{ startDate: dates.startDate, endDate: dates.endDate }];
  const aiSourcePattern = "chatgpt|openai|perplexity|gemini|bard|copilot|bingchat|claude|you\\.com|youcom|phind|poe|meta\\.ai|deepseek|grok|x\\.com|mistral";
  const [data, aiData] = await Promise.all([
    googleApiJson(endpoint, accessToken, {
      dateRanges,
      dimensions: [{ name: "sessionSourceMedium" }],
      metrics: [{ name: "sessions" }, { name: "totalUsers" }, { name: "screenPageViews" }],
      metricAggregations: ["TOTAL"],
      limit: "25",
    }),
    googleApiJson(endpoint, accessToken, {
      dateRanges,
      dimensions: [{ name: "sessionSourceMedium" }],
      metrics: [{ name: "sessions" }],
      dimensionFilter: {
        filter: {
          fieldName: "sessionSourceMedium",
          stringFilter: { matchType: "PARTIAL_REGEXP", value: aiSourcePattern, caseSensitive: false },
        },
      },
      limit: "100",
    }),
  ]);
  return json({ ok: true, source: "google_analytics_4", ...dates, rows: data.rows || [], totals: data.totals || [], aiRows: aiData.rows || [] }, 200, headers);
}

async function disconnectGoogle(request, env, headers) {
  const userId = await authenticate(request, env);
  if (!userId) return json({ error: "unauthorized" }, 401, headers);
  const connection = await env.DB.prepare("SELECT refresh_token_ciphertext FROM google_connections WHERE user_id = ?").bind(userId).first();
  let revoked = false;
  if (connection?.refresh_token_ciphertext) {
    try {
      const refreshToken = await decrypt(connection.refresh_token_ciphertext, env);
      const response = await fetch(GOOGLE_REVOKE, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: refreshToken }) });
      revoked = response.ok;
    } catch { /* Local deletion must proceed even if Google revocation is unavailable. */ }
  }
  await env.DB.prepare("DELETE FROM google_connections WHERE user_id = ?").bind(userId).run();
  await env.DB.prepare("DELETE FROM api_sessions WHERE user_id = ?").bind(userId).run();
  await env.DB.prepare("DELETE FROM oauth_exchange_codes WHERE user_id = ?").bind(userId).run();
  return json({ ok: true, revoked }, 200, headers);
}

async function exchangeOAuthCode(request, env, headers) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400, headers); }
  if (typeof body.code !== "string" || body.code.length < 40 || body.code.length > 200) return json({ error: "invalid_exchange_code" }, 400, headers);
  const hash = await sha256(body.code);
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare("DELETE FROM oauth_exchange_codes WHERE code_hash = ? AND expires_at > ? RETURNING user_id")
    .bind(hash, now).first();
  if (!row) return json({ error: "exchange_code_invalid_or_expired" }, 400, headers);
  const session = await saveSession(env.DB, row.user_id);
  return json({ ok: true, session_token: session, expires_in: 3600 }, 200, headers);
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const allowedOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : null;
    if (origin && !allowedOrigin) return json({ error: "origin_not_allowed" }, 403);
    if (request.method === "OPTIONS") {
      if (!allowedOrigin) return json({ error: "origin_required" }, 403);
      return new Response(null, { status: 204, headers: corsHeaders(allowedOrigin) });
    }
    const headers = allowedOrigin ? corsHeaders(allowedOrigin) : {};
    try {
      if (url.pathname === "/health" && request.method === "GET") {
        let database = "unavailable";
        if (env.DB) { try { await env.DB.prepare("SELECT 1 AS ok").first(); database = "connected"; } catch { database = "error"; } }
        return json({ ok: database === "connected", service: "geo-viet-api", database }, database === "connected" ? 200 : 503, headers);
      }
      if (url.pathname === "/" && request.method === "GET") return json({ service: "geo-viet-api", message: "GEO Viet API is running. See /health." }, 200, headers);
      if (url.pathname === "/auth/google/start" && request.method === "GET") return await startGoogleOAuth(env);
      if (url.pathname === "/auth/google/callback" && request.method === "GET") {
        if (!env.GOOGLE_CLIENT_SECRET) return json({ error: "oauth_not_configured" }, 503, headers);
        return await googleCallback(request, env);
      }
      if (url.pathname === "/auth/google/exchange" && request.method === "POST") return await exchangeOAuthCode(request, env, headers);
      if (url.pathname === "/auth/disconnect" && request.method === "POST") return await disconnectGoogle(request, env, headers);
      if (url.pathname === "/api/gsc/performance" && request.method === "GET") return await googleDataRoute(request, env, headers, "gsc");
      if (url.pathname === "/api/ga4/report" && request.method === "GET") return await googleDataRoute(request, env, headers, "ga4");
      if (url.pathname === "/auth/session" && request.method === "GET") {
        const userId = await authenticate(request, env);
        return userId ? json({ ok: true, connected: true }, 200, headers) : json({ error: "unauthorized" }, 401, headers);
      }
      return json({ error: "not_found" }, 404, headers);
    } catch (error) {
      console.error("geo-viet-api request failed", error);
      const safeStatuses = {
        google_not_connected: 409,
        google_reauthorization_required: 401,
        google_token_refresh_failed: 502,
        google_access_token_missing: 502,
        google_api_access_denied: 403,
        google_api_invalid_request: 400,
        google_api_unavailable: 502,
      };
      const safeError = error.message === "encryption_not_configured" || error.message === "invalid_encryption_key"
        ? error.message
        : (Object.hasOwn(safeStatuses, error.message) ? error.message : "internal_error");
      return json({ error: safeError }, safeStatuses[error.message] || 500, headers);
    }
  },
};
