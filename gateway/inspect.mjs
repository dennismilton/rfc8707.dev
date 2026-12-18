// Read only the shape of an opt-in request. Never reflect or persist any values.
const inspectionFields = new Set([
  "client_id",
  "redirect_uri",
  "response_type",
  "response_mode",
  "scope",
  "state",
  "code_challenge",
  "code_challenge_method",
  "resource",
  "nonce",
  "prompt",
]);
export function inspect(query) {
  if (!query) return "instructions";
  if (query.length > 8192 || /%(?![0-9a-f]{2})/i.test(query)) return "unreadable";
  const fields = new URLSearchParams(query);
  const seen = new Set();
  for (const [key, value] of fields) {
    if (!inspectionFields.has(key) || /[\u0000-\u001f\u007f\ufffd]/.test(value)) return "unreadable";
    if (seen.has(key) && key !== "resource") return "unreadable";
    seen.add(key);
  }
  if (fields.get("response_type") !== "code" || !fields.get("client_id") || !fields.get("redirect_uri"))
    return "unreadable";
  const resources = fields.getAll("resource");
  if (!resources.length) return "missing";
  if (resources.length > 1) return "multiple";
  if (!resources[0].trim()) return "empty";
  return "present";
}
