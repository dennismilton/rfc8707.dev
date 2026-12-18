import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { JSDOM } from "jsdom";
const read = (file) => readFileSync("dist/site/" + file, "utf8");
const uri = (file, type) =>
  "data:" + type + ";base64," + readFileSync("dist/site/" + file).toString("base64");

export function writeOffline(html) {
  const dom = new JSDOM(html);
  const doc = dom.window.document;
  doc.documentElement.setAttribute("data-offline", "");
  const script = doc.createElement("script");
  script.textContent =
    read("core.mjs").replace(/^export /gm, "") + "\n" + read("app.mjs").replace(/^import .*$/m, "");
  const digest = createHash("sha256").update(script.textContent).digest("base64");
  const style = doc.createElement("style");
  style.textContent = read("style.css");
  doc.querySelector("link[rel=stylesheet]").replaceWith(style);
  const policy = doc.createElement("meta");
  policy.httpEquiv = "Content-Security-Policy";
  policy.content =
    "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-" +
    digest +
    "'; connect-src 'none'; base-uri 'none'; form-action 'none'";
  doc.head.querySelector("meta[charset]").after(policy);
  doc.querySelector("script[src]").remove();
  doc.body.append(script);
  const svg = uri("mark.svg", "image/svg+xml");
  doc.querySelector(".brand img").src = svg;
  doc.querySelector(".sequence img").src = uri("flow.svg", "image/svg+xml");
  doc.querySelector("link[rel=icon]").href = svg;
  for (const a of doc.querySelectorAll('a[href^="/"]')) {
    const file = a.getAttribute("href").slice(1);
    if (file.includes(".")) {
      const type =
        {
          "flow.svg": "image/svg+xml",
          "source.zip": "application/zip",
          "version.json": "application/json",
        }[file] || "text/plain";
      a.download = file;
      a.href = uri(file, type);
    } else a.href = "#" + (file || "home");
  }
  writeFileSync("dist/RFC8707-preview.html", dom.serialize());
  dom.window.close();
}
