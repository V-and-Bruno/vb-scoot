// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

// "Put it online" inside the scooter menu of `vbs dev`.
// One screen, one main action at a time, plain words, no dependencies.

const SIGN_UP = "https://dash.cloudflare.com/sign-up";
const DASH_SITES = "https://dash.cloudflare.com/?to=/:account/workers-and-pages";

const CSS = `
.pub{padding:12px 16px 16px;display:grid;gap:12px}
.pub h2{font-size:16px;line-height:1.35;font-weight:600}
.pub p{color:#d5d8de;font-size:13px;line-height:1.5;overflow-wrap:anywhere}
.pub .pub-muted{color:#b3b7c0;font-size:12px}
.pub .pub-err{color:#ff9b9b;font-size:13px;font-weight:500}
.pub .pub-addr{background:#0f1114;border:1px solid #30343d;border-radius:8px;padding:8px 10px;font:13px/1.4 ui-monospace,monospace;color:#f1f2f4;overflow-wrap:anywhere;user-select:all}
.pub .pub-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:44px;padding:10px 14px;border-radius:8px;font:600 14px/1.3 system-ui,sans-serif;text-decoration:none;text-align:center;cursor:pointer;border:0}
.pub .pub-pri{background:#a58bff;color:#171717}.pub .pub-pri:hover{background:#b9a4ff}
.pub .pub-sec{background:#262a32;color:#f1f2f4;border:1px solid #383d47}.pub .pub-sec:hover{background:#303540}
.pub .pub-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.pub label{display:grid;gap:4px;font-size:12px;color:#b3b7c0}
.pub input{width:100%;min-height:42px;padding:8px 10px;border-radius:8px;border:1px solid #383d47;background:#0f1114;color:#f1f2f4;font:14px/1.4 system-ui,sans-serif}
.pub input:focus{outline:2px solid #c3b1ff;outline-offset:1px}
.pub .pub-steps{list-style:none;display:grid;gap:8px;padding:0;margin:0}
.pub .pub-steps li{display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:1.4;color:#b3b7c0}
.pub .pub-steps li.done{color:#7ee787}
.pub .pub-steps li.now{color:#f1f2f4;font-weight:600}
.pub .pub-card{background:#1b1e24;border:1px solid #30343d;border-radius:8px;padding:10px;display:grid;gap:6px}
.pub .pub-card b{font-size:13px;color:#f1f2f4}
.pub details.pub-details{border-top:1px solid #30343d;padding-top:10px}
.pub details.pub-details summary{cursor:pointer;font-size:13px;color:#c3b1ff;font-weight:600;list-style:none}
.pub details.pub-details summary::-webkit-details-marker{display:none}
.pub .pub-pre{margin-top:8px;background:#0f1114;border:1px solid #30343d;border-radius:8px;padding:8px;font:11px/1.45 ui-monospace,monospace;color:#d5d8de;white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto}
.pub .pub-domain{margin-top:8px;display:grid;gap:6px;padding-left:18px;color:#d5d8de;font-size:12px;line-height:1.45}
`;

const safe = (text) => String(text ?? "").replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const copyText = async (text, btn) => {
  try {
    await navigator.clipboard?.writeText(text);
    const old = btn.textContent;
    btn.textContent = "Copied";
    setTimeout(() => { btn.textContent = old; }, 1600);
  } catch { /* clipboard unavailable */ }
};

let activeTimer = null;

