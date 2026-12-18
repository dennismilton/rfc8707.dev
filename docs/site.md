# Static site release

The website and the pilot gateway are separate Cloudflare projects. The site does not read pilot bindings. The ready-to-upload directory is dist/site. The standalone review file dist/RFC8707-preview.html links to GitHub and is only for local review. Keep dist/source.zip outside the public directory for GitHub releases.

1. Use npm ci and npm run check from a clean checkout. The command builds and tests both targets with dry runs. It cannot deploy either target. Review the source allowlist and inspect the resulting ZIP before sharing.
2. Run npm run preview, then open http://127.0.0.1:8788. Check navigation, all simulator modes, keyboard operation, local file import, copied values and JSON downloads on a phone and desktop. Inspect the built 404 and the security contact.
3. For public release confirm who can publish the site, the disclosure mailbox and hosting retention policy. Use fictional examples in the operator guide. Verify the opt-in test URL belongs to an approved host. The pilot has no public profile registration. The public documentation permits indexing. The authorization Worker sends a noindex header on its own responses.
4. Only after approval, check the Cloudflare account and ensure the apex is unused or already assigned to this static project. The site-only command is npx --no-install wrangler deploy --config wrangler.site.json. Review the custom domain and asset directory before confirming. The generic wrangler.json belongs to the gateway and must not be used to publish the website.
5. Check GET /, /flow, /flow.svg, /check, /setup, /docs, /diagnose, /privacy, /security and /.well-known/security.txt. Validate the response headers and a real 404. Check that /source.zip returns 404 and the source buttons link to GitHub. Check the private release manifest in dist/version.json. Test.html is generated when building the source ZIP.
6. Confirm the test gateway and the original deployment remain unchanged. If a release fails, restore the previous static-site version or remove its new route. Do not roll back the separate authorization service.

The build uses the configured apex for canonical URLs, the sitemap and social metadata. Check /sitemap.xml and /share.png after deployment. The share card source is site/share.svg. Render it with rsvg-convert site/share.svg -o site/share.png after visual edits. Keep both files in the release. Replace the site name, repository links and logo when deploying a fork.

Review site/security.txt before 1 December 2027. Replace its canonical host, contact, policy URL and the diagnostic address when self-hosting this website on another domain.
