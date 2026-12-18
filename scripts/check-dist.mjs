import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { unzipSync } from "fflate";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import config from "../wrangler.json" with { type: "json" };
import profiles from "../gateway/profiles.json" with { type: "json" };
const info = JSON.parse(readFileSync("dist/version.json"));
const bytes = readFileSync("dist/site/source.zip");
assert.equal(info.sourceSha256, createHash("sha256").update(bytes).digest("hex"));
for (const [file, data] of Object.entries(unzipSync(bytes)))
  assert.deepEqual(Buffer.from(data), readFileSync(file === "Test.html" ? "dist/Test.html" : file));
const mf = new Miniflare(
  convertV4MiniflareOptions({
    scriptPath: "dist/bundle/worker.js",
    modules: true,
    cf: false,
    bindings: config.vars,
    compatibilityDate: config.compatibility_date,
    ratelimits: Object.fromEntries(config.ratelimits.map(({ name, ...limit }) => [name, limit])),
    outboundService: () => {
      throw Error("Unexpected network access");
    },
  }),
);
try {
  const call = (path, init) =>
    mf.dispatchFetch("https://" + config.vars.PUBLIC_HOST + path, { ...init, redirect: "manual" });
  const root = await call("/");
  assert.equal(root.status, 200);
  assert.match(root.headers.get("content-type"), /text\/html/);
  assert.match(await root.text(), /Start in your app/);
  for (const path of ["/test", "/version", "/version.json", "/debug"]) {
    const res = await call(path);
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: "not_found" });
  }
  const instructions = await call("/check");
  assert.match(await instructions.text(), /Copy test URL/);
  const fake =
    "?response_type=code&client_id=synthetic&redirect_uri=https%3A%2F%2Fexample.org&state=PRIVATE-CANARY";
  for (const [extra, expected] of [
    ["", "Resource missing"],
    ["&resource=https://example.org", "Resource present"],
    ["&resource=x&resource=x", "Multiple resources"],
    ["&resource=", "Resource empty"],
    ["&client_secret=private", "Cannot assess"],
  ]) {
    const reply = await call("/check" + fake + extra);
    const html = await reply.text();
    assert(html.includes("<h1>" + expected));
    assert.doesNotMatch(html, /PRIVATE-CANARY|example.org|synthetic|client_secret/);
    assert.equal(reply.headers.get("location"), null);
  }
  const browser = await call("/a/unknown/authorize?state=PRIVATE-CANARY", {
    headers: { accept: "text/html" },
  });
  assert.equal(browser.status, 400);
  const html = await browser.text();
  assert.match(html, /Sign-in couldn/);
  assert.doesNotMatch(
    html,
    /PRIVATE-CANARY|unknown|<script src|<form|<link|<img|profiles|client_id|version/i,
  );
  const scrubber = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.ok(
    browser.headers
      .get("content-security-policy")
      .includes("sha256-" + createHash("sha256").update(scrubber).digest("base64")),
  );
  assert.equal(browser.headers.get("referrer-policy"), "no-referrer");
  assert.equal(browser.headers.get("cache-control"), "no-store");
  for (const path of ["/token", "/register", "/mcp", "/authorize", "/callback", "/refresh"]) {
    assert.equal((await call(path)).status, 404);
    assert.equal((await call(path, { method: "POST" })).status, 400);
  }
  for (const p of profiles) {
    const params = new URLSearchParams({
      response_type: "code",
      client_id: p.clientId,
      redirect_uri: p.callback,
      state: "synthetic",
      code_challenge: "A".repeat(43),
      code_challenge_method: "S256",
    });
    const res = await call("/a/" + p.id + "/authorize?" + params);
    assert.equal(res.status, 302);
    assert.equal(new URL(res.headers.get("location")).searchParams.get("resource"), p.resource);
  }
  console.log("Verified source snapshot, bundle metadata and route boundaries.");
} finally {
  await mf.dispose();
}

