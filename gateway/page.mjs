// Fixed copy only. Never interpolate the request URL, profile, headers or query.
const pages = {
  instructions: [
    "Test your client.",
    "Set this as the authorization URL in a temporary connector. Choose Sign in to check whether your app sends the resource parameter.",
  ],
  unreadable: [
    "Cannot assess this request.",
    "Use a test connector and its authorization code flow. Do not send tokens, secrets or callback URLs from a completed sign-in.",
  ],
  missing: [
    "Resource missing.",
    "This authorization request omitted the resource parameter. This alone cannot establish why a sign-in failed.",
  ],
  present: [
    "Resource present.",
    "This request includes a nonempty resource value. Its destination and the token request have not been verified.",
  ],
  multiple: [
    "Multiple resources.",
    "The request contains several resource parameters. This adapter supports one target per profile.",
  ],
  empty: [
    "Resource empty.",
    "The resource field is present but empty. The adapter rejects this request.",
  ],
  200: [
    "Start in your app.",
    "Open the app you want to connect and choose Sign in. You can close this tab.",
  ],
  400: [
    "Sign-in couldn’t start.",
    "Return to your app and try again. If this keeps happening, contact your administrator.",
  ],
  404: ["Page not found.", "Return to the app you started from. You can close this tab."],
  429: ["Please wait a moment.", "Return to your app and try signing in again in a minute."],
  503: ["Sign-in is unavailable.", "Return to your app and try again later."],
};

const style = `
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100svh;display:grid;place-items:center;background:#f6f7fc;color:#14182b;font:17px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
main{width:min(90%,32rem);text-align:center;padding:3rem 0}
svg{display:block;width:min(100%,21rem);margin:auto}
h1{font-size:clamp(2rem,6vw,2.7rem);line-height:1.13;letter-spacing:-.05em;margin:1.7rem 0 .9rem}
p{max-width:23em;margin:0 auto;color:#51596f;text-wrap:pretty}
.note{font-size:14px;margin-top:1.75rem}footer{font-weight:650;font-size:15px;letter-spacing:-.03em;margin-top:3rem}
code{display:block;user-select:all;overflow-wrap:anywhere;font-size:15px;margin:1.75rem 0 1rem}
button{color:white;background:#5141db;padding:13px 20px;border-radius:12px;border:0;cursor:pointer;font:600 16px system-ui,sans-serif}
button:hover{background:#3931ad}span{color:#5543d7}
@media(prefers-color-scheme:dark){body{background:#121427;color:#f5f6ff}p{color:#b9c0da}span{color:#b2a7ff}}
`;

export function page(status, headers, kind = status) {
  const [title, message] = pages[kind];
  return new Response(
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<script>try{history.replaceState(null,"",location.pathname)}catch{}
document.addEventListener("DOMContentLoaded",()=>{
 const button=document.getElementById("copy");
 if(!button)return;
 const url=location.origin+"/check";
 document.querySelector("code").textContent=url;
 button.onclick=async()=>{try{await navigator.clipboard.writeText(url);button.textContent="Copied"}catch{button.textContent="Select the address above to copy it"}};
});<\/script><title>${title} · RFC8707.dev</title><style>${style}</style></head>
<body><main>
<svg aria-hidden="true" viewBox="0 0 336 88" fill="none">
<path d="M12 44h107m98 0h107" stroke="#958adc" stroke-width="1.5" stroke-dasharray="3 5"/>
<g fill="#a69dec"><circle cx="10" cy="44" r="3"/><circle cx="326" cy="44" r="3"/></g>
<g stroke="#8979fa" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m88 39 5 5-5 5m151-10 5 5-5 5"/></g>
<rect x="124" width="88" height="88" rx="26" fill="#8172ed" opacity=".12"/>
<rect x="132" y="8" width="72" height="72" rx="21" fill="#5141db"/>
<path d="M148 34h39m-9-9 9 9-9 9m10 11h-39m9-9-9 9 9 9" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
<h1>${title}</h1><p>${message}</p>${kind !== status && kind !== "instructions" ? "<p class='note'>Test complete. No redirect was sent. Close this tab and remove the test connection.</p>" : ""}
${kind === "instructions" ? '<code></code><button id="copy" type="button" aria-live="polite">Copy test URL</button><p class="note">The request reaches this service. The check stops before login and never displays the values. Use only a test account.</p>' : ""}
<footer>RFC8707<span>.dev</span></footer></main></body></html>`,
    {
      status,
      headers: {
        ...headers,
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          headers["Content-Security-Policy"] +
          "; script-src 'sha256-xKqnQ/VDzoa5oD+je/IpKm46MsqM5Oapm7R5qK/moIw='; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'",
      },
    },
  );
}
