import worker from "./gateway/worker.mjs";
import { offlineChecks } from "./test/demo.mjs";
const checks = await offlineChecks(worker);
for (const row of checks) console.log(row.pass ? "PASS" : "FAIL", row.name);
if (!checks.every((row) => row.pass)) process.exitCode = 1;
console.log(
  checks.filter((c) => c.pass).length +
    "/" +
    checks.length +
    " offline checks passed. No provider, sign-in or token exchange tested.",
);
