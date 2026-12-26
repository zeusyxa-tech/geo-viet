import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const env = {
  DB: {
    prepare(sql) {
      assert.equal(sql, "SELECT 1 AS ok");
      return { first: async () => ({ ok: 1 }) };
    },
  },
};

test("health reports service and database status", async () => {
  const response = await worker.fetch(new Request("https://api.example/health"), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    service: "geo-viet-api",
    database: "connected",
  });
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
  const response = await worker.fetch(new Request("https://api.example/anything", {
    method: "OPTIONS",
  }), env);
  assert.equal(response.status, 403);
});

test("returns a not-found response for unimplemented routes", async () => {
  const response = await worker.fetch(new Request("https://api.example/api/gsc/summary"), env);
  assert.equal(response.status, 404);
});
