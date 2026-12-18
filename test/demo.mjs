import { sample } from "../site/core.mjs";

// These internal requests use fixed, fictional input. Never follow their Location.
export async function selfTest(run, origin) {
  const base = {
    response_type: "code",
    client_id: sample.clientId,
    redirect_uri: sample.callback,
    state: "synthetic",
    code_challenge: "A".repeat(43),
    code_challenge_method: "S256",
  };
  const checks = [];
  for (const [name, extra, expected] of [
    ["Add a missing resource", {}, 302],
    ["Keep a matching resource", { resource: sample.resource }, 302],
    ["Reject another resource", { resource: "https://another.example.org" }, 400],
    ["Reject another callback", { redirect_uri: "https://another.example.org/callback" }, 400],
    ["Require S256 PKCE", { code_challenge_method: "plain" }, 400],
  ]) {
    const params = new URLSearchParams({ ...base, ...extra });
    const response = await run(new Request(origin + "/a/" + sample.id + "/authorize?" + params));
    const redirect = response.headers.get("location");
    const target = redirect ? new URL(redirect) : null;
    const safe =
      expected === 302
        ? target?.origin + target?.pathname === sample.authorize &&
          target.searchParams.getAll("resource").length === 1 &&
          target.searchParams.get("resource") === sample.resource
        : !redirect;
    checks.push({
      name,
      status: response.status,
      expected,
      pass: response.status === expected && safe,
    });
  }
  return { mode: "synthetic", passed: checks.every((x) => x.pass), checks };
}

export async function offlineChecks(worker) {
  const origin = "https://gateway.example.org";
  const env = {
    PUBLIC_HOST: new URL(origin).host,
    PRIVATE_PROFILES: JSON.stringify([sample]),
    LIMITER: { limit: async () => ({ success: true }) },
  };
  const run = (request) => worker.fetch(request, env);
  const { checks } = await selfTest(run, origin);
  const q = new URLSearchParams({
    response_type: "code",
    redirect_uri: sample.callback,
    client_id: sample.clientId,
    state: "synthetic",
    code_challenge_method: "S256",
    code_challenge: "A".repeat(43),
  });
  for (const [extra, expected] of [
    ["", "Resource missing"],
    ["&resource=https%3A%2F%2Fexample.org", "Resource present"],
    ["&resource=", "Resource empty"],
    ["&resource=x&resource=y", "Multiple resources"],
    ["&code=private", "Cannot assess"],
  ]) {
    const r = await run(new Request(origin + "/check?" + q + extra));
    const body = await r.text();
    const pass =
      r.status === (extra.includes("code=") ? 400 : 200) &&
      body.includes("<h1>" + expected) &&
      !r.headers.has("location") &&
      !body.includes("synthetic") &&
      !body.includes("example.org") &&
      !body.includes("private");
    checks.push({ name: "Client test · " + expected, pass });
  }
  return checks;
}
