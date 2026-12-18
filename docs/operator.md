# Operator guide

## Decide whether to use the adapter

Use only with a client that accepts a separate browser authorization URL, preserves the real issuer and can use a client registered with the provider and an HTTPS callback. Confirm that the provider supports code flow with S256. Only public configuration belongs in a profile. Client credentials and token requests stay with the original client and provider.

The gateway cannot change a direct token request. If your client omits a required resource at exchange or refresh, stop here. A successful authorization redirect alone is insufficient. Gateway-hosted registration, loopback and custom-scheme callbacks, signed request objects, PAR, arbitrary extensions and multiple target resources are outside this preview.

## Test a client

For a browser check, follow the offline instructions at https://github.com/dennismilton/rfc8707.dev. In a checkout use `node verify.mjs`. These checks verify local request handling. They do not model an identity provider.

For an optional live observation, use an approved, disposable connector. Set only its authorization URL to https://gateway.example.org/check, replacing the example origin with your own trusted gateway. Keep registration and token URLs at the provider. Start sign-in once. The request reaches the gateway and hosting platform. It can contain public client metadata, state, scope and a PKCE challenge. Never send secrets. The response is a fixed message. It does not reflect values, follow a redirect, issue tokens or complete sign-in. Close the tab and remove the test connector.

Missing means the observed request omitted the parameter. Empty and multiple values are separate results. Present says nothing about the intended audience. An unreadable request or an error before reaching the gateway is inconclusive. The gateway may receive a different request when discovery, target URL, account or registration changes.

To test causality use a controlled test client with a fixed registration, issuer, callback, user, scope and operation. Change only whether the expected resource is included at the stage in question. Use fresh state, PKCE and grants for every attempt. Repeat in reverse order. Record sanitized outcomes from the provider, token exchange and a read-only API call. Two login redirects are inconclusive. If the client cannot hold registration and other conditions constant, describe the result as an observation. Never replay a login URL or send tokens to this tool.

## Same-connector A/B test

Use one dedicated test connector. Every user of that registration shares the setting. The default is B. There is no client-facing switch. Keep the issuer, redirect URI, scope, user account, permissions and read-only operation fixed.

1. Run a fresh login through the ordinary authorization route. Confirm the request omitted resource. Check the registration against the tester's confirmation. Do not select an arbitrary log entry.
2. Compute the lowercase SHA-256 hex digest of the UTF-8 bytes of `JSON.stringify([pathname, clientId, redirectUri])` locally. Use the exact path and decoded parameter values from the approved registration. The digest is pseudonymous, not an access credential.
3. Set the private deployment binding `AB_TEST` to a JSON string with `pair` (digest), `arm` ("A" or "B"), `start` (Unix milliseconds) and `end` (exclusive Unix milliseconds). Keep the interval at most 900000 ms. Preserve existing bindings. A suppresses only the gateway's own addition. B keeps it. Malformed or expired settings restore ordinary behavior.
4. Verify the active deployment. Start a fresh sign-in for each attempt from the same connector, without re-registering. A cached connection is inconclusive. An ephemeral tail shows only the application markers `AB1 A`, `AB1 B` or `AB1 SKIP` for the matched registration. SKIP means the request already included resource. Exclude that attempt. Treat an absent marker as unconfirmed during a switch.
5. Record the sign-in result and the result of the same read-only MCP operation. Change only the arm and repeat. Repeat in reverse order. Stop the tail and remove the binding after testing. No login links, codes or tokens belong in a report.

Both arms return a redirect on valid input. A redirect establishes only the outbound request shape. The gateway cannot see downstream consent, exchange or API results.

## Multiple connectors on one URL

Keep registration and token requests at the provider. Use the same gateway URL for multiple clients of one profile only after verifying that the provider rejects unregistered and mismatched callbacks. In dynamic mode the gateway only checks a client ID format and an exact HTTPS callback prefix with one path segment. It cannot identify a tenant. Any matching caller can receive a redirect to the fixed issuer.

Configure the optional DYNAMIC_RULES binding as a JSON string keyed by profile ID. This fictional example accepts a 16-character ID and one callback segment after the prefix. Both use letters, digits, underscores and hyphens.

```json
{"calendar":{"callbackBase":"https://client.example.org/oauth/","clientIdLength":16}}
```

A pinned client ID still requires its original exact callback. Remove the rule to restore pinned-only behavior. Registration, token exchange and refresh go directly to the provider. Preserve runtime bindings on every release.

## Inspect public metadata offline

Use provider documentation and independently verified public metadata. Do not give the service a URL to fetch. The CLI accepts local JSON files only.

1. Prepare an input JSON object with exactly id, clientId, callback, resource and issuer. Example values are available in the Setup page. Remove authorize and token for the three-file mode.
2. Save the verified OAuth protected resource and authorization server metadata in two separate files. The helper checks resource, issuer, authorization code support and S256, then reads the provider endpoints.
3. Run one of the following from the project root. Replace the illustrative paths with your files.

```sh
npm run profile -- /path/to/profile.json
npm run profile -- /path/to/input.json /path/to/resource.json /path/to/server.json
```

