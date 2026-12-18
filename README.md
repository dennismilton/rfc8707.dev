# RFC8707.dev

[Website](https://rfc8707.dev) · [Flow diagram](https://rfc8707.dev/flow) · [Test your client](https://rfc8707.dev/diagnose) · [GitHub releases](https://github.com/dennismilton/rfc8707.dev/releases)

An independent compatibility tool for OAuth clients that can change the authorization endpoint but leave out the resource indicator. The example uses a fictional calendar service. No Microsoft, Contentful or other vendor is built into the gateway.

## Start here

Download the attached **source.zip** from [GitHub Releases](https://github.com/dennismilton/rfc8707.dev/releases), extract it and open **Test.html** in a browser. Ten checks run locally with fictional requests. No installation, account, provider calls or network access required. From a Git checkout use `node verify.mjs` instead. Both paths exercise the same cases. GitHub’s automatic archives contain the source files only. The included HTML is a snapshot. Rebuild it to include any local edits.

For a controlled comparison on a dedicated test registration, see [same-connector A/B test](docs/operator.md#same-connector-ab-test). Normal operation adds a missing resource. A short operator-controlled test can leave it out on that registration only.

To see what a real client sends, use a temporary connector with the authorization URL set to `https://YOUR_GATEWAY/check` on an approved deployment. The result describes only the incoming request. Never paste an existing login link. See [testing limits](docs/operator.md#test-a-client) before drawing conclusions.

## Full development checks

Use Node.js 24.22+ on 24.x or 26.12+ on 26.x, with npm. From this checkout or the root of the extracted source ZIP:

```sh
npm ci
npm run check
npm run preview
```

Open [the local site](http://127.0.0.1:8788). Alternatively open dist/RFC8707-preview.html for a self-contained offline copy. Stop the preview with Ctrl+C. The preview serves static files on loopback only. No Cloudflare login, OAuth client or network access to a provider is required. Installing dependencies needs registry access.

1. Toggle **Missing**, **Matching** and **Different**. The simulator calls the same pure function as the Worker with synthetic values. It never follows a redirect.
2. Open **Check compatibility**. A client already sending the correct parameter should use its original endpoints. Any unsupported prerequisite blocks the recommendation. Unknowns require verification.
3. Open **Setup** and generate a draft from public data only. The JSON is not sent to a service. Downloading a profile does not activate it.
4. Review **Security**, **Privacy** and the GitHub repository. See the [operator guide](docs/operator.md) for registry review, metadata import, test cases and manual rollout.

## How it works

![OAuth sequence from client registration through SSO to an authenticated MCP request](site/flow.svg)

Only steps 04 and 05 reach the gateway. The client starts a fresh authorization code flow with S256 PKCE. The browser visits the configured gateway path and follows a redirect to the reviewed provider. The provider handles sign-in and consent, then redirects the browser to the client’s registered callback. Tokens and MCP content travel directly between the client and the appropriate server.

| Incoming resource | Standard gateway behavior |
| --- | --- |
| Missing | Add the resource from the approved profile |
| Exact match | Keep one copy |
| Conflicting, empty or repeated | Reject the request |

The hosted diagnostic at [Test your client](https://rfc8707.dev/diagnose) stops before sign-in. Real redirects require an operator-approved profile or a [self-hosted deployment](docs/operator.md#deploy-your-own-gateway). Generating a profile does not activate a route.

The authorization route handles a browser request and returns a redirect. The optional diagnostic route stops locally. It never calls an upstream endpoint. Each profile pins a provider and resource. The default mode pins a single client and callback. An optional [dynamic policy](docs/operator.md#multiple-connectors-on-one-url) lets multiple clients register directly with the provider and share the same authorization URL. The provider checks the exact client and callback pairing. The gateway checks the callback family and client ID syntax. This allows multiple tenants to reach the provider. PRIVATE_PROFILES takes a JSON array of reviewed profiles at deployment. An optional PILOT_PROFILE keeps the original single-profile configuration working. Neither belongs in a public checkout. Unknown profiles, invalid fields, duplicate parameters and a conflicting resource fail closed. There is no token exchange, discovery proxy, registration endpoint, MCP endpoint, telemetry SDK or database.

**Compatibility limit.** This only modifies the first leg. The [MCP authorization specification](https://modelcontextprotocol.io/specification/latest/basic/authorization) requires resource indicators in both authorization and token requests. A missing resource in a token request remains missing. Do not promise full MCP compliance, correct audience or a working refresh based on a redirect. Clients that enforce issuer discovery may reject split endpoints. Prefer a native client fix.

## Source and deployment

- [site/core.mjs](site/core.mjs) contains shared validation and resource handling.
- [gateway/worker.mjs](gateway/worker.mjs) enforces host, path, method and rate limits. [gateway/profiles.json](gateway/profiles.json) is empty by default.
- [scripts/build.mjs](scripts/build.mjs) produces the static site, source archive, version metadata and Worker dry-run. CI tests and audits the build without deployment credentials. The [site release guide](docs/site.md) covers the separate static project. Its configuration targets rfc8707.dev. Change the domain before self-hosting.
- Review [security boundaries](SECURITY.md) and [contribution rules](CONTRIBUTING.md). The project is licensed under the [MIT License](LICENSE), copyright 2026 MiltonConsult ApS. Report concerns privately to security@rfc8707.dev.

[Resource indicators, RFC 8707](https://www.rfc-editor.org/rfc/rfc8707) · [OAuth security, RFC 9700](https://www.rfc-editor.org/rfc/rfc9700) · [PKCE, RFC 7636](https://www.rfc-editor.org/rfc/rfc7636)
