import { sample, authorize, validateRegistry, fromMetadata } from "./core.mjs";

const $ = (s) => document.querySelector(s);
const offline = document.documentElement.hasAttribute("data-offline");
const linkFor = (page) => (offline ? "#" + page : "/" + page);

function showPage() {
  const pages = Array.from(document.querySelectorAll("main>section"));
  const hash = location.hash.slice(1);
  const route = offline ? hash : location.pathname.replace(/^\/|\/$/g, "").replace(/\.html$/, "");
  if (offline && hash === "main") {
    $("#main").focus();
    return;
  }
  const active = pages.find((page) => page.id === (route || "home")) || $("#not-found") || pages[0];
  for (const page of pages) page.hidden = page !== active;
  for (const a of document.querySelectorAll("nav .links a")) {
    if (a.getAttribute("href") === linkFor(active.id)) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  if (offline)
    document.title =
      active.id === "home"
        ? "RFC8707.dev — OAuth resource indicators"
        : active.querySelector("h1").textContent + " · RFC8707.dev";
}
showPage();
if (offline)
  window.addEventListener("hashchange", () => {
    showPage();
    $("#main").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });

if ($("#home")) {
  function simulate(mode) {
    const params = new URLSearchParams({
      response_type: "code",
      client_id: sample.clientId,
      redirect_uri: sample.callback,
      state: "local-demo",
      code_challenge: "A".repeat(43),
      code_challenge_method: "S256",
    });
    if (mode !== "missing")
      params.set("resource", mode === "present" ? sample.resource : "https://other.example.org");
    for (const tab of document.querySelectorAll("[data-mode]"))
      tab.setAttribute("aria-pressed", String(tab.dataset.mode === mode));
    $("#incoming").textContent = params.has("resource")
      ? "resource=" + params.get("resource")
      : "No resource parameter";
    try {
      const reply = authorize(sample, params.toString());
      const target = new URL(reply.location);
      $("#result").textContent = "resource=" + target.searchParams.get("resource");
      $("#outcome").textContent = "✓ Resource " + reply.outcome + "";
      $("#outcome").className = "";
    } catch {
      $("#result").textContent = "No redirect";
      $("#outcome").textContent = "× Resource does not match the reviewed profile";
      $("#outcome").className = "bad";
    }
  }
  for (const btn of document.querySelectorAll("[data-mode]"))
    btn.onclick = () => simulate(btn.dataset.mode);
  simulate("missing");
}
if ($("#checker")) {
  const questions = [
    [
      "Does the authorization request already include resource?",
      "If the value is wrong, correct it in the client. The gateway only adds a missing value.",
    ],
    [
      "Can you set a separate authorization URL?",
      "The client must retain its original issuer and provider token URL.",
    ],
    [
      "Can your client register with the provider or use a registered ID with S256 PKCE?",
      "You also need state and an exact HTTPS callback without a query string.",
    ],
    [
      "Does direct code exchange work with the parameters your client sends?",
      "Confirm this with the provider. A redirect is insufficient evidence.",
    ],
    [
      "Does direct refresh work, or is refresh unnecessary?",
      "If the client needs refresh, verify it after the access token expires.",
    ],
  ];
  const controls = questions.map(([question, help], i) => {
    const fieldset = document.createElement("fieldset");
    fieldset.innerHTML = '<legend></legend><p></p><div class="answers"></div>';
    fieldset.querySelector("legend").textContent = question;
    fieldset.querySelector("p").textContent = help;
    const inputs = [];
    for (const [text, value] of [
      ["Yes", "yes"],
      ["No", "no"],
      ["Not sure", "unknown"],
    ]) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "radio";
      input.name = "q" + i;
      input.value = value;
      label.append(input, document.createTextNode(text));
      fieldset.querySelector(".answers").append(label);
      inputs.push(input);
    }
    $("#questions").append(fieldset);
    return inputs;
  });
  function assess() {
    const answers = controls.map((inputs) => inputs.find((input) => input.checked)?.value);
    const count = answers.filter(Boolean).length;
    $("#progress").value = count;
    $("#answered").textContent = count + " of 5 answered";
    const [native, ...requirements] = answers;
    let summary = "More information needed",
      reason = "Choose an answer for each step. If you’re unsure, verify that step before signing in.",
      state = "review";
    if (native === "yes") {
      summary = "Check the existing resource";
      reason =
        "Confirm the resource matches the provider’s exact URI. Check token exchange and refresh separately. The gateway cannot correct an existing value.";
      state = "native";
    } else if (requirements.includes("no")) {
      summary = "This gateway cannot fix this flow";
      state = "blocked";
      reason = [
        "Your client must let you change just the authorization endpoint.",
        "Use provider registration or a pinned client with an HTTPS callback, state and S256 PKCE.",
        "A failed direct token exchange needs a change to the client or provider.",
        "The gateway cannot add a resource to a refresh request. Resolve refresh with your provider first.",
      ][requirements.indexOf("no")];
    } else if (count === 5 && !answers.includes("unknown")) {
      summary = "Candidate for a pilot";
      state = "candidate";
      reason =
        "Verify the audience and access with a limited test account. A profile still needs operator review.";
    } else if (count === 5) {
      reason =
        "Still to verify: " +
        answers
          .map((answer, i) =>
            answer === "unknown"
              ? [
                  "resource in the authorization request",
                  "split endpoints",
                  "registration and PKCE",
                  "code exchange",
                  "refresh",
                ][i]
              : null,
          )
          .filter(Boolean)
          .join(", ") +
        ".";
    }
    $("#decision").textContent = summary;
    $("#reason").textContent = reason;
    $("#verdict").dataset.state = state;
    $("#next").href = linkFor(state === "candidate" ? "setup" : "docs");
    $("#next").textContent =
      state === "candidate" ? "Prepare a profile →" : "Review the requirements →";
  }
  $("#checker").onchange = assess;
  $("#checker").onreset = () => setTimeout(assess, 0);
  assess();
}
if ($("#generator")) {
  const labels = {
    id: "Profile name",
    clientId: "Public client ID",
    resource: "Resource URI",
    issuer: "Issuer",
    authorize: "Provider authorization endpoint",
    token: "Direct token endpoint",
    callback: "Registered HTTPS callback",
  };
  const form = $("#generator");
  for (const [key, title] of Object.entries(labels)) {
    const label = document.createElement("label");
    label.textContent = title;
    const input = document.createElement("input");
    input.name = key;
    input.defaultValue = sample[key];
    input.required = true;
    input.maxLength = key === "id" ? 48 : key === "clientId" ? 256 : 2048;
    input.spellcheck = false;
    input.autocapitalize = "off";
    if (!["id", "clientId"].includes(key)) input.inputMode = "url";
    label.append(input);
    $("#fields").append(label);
  }
  function clearOutput() {
    $("#output").hidden = true;
    $("#problem").textContent = "";
    $("#profile").textContent = "";
    $("#endpoints").replaceChildren();
    $("#copy-status").textContent = "";
  }
  let revision = 0;
  function changed() {
    revision++;
    clearOutput();
    $("#import-result").textContent = "";
  }
  form.oninput = changed;
  form.onreset = changed;
  const draft = () => Object.fromEntries(new FormData(form));
  function validate(profile) {
    const host = $("#gateway").value;
    if (!/^[a-z0-9.-]+$/.test(host)) throw Error("Check gateway host.");
    validateRegistry([profile], host);
    return host;
  }

  async function readMetadata(input) {
    const file = $(input).files[0];
    if (!file || file.size > 128 * 1024) throw Error("Choose both files, each no bigger than 128 KiB.");
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      throw Error("Choose valid UTF-8 JSON files.");
    }
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw Error("Each file must contain one JSON object.");
    return data;
  }
  $("#import").onclick = async () => {
    changed();
    const start = revision;
    try {
      const [resource, server] = await Promise.all([
        readMetadata("#resource-file"),
        readMetadata("#issuer-file"),
      ]);
      if (start !== revision) return;
      const { id, clientId, callback } = draft();
      const values = fromMetadata(
        { id, clientId, callback, resource: resource.resource, issuer: server.issuer },
        resource,
        server,
      );
      validate(values);
      for (const key of ["issuer", "resource", "authorize", "token"])
        form.elements.namedItem(key).value = values[key];
      $("#import-result").textContent =
        "Issuer matched. Code flow and S256 advertised. Review all four imported addresses before generating.";
    } catch (error) {
      if (start === revision)
        $("#import-result").textContent =
          error.message.startsWith("Check ") ||
          error.message.startsWith("Choose ") ||
          error.message.startsWith("Each file")
            ? error.message
            : "Could not validate these files.";
    }
  };
  async function copy(value) {
    const status = $("#copy-status");
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = "Copied to clipboard.";
    } catch {
      status.textContent =
        "Clipboard unavailable. Select the text to copy it manually or download the JSON.";
    }
  }
  function endpointRow(title, value) {
    const row = document.createElement("div");
    const label = document.createElement("span");
    label.textContent = title;
    const text = document.createElement("code");
    text.textContent = value;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Copy";
    button.setAttribute("aria-label", "Copy " + title);
    button.onclick = () => copy(value);
    row.append(label, text, button);
    $("#endpoints").append(row);
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    clearOutput();
    const profile = draft();
    let host;
    try {
      host = validate(profile);
    } catch (error) {
      const help = {
        "Check profile name.":
          "Use 2–48 lowercase letters, digits or hyphens, beginning with a letter.",
        "Check public client ID.":
          "Use a public ID of up to 256 letters, digits, dots, colons, hyphens, underscores or tildes.",
        "Check gateway host.": "Use a lowercase hostname without a scheme, port or path.",
        "Check upstream host.": "The gateway must have its own hostname.",
        "Check endpoint separation.":
          "Use distinct provider authorization, token and client callback URLs.",
      };
      $("#problem").textContent =
        error.message +
        " " +
        (help[error.message] ||
          "Use a clean HTTPS address without a port, query, credentials or fragment.");
      return;
    }
    $("#profile").textContent = JSON.stringify(profile, null, 2);
    endpointRow("Authorization URL", "https://" + host + "/a/" + profile.id + "/authorize");
    endpointRow("Token URL", profile.token);
    endpointRow("Resource", profile.resource);
    $("#output").hidden = false;
    $("#output").focus();
  };
  $("#copy-json").onclick = () => copy($("#profile").textContent);
  $("#download").onclick = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([$("#profile").textContent + "\n"], { type: "application/json" }),
    );
    link.download = "profile.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
}

if ($("#diagnose")) {
  $("#copy-test").onclick = async () => {
    try {
      await navigator.clipboard.writeText($("#test-url").textContent.trim());
      $("#test-feedback").textContent = "Test URL copied.";
    } catch {
      $("#test-feedback").textContent = "Select the test address above to copy it manually.";
    }
  };
  const compare = () => {
    const a = $("#without").value,
      b = $("#with").value;
    let message = "Choose both outcomes to compare them locally.";
    if (a && b) {
      if ([a, b].includes("redirect"))
        message = "Inconclusive. A redirect only shows that the sign-in flow started.";
      else if (a === "denied" && b === "ok")
        message =
          "Consistent with a missing resource. Repeat with the same registration and verify the provider error before attributing the failure.";
      else if (a === "ok" && b === "ok")
        message = "Both operations succeeded. This test found no need for the gateway.";
      else if (a === "ok") message = "The original worked. Keep it and check the resource value.";
      else message = "Both operations failed. Check registration, permissions and token exchange.";
    }
    $("#comparison-result").textContent = message;
  };
  $("#without").onchange = compare;
  $("#with").onchange = compare;
}
