import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
const base = new URL("../dist/site/", import.meta.url);
const pages = new Map();
const types = {
  html: "text/html; charset=utf-8",
  css: "text/css",
  mjs: "text/javascript",
  svg: "image/svg+xml",
  png: "image/png",
  xml: "application/xml",
  txt: "text/plain; charset=utf-8",
  json: "application/json",
};
const headers = Object.fromEntries(
  readFileSync(new URL("_headers", base), "utf8")
    .trim()
    .split("\n")
    .slice(1)
    .map((line) => line.trim().split(": ")),
);
for (const name of readdirSync(base)) {
  const type = types[name.split(".").at(-1)];
  if (type)
    pages.set(name === "index.html" ? "/" : "/" + name.replace(/\.html$/, ""), {
      type,
      body: readFileSync(new URL(name, base)),
    });
}
pages.set("/.well-known/security.txt", pages.get("/security.txt"));
const port = Number(process.env.PORT || 8788);
createServer((req, res) => {
  const pathname = req.url.split("?")[0].replace(/(.+)\/$/, "$1");
  const entry = pages.get(pathname);
  if (!["GET", "HEAD"].includes(req.method)) return res.writeHead(405, headers).end();
  if (!entry)
    return res
      .writeHead(404, { ...headers, "content-type": types.html })
      .end(req.method === "HEAD" ? undefined : pages.get("/404").body);
  res.writeHead(200, { ...headers, "content-type": entry.type });
  res.end(req.method === "HEAD" ? undefined : entry.body);
}).listen(port, "127.0.0.1", () => console.log("Site preview only: http://127.0.0.1:" + port));
