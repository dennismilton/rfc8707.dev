import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { sample, authorize } from "../site/core.mjs";
import { experiment } from "../gateway/experiment.mjs";
import worker from "../gateway/worker.mjs";

const path = "/a/calendar/authorize";
const host = "gateway.example.org";
const fields = {
  response_type: "code",
  client_id: "0123456789abcdef",
  redirect_uri: "https://client.example.org/oauth/one",
  state: "fresh +&ø",
  scope: "read list",
  code_challenge: "A".repeat(43),
  code_challenge_method: "S256",
};
function setting(overrides = {}) {
  const pair = createHash("sha256")
    .update(JSON.stringify([path, fields.client_id, fields.redirect_uri]))
    .digest("hex");
  const start = Date.now() - 1000;
  return JSON.stringify({ pair, start, end: start + 900000, arm: "A", ...overrides });
}
const call = (AB_TEST, changes = {}, route = path) =>
  worker.fetch(
    new Request("https://" + host + route + "?" + new URLSearchParams({ ...fields, ...changes })),
    {
      PUBLIC_HOST: host,
      PRIVATE_PROFILES: JSON.stringify([sample, { ...sample, id: "second" }]),
      DYNAMIC_RULES: JSON.stringify(
        Object.fromEntries(
          ["calendar", "second"].map((id) => [
            id,
            { callbackBase: "https://client.example.org/oauth/", clientIdLength: 16 },
          ]),
        ),
      ),
      LIMITER: { limit: async () => ({ success: true }) },
      AB_TEST,
    },
  );
function target(r) {
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("cache-control"), "no-store");
  return new URL(r.headers.get("location"));
}
test("A and B differ only by resource and log only the group", async (t) => {
  const log = t.mock.method(console, "log", () => {});
  for (const arm of ["A", "B", "B", "A"]) {
    const u = target(await call(setting({ arm })));
    assert.equal(u.origin + u.pathname, sample.authorize);
    assert.equal(
      u.search,
      new URLSearchParams(arm === "A" ? fields : { ...fields, resource: sample.resource })
        .toString()
        .replace(/^/, "?"),
    );
  }
  assert.equal(
    target(await call(setting(), { resource: sample.resource })).searchParams.get("resource"),
    sample.resource,
  );
  assert.deepEqual(
    log.mock.calls.map((c) => c.arguments),
    ["A", "B", "B", "A", "SKIP"].map((a) => ["AB1 " + a]),
  );
});
test("A is isolated by registration and route, retries keep their arm", async (t) => {
  const log = t.mock.method(console, "log", () => {});
  const a = setting();
  const replies = await Promise.all([
    call(a, { state: "another", code_challenge: "B".repeat(43) }),
    call(a, { client_id: "0123456789abcdeZ" }),
    call(a, { redirect_uri: fields.redirect_uri + "2" }),
    call(a, {}, "/a/second/authorize"),
    call(a, { client_id: sample.clientId, redirect_uri: sample.callback }),
  ]);
  assert.deepEqual(
    replies.map((r) => target(r).searchParams.has("resource")),
    [false, true, true, true, true],
  );
  assert.equal(log.mock.calls.length, 1);
});
test("expired, future, oversized, malformed and absent settings leave B intact", async (t) => {
  const log = t.mock.method(console, "log", () => {});
  for (const value of [
    undefined,
    "{",
    "null",
    setting({ pair: "" }),
    setting({ arm: "a" }),
    setting({ start: 0, end: Date.now() + 10000 }),
    setting({ start: 0, end: 100 }),
    setting({ start: Date.now() + 30000 }),
  ]) {
    assert.equal(target(await call(value)).searchParams.get("resource"), sample.resource);
  }
  const url = new URL("https://" + host + path + "?" + new URLSearchParams(fields));
  const redirect = authorize(
    { ...sample, clientId: fields.client_id, callback: fields.redirect_uri },
    url.search.slice(1),
  );
  assert.equal(await experiment(redirect, url, setting({ start: 1, end: 50 }), 50), redirect.location);
  assert.equal(log.mock.calls.length, 0);
});
test("no external arm override and no relaxation of OAuth validation", async () => {
  for (const bad of [
    { arm: "A" },
    { resource: "" },
    { resource: "https://wrong.example.org/" },
    { code_challenge_method: "plain" },
    { state: "" },
    { redirect_uri: "https://other.example.org/cb" },
  ]) {
    const res = await call(setting(), bad);
    assert.equal(res.status, 400);
    assert.equal(res.headers.has("location"), false);
  }
});
