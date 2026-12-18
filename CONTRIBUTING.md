# Contribution checklist

- Keep the runtime independent of vendors. No token handling, generic redirects, network discovery or automatic profile approval.
- Test failure cases with fictional clients and reserved example domains. No live OAuth URLs, user identifiers, HAR files, credentials or logs in issues or commits.
- Run npm ci and npm run check. Inspect the built site, Worker and source archive. List any new public files explicitly in scripts/build.mjs.
- Review changes to the registry, data flow, dependencies and headers with a second person. Update the operator guide and changelog.
- The project is MIT-licensed. Keep the license notice in redistributed copies. Contact security@rfc8707.dev privately for sensitive reports.