/** Mount and run the publish panel inside the scooter menu. */
export async function open(menu, pressed, backSvg) {
  if (activeTimer !== null) { clearTimeout(activeTimer); activeTimer = null; }
  const root = document.createElement("div");
  const style = document.createElement("style");
  style.textContent = CSS;
  const header = document.createElement("button");
  header.className = "item";
  header.dataset.go = "menu";
  header.innerHTML = `${backSvg}<b>Put it online</b>`;
  const body = document.createElement("div");
  body.className = "pub";
  body.innerHTML = `<p>One moment…</p>`;
  root.append(style, header, body);
  menu.replaceChildren(root);

  let word = "";
  let lastRender = "";
  const alive = () => menu.contains(root);

  const schedule = () => {
    if (activeTimer !== null) clearTimeout(activeTimer);
    if (!alive()) return;
    activeTimer = setTimeout(() => { activeTimer = null; void poll(); }, 500);
  };

  const render = (data) => {
    if (!alive()) return;
    if (typeof data.word === "string") word = data.word;
    const key = JSON.stringify({ s: data.state, b: data.busy });
    if (key !== lastRender) {
      lastRender = key;
      draw(data.state);
    }
    if (data.busy) schedule();
  };

  const poll = async () => {
    if (!alive()) return;
    try {
      const r = await fetch("/__vbs/publish", { cache: "no-store" });
      if (!r.ok) { drawError("Could not reach the preview server."); return; }
      render(await r.json());
    } catch {
      if (alive()) drawError("The preview server stopped.");
    }
  };

  const send = async (payload, retried = false) => {
    if (!alive()) return;
    try {
      const r = await fetch("/__vbs/publish", {
        method: "POST",
        headers: { "content-type": "application/json", "x-vbs-word": word },
        body: JSON.stringify(payload),
      });
      const data = await r.json().catch(() => ({ error: "Something went wrong." }));
      if (r.status === 403 && !retried) {
        const fresh = await fetch("/__vbs/publish", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
        if (fresh?.word) { word = fresh.word; return send(payload, true); }
      }
      if (!r.ok) { drawError(data.error || "Could not continue."); return; }
      render(data);
    } catch {
      if (alive()) drawError("The preview server stopped.");
    }
  };

  const drawError = (msg) => {
    body.innerHTML = `<h2>Could not continue</h2><p class="pub-err" role="alert">${safe(msg)}</p><button type="button" class="pub-btn pub-pri" data-act="refresh">Try again</button>`;
    body.querySelector("[data-act='refresh']")?.addEventListener("click", () => { lastRender = ""; void poll(); });
  };

  const draw = (state) => {
    if (!state) { body.innerHTML = `<p>One moment…</p>`; return; }
    switch (state.step) {
      case "looking":
        body.innerHTML = `<h2>Checking…</h2><p>${safe(state.says)}</p>`;
        break;
      case "account":
        body.innerHTML = `<h2>1. Sign in to Cloudflare (free)</h2>
          <p>Cloudflare hosts your site for free. Making an account and pressing Allow happen on Cloudflare's own page. Your password stays there.</p>
          <button type="button" class="pub-btn pub-pri" data-act="signIn">Sign in to Cloudflare (free)</button>
          <a class="pub-btn pub-sec" href="${SIGN_UP}" target="_blank" rel="noopener noreferrer">I have no account yet</a>`;
        body.querySelector("[data-act='signIn']")?.addEventListener("click", () => void send({ press: "signIn" }));
        break;
      case "waiting":
        body.innerHTML = `<h2>Waiting for Cloudflare</h2>
          <p>Finish signing in on Cloudflare's page and press Allow.</p>
          ${state.link ? `<a class="pub-btn pub-pri" href="${safe(state.link)}" target="_blank" rel="noopener noreferrer">Open Cloudflare page</a>` : ""}
          <button type="button" class="pub-btn pub-sec" data-act="stop">Cancel</button>`;
        body.querySelector("[data-act='stop']")?.addEventListener("click", () => void send({ press: "stop" }));
        break;
      case "choose":
        body.innerHTML = `<h2>Choose your Cloudflare account</h2>
          <p>You have more than one account. Pick the one for this site.</p>
          ${state.accounts.map((a) => `<button type="button" class="pub-btn pub-sec" data-acc="${safe(a.id)}">${safe(a.name)}</button>`).join("")}`;
        for (const btn of body.querySelectorAll("[data-acc]")) btn.addEventListener("click", () => void send({ press: "account", account: btn.dataset.acc }));
        break;
      case "repair": {
        const canFix = state.hurdles.some((h) => h.do === "repair");
        body.innerHTML = `<h2>Fix before going online</h2>
          <p class="pub-muted">The real site is built for visitors (without this menu or test passwords) once these are ready.</p>
          ${state.hurdles.map((h, i) => `<div class="pub-card"><b>${safe(h.says)}</b><p>${safe(h.way)}</p>${h.do === "page" && h.page ? `<a class="pub-btn pub-sec" href="${safe(h.page)}">Open this page</a>` : h.do === "ask" && h.ask ? `<button type="button" class="pub-btn pub-sec" data-copy="${i}">Copy question</button>` : ""}</div>`).join("")}
          ${canFix ? `<button type="button" class="pub-btn pub-pri" data-act="repair">Repair automatically</button>` : ""}
          <button type="button" class="pub-btn ${canFix ? "pub-sec" : "pub-pri"}" data-act="go">Check again</button>`;
        body.querySelector("[data-act='repair']")?.addEventListener("click", () => void send({ press: "repair" }));
        body.querySelector("[data-act='go']")?.addEventListener("click", () => void send({ press: "go" }));
        for (const btn of body.querySelectorAll("[data-copy]")) btn.addEventListener("click", () => void copyText(state.hurdles[Number(btn.dataset.copy)].ask, btn));
        break;
      }
      case "name":
        body.innerHTML = `<h2>Choose your site's address</h2>
          <label>Name<input type="text" value="${safe(state.name)}" autocomplete="off" spellcheck="false" maxlength="50" aria-label="Site address name"></label>
          <div class="pub-addr">${safe(state.before)}<strong data-preview>${safe(state.name)}</strong>${safe(state.after)}</div>
          ${state.wrong ? `<p class="pub-err" role="alert">${safe(state.wrong)}</p>` : ""}
          <button type="button" class="pub-btn pub-pri" data-act="name">Use this address</button>
          ${state.taken ? `<button type="button" class="pub-btn pub-sec" data-act="same">This is my site — update it</button>` : ""}`;
        {
          const input = body.querySelector("input");
          const preview = body.querySelector("[data-preview]");
          input?.addEventListener("input", () => { if (preview) preview.textContent = input.value.trim() || "…"; });
          input?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); void send({ press: "name", name: input.value, same: false }); } });
          body.querySelector("[data-act='name']")?.addEventListener("click", () => void send({ press: "name", name: input?.value ?? "", same: false }));
          body.querySelector("[data-act='same']")?.addEventListener("click", () => void send({ press: "name", name: input?.value ?? "", same: true }));
        }
        break;
      case "yes":
        body.innerHTML = `<h2>${state.online ? "Ready to update" : "Ready to put online"}</h2>
          <p><strong>Everyone on the internet will be able to see this.</strong></p>
          <div class="pub-addr">${safe(state.likely)}</div>
          <p class="pub-muted">${state.pages} ${state.pages === 1 ? "page" : "pages"}${state.web ? ", with database and admin panel" : ""}. Built as production (without preview tools or test passwords). Nothing is sent before you press below.</p>
          <button type="button" class="pub-btn pub-pri" data-act="yes">${state.online ? "Update the live site" : "Put it online"}</button>
          ${state.nobody ? `<button type="button" class="pub-btn pub-sec" data-act="nobody">Make my admin sign-in</button>` : ""}`;
        body.querySelector("[data-act='yes']")?.addEventListener("click", () => void send({ press: "yes" }));
        body.querySelector("[data-act='nobody']")?.addEventListener("click", () => void send({ press: "nobody" }));
        break;
      case "working":
        body.innerHTML = `<h2>Putting your site online…</h2>
          <ol class="pub-steps">${state.steps.map((label, i) => `<li class="${i < state.now ? "done" : i === state.now ? "now" : ""}"><span>${i < state.now ? "✓" : i === state.now ? "●" : "○"}</span><span>${safe(label)}</span></li>`).join("")}</ol>`;
        break;
      case "admin":
        body.innerHTML = `<h2>Create your admin sign-in</h2>
          <p>Choose your email and password for <strong>${safe(state.address)}/admin</strong>. Your password is never saved in a log or on this computer.</p>
          ${state.wrong ? `<p class="pub-err" role="alert">${safe(state.wrong)}</p>` : ""}
          <form style="display:grid;gap:10px">
            <label>Email<input type="email" name="email" required autocomplete="email" placeholder="me@my-site.com"></label>
            <label>Password (at least 10 characters)<input type="password" name="password" required minlength="10" autocomplete="new-password"></label>
            <button type="submit" class="pub-btn pub-pri">Make my sign-in</button>
          </form>
          <button type="button" class="pub-btn pub-sec" data-act="later">Do this later</button>`;
        {
          const form = body.querySelector("form");
          form?.addEventListener("submit", (e) => {
            e.preventDefault();
            const email = form.elements.namedItem("email").value;
            const passEl = form.elements.namedItem("password");
            const password = passEl.value;
            passEl.value = "";
            void send({ press: "admin", email, password });
          });
          body.querySelector("[data-act='later']")?.addEventListener("click", () => void send({ press: "later" }));
        }
        break;
      case "online":
        body.innerHTML = `<h2>Your site is online</h2>
          <div class="pub-addr">${safe(state.address)}</div>
          <div class="pub-row">
            <a class="pub-btn pub-pri" href="${safe(state.address)}" target="_blank" rel="noopener noreferrer">Open</a>
            <button type="button" class="pub-btn pub-sec" data-act="copy">Copy</button>
          </div>
          ${state.panel ? `<a class="pub-btn pub-sec" href="${safe(state.panel)}" target="_blank" rel="noopener noreferrer">Open admin panel</a>` : ""}
          <details class="pub-details"><summary>Use your own domain</summary>
            <ol class="pub-domain">
              <li>Open <strong>Workers &amp; Pages</strong> in Cloudflare.</li>
              <li>Select your site, then open <strong>Custom domains</strong>.</li>
              <li>Press <strong>Set up a custom domain</strong> and enter your domain.</li>
            </ol>
            <a class="pub-btn pub-sec" style="margin-top:8px" href="${DASH_SITES}" target="_blank" rel="noopener noreferrer">Open Cloudflare</a>
          </details>
          <button type="button" class="pub-btn pub-sec" data-act="start">Update the live site</button>`;
        body.querySelector("[data-act='copy']")?.addEventListener("click", (e) => void copyText(state.address, e.currentTarget));
        body.querySelector("[data-act='start']")?.addEventListener("click", () => void send({ press: "start" }));
        break;
      case "problem": {
        const b = state.button || { text: "Try again", do: "again" };
        body.innerHTML = `<h2>Something needs attention</h2>
          <p>${safe(state.says)}</p>
          ${b.do === "open" && b.href
            ? `<a class="pub-btn pub-pri" href="${safe(b.href)}" target="_blank" rel="noopener noreferrer">${safe(b.text)}</a><button type="button" class="pub-btn pub-sec" data-act="go">Try again</button>`
            : `<button type="button" class="pub-btn pub-pri" data-act="btn">${safe(b.text)}</button>`}
          ${state.detail ? `<details class="pub-details"><summary>Details</summary><pre class="pub-pre">${safe(state.detail)}</pre></details>` : ""}`;
        body.querySelector("[data-act='go']")?.addEventListener("click", () => void send({ press: "go" }));
        body.querySelector("[data-act='btn']")?.addEventListener("click", () => void send({ press: b.do === "signIn" ? "signIn" : b.do === "name" ? "start" : "go" }));
        break;
      }
      default:
        body.innerHTML = `<p>One moment…</p>`;
    }
  };

  try {
    const r = await fetch("/__vbs/publish", { cache: "no-store" });
    if (!r.ok) { drawError("Could not reach the preview server."); return; }
    const data = await r.json();
    if (typeof data.word === "string") word = data.word;
    const shouldStart = !data.busy && (data.state === null || (pressed && (data.state.step === "online" || data.state.step === "problem")));
    if (shouldStart) await send({ press: "start" });
    else render(data);
  } catch {
    if (alive()) drawError("The preview server stopped.");
  }
}
