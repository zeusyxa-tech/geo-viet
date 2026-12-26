const ALLOWED_ORIGINS = new Set([
  "https://zeusyxa-tech.github.io",
]);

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
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    "vary": "Origin",
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const allowedOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : null;

    if (origin && !allowedOrigin) {
      return json({ error: "origin_not_allowed" }, 403);
    }

    if (request.method === "OPTIONS") {
      if (!allowedOrigin) return json({ error: "origin_required" }, 403);
      return new Response(null, { status: 204, headers: corsHeaders(allowedOrigin) });
    }

    const headers = allowedOrigin ? corsHeaders(allowedOrigin) : {};

    if (url.pathname === "/health" && request.method === "GET") {
      let database = "unavailable";
      if (env.DB) {
        try {
          await env.DB.prepare("SELECT 1 AS ok").first();
          database = "connected";
        } catch {
          database = "error";
        }
      }
      return json({ ok: database === "connected", service: "geo-viet-api", database }, database === "connected" ? 200 : 503, headers);
    }

    if (url.pathname === "/" && request.method === "GET") {
      return json({ service: "geo-viet-api", message: "GEO Viet API is running. See /health." }, 200, headers);
    }

    return json({ error: "not_found" }, 404, headers);
  },
};
