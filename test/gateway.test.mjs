import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { sample, validateRegistry, fromMetadata, authorize } from "../site/core.mjs";
import config from "../wrangler.json" with { type: "json" };
const host = "gateway.example.org";
const path = "/a/calendar/authorize";
const valid = {
  response_type: "code",
  client_id: sample.clientId,
  redirect_uri: sample.callback,
  state: "st +&ø",
  code_challenge: "A".repeat(43),
  code_challenge_method: "S256",
  scope: "read",
};
const query = (extra = {}) => new URLSearchParams({ ...valid, ...extra }).toString();
for (const present of [false, true])
  test(present ? "preserve one exact resource" : "add missing resource", () => {
    const response = authorize(sample, query(present ? { resource: sample.resource } : {}));
    const u = new URL(response.location);
    assert.equal(u.origin + u.pathname, sample.authorize);
    assert.deepEqual(u.searchParams.getAll("resource"), [sample.resource]);
    assert.deepEqual(Object.fromEntries(u.searchParams), { ...valid, resource: sample.resource });
    assert.equal(response.outcome, present ? "preserved" : "added");
  });
for (const [field, value] of Object.entries({
  resource: "https://other.example.org",
  redirect_uri: sample.callback + "/more",
  client_id: "other",
  state: "",
  response_type: "token",
  response_mode: "fragment",
  code_challenge: "short",
  code_challenge_method: "plain",
  client_secret: "test",
  code_verifier: "test",
  access_token: "test",
  refresh_token: "test",
  request_uri: "test",
  nonce: "bad\nvalue",
}))
  test("reject invalid " + field, () =>
    assert.throws(() => authorize(sample, query({ [field]: value }))),
  );
test("reject duplicate, ambiguous, empty or oversized fields", () => {
  for (const bad of [
    "&%73tate=second",
    "&resource=x&resource=x",
    "&resource=",
    "&nonce=%ZZ",
    "&nonce=%FF",
    "&nonce=" + "x".repeat(8192),
  ])
    assert.throws(() => authorize(sample, query() + bad));
});
test("reject unsafe operator configuration", () => {
  for (const authorize of [
    "http://id.example.org",
    "https://localhost",
    "https://127.0.0.1",
    "https://id.example.org/#test",
    "https://id.example.org/path?x=1",
    "https://me@other.example.org",
    "https://" + host + "/authorize",
    "https://id.example.org/../authorize",
  ]) {
    assert.throws(() => validateRegistry([{ ...sample, authorize }], host));
  }
  assert.throws(() => validateRegistry([sample, sample], host));
  assert.throws(() => validateRegistry([{ ...sample, clientSecret: "test" }], host));
});
test("require exact issuer, resource and declared PKCE in metadata", () => {
  const { authorize, token, ...base } = sample;
  const resource = { resource: sample.resource, authorization_servers: [sample.issuer] };
  const server = {
    issuer: sample.issuer,
    authorization_endpoint: authorize,
    token_endpoint: token,
    code_challenge_methods_supported: ["S256"],
    response_types_supported: ["code"],
  };
  assert.deepEqual(fromMetadata(base, resource, server), sample);
  assert.throws(() => fromMetadata(base, { ...resource, resource: sample.resource + "/" }, server));
  assert.throws(() =>
    fromMetadata(base, resource, { ...server, issuer: "https://unrelated.example.org" }),
  );
  assert.throws(() =>
    fromMetadata(base, resource, { ...server, code_challenge_methods_supported: ["plain"] }),
  );
});
test("run a synthetic profile in workerd with zero upstream requests", async (t) => {
  let requests = 0;
  const module = (name, type = "ESModule") => ({
    path: name,
    type,
    contents: readFileSync(name, "utf8"),
  });
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      // Wrangler normally inlines JSON. Supply one synthetic profile without editing the public registry.
      modules: [
        {
          path: "gateway/worker.mjs",
          type: "ESModule",
          contents: readFileSync("gateway/worker.mjs", "utf8").replace(
            /^import profiles .*$/m,
            "const profiles = " + JSON.stringify([sample]) + ";",
          ),
        },
        module("site/core.mjs"),
        module("gateway/page.mjs"),
        module("gateway/inspect.mjs"),
        module("gateway/dynamic.mjs"),
        module("gateway/experiment.mjs"),
      ],
      cf: false,
      bindings: { PUBLIC_HOST: host },
      compatibilityDate: config.compatibility_date,
      ratelimits: { LIMITER: { namespace_id: "1201", simple: { limit: 120, period: 60 } } },
      outboundService: () => {
        requests++;
        return new Response(null, { status: 500 });
      },
    }),
  );
  t.after(() => mf.dispose());
  const call = (url, init) =>
    mf.dispatchFetch("https://" + host + url, { ...init, redirect: "manual" });
  const good = await call(path + "?" + query());
  assert.equal(good.status, 302);
  assert.equal(good.headers.get("location"), authorize(sample, query()).location);
  assert.equal(good.headers.get("referrer-policy"), "no-referrer");
  assert.equal(good.headers.get("cache-control"), "no-store");
  assert.equal((await call(path + "?" + query({ resource: "other" }))).status, 400);
  assert.equal(
    (await call(path + "?" + query(), { headers: { authorization: "Bearer synthetic" } })).status,
    400,
  );
  assert.equal((await call("/a/unknown/authorize?" + query())).status, 400);
  assert.equal((await call("/token", { method: "POST" })).status, 400);
  assert.equal(requests, 0);
});
