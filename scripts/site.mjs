import { mkdirSync, writeFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { writeOffline } from "./offline.mjs";

const pages = {
  home: [
    "OAuth resource indicators",
    "Explore a missing OAuth resource parameter with an interactive redirect simulator.",
  ],
  flow: [
    "OAuth flow diagram",
    "Follow registration, the browser redirect, sign-in, token exchange and MCP requests.",
  ],
  check: [
    "Compatibility checker",
    "Check whether your OAuth client and provider can use an authorization-only gateway.",
  ],
  setup: [
    "Profile generator",
    "Review public metadata and create a local JSON draft for an approved client.",
  ],
  docs: ["Operator guide", "Configure, review and test an OAuth authorization profile."],
  diagnose: [
    "Test your client",
    "Check whether a test connection includes the OAuth resource parameter.",
  ],
  security: [
    "Security and source",
    "Inspect the trust boundary, source archive and security reporting policy.",
  ],
  privacy: [
    "Data flow and privacy",
    "Understand the data processed locally, at the gateway and by your provider.",
  ],
  "not-found": ["Page not found", "Return to the RFC8707.dev simulator."],
};

export function renderSite(source, archive, info) {
  const write = (name, body) => writeFileSync("dist/site/" + name, body);
  for (const file of [
    "style.css",
    "app.mjs",
    "core.mjs",
    "mark.svg",
    "flow.svg",
    "_headers",
    "security.txt",
  ])
    write(file, source["site/" + file]);
  mkdirSync("dist/site/.well-known", { recursive: true });
  write(".well-known/security.txt", source["site/security.txt"]);
  write("license.txt", source.LICENSE);
  write("guide.txt", source["docs/operator.md"]);
  write("security-notes.txt", source["SECURITY.md"]);
  write("source.zip", archive);

  write("robots.txt", "User-agent: *\nAllow: /\n");
  const template = new JSDOM(new TextDecoder().decode(source["site/index.html"]));
  const document = template.window.document;
  for (const el of document.querySelectorAll("[data-build]"))
    el.textContent = info[el.dataset.build] || "Local build outside a clean Git checkout";
  writeOffline(template.serialize());
  for (const [id, [title, description]] of Object.entries(pages)) {
    const dom = new JSDOM(template.serialize());
    const doc = dom.window.document;
    doc.title = title + " · RFC8707.dev";
    doc.querySelector("meta[name=description]").content = description;
    for (const section of doc.querySelectorAll("main>section")) {
      if (section.id === id) section.hidden = false;
      else section.remove();
    }
    doc.querySelector('nav a[href="/' + id + '"]')?.setAttribute("aria-current", "page");
    write(({ home: "index", "not-found": "404" }[id] || id) + ".html", dom.serialize());
    dom.window.close();
  }
  template.window.close();
}
