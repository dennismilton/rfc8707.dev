import { readFileSync } from "node:fs";
import { fromMetadata, validateProfile } from "../site/core.mjs";
const files = process.argv.slice(2);
if (![1, 3].includes(files.length))
  throw Error("Provide a profile JSON file, or a partial profile and two public metadata files.");
const [profile, resource, server] = files.map((file) => JSON.parse(readFileSync(file, "utf8")));
const draft = files.length === 1 ? validateProfile(profile) : fromMetadata(profile, resource, server);
console.log(JSON.stringify(draft, null, 2));
