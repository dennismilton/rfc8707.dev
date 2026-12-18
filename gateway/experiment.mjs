// Run only after the normal pinned or dynamic authorization checks have passed.
// Bind to one registration. Retries stay in the same arm until the operator switches.
export async function experiment(redirect, url, setting, now = Date.now()) {
  if (!setting) return redirect.location;
  try {
    const { pair, arm, start, end } = JSON.parse(setting);
    if (
      !["A", "B"].includes(arm) ||
      typeof pair !== "string" ||
      !/^[a-f0-9]{64}$/.test(pair) ||
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      now < start ||
      now >= end ||
      end - start > 15 * 60_000
    )
      return redirect.location;

    const q = url.searchParams;
    const key = JSON.stringify([url.pathname, q.get("client_id"), q.get("redirect_uri")]);
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
    const hash = Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
    if (hash !== pair) return redirect.location;

    // Never strip a resource supplied by a caller. Such a request cannot be a control.
    if (redirect.outcome !== "added" || q.has("resource")) {
      console.log("AB1 SKIP");
      return redirect.location;
    }
    const target = new URL(redirect.location);
    if (arm === "A") target.searchParams.delete("resource");
    console.log(target.searchParams.has("resource") ? "AB1 B" : "AB1 A");
    return target.href;
  } catch {
    // Invalid settings must never disable the adapter.
    return redirect.location;
  }
}
