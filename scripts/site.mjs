import { mkdirSync, writeFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { writeOffline } from "./offline.mjs";
import config from "../wrangler.site.json" with { type: "json" };

const origin = "https://" + config.routes[0].pattern;
const siteName = "RFC8707.dev";
const preview = origin + "/share.png";
const imageAlt = "RFC8707.dev — OAuth gateway for MCP clients. Adds a missing resource parameter.";
const pages = {
  home: [
    "OAuth resource indicators for MCP clients",
    "Check whether your MCP client sends the OAuth resource parameter. See how the open-source RFC 8707 gateway adds it to the authorization request.",
  ],
  flow: [
    "MCP OAuth flow diagram with PKCE",
    "Trace an MCP login from client registration and SSO to token exchange and API access. See which two steps use the gateway and download the diagram.",
  ],
  check: [
    "MCP OAuth compatibility checker",
    "Check if your client can use the RFC 8707 gateway. Review authorization URLs, PKCE, token exchange and refresh with five questions in your browser.",
  ],
  setup: [
    "OAuth gateway profile generator",
    "Build an RFC 8707 gateway profile from public OAuth metadata. Review the issuer, MCP resource URI and callback, then export JSON locally.",
  ],
  docs: [
    "Set up an RFC 8707 gateway for MCP",
    "Configure OAuth endpoints for an MCP client, test a limited connection and troubleshoot invalid_request, callback and token audience errors.",
  ],
  diagnose: [
    "Test for a missing OAuth resource parameter",
    "Use a temporary connector to see whether your client omits the resource parameter, leaves it empty or sends it twice. The check stops before sign-in.",
  ],
  security: [
    "OAuth gateway security and source code",
    "See how the gateway checks redirect URIs, PKCE and resource indicators. Review the MIT-licensed source on GitHub or report a security issue privately.",
  ],
  privacy: [
    "Gateway privacy and data flow",
    "Learn which OAuth fields the gateway receives, what stays in your browser and how tokens and MCP content travel directly to the intended servers.",
  ],
  "not-found": ["Page not found", "Return to the RFC8707.dev simulator."],
};

const pageUrl = (id) => origin + (id === "home" ? "/" : "/" + id);

function metadata(doc, id, title, description) {
  doc.title = title + " | " + siteName;
  doc.querySelector("meta[name=description]").content = description;
  const tag = (name, attributes) => {
    const el = doc.createElement(name);
    for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
    doc.head.append(el);
    return el;
  };
  if (id === "not-found") {
    tag("meta", { name: "robots", content: "noindex" });
    return;
  }
  const url = pageUrl(id);
  tag("link", { rel: "canonical", href: url });
  tag("meta", { name: "robots", content: "max-image-preview:large" });
  const graph = {
    type: "website",
    site_name: siteName,
    url,
    title: doc.title,
    description,
    image: preview,
    "image:type": "image/png",
    "image:width": "1200",
    "image:height": "630",
    "image:alt": imageAlt,
  };
  for (const [key, content] of Object.entries(graph)) tag("meta", { property: "og:" + key, content });
  const card = {
    card: "summary_large_image",
    title: doc.title,
    description,
    image: preview,
    "image:alt": imageAlt,
  };
  for (const [key, content] of Object.entries(card)) tag("meta", { name: "twitter:" + key, content });
  const site = { "@type": "WebSite", "@id": origin + "/#website", name: siteName, url: origin + "/" };
  const page = {
    "@type": "WebPage",
    name: title,
    description,
    url,
    inLanguage: "en",
    isPartOf: { "@id": site["@id"] },
    image: id === "flow" ? origin + "/flow.svg" : preview,
  };
  tag("script", { type: "application/ld+json" }).textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [site, page],
  }).replaceAll("<", "\\u003c");
}

export function renderSite(source) {
  const write = (name, body) => writeFileSync("dist/site/" + name, body);
  for (const file of [
    "style.css",
    "app.mjs",
    "core.mjs",
    "mark.svg",
    "flow.svg",
    "share.png",
    "_headers",
    "security.txt",
  ])
    write(file, source["site/" + file]);
  mkdirSync("dist/site/.well-known", { recursive: true });
  write(".well-known/security.txt", source["site/security.txt"]);
  write("license.txt", source.LICENSE);
  write("guide.txt", source["docs/operator.md"]);
  write("security-notes.txt", source["SECURITY.md"]);

  const entries = Object.keys(pages)
    .filter((id) => id !== "not-found")
    .map((id) => "<url><loc>" + pageUrl(id) + "</loc></url>");
  write(
    "sitemap.xml",
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      entries.join("\n") +
      "\n</urlset>\n",
  );
  write("robots.txt", "User-agent: *\nAllow: /\nSitemap: " + origin + "/sitemap.xml\n");
  const template = new JSDOM(new TextDecoder().decode(source["site/index.html"]));
  writeOffline(template.serialize());
  for (const [id, [title, description]] of Object.entries(pages)) {
    const dom = new JSDOM(template.serialize());
    const doc = dom.window.document;
    metadata(doc, id, title, description);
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
