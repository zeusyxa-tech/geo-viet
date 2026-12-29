import test from "node:test";
import assert from "node:assert/strict";
import worker, { fromB64, toSearchConsoleDate, isAllowedGoogleProfile } from "../src/index.js";

const env = {
  DB: {
    prepare(sql) {
      if (sql === "SELECT 1 AS ok") return { first: async () => ({ ok: 1 }) };
      if (sql.includes("SELECT user_id FROM api_sessions") || sql.includes("DELETE FROM oauth_exchange_codes WHERE code_hash = ? AND expires_at > ? RETURNING user_id")) return { bind: () => ({ first: async () => null }) };
      throw new Error("Unexpected SQL: " + sql);
    },
  },
};

test("health reports service and database status", async () => {
  const response = await worker.fetch(new Request("https://api.example/health"), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, service: "geo-viet-api", database: "connected" });
});

test("allows CORS only for the production GitHub Pages origin", async () => {
  const response = await worker.fetch(new Request("https://api.example/", {
    headers: { Origin: "https://zeusyxa-tech.github.io" },
  }), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), "https://zeusyxa-tech.github.io");
});

test("rejects unapproved browser origins", async () => {
  const response = await worker.fetch(new Request("https://api.example/health", {
    headers: { Origin: "https://attacker.example" },
  }), env);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "origin_not_allowed" });
});

test("rejects preflight requests without an approved origin", async () => {
  const response = await worker.fetch(new Request("https://api.example/anything", { method: "OPTIONS" }), env);
  assert.equal(response.status, 403);
});

test("returns not found for unimplemented routes", async () => {
  const response = await worker.fetch(new Request("https://api.example/api/gsc/summary"), env);
  assert.equal(response.status, 404);
});

test("does not start OAuth until secrets and callback are configured", async () => {
  const response = await worker.fetch(new Request("https://api.example/auth/google/start"), env);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "oauth_not_configured" });
});

test("protects session status endpoint", async () => {
  const response = await worker.fetch(new Request("https://api.example/auth/session"), env);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "unauthorized" });
});

test("OAuth exchange response includes credentialed CORS headers", async () => {
  const response = await worker.fetch(new Request("https://api.example/auth/google/exchange", {
    method: "POST",
    headers: { Origin: "https://zeusyxa-tech.github.io", "content-type": "application/json" },
    body: JSON.stringify({ code: "x".repeat(48) }),
  }), env);
  assert.equal(response.headers.get("access-control-allow-origin"), "https://zeusyxa-tech.github.io");
  assert.equal(response.status, 400);
});


test("decodes unpadded Base64URL values", () => {
  // 0xfb 0xff encodes as -_8 in unpadded Base64URL.
  assert.deepEqual([...fromB64("-_8")], [0xfb, 0xff]);
});

test("protects Google Search Console report endpoint", async () => {
  const response = await worker.fetch(new Request("https://api.example/api/gsc/performance?siteUrl=https%3A%2F%2Fexample.com%2F", {
    headers: { Authorization: "Bearer " + "x".repeat(48) },
  }), env);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "unauthorized" });
});

test("protects Google Analytics 4 report endpoint", async () => {
  const response = await worker.fetch(new Request("https://api.example/api/ga4/report?propertyId=123456789", {
    headers: { Authorization: "Bearer " + "x".repeat(48) },
  }), env);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "unauthorized" });
});


test("converts relative dates to Search Console Pacific calendar dates", () => {
  const now = new Date("2026-12-29T12:00:00.000Z");
  assert.equal(toSearchConsoleDate("today", now), "2026-12-29");
  assert.equal(toSearchConsoleDate("yesterday", now), "2026-12-28");
  assert.equal(toSearchConsoleDate("28daysAgo", now), "2026-12-01");
  assert.equal(toSearchConsoleDate("2026-12-15", now), "2026-12-15");
});

test("Google OAuth allowlist rejects missing configuration", () => {
  assert.equal(isAllowedGoogleProfile({ sub: "123", email: "owner@example.com", email_verified: true }, ""), false);
  assert.equal(isAllowedGoogleProfile({ sub: "123" }, undefined), false);
});

test("Google OAuth allowlist accepts only verified matching email or exact subject", () => {
  assert.equal(isAllowedGoogleProfile({ sub: "123", email: "OWNER@example.com", email_verified: true }, "owner@example.com"), true);
  assert.equal(isAllowedGoogleProfile({ sub: "123", email: "owner@example.com", email_verified: false }, "owner@example.com"), false);
  assert.equal(isAllowedGoogleProfile({ sub: "123", email: "other@example.com", email_verified: true }, "owner@example.com"), false);
  assert.equal(isAllowedGoogleProfile({ sub: "123", email: "other@example.com" }, "123"), true);
});
