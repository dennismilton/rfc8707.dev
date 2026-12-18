import { test } from "node:test";
import assert from "node:assert/strict";
import { sample } from "../site/core.mjs";
import { authorizeDynamic } from "../gateway/dynamic.mjs";
const host = "gateway.example.org";
const base = "https://client.example.org/oauth/";
const rule = { callbackBase: base, clientIdLength: 16 };
const params = {
  client_id: "0123456789abcdef",
  redirect_uri: base + "second",
  state: "st +&ø",
  code_challenge: "A".repeat(43),
  code_challenge_method: "S256",
  response_type: "code",
};
const call = (extra = {}, suffix = "", r = rule) =>
  authorizeDynamic(sample, host, r, new URLSearchParams({ ...params, ...extra }).toString() + suffix);
test("new registrations share one authorization URL without shared client state", () => {
  for (let i = 0; i < 100; i++) {
    const client_id = String(i).padStart(16, "a");
    const redirect_uri = base + "connection-" + i;
    const reply = call({ client_id, redirect_uri });
    const u = new URL(reply.location);
    assert.equal(u.origin + u.pathname, sample.authorize);
    assert.deepEqual(Object.fromEntries(u.searchParams), {
      ...params,
      client_id,
      redirect_uri,
      resource: sample.resource,
    });
    assert.deepEqual(u.searchParams.getAll("resource"), [sample.resource]);
  }
  assert.equal(call({ resource: sample.resource }).outcome, "preserved");
  assert.equal(sample.clientId, "example-desktop");
});
test("dynamic callback remains inside the configured HTTPS path", () => {
  for (const bad of [
    base,
    base + "one/two",
    base + "..",
    base + "%2f",
    base + "ok?bad",
    base + "#fragment",
    base + "x@invalid",
    base + "x".repeat(513),
    "https://client.example.org.evil.example.org/oauth/one",
    "https://client.example.org@evil.example.org/oauth/one",
    "https://gateway.example.org/oauth/one",
    "http://client.example.org/oauth/one",
    "https://client.example.org:443/oauth/one",
    "https://client.example.org/oauth-evil/one",
  ]) {
    assert.throws(() => call({ redirect_uri: bad }));
  }
  for (const bad of [
    "https://client.example.org/",
    "https://client.example.org/oauth",
    "http://client.example.org/oauth/",
  ])
    assert.throws(() => call({}, "", { ...rule, callbackBase: bad }));
});
test("dynamic requests retain all OAuth checks", () => {
  for (const bad of [
    { client_id: sample.clientId },
    { client_id: "not-an-id" },
    { client_id: ".".repeat(16) },
    { client_secret: "private" },
    { resource: "https://another.example.org" },
    { code_challenge_method: "plain" },
    { code_challenge: "invalid" },
    { state: "" },
    { response_type: "token" },
    { request_uri: "https://example.org" },
  ])
    assert.throws(() => call(bad));
  for (const suffix of [
    "&client_id=other",
    "&%72edirect_uri=other",
    "&resource=x&resource=x",
    "&nonce=%ZZ",
    "&nonce=" + "A".repeat(8192),
  ])
    assert.throws(() => call({}, suffix));
});