Output is a public draft on stdout. No activation occurs. A file can claim any issuer. Verify ownership, issuer spelling and canonical resource including the relevant tenant path. A metadata match is not proof of control. Never accept profiles from untrusted input automatically.

## Add another system

Review all seven fields. Pin the ID to a lowercase path segment. Register the exact callback with the provider. A public client ID must not be a credential. The issuer, authorize, token, resource and callback values are HTTPS URLs without ports, userinfo, queries or fragments. This deliberately narrow subset excludes otherwise valid OAuth configurations. Review each origin for open redirects, DNS control and undesired internal destinations. Do not use any of the gateway's own domains for upstream URLs.

Use Setup to generate one reviewed JSON object per resource. Keep gateway/profiles.json empty in a public repo. Configure PRIVATE_PROFILES as a JSON array in a Cloudflare secret binding outside source control. Include existing private entries when updating it. The optional single PILOT_PROFILE stays separate. All IDs across the three sources must be unique. Check the combined set in a local test instance first. An invalid configuration fails closed for authorization.

```json
[{"id":"calendar","issuer":"https://identity.example.org","authorize":"https://identity.example.org/authorize","token":"https://identity.example.org/token","resource":"https://calendar.example.org/mcp","clientId":"example-desktop","callback":"https://client.example.org/oauth/callback"}]
```

Use a distinct ID for each destination. With this profile the authorization URL is https://gateway.example.org/a/calendar/authorize. Repeat for the next resource. Never accept a destination supplied in the request. The issuer and token fields are metadata. The Worker does not call either of them. Only the authorize and resource values control the redirect.

Configure the client with the original issuer, resource and token URL. Only the authorization URL changes to the chosen host and /a/PROFILE_ID/authorize. The original provider callback stays unchanged. State must be opaque, short-lived, unpredictable and validated by the client. The client must validate the authorization response and issuer. The provider verifies PKCE and consent. The gateway only checks presence and syntax.

## Inspect and test the build

Run npm ci, npm run check and npm run preview. The full suite includes workerd tests, multiple clients, profile separation and the offline HTML. The default configuration has no real provider. Successful requests return 302. A conflicting value or unknown profile returns 400. An unknown route returns 404. Limit rejection returns 429. Binding or registry failures can return 503.

The public site is dist/site. Only GitHub distributes the source. The build prepares a separate release artifact with Test.html and stores its digest in dist/version.json outside the static root. A source digest cannot attest to a running deployment. Inspect deployments in the hosting account. No public version or self-test endpoint is required.

The Worker build is dist/build/wrangler.json and the dry-run output is dist/bundle. The configuration has no route, workers.dev or preview URL. Running the local site preview does not start the gateway. The checked-in hostname belongs to the project. Replace it with a hostname you control.

## Deploy your own gateway

1. Use a separate Cloudflare Worker and a dedicated HTTPS hostname you control. Run `npm ci` and `npm run check` first. The website is optional.
2. Copy `wrangler.json` to `gateway.private.json` beside it. Set a unique Worker name, update `vars.PUBLIC_HOST` and use a separate numeric limiter namespace. Keep workers.dev and preview URLs disabled. Keep the public registry empty.
3. Run `npx --no-install wrangler login`, check the selected account with `npx --no-install wrangler whoami` and run `npx --no-install wrangler deploy --config gateway.private.json --dry-run`. Review the target, then run the same deploy command without `--dry-run` to create the unconfigured Worker.
4. Run `npx --no-install wrangler secret put PRIVATE_PROFILES --config gateway.private.json`. Supply the complete reviewed JSON array at the prompt. Never include OAuth secrets. Leave dynamic rules and A/B testing disabled unless separately reviewed.
5. Under the Worker’s Domains & Routes settings, add the same hostname as a custom domain on your Cloudflare zone. Confirm TLS, test a valid and invalid request, then set the client’s authorization URL. Leave the issuer, registration, token endpoint and MCP resource at the provider. Keep the deployment configuration private.

## Before any live use

- Keep the MiltonConsult ApS MIT notice and verify your private disclosure contact. Complete an independent security review and document hosting responsibilities, privacy disclosures and retention. Review access to the hosting account and deployment pipeline. Require review of code and profile changes.
- Use separate hosts for site and authorization. Review the exact host binding and limiter namespace. Check the static host applies _headers, serves .mjs as JavaScript and supports extensionless paths. Keep the public service closed until the review gates pass.
- Test with dedicated non-production credentials and narrowly scoped access. Verify state, issuer, exact callback, resource and the intended token audience at the resource server. Read a permitted item. Confirm access to an unrelated resource is denied. Verify direct refresh after expiry. Never export tokens for diagnosis.
- Review privacy and request metadata at every layer. Test rate limits, disable one profile and practice rollback. Local per-profile rate limits are approximate per Cloudflare location and are not an identity boundary.
- Record provider, client version and tested behavior without account identifiers. Support claims require evidence per pairing. Prefer native support and retire profiles when a client updates.
- On incident disable affected routes, revoke compromised grants with the provider and revert to a reviewed version. Traffic changes cannot revoke issued tokens.
