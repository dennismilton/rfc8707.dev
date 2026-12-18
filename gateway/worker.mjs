import { experiment } from "./experiment.mjs";
import { inspect } from "./inspect.mjs";
import { authorizeDynamic } from "./dynamic.mjs";
import { page } from "./page.mjs";
import { authorize, validateRegistry } from "../site/core.mjs";
import profiles from "./profiles.json" with { type: "json" };

const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};
const codes = {
  400: "invalid_request",
  404: "not_found",
  429: "temporarily_unavailable",
  503: "temporarily_unavailable",
};

function registryFor(env) {
  const pilot = env.PILOT_PROFILE ? [JSON.parse(env.PILOT_PROFILE)] : [];
  const extra = env.PRIVATE_PROFILES ? JSON.parse(env.PRIVATE_PROFILES) : [];
  if (!Array.isArray(extra)) throw Error("Invalid private profiles");
  return validateRegistry([...profiles, ...pilot, ...extra], env.PUBLIC_HOST);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const fail = (status) =>
      request.headers.get("Accept")?.includes("text/html")
        ? page(status, headers)
        : Response.json({ error: codes[status] }, { status, headers });
    if (url.protocol !== "https:" || url.host !== env.PUBLIC_HOST) return fail(404);
    if (request.method !== "GET" || request.body || request.headers.has("authorization"))
      return fail(400);
    if (url.pathname === "/" && !url.search) return page(200, headers);
    if (url.pathname === "/check") {
      try {
        if (!(await env.LIMITER.limit({ key: "diagnostic:check" })).success) return fail(429);
      } catch {
        return fail(503);
      }
      const kind = inspect(url.search.slice(1));
      return page(kind === "unreadable" ? 400 : 200, headers, kind);
    }
    const match = /^\/a\/([a-z][a-z0-9-]{1,47})\/authorize$/.exec(url.pathname);
    if (!match) return fail(404);
    let profile;
    try {
      profile = registryFor(env).find((p) => p.id === match[1]);
    } catch {
      return fail(503);
    }
    if (!profile) return fail(400);
    try {
      if (!(await env.LIMITER.limit({ key: profile.id })).success) return fail(429);
    } catch {
      return fail(503);
    }
    const query = url.search.slice(1);
    let redirect;
    try {
      redirect = authorize(profile, query);
    } catch {
      if (!env.DYNAMIC_RULES) return fail(400);
      let rules;
      try {
        rules = JSON.parse(env.DYNAMIC_RULES);
      } catch {
        return fail(503);
      }
      if (!rules || !Object.hasOwn(rules, profile.id)) return fail(400);
      try {
        redirect = authorizeDynamic(profile, env.PUBLIC_HOST, rules[profile.id], query);
      } catch {
        return fail(400);
      }
    }
    const location = await experiment(redirect, url, env.AB_TEST);
    return new Response(null, { status: 302, headers: { ...headers, Location: location } });
  },
};