const pilot = (await import("../site/core.mjs")).sample;
const testPilot = new Miniflare(
  convertV4MiniflareOptions({
    scriptPath: "dist/bundle/worker.js",
    modules: true,
    cf: false,
    bindings: {
      ...config.vars,
      PILOT_PROFILE: JSON.stringify({ ...pilot, id: "private-demo" }),
      PRIVATE_PROFILES: JSON.stringify([
        {
          ...pilot,
          id: "other",
          resource: "https://other.example.org/mcp",
          authorize: "https://auth.example.org/start",
          clientId: "extra-client",
        },
      ]),
    },
    compatibilityDate: config.compatibility_date,
    ratelimits: Object.fromEntries(config.ratelimits.map(({ name, ...limit }) => [name, limit])),
    outboundService: () => {
      throw Error("Unexpected upstream request");
    },
  }),
);
try {
  const input = new URLSearchParams({
    response_type: "code",
    client_id: pilot.clientId,
    redirect_uri: pilot.callback,
    state: "synthetic",
    code_challenge: "A".repeat(43),
    code_challenge_method: "S256",
  });
  const request = () =>
    testPilot.dispatchFetch(
      "https://" + config.vars.PUBLIC_HOST + "/a/private-demo/authorize?" + input,
      { redirect: "manual" },
    );
  assert.equal((await request()).status, 302);
  const other = () =>
    testPilot.dispatchFetch("https://" + config.vars.PUBLIC_HOST + "/a/other/authorize?" + input, {
      redirect: "manual",
    });
  assert.equal((await other()).status, 400);
  input.set("client_id", "extra-client");
  const extra = await other();
  assert.equal(extra.status, 302);
  const dest = new URL(extra.headers.get("Location"));
  assert.equal(dest.origin + dest.pathname, "https://auth.example.org/start");
  assert.equal(dest.searchParams.get("resource"), "https://other.example.org/mcp");
  assert.equal((await request()).status, 400);
  input.set("client_id", pilot.clientId);
  input.set("redirect_uri", "https://other.example.org/callback");
  assert.equal((await request()).status, 400);
  console.log("Verified private pilot binding and callback isolation.");
} finally {
  await testPilot.dispose();
}

const dynamic = new Miniflare(
  convertV4MiniflareOptions({
    scriptPath: "dist/bundle/worker.js",
    modules: true,
    cf: false,
    compatibilityDate: config.compatibility_date,
    bindings: {
      ...config.vars,
      PILOT_PROFILE: JSON.stringify(pilot),
      DYNAMIC_RULES: JSON.stringify({
        calendar: { callbackBase: "https://client.example.org/oauth/", clientIdLength: 16 },
      }),
    },
    ratelimits: Object.fromEntries(config.ratelimits.map(({ name, ...limit }) => [name, limit])),
    outboundService: () => {
      throw Error("Unexpected upstream request");
    },
  }),
);
try {
  const send = (extra = {}) =>
    dynamic.dispatchFetch(
      "https://" +
        config.vars.PUBLIC_HOST +
        "/a/calendar/authorize?" +
        new URLSearchParams({
          client_id: "a".repeat(16),
          redirect_uri: "https://client.example.org/oauth/second",
          response_type: "code",
          state: "private-test",
          code_challenge: "A".repeat(43),
          code_challenge_method: "S256",
          ...extra,
        }),
      { redirect: "manual" },
    );
  const pinned = await send({ client_id: pilot.clientId, redirect_uri: pilot.callback });
  assert.equal(pinned.status, 302);
  assert.equal(pinned.headers.get("X-Client-Mode"), null);
  await Promise.all(
    Array.from({ length: 24 }, async (_, i) => {
      const client_id = String(i).padStart(16, "b"),
        redirect_uri = "https://client.example.org/oauth/c-" + i;
      const res = await send({ client_id, redirect_uri, state: "test-" + i });
      assert.equal(res.status, 302);
      assert.equal(res.headers.get("X-Client-Mode"), null);
      assert.equal(res.headers.get("X-Resource-Status"), null);
      const target = new URL(res.headers.get("Location"));
      assert.equal(target.origin + target.pathname, pilot.authorize);
      assert.deepEqual(target.searchParams.getAll("resource"), [pilot.resource]);
      assert.equal(target.searchParams.get("client_id"), client_id);
      assert.equal(target.searchParams.get("redirect_uri"), redirect_uri);
      assert.equal(target.searchParams.get("state"), "test-" + i);
    }),
  );
  const same = await send({ resource: pilot.resource });
  assert.deepEqual(new URL(same.headers.get("Location")).searchParams.getAll("resource"), [
    pilot.resource,
  ]);
  for (const bad of [
    { resource: "https://other.example.org" },
    { client_id: pilot.clientId },
    { redirect_uri: "https://wrong.example.org/oauth/different" },
    { code_challenge_method: "plain" },
  ]) {
    const res = await send(bad);
    assert.equal(res.status, 400);
    assert.equal(res.headers.get("Location"), null);
  }
  console.log(
    "Verified 24 concurrent dynamic clients, pinned fallback, exact provider, resource and callback policy in workerd.",
  );
} finally {
  await dynamic.dispose();
}
