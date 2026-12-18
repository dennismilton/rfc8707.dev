import { authorize, endpoint, validateRegistry } from "../site/core.mjs";

// Registration and the exact client-to-callback binding live at the issuer.
// The gateway constrains only the client syntax, callback family and destination.
export function authorizeDynamic(profile, host, rule, query) {
  if (
    query.length > 8192 ||
    !rule ||
    !Number.isInteger(rule.clientIdLength) ||
    rule.clientIdLength < 1 ||
    rule.clientIdLength > 256
  )
    throw Error("Invalid rule");
  const prefix = endpoint(rule.callbackBase, "callback base");
  if (!prefix.pathname.endsWith("/") || prefix.pathname === "/" || prefix.hostname === host)
    throw Error("Invalid callback base");

  const params = new URLSearchParams(query);
  const clientId = params.get("client_id");
  const callback = params.get("redirect_uri");
  if (
    !clientId ||
    clientId === profile.clientId ||
    clientId.length !== rule.clientIdLength ||
    !/^[A-Za-z0-9_-]+$/.test(clientId)
  )
    throw Error("Invalid client");
  if (
    !callback?.startsWith(rule.callbackBase) ||
    !/^[A-Za-z0-9_-]{1,512}$/.test(callback.slice(rule.callbackBase.length))
  )
    throw Error("Invalid callback");

  // A fresh object for this request only. Never change the pinned profile.
  const requestProfile = { ...profile, clientId, callback };
  validateRegistry([requestProfile], host);
  return authorize(requestProfile, query);
}
