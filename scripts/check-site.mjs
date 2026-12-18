// Exercise our own generated pages in memory without a browser or network.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { JSDOM, VirtualConsole } from "jsdom";
import { sample } from "../site/core.mjs";
import config from "../wrangler.site.json" with { type: "json" };

const read = (file) => readFileSync("dist/site/" + file, "utf8");
const pages = [
  "home",
  "flow",
  "check",
  "setup",
  "docs",
  "diagnose",
  "security",
  "privacy",
  "not-found",
];
const errors = [];
const virtualConsole = new VirtualConsole();
virtualConsole.on("jsdomError", (error) => errors.push(error.message));
assert.deepEqual(config.routes, [{ pattern: "rfc8707.dev", custom_domain: true }]);
assert.equal(config.assets.directory, "./dist/site");
assert.equal(config.main, undefined);
assert.match(read("_headers"), /connect-src 'none'/);
assert.doesNotMatch(read("_headers"), /noindex/);
assert.match(read("robots.txt"), /Allow: \//);
assert.match(read("flow.html"), /src="\/flow.svg"/);
assert.equal(read("flow.svg"), readFileSync("site/flow.svg", "utf8"));
assert.equal(read(".well-known/security.txt"), read("security.txt"));
assert.match(read("security.txt"), /^Contact: mailto:security@rfc8707\.dev$/m);
assert.ok(
  Date.parse(read("security.txt").match(/^Expires: (.+)$/m)[1]) > Date.now(),
  "Renew security.txt",
);
assert.match(read("license.txt"), /Copyright \(c\) 2026 MiltonConsult ApS/);

const local = "https://site.example.org";
const fileFor = (path) =>
  path === "/" ? "index.html" : path.slice(1) + (path.includes(".") ? "" : ".html");
const source =
  read("core.mjs").replace(/^export /gm, "") + "\n" + read("app.mjs").replace(/^import .*$/m, "");
for (const id of pages) {
  const path = id === "home" ? "/" : id === "not-found" ? "/404" : "/" + id;
  const { window: w } = new JSDOM(read(fileFor(path)), {
    url: local + path,
    runScripts: "outside-only",
    virtualConsole,
  });
  const doc = w.document;
  assert.equal(doc.querySelectorAll("main>section:not([hidden])").length, 1);
  assert.equal(doc.querySelector("main>section").id, id);
  assert.equal(doc.querySelectorAll("h1").length, 1);
  w.eval(source);
  for (const el of doc.querySelectorAll("a[href],link[href],img[src],script[src]")) {
    const url = new URL(el.href || el.src);
    if (url.origin === local) assert.ok(existsSync("dist/site/" + fileFor(url.pathname)), url.pathname);
    else assert.ok(el.matches("a") && ["https:", "mailto:"].includes(url.protocol), url.href);
  }
  w.close();
}

const { window: w } = new JSDOM(readFileSync("dist/RFC8707-preview.html", "utf8"), {
  url: "file:///preview.html",
  runScripts: "dangerously",
  virtualConsole,
  beforeParse(window) {
    window.scrollTo = () => {};
  },
});
const $ = (s) => w.document.querySelector(s);
const tick = () => new Promise((resolve) => setTimeout(resolve, 10));
const hash = createHash("sha256").update($("script").textContent).digest("base64");
assert.ok($("meta[http-equiv]").content.includes("'sha256-" + hash + "'"));
assert.equal($("script[src],img:not([src^='data:']),link:not([href^='data:'])"), null);
assert.deepEqual(
  Buffer.from($("a.source").href.split(",")[1], "base64"),
  readFileSync("dist/site/source.zip"),
);
for (const page of pages.slice(0, -1)) {
  w.location.hash = page;
  await tick();
  assert.equal($("main>section:not([hidden])").id, page);
}
for (const [mode, expected] of [
  ["wrong", "No redirect"],
  ["present", "resource=https://calendar.example.org/mcp"],
  ["missing", "resource=https://calendar.example.org/mcp"],
]) {
  $('[data-mode="' + mode + '"]').click();
  assert.ok($("#result").textContent.startsWith(expected));
  if (mode !== "wrong")
    assert.ok($("#outcome").textContent.includes(mode === "present" ? "preserved" : "added"));
}
assert.equal($("#test-url").textContent.trim(), "https://auth.rfc8707.dev/check");
for (const [a, b, pattern] of [
  ["redirect", "redirect", /Inconclusive/],
  ["ok", "ok", /Both operations succeeded/],
  ["denied", "ok", /Consistent/],
  ["denied", "denied", /Both operations failed/],
  ["ok", "denied", /original worked/],
]) {
  $("#without").value = a;
  $("#with").value = b;
  $("#with").onchange();
  assert.match($("#comparison-result").textContent, pattern);
}
function answer(i, value) {
  $("input[name=q" + i + "][value=" + value + "]").click();
}
const expectState = (value) => assert.equal($("#verdict").dataset.state, value);
answer(0, "yes");
expectState("native");
answer(0, "no");
for (let i = 1; i < 5; i++) answer(i, "yes");
expectState("candidate");
answer(3, "unknown");
expectState("review");
answer(3, "no");
expectState("blocked");
$("#checker").reset();
await tick();
expectState("review");
assert.equal($("#progress").value, 0);

const generate = () => $("#generator button.primary").click();
generate();
assert.deepEqual(JSON.parse($("#profile").textContent), sample);
const url = "https://gateway.example.org/a/calendar/authorize";
assert.equal($("#endpoints code").textContent, url);
$("#copy-json").click();
await tick();
assert.match($("#copy-status").textContent, /unavailable/);
let copied, download;
Object.defineProperty(w.navigator, "clipboard", {
  value: {
    writeText: async (text) => {
      copied = text;
    },
  },
});
$("#copy-test").click();
await tick();
assert.equal(copied, "https://auth.rfc8707.dev/check");
$("#endpoints button").click();
await tick();
assert.equal(copied, url);
w.URL.createObjectURL = (blob) => {
  assert.equal(blob.type, "application/json");
  return "blob:local";
};
w.URL.revokeObjectURL = () => {};
w.HTMLAnchorElement.prototype.click = function () {
  download = this.download;
};
$("#download").click();
assert.equal(download, "profile.json");
for (const [selector, value] of [
  ["input[name=callback]", "http://wrong.example.org"],
  ["#gateway", "identity.example.org"],
]) {
  $(selector).value = value;
  $(selector).dispatchEvent(new w.Event("input", { bubbles: true }));
  assert.ok($("#output").hidden);
  generate();
  assert.ok($("#problem").textContent.startsWith("Check "));
  assert.equal($("#profile").textContent, "");
  $("#generator").reset();
}
function upload(id, text, size = text.length) {
  Object.defineProperty($(id), "files", {
    configurable: true,
    value: [{ size, text: async () => text }],
  });
}
const issuer = "https://auth.example.com";
const server = {
  issuer,
  authorization_endpoint: issuer + "/authorize",
  token_endpoint: issuer + "/token",
  response_types_supported: ["code"],
  code_challenge_methods_supported: ["S256"],
};
upload(
  "#resource-file",
  JSON.stringify({ resource: sample.resource, authorization_servers: [issuer] }),
);
for (const [text, expected, size] of [
  ["{", /valid UTF-8/],
  ["{}", /128 KiB/, 131073],
  [JSON.stringify({ ...server, issuer: sample.issuer }), /issuer match/],
  [JSON.stringify({ ...server, code_challenge_methods_supported: ["plain"] }), /S256 support/],
  [JSON.stringify(server), /Issuer matched/],
]) {
  upload("#issuer-file", text, size);
  await $("#import").onclick();
  assert.match($("#import-result").textContent, expected);
}
generate();
assert.equal(JSON.parse($("#profile").textContent).token, server.token_endpoint);
w.close();
assert.deepEqual(errors, []);
console.log(
  "Verified 8 pages including the OAuth flow, 404, links, license, security contact, offline archive, simulator, checker, profile validation, metadata, copy and download controls.",
);
const testFile = new JSDOM(readFileSync("dist/Test.html", "utf8"), {
  url: "file:///Test.html",
  runScripts: "dangerously",
  virtualConsole,
  beforeParse(w) {
    Object.assign(w, { Request, Response, Headers });
  },
});
await tick();
const td = testFile.window.document;
const testHash = createHash("sha256").update(td.querySelector("script").textContent).digest("base64");
assert(td.querySelector("meta[http-equiv]").content.includes("'sha256-" + testHash + "'"));
assert.deepEqual(errors, []);
assert.equal(td.querySelector("h1").textContent, "10 of 10 checks passed");
assert.equal(td.querySelectorAll("li").length, 10);
testFile.window.close();
console.log("Verified standalone Test.html from the source ZIP.");
