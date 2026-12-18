# Security and privacy

The public source contains an empty profile registry. Hosted profiles are configured separately in Cloudflare. Send security reports privately to security@rfc8707.dev (MiltonConsult ApS). Use synthetic examples, never real authorization URLs, cookies, tokens, state or account details.

The gateway is a trusted participant in the browser redirect. It can observe the public client ID, registered callback, state, PKCE challenge, optional scopes, nonce, prompt and resource. It can also receive unsolicited sensitive inputs. It rejects unexpected parameters, Authorization headers and non-GET traffic without echoing submitted data. Never put secrets in state. Only the provider and client exchange the code, verifier and tokens in the intended flow.

The registry pins destinations. By default the Worker pins the client and callback as well. If a profile opts into provider registration, any caller matching the configured public syntax can reach the fixed provider. Even an unregistered pair can receive a gateway redirect. The provider must enforce exact registration matching before granting access. Never infer tenant ownership from a shared callback host. It does not authenticate a tenant, browser or caller. Review every destination, including issuer changes and the public client owner, before approval. A compromised deployment could redirect users elsewhere. Use dedicated domains, limited deployment permissions, independently reviewed changes and an incident plan.

The application has no outgoing fetch, persistent request storage, access log or analytics. The hosting platform, proxies, DNS infrastructure and browsers can process metadata or URLs. A source digest and public Git history cannot prove runtime behavior. The built-in rate limiter uses the public profile ID. It is not a guaranteed global quota.

Scope excludes token exchange, redirects to arbitrary request-supplied destinations, credential management, proxying Dynamic Client Registration and hosted discovery of untrusted addresses. Do not put an identity provider's client secret in a public profile. For review gates see [the operator guide](docs/operator.md).

A time-limited AB_TEST deployment can suppress injection for one dedicated registration. It affects every user of that registration. The operator controls the binding. External callers cannot switch modes. A matching request produces a fixed arm or skip marker with no request values. Cloudflare live tails can include additional request metadata. Limit access, discard raw events and remove the binding after testing.

The optional /check route reports only a fixed classification of an incoming authorization request. No redirect is returned. A source archive includes committed profiles and a generated offline test. Use PRIVATE_PROFILES for deployment-only configuration. Use disposable test data. Hosting infrastructure and browser history may retain URLs.
