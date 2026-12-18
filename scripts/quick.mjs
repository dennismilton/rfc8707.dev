import { createHash } from "node:crypto";

// Standalone, dependency-free test for the downloaded source ZIP.
export function quickPage(source) {
  const files = [
    "site/core.mjs",
    "gateway/dynamic.mjs",
    "gateway/experiment.mjs",
    "gateway/page.mjs",
    "gateway/inspect.mjs",
    "gateway/worker.mjs",
    "test/demo.mjs",
  ];
  const modules = files
    .map((file) =>
      new TextDecoder()
        .decode(source[file])
        .replace(/^import .*$/gm, "")
        .replace(/^export default /gm, "const worker = ")
        .replace(/^export /gm, ""),
    )
    .join("\n");
  const script = `"use strict";
const profiles=[];
${modules}
const title=document.querySelector("h1"),list=document.querySelector("ul");
offlineChecks(worker).then(checks=>{
 for(const check of checks){
 const row=document.createElement("li"),result=document.createElement("b");
 row.textContent=check.name;result.textContent=check.pass?"Passed":"Failed";if(!check.pass)result.className="fail";
 row.append(result);list.append(row);
 }
 title.textContent=checks.filter(c=>c.pass).length+" of "+checks.length+" checks passed";
}).catch(()=>{title.textContent="Could not run the checks. Try a current browser."});
`;
  if (script.toLowerCase().includes("</script")) throw Error("Unsafe script");
  const digest = createHash("sha256").update(script).digest("base64");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'">
 <meta name="viewport" content="width=device-width, initial-scale=1"><title>RFC8707.dev · Offline test</title>
 <style>*{box-sizing:border-box}body{margin:0 auto;width:min(90%,620px);background:#f6f7fc;color:#14182b;font:16px/1.5 system-ui,sans-serif;padding:6vh 0}strong{color:#5543d7}h1{font-size:clamp(28px,6vw,42px);letter-spacing:-.05em;line-height:1.15;margin:24px 0 12px}p{color:#51596f}ul{background:white;border:1px solid #dfe3ed;border-radius:20px;list-style:none;padding:6px 20px}li{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #ebedf4}li:last-child{border:0}b{color:#06694b;font-size:14px}.fail{color:#ac3030}</style></head>
 <body><strong>RFC8707.dev · Offline test</strong><h1>Running checks…</h1><p>These checks use fictional requests. They test the adapter in this file. Your provider and account are never contacted.</p><noscript>Open this file in a browser with JavaScript enabled.</noscript><ul></ul><script>${script}</script></body></html>`;
}
