import { quickPage } from "./quick.mjs";
import { renderSite } from "./site.mjs";
import { resolve } from "node:path";
import { mkdirSync, readFileSync, writeFileSync, rmSync, lstatSync } from "node:fs";
import { spawnSync, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { zipSync } from "fflate";
import { validateRegistry } from "../site/core.mjs";
import config from "../wrangler.json" with { type: "json" };
import profiles from "../gateway/profiles.json" with { type: "json" };
import pkg from "../package.json" with { type: "json" };

validateRegistry(profiles, config.vars.PUBLIC_HOST);
// Never publish a whole working directory. Every file in this list is public.
const files = [
  ".editorconfig",
  ".gitattributes",
  ".gitignore",
  ".nvmrc",
  ".github/workflows/ci.yml",
  ".github/dependabot.yml",
  "LICENSE",
  "README.md",
  "wrangler.site.json",
  "site/security.txt",
  "scripts/site.mjs",
  "scripts/quick.mjs",
  "scripts/check-site.mjs",
  "docs/site.md",
  "SECURITY.md",
  "CONTRIBUTING.md",
  "CHANGELOG.md",
  "docs/operator.md",
  "package.json",
  "package-lock.json",
  "wrangler.json",
  "gateway/profiles.json",
  "gateway/worker.mjs",
  "gateway/dynamic.mjs",
  "gateway/experiment.mjs",
  "test/dynamic.test.mjs",
  "test/experiment.test.mjs",
  "gateway/page.mjs",
  "scripts/offline.mjs",
  "scripts/build.mjs",
  "scripts/check-dist.mjs",
  "scripts/preview.mjs",
  "scripts/profile.mjs",
  "site/index.html",
  "site/mark.svg",
  "site/flow.svg",
  "site/share.svg",
  "site/share.png",
  "site/style.css",
  "site/core.mjs",
  "site/app.mjs",
  "site/_headers",
  "test/gateway.test.mjs",
  "test/demo.mjs",
  "verify.mjs",
  "gateway/inspect.mjs",
].sort();
const source = {};
for (const path of files) {
  if (!lstatSync(path).isFile()) throw Error("Expected a file: " + path);
  source[path] = new Uint8Array(readFileSync(path));
}
source["Test.html"] = new TextEncoder().encode(quickPage(source));
const archive = zipSync(source, { level: 6, mtime: new Date(2000, 0, 1) });
function revision() {
  const git = (...args) =>
    execFileSync("git", args, { stdio: ["ignore", "pipe", "ignore"], encoding: "utf8" }).trim();
  try {
    if (git("status", "--porcelain")) return null;
    const tracked = git("ls-files").split("\n").sort();
    if (JSON.stringify(tracked) !== JSON.stringify(files)) return null;
    return git("rev-parse", "HEAD");
  } catch {
    return null;
  }
}
const info = {
  version: pkg.version,
  commit: revision(),
  sourceSha256: createHash("sha256").update(archive).digest("hex"),
};
rmSync("dist", { recursive: true, force: true });
for (const dir of ["site", "build/site", "build/gateway", "bundle"])
  mkdirSync("dist/" + dir, { recursive: true });
writeFileSync("dist/source.zip", archive);
renderSite(source);
writeFileSync("dist/Test.html", source["Test.html"]);
writeFileSync("dist/build/gateway/dynamic.mjs", source["gateway/dynamic.mjs"]);
writeFileSync("dist/build/gateway/experiment.mjs", source["gateway/experiment.mjs"]);
writeFileSync("dist/build/gateway/inspect.mjs", source["gateway/inspect.mjs"]);
writeFileSync("dist/build/gateway/page.mjs", source["gateway/page.mjs"]);
writeFileSync("dist/build/site/core.mjs", source["site/core.mjs"]);
writeFileSync("dist/build/gateway/profiles.json", source["gateway/profiles.json"]);
writeFileSync("dist/build/wrangler.json", JSON.stringify({ ...config, $schema: undefined }, null, 2));
writeFileSync("dist/build/gateway/worker.mjs", source["gateway/worker.mjs"]);
writeFileSync("dist/version.json", JSON.stringify(info, null, 2) + "\n");
const build = spawnSync(
  process.execPath,
  [
    "node_modules/wrangler/bin/wrangler.js",
    "deploy",
    "--dry-run",
    "--config",
    "dist/build/wrangler.json",
    "--outdir",
    resolve("dist/bundle"),
  ],
  { stdio: "inherit" },
);
if (build.status !== 0) throw Error("Dry run failed");
console.log("Source SHA-256", info.sourceSha256);

const siteBuild = spawnSync(
  process.execPath,
  ["node_modules/wrangler/bin/wrangler.js", "deploy", "--dry-run", "--config", "wrangler.site.json"],
  { stdio: "inherit" },
);
if (siteBuild.status !== 0) throw Error("Static site dry run failed");
