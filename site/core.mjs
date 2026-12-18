// Pure validation shared by the browser, the CLI and the Worker. No network I/O.
export const sample = Object.freeze({
  id: "calendar",
  issuer: "https://identity.example.org",
  authorize: "https://identity.example.org/authorize",
  token: "https://identity.example.org/token",
  resource: "https://calendar.example.org/mcp",
  clientId: "example-desktop",
  callback: "https://client.example.org/oauth/callback",
});

const keys = Object.keys(sample);
function requireValue(ok, field) {
  if (!ok) throw new Error("Check " + field + ".");
}

// Deliberately narrower than all possible RFC 8707 URIs. Operators review every host.
// This is syntax validation, not a DNS or ownership check.
export function endpoint(value, field) {
  requireValue(
    typeof value === "string" &&
      value.length <= 2048 &&
      /^https:\/\/[a-z0-9.-]+(?:\/[A-Za-z0-9._~/-]*)?$/.test(value),
    field,
  );
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Check " + field + ".");
  }
  const labels = url.hostname.split(".");
  requireValue(
    labels.length >= 2 &&
      labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) &&
      /^[a-z]{2,63}$/.test(labels.at(-1)) &&
      !["localhost", "local", "internal", "invalid", "onion", "arpa"].includes(labels.at(-1)) &&
      !url.pathname.includes("//") &&
      (value === url.href || value === url.origin),
    field,
  );
  return url;
}

export function validateProfile(p) {
  requireValue(
    p && Object.keys(p).length === keys.length && keys.every((k) => typeof p[k] === "string"),
    "profile fields",
  );
  requireValue(/^[a-z][a-z0-9-]{1,47}$/.test(p.id), "profile name");
  requireValue(/^[A-Za-z0-9._:~-]{1,256}$/.test(p.clientId), "public client ID");
  for (const field of ["issuer", "authorize", "token", "resource", "callback"])
    endpoint(p[field], field);
  requireValue(
    p.authorize !== p.token && p.callback !== p.authorize && p.callback !== p.token,
    "endpoint separation",
  );
  return p;
}

export function validateRegistry(profiles, host) {
  requireValue(Array.isArray(profiles) && profiles.length <= 100, "registry");
  requireValue(
    typeof host === "string" && endpoint("https://" + host, "gateway host").host === host,
    "gateway host",
  );
  const ids = new Set();
  for (const p of profiles) {
    validateProfile(p);
    requireValue(!ids.has(p.id), "duplicate profile name");
    ids.add(p.id);
    for (const key of ["issuer", "authorize", "token", "resource", "callback"])
      requireValue(new URL(p[key]).host !== host, "upstream host");
  }
  return profiles;
}

const allowed = new Set([
  "response_type",
  "client_id",
  "redirect_uri",
  "code_challenge",
  "code_challenge_method",
  "state",
  "scope",
  "nonce",
  "resource",
  "response_mode",
  "prompt",
]);

export function authorize(profile, query) {
  requireValue(
    typeof query === "string" && query.length <= 8192 && !/%(?![0-9a-f]{2})/i.test(query),
    "query",
  );
  const fields = new URLSearchParams();
  for (const [k, v] of new URLSearchParams(query)) {
    requireValue(
      allowed.has(k) && !fields.has(k) && v.length > 0 && !/[\u0000-\u001f\u007f\ufffd]/.test(v),
      "authorization parameters",
    );
    fields.set(k, v);
  }
  requireValue(fields.get("client_id") === profile.clientId, "client ID");
  requireValue(fields.get("redirect_uri") === profile.callback, "registered callback");
  requireValue(fields.get("response_type") === "code" && fields.has("state"), "code flow and state");
  requireValue(
    !fields.has("response_mode") || fields.get("response_mode") === "query",
    "response mode",
  );
  requireValue(
    fields.get("code_challenge_method") === "S256" &&
      /^[A-Za-z0-9_-]{43}$/.test(fields.get("code_challenge") || ""),
    "PKCE S256",
  );

  const present = fields.has("resource");
  requireValue(!present || fields.get("resource") === profile.resource, "resource");
  if (!present) fields.set("resource", profile.resource);
  const target = new URL(profile.authorize);
  target.search = fields.toString();
  return { location: target.href, outcome: present ? "preserved" : "added" };
}

// Import operator-supplied public metadata. Never fetch user-provided URLs in the gateway.
export function fromMetadata(input, resource, server) {
  requireValue(resource?.resource === input.resource, "resource metadata");
  requireValue(
    Array.isArray(resource.authorization_servers) &&
      resource.authorization_servers.includes(input.issuer) &&
      server?.issuer === input.issuer,
    "issuer match",
  );
  requireValue(
    server.response_types_supported?.includes?.("code") &&
      Array.isArray(server.response_types_supported),
    "authorization code support",
  );
  requireValue(
    Array.isArray(server.code_challenge_methods_supported) &&
      server.code_challenge_methods_supported.includes("S256"),
    "advertised S256 support",
  );
  return validateProfile({
    ...input,
    authorize: server.authorization_endpoint,
    token: server.token_endpoint,
  });
}
