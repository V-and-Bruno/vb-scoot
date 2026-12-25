// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BACKGROUNDS, FOOTERS, HEADERS, HERO_NAMES, LOOKS, MOTIONS, PALETTE_NAMES } from "../catalog/index.ts";
import { HOME, type Project } from "./project.ts";

// The scooter at the bottom right of the preview. It is never part of the real site.

/** What can be tried with the arrows, and what each is now. */
export function tries(p: Project, page: string): { name: string; label: string; now: string; all: readonly string[] }[] {
  const c = p.config;
  const hero = p.page(page)?.sections.find((s) => s.section === "hero");
  return [
    ...(hero === undefined ? [] : [{ name: `hero:${page}`, label: "Page top", now: String(p.content(page, hero.id)?.["style"] ?? hero.design ?? HERO_NAMES[0]), all: HERO_NAMES }]),
    { name: "palette", label: "Colours", now: c.palette, all: PALETTE_NAMES }, { name: "background", label: "Background", now: c.background, all: Object.keys(BACKGROUNDS) },
    { name: "look", label: "Fonts", now: c.look, all: Object.keys(LOOKS) }, { name: "header", label: "Header", now: c.header, all: Object.keys(HEADERS) }, { name: "footer", label: "Footer", now: c.footer, all: Object.keys(FOOTERS) }, { name: "motion", label: "Movement", now: c.motion, all: Object.keys(MOTIONS) },
  ];
}
const CSS = `:host{all:initial}*{box-sizing:border-box;margin:0}#box{position:fixed;z-index:2147483000;right:16px;bottom:16px;font:14px/1.5 system-ui,sans-serif;color:#f1f2f4;display:grid;justify-items:end;gap:8px}
button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}button:focus-visible{outline:2px solid #c3b1ff;outline-offset:2px}
#open{width:56px;height:56px;padding:0;border-radius:16px;overflow:hidden;background:#14161a;box-shadow:0 4px 24px #0007}#open svg{display:block;width:100%;height:100%}
#menu{width:304px;max-width:calc(100vw - 32px);max-height:calc(100vh - 104px);overflow:auto;scrollbar-width:thin;scrollbar-color:#6d7380 #14161a;border-radius:12px;background:#14161a;border:1px solid #30343d;box-shadow:0 8px 40px #0008;transform-origin:bottom right}
#menu[hidden]{display:none}@media (prefers-reduced-motion:no-preference){#menu{animation:up .18s ease-out}}@keyframes up{from{opacity:0;transform:translateY(8px) scale(.97)}}
.item{display:flex;gap:12px;width:100%;min-height:44px;align-items:center;padding:8px 16px;text-align:left}.item:hover{background:#262a32}.item[aria-pressed=true]{background:#2d2548}.item b{font-weight:600;display:block}.item small{color:#b3b7c0;font-size:12px;display:block}.item svg{width:20px;height:20px;flex:none;stroke:#c3b1ff;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.online{position:sticky;bottom:0;padding:8px;background:#14161a}.online .item{border-radius:8px;background:#a58bff;color:#171717}.online .item:hover{background:#b9a4ff}.online .item small{color:#2d2548;overflow-wrap:anywhere}.online .item svg{stroke:#171717}
.title{padding:12px 16px 4px;color:#b3b7c0;font-size:12px}.try{display:grid;grid-template-columns:88px 36px 1fr 36px;align-items:center;padding:0 12px 0 16px;min-height:40px}.try span:nth-child(3){text-align:center;font-weight:600}.try button{height:36px;border-radius:8px;font-size:18px}.try button:hover{background:#262a32}
hr{border:0;border-top:1px solid #30343d;margin:8px 0}#says{max-width:304px;padding:8px 16px;border-radius:8px;background:#a58bff;color:#171717;font-weight:600}#says:empty{display:none}.text{padding:16px;display:grid;gap:12px}.text h2{font-size:16px}.text code{display:block;font:13px ui-monospace,monospace;background:#0f1114;padding:8px 12px;border-radius:8px;margin-top:4px;user-select:all;overflow-wrap:anywhere}.text p{color:#d5d8de}`;
const ICONS = { look: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.500.3-2.800 1.900-2.800H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10z"/><path d="M7.500 11h.01M10 7h.01M15 7.500h.01"/>', names: '<path d="M4 7h16M4 12h10M4 17h7"/>', click: '<path d="m9 9 11 4-5 2-2 5z"/><path d="M5 5l2 2M4 11h2M11 4v2"/>', phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .8-1 1.7M12 17h.01"/>', publish: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>', picture: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 16 5-5 5 5 3-3 5 5"/><circle cx="15.5" cy="8.5" r="1.5"/>', back: '<path d="M15 5l-7 7 7 7"/>' };
const HELP: [string, string][] = [["Change the words", "vbs go section:home/hero"], ["Change the sections of a page", "vbs go page:home"], ["Add a picture", 'vbs image photo.jpg --alt "what it shows"'], ["Add your logo", "vbs logo logo.png"], ["See every setting", "vbs set"], ["Find what is wrong", "vbs doctor"], ["Go back to how it was", "vbs undo"]];

/** The script of the scooter menu. Exactly one view is open at a time. */
export const toolbar = (): string => `(() => {
  const page = document.currentScript.dataset.page;
  new EventSource("/__vbs/live").onmessage = () => location.reload();
  const host = document.body.appendChild(document.createElement("div")).attachShadow({ mode: "open" });
  const ICONS = ${JSON.stringify(ICONS)}, HELP = ${JSON.stringify(HELP)};
  const svg = (n) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + "</svg>";
  const safe = (t) => String(t).replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";");
  host.innerHTML = ${JSON.stringify(`<style>${CSS}</style><div id="box"><div id="says" role="status"></div><div id="menu" hidden></div><button id="open" aria-label="VB Scoot menu" aria-expanded="false">${readFileSync(join(HOME, "brand/icon.svg"), "utf8").replace(/<\?xml[^>]*>/, "").replace(/<!--[\s\S]*?-->/g, "").trim()}</button></div>`)};
  const $ = (q) => host.querySelector(q), menu = $("#menu"), says = $("#says");
  // closed, menu, try, help, publish, pictures: what is open. names, click: what a click on the page does.
  let view = "closed";
  const marks = document.createElement("style");
  marks.textContent = '[data-section]{outline:2px dashed #a58bff!important;outline-offset:-4px;cursor:copy!important}[data-section]::after{content:attr(data-section)!important;position:absolute;z-index:40;top:12px;left:12px;padding:4px 12px;border-radius:8px;background:#14161a;color:#f1f2f4;font:600 14px/1.5 system-ui}[data-section]{position:relative}';
  const item = (go, icon, title, text) => '<button class="item" data-go="' + go + '">' + svg(icon) + "<span><b>" + title + "</b><small>" + text + "</small></span></button>";
  const text = (title, rows) => '<button class="item" data-go="menu">' + svg("back") + "<b>" + title + '</b></button><div class="text">' + rows.map(([a, b]) => "<div><p>" + safe(a) + "</p>" + (b ? "<code>" + safe(b) + "</code>" : "") + "</div>").join("") + "</div>";
  const now = () => fetch("/__vbs/tries?page=" + encodeURIComponent(page)).then((r) => r.json()).catch(() => ({ tries: [], missing: [] }));
  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = "image/*";
  let goal = null;
  const add = (at) => { goal = { at }; picker.value = ""; picker.click(); };
  picker.onchange = async () => {
    const file = picker.files[0];
    if (!file || !goal) return;
    const name = file.name.replace(/\\.[^.]+$/, "").replace(/[-_]+/g, " ");
    const alt = prompt("What does the picture show? A few words, for people who cannot see it.", /\\d{3}|^img|^dsc|^image/i.test(name) ? "" : name);
    if (alt === null) return;
    says.textContent = "Adding the picture…";
    const answer = await fetch("/__vbs/picture?" + new URLSearchParams({ at: goal.at, alt, file: file.name }), { method: "POST", body: file });
    says.textContent = answer.ok ? "Added. The page is being built again." : (await answer.json()).error;
  };
  // Every place that waits for a picture gets a button, in the preview only.
  for (const box of document.querySelectorAll("[data-empty]")) {
    const id = box.closest("[data-section]")?.dataset.section, field = box.dataset.empty;
    if (!id || !page) continue;
    const root = box.appendChild(document.createElement("div"));
    root.style.cssText = "position:absolute;inset:0;z-index:30;display:grid;place-items:center;pointer-events:none";
    const button = root.appendChild(document.createElement("button"));
    button.textContent = "+ Add a picture";
    button.dataset.vbsAdd = "";
    button.style.cssText = "pointer-events:auto;min-height:44px;padding:8px 16px;border-radius:12px;background:#14161a;color:#f1f2f4;border:1px solid #a58bff;font:600 14px/1.4 system-ui;cursor:pointer;box-shadow:0 4px 16px #0006";
    button.onclick = (e) => { e.preventDefault(); add(page + "/" + id + (field === "image" ? "" : "/" + field)); };
  }
  const show = async (next, message = "", pressed = false) => {
    view = next;
    sessionStorage.setItem("vbs", ["menu", "try", "publish"].includes(next) ? next : "");
    says.textContent = message;
    $("#open").setAttribute("aria-expanded", String(["menu", "try", "help", "publish", "pictures"].includes(view)));
    if (view === "names") document.head.append(marks); else marks.remove();
    if (view === "help") menu.innerHTML = text("Help", HELP);
    if (view === "pictures") {
      const { missing } = await now();
      menu.innerHTML = '<button class="item" data-go="menu">' + svg("back") + "<b>Missing pictures</b></button>" + (missing.length ? "" : '<p class="text">Every place has a picture.</p>') + missing.map((x) => '<button class="item" data-at="' + safe(x.at) + '">' + svg("picture") + "<span><b>" + safe(x.page + " / " + x.section) + "</b><small>" + safe(x.says) + "</small></span></button>").join("");
    }
    if (view === "menu") {
      const { missing, online } = await now();
      menu.innerHTML = item("try", "look", "Try another look", "Colours, fonts, page top and more") + item("names", "names", "Show section names", "Click a section to copy how to change it") + item("click", "click", "Name a click", "For your visitor reports") + item("phone", "phone", "Look at it on a phone", "Opens a small window") + (missing.length ? item("pictures", "picture", "Missing pictures: " + missing.length, "See where, and add them") : "")
        + "<hr>" + item("help", "help", "Help", "What you can do next")
        + '<div class="online">' + item("publish", "publish", online ? "Update the live site" : "Put it online", online ? safe(online.address.replace("https://", "")) + "<br>Last done " + new Date(online.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Free, and one step at a time") + "</div>";
    }
    if (view === "try") {
      const { tries } = await now();
      menu.innerHTML = '<button class="item" data-go="menu">' + svg("back") + "<b>Try another look</b></button>" + tries.map((t) => '<div class="try" data-try="' + safe(t.name) + '"><span>' + t.label + '</span><button data-step="-1" aria-label="Previous">‹</button><span>' + safe(t.now) + '</span><button data-step="1" aria-label="Next">›</button></div>').join("") + '<p class="title" style="padding-bottom:12px">Every change is saved. Go back with: vbs undo</p>';
      menu.tries = tries;
    }
    if (view === "publish") (await import("/__vbs/publish.js")).open(menu, pressed, svg("back"));
    menu.hidden = !["menu", "try", "help", "publish", "pictures"].includes(view);
  };
  $("#open").onclick = () => show(view === "closed" ? "menu" : "closed");
  menu.onclick = async (e) => {
    const at = e.target.closest("[data-at]")?.dataset.at;
    if (at) return add(at);
    const go = e.target.closest("[data-go]")?.dataset.go;
    if (go === "phone") { open(location.href, "vbs-phone", "width=390,height=844"); return; }
    if (go) return show(go, go === "names" ? "Click a section to copy its command" : go === "click" ? "Now click a button or a link" : "", go === "publish");
    const step = e.target.closest("[data-step]");
    if (!step) return;
    const name = step.closest("[data-try]").dataset.try, t = menu.tries.find((x) => x.name === name);
    const value = t.all[(t.all.indexOf(t.now) + Number(step.dataset.step) + t.all.length) % t.all.length];
    says.textContent = "Trying " + value + "…";
    const answer = await fetch("/__vbs/set", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, value }) });
    if (!answer.ok) says.textContent = (await answer.json()).error;
  };
  addEventListener("keydown", (e) => { if (e.key === "Escape" && view !== "closed") show("closed"); });
  addEventListener("click", async (e) => {
    if (e.composedPath().includes(host) || e.target.closest("[data-vbs-add]")) return;
    if (view === "names") {
      e.preventDefault(); e.stopPropagation();
      const id = e.target.closest("[data-section]")?.dataset.section;
      if (!id) return;
      const command = id === "footer" ? "vbs set footer" : "vbs go section:" + page + "/" + id;
      await navigator.clipboard?.writeText(command).catch(() => {});
      says.textContent = "Copied: " + command;
      return;
    }
    if (view !== "click") { if (!menu.hidden) show("closed"); return; }
    e.preventDefault(); e.stopPropagation();
    const hit = e.target.closest("[data-event]");
    if (!hit) { says.textContent = "This one has no click to name. Try a button or a link."; return; }
    const section = hit.closest("[data-section]")?.dataset.section ?? "";
    const name = prompt("Name this click for your reports", hit.dataset.event);
    if (!name) return;
    const answer = await fetch("/__vbs/event", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ page, section, label: hit.textContent.replace("→", "").trim(), name }) });
    says.textContent = answer.ok ? "Saved as " + name : (await answer.json()).error;
  }, true);
  if (sessionStorage.getItem("vbs")) show(sessionStorage.getItem("vbs"));
})();`;
