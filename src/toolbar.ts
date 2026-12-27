// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BACKGROUNDS, EFFECTS, EFFECT_KINDS, FIELDS, FIELD_KINDS, fieldsOf, FOOTERS, HEADERS, HERO_NAMES, LOOKS, MOTIONS, PALETTE_NAMES } from "../catalog/index.ts";
import { HOME, type Project } from "./project.ts";
import { choices, placesOf } from "./settings.ts";
import { label } from "./spec.ts";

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
const TOUCH_NAMES: Record<string, string> = { titles: "Titles", cards: "Cards", buttons: "Buttons", photos: "Pictures", extras: "Extra" };
/** The small touches of the whole site, with what each choice does. */
export const touches = (p: Project): { name: string; label: string; now: string; all: string[]; says: Record<string, string> }[] => EFFECT_KINDS.map((k) => ({ name: k, label: TOUCH_NAMES[k] ?? label(k), now: p.config[k], all: Object.keys(EFFECTS[k].all), says: EFFECTS[k].all as Record<string, string> })).concat(FIELD_KINDS.map((k) => ({ name: k as never, label: { dropdowns: "Drop-downs", choices: "Choices", checks: "Checkboxes" }[k], now: fieldsOf(p.config)[k], all: Object.keys(FIELDS[k].all), says: FIELDS[k].all as Record<string, string> })));
/** The sections of one page, with every design each could have and what speaks against it. */
export function rooms(p: Project, page: string): { id: string; name: string; now: string; all: { name: string; says: string; near: string | null; words: string | null }[] }[] {
  const places = placesOf(p).filter((x) => x.page === page);
  return (p.page(page)?.sections ?? []).map((s) => {
    const place = places.find((x) => x.id === s.id);
    return { id: s.id, name: label(s.id.replaceAll("-", "_")), now: place?.now ?? "", all: place === undefined ? [] : choices(p, page, s.id).map((c) => ({ name: c.name, says: c.says, near: c.clash === null ? null : `It does not go with "${c.clash.id}" next to it: ${c.clash.why}.`, words: c.words === null ? null : `${c.words.charAt(0).toUpperCase()}${c.words.slice(1)}.` })) };
  });
}
const CSS = `:host{all:initial}*{box-sizing:border-box;margin:0}#box{position:fixed;z-index:2147483000;right:16px;bottom:16px;font:14px/1.5 system-ui,sans-serif;color:#f1f2f4;display:grid;justify-items:end;gap:8px}
button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}button:focus-visible{outline:2px solid #c3b1ff;outline-offset:2px}
#open{width:56px;height:56px;padding:0;border-radius:16px;overflow:hidden;background:#14161a;box-shadow:0 4px 24px #0007}#open svg{display:block;width:100%;height:100%}
#menu{width:304px;max-width:calc(100vw - 32px);max-height:calc(100vh - 104px);overflow:auto;scrollbar-width:thin;scrollbar-color:#6d7380 #14161a;border-radius:12px;background:#14161a;border:1px solid #30343d;box-shadow:0 8px 40px #0008;transform-origin:bottom right}
#menu[hidden]{display:none}@media (prefers-reduced-motion:no-preference){#menu{animation:up .18s ease-out}}@keyframes up{from{opacity:0;transform:translateY(8px) scale(.97)}}
.item{display:flex;gap:12px;width:100%;min-height:44px;align-items:center;padding:8px 16px;text-align:left}.item:hover{background:#262a32}.item[aria-pressed=true]{background:#2d2548}.item b{font-weight:600;display:block}.item small{color:#b3b7c0;font-size:12px;display:block}.item svg{width:20px;height:20px;flex:none;stroke:#c3b1ff;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.online{position:sticky;bottom:0;padding:8px;background:#14161a}.online .item{border-radius:8px;background:#a58bff;color:#171717}.online .item:hover{background:#b9a4ff}.online .item small{color:#2d2548;overflow-wrap:anywhere}.online .item svg{stroke:#171717}
.title{padding:12px 16px 4px;color:#b3b7c0;font-size:12px}.try{display:grid;grid-template-columns:88px 36px 1fr 36px;align-items:center;padding:0 12px 0 16px;min-height:40px}.try span:nth-child(3){text-align:center;font-weight:600}.try button{height:36px;border-radius:8px;font-size:18px}.try button:hover{background:#262a32}
hr{border:0;border-top:1px solid #30343d;margin:8px 0}#says{max-width:304px;padding:8px 16px;border-radius:8px;background:#a58bff;color:#171717;font-weight:600}#says:empty{display:none}button:disabled{opacity:.35;cursor:default}
.head{padding:4px 16px 8px}.head b{display:block;font-size:16px}.head p{color:#d5d8de;margin-top:4px}.head .but{color:#ffc98a}
.pick{display:grid;grid-template-columns:56px 1fr 56px;align-items:center;margin:0 16px 4px;border-radius:12px;background:#0f1114}.pick button{height:56px;display:grid;place-items:center;border-radius:12px}.pick svg{width:24px;height:24px;stroke:#c3b1ff;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.pick button:hover:enabled,.link:hover{background:#262a32}.pick span{text-align:center;line-height:1.3}.pick b{display:block}.pick small{color:#b3b7c0;font-size:12px}
.foot{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:4px 8px 4px 16px;min-height:44px;color:#b3b7c0;font-size:12px}.link{flex:none;min-height:36px;padding:4px 12px;border-radius:8px;font-size:14px;font-weight:600;color:#c3b1ff}.foot+.foot{border-top:1px solid #30343d}
.touch{padding-bottom:8px}.touch small{display:block;padding:0 16px;color:#b3b7c0;font-size:12px}#menu.still{animation:none}
@media (max-width:640px){#menu{width:calc(100vw - 32px)}#says{max-width:none}}.text{padding:16px;display:grid;gap:12px}.text h2{font-size:16px}.text code{display:block;font:13px ui-monospace,monospace;background:#0f1114;padding:8px 12px;border-radius:8px;margin-top:4px;user-select:all;overflow-wrap:anywhere}.text p{color:#d5d8de}`;
const ICONS = { section: '<rect x="3" y="9" width="18" height="6" rx="1.5"/><path d="M6 4h12M6 20h12"/>', touch: '<path d="M12 4l1.800 5.200L19 11l-5.200 1.800L12 18l-1.800-5.200L5 11l5.200-1.800zM19 17v4M17 19h4"/>', look: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.500.3-2.800 1.900-2.800H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10z"/><path d="M7.500 11h.01M10 7h.01M15 7.500h.01"/>', names: '<path d="M4 7h16M4 12h10M4 17h7"/>', click: '<path d="m9 9 11 4-5 2-2 5z"/><path d="M5 5l2 2M4 11h2M11 4v2"/>', phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .8-1 1.7M12 17h.01"/>', publish: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>', picture: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 16 5-5 5 5 3-3 5 5"/><circle cx="15.5" cy="8.5" r="1.5"/>', back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>' };
const HELP: [string, string][] = [["Change the words", "vbs go section:home/hero"], ["Change the sections of a page", "vbs go page:home"], ["Put a wrong fact right", 'vbs correct "old words" "right words"'], ["Choose where forms are sent", "vbs set forms"], ["Add a picture", 'vbs image photo.jpg --alt "what it shows"'], ["Add your logo", "vbs logo logo.png"], ["See every setting", "vbs set"], ["Change how one section looks", "vbs set design"], ["Find what is wrong", "vbs doctor"], ["Go back to how it was", "vbs undo"]];

/** The script of the scooter menu. Exactly one view is open at a time. */
export const toolbar = (): string => `(() => {
  const page = document.currentScript.dataset.page, build = document.currentScript.src.split("?")[1];
  // The preview counts its builds. When it is at another one than this page, this page is old.
  new EventSource("/__vbs/live").onmessage = (e) => { if (e.data !== build) { keep(); location.reload(); } };
  const host = document.body.appendChild(document.createElement("div")).attachShadow({ mode: "open" });
  const ICONS = ${JSON.stringify(ICONS)}, HELP = ${JSON.stringify(HELP)};
  const svg = (n) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + "</svg>";
  const safe = (t) => String(t).replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";");
  host.innerHTML = ${JSON.stringify(`<style>${CSS}</style><div id="box"><div id="says" role="status"></div><div id="menu" hidden></div><button id="open" aria-label="VB Scoot menu" aria-expanded="false">${readFileSync(join(HOME, "brand/icon.svg"), "utf8").replace(/<\?xml[^>]*>/, "").replace(/<!--[\s\S]*?-->/g, "").trim()}</button></div>`)};
  const $ = (q) => host.querySelector(q), menu = $("#menu"), says = $("#says");
  // closed, menu, section, try, touches, help, publish, pictures: what is open. names, click: what a click on the page does.
  let view = "closed";
  // Only for "section". id: which one. held: a person chose it or changed it, so it stays until they scroll on from "from"; else it
  // is the one in the middle. more: the arrows also stop at designs that do not fit.
  let chosen = { id: "", held: false, from: 0, more: false };
  let data = { tries: [], touches: [], sections: [], missing: [], undo: false, online: null };
  const OPEN = ["menu", "section", "try", "touches", "help", "publish", "pictures"], STAY = ["menu", "section", "try", "touches", "publish"];
  const load = async () => { data = await fetch("/__vbs/tries?page=" + encodeURIComponent(page)).then((r) => r.json()).catch(() => data); };
  const marks = document.createElement("style");
  marks.textContent = '[data-section]{outline:2px dashed #a58bff!important;outline-offset:-4px;cursor:copy!important}[data-section]::after{content:attr(data-section)!important;position:absolute;z-index:40;top:12px;left:12px;padding:4px 12px;border-radius:8px;background:#14161a;color:#f1f2f4;font:600 14px/1.5 system-ui}[data-section]{position:relative}';
  const item = (go, icon, title, text) => '<button class="item" data-go="' + go + '">' + svg(icon) + "<span><b>" + title + "</b><small>" + text + "</small></span></button>";
  const text = (title, rows) => '<button class="item" data-go="menu">' + svg("back") + "<b>" + title + '</b></button><div class="text">' + rows.map(([a, b]) => "<div><p>" + safe(a) + "</p>" + (b ? "<code>" + safe(b) + "</code>" : "") + "</div>").join("") + "</div>";
  const top = (title) => '<button class="item" data-go="menu">' + svg("back") + "<b>" + title + "</b></button>";
  const foot = (says) => '<div class="foot"><span>' + says + "</span>" + (data.undo ? '<button class="link" data-undo>Undo</button>' : "") + "</div>";
  const row = (t) => '<div class="try" data-try="' + safe(t.name) + '"><span>' + t.label + "</span>" + [-1, 1].map((way) => '<button data-step="' + way + '" aria-label="' + t.label + (way < 0 ? ": the one before" : ": the next one") + '"' + (t.all.length < 2 ? " disabled" : "") + ">" + (way < 0 ? "‹" : "›") + "</button>").join("<span>" + safe(t.now) + "</span>") + "</div>";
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
  // ---- one section ----
  const elementOf = (id) => [...document.querySelectorAll("[data-section]")].find((el) => el.dataset.section === id);
  /** How much of the window the menu leaves free: on a phone it covers the lower part. */
  const free = () => (innerWidth > 640 ? innerHeight : Math.max(160, menu.getBoundingClientRect().top));
  /** The middle of what can be seen. Near the start and the end of the page it moves to the edge, so the first and the last section can be reached. */
  const middle = () => {
    const high = free(), before = scrollY, after = Math.max(0, document.documentElement.scrollHeight - innerHeight - scrollY), half = high / 2;
    if (before < half && after < half) return before + after === 0 ? 0 : (high * before) / (before + after);
    return before < half ? before : after < half ? high - after : half;
  };
  const inTheMiddle = () => {
    const at = middle(), far = (s) => { const r = elementOf(s.id)?.getBoundingClientRect(); return r === undefined ? Infinity : Math.max(r.top - at, at - r.bottom, 0); };
    return data.sections.reduce((best, s) => (best === null || far(s) < far(best) ? s : best), null)?.id ?? "";
  };
  const frame = document.createElement("div");
  frame.style.cssText = "position:absolute;inset:0;z-index:40;pointer-events:none;border:2px solid #a58bff;opacity:.7";
  const fine = (d) => d.near === null && d.words === null;
  const sectionNow = () => data.sections.find((s) => s.id === chosen.id);
  /** The designs the arrows go through. The one that is there now always counts. */
  const listOf = (s) => s.all.filter((d) => chosen.more || fine(d) || d.name === s.now);
  const drawSection = () => {
    const s = sectionNow(), el = s && elementOf(s.id);
    frame.remove();
    if (!s) { menu.innerHTML = top("Change this section") + '<p class="text">This page has no sections to change.</p>'; return; }
    if (el) { if (getComputedStyle(el).position === "static") el.style.position = "relative"; el.append(frame); }
    const list = listOf(s), d = s.all.find((x) => x.name === s.now), left = s.all.filter((x) => !fine(x) && x.name !== s.now), n = left.length, many = n !== 1;
    const why = left.every((x) => x.near !== null) ? (many ? " more do not fit next to their neighbours." : " more does not fit next to its neighbours.") : left.every((x) => x.near === null) ? (many ? " more do not suit its words or pictures." : " more does not suit its words or pictures.") : " more do not fit here.";
    const arrow = (way, says, sign) => '<button data-turn="' + way + '" aria-label="' + says + '"' + (list.length < 2 ? " disabled" : "") + ">" + sign + "</button>";
    menu.innerHTML = top("Change this section") + '<div class="head"><b>' + safe(s.name) + "</b>" + (d ? "<p>" + safe(d.says) + "</p>" + [d.near, d.words].filter(Boolean).map((x) => '<p class="but">' + safe(x) + "</p>").join("") : "<p>This section has one design only.</p>") + "</div>"
      + (d ? '<div class="pick">' + arrow(-1, "The design before", svg("back")) + "<span><b>" + safe(d.name) + "</b><small>" + (list.indexOf(d) + 1) + " of " + list.length + "</small></span>" + arrow(1, "The next design", svg("next")) + "</div>" : "")
      + (n ? '<div class="foot"><span>' + (chosen.more ? "Also showing " + n + " that " + (many ? "do" : "does") + " not fit." : n + why) + '</span><button class="link" data-more>' + (chosen.more ? "Skip " : "Show ") + (many ? "them" : "it") + "</button></div>" : "")
      + foot("Scroll to another section, or click it.");
  };
  const follow = () => {
    if (view !== "section") return;
    if (chosen.held && Math.abs(scrollY - chosen.from) < 120) return;
    const id = inTheMiddle(), other = id !== chosen.id;
    chosen = { ...chosen, id, held: false };
    if (other) { says.textContent = ""; drawSection(); }
  };
  addEventListener("scroll", follow, { passive: true });
  addEventListener("resize", follow);

  // ---- what stays when the page is loaded again ----
  const keep = () => {
    const at = view === "section" ? elementOf(chosen.id) : undefined, focus = host.querySelector("button:focus-visible");
    if (at) history.scrollRestoration = "manual";
    sessionStorage.setItem("vbs", JSON.stringify({ view: STAY.includes(view) ? view : "closed", page, chosen, top: at?.getBoundingClientRect().top, focus: focus && [focus.closest("[data-try]")?.dataset.try, focus.dataset.step, focus.dataset.turn] }));
  };
  addEventListener("pagehide", keep);
  /** Put the changed section where it was on the screen, also when it is now taller or shorter. */
  const settle = (was) => {
    const el = elementOf(chosen.id);
    if (!el) return;
    scrollBy({ top: el.getBoundingClientRect().top - was, behavior: "instant" });
    const { top: up, bottom } = el.getBoundingClientRect(), high = free();
    if (bottom < high / 3 || up > (high * 2) / 3) scrollBy({ top: up - 96, behavior: "instant" });
    chosen.from = scrollY;
  };

  const show = async (next, message = "", pressed = false) => {
    if (OPEN.includes(next)) await load();
    view = next;
    says.textContent = message;
    menu.classList.remove("still");
    $("#open").setAttribute("aria-expanded", String(OPEN.includes(view)));
    if (view === "names") document.head.append(marks); else marks.remove();
    if (view !== "section") frame.remove();
    if (view === "help") menu.innerHTML = text("Help", HELP);
    if (view === "pictures") menu.innerHTML = top("Missing pictures") + (data.missing.length ? "" : '<p class="text">Every place has a picture.</p>') + data.missing.map((x) => '<button class="item" data-at="' + safe(x.at) + '">' + svg("picture") + "<span><b>" + safe(x.page + " / " + x.section) + "</b><small>" + safe(x.says) + "</small></span></button>").join("");
    if (view === "menu") menu.innerHTML = (data.sections.length ? item("section", "section", "Change this section", "The same words, arranged in another way") : "") + item("try", "look", "Try another look", "Colours, fonts, page top and more") + item("touches", "touch", "Small touches", "What cards, buttons and pictures do")
      + "<hr>" + item("names", "names", "Show section names", "Click a section to copy how to change it") + item("click", "click", "Name a click", "For your visitor reports") + item("phone", "phone", "Look at it on a phone", "Opens a small window") + (data.missing.length ? item("pictures", "picture", "Missing pictures: " + data.missing.length, "See where, and add them") : "")
      + "<hr>" + item("help", "help", "Help", "What you can do next")
      + '<div class="online">' + item("publish", "publish", data.online ? "Update the live site" : "Put it online", data.online ? safe(data.online.address.replace("https://", "")) + "<br>Last done " + new Date(data.online.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Free, and one step at a time") + "</div>";
    if (view === "try") menu.innerHTML = top("Try another look") + data.tries.map(row).join("") + foot("Every change is saved. Go back with: vbs undo");
    if (view === "touches") menu.innerHTML = top("Small touches") + data.touches.map((t) => '<div class="touch">' + row(t) + "<small>" + safe(t.says[t.now] ?? "") + "</small></div>").join("") + foot("For the whole site. Point at a card or a button to see it.");
    if (view === "publish") (await import("/__vbs/publish.js")).open(menu, pressed, svg("back"));
    menu.hidden = !OPEN.includes(view);
    if (view === "section") { if (!chosen.held) chosen = { ...chosen, id: inTheMiddle() }; drawSection(); }
  };
  /** Ask the preview for a change. The page then loads again by itself. */
  const ask = async (path, body, message) => {
    says.textContent = message;
    const answer = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (answer?.ok) return;
    await show(view, answer ? (await answer.json()).error : "The preview does not answer. Is vbs dev still running?");
  };
  $("#open").onclick = () => { if (view === "closed") chosen = { id: "", held: false, from: 0, more: false }; return show(view === "closed" ? "menu" : "closed"); };
  menu.onclick = async (e) => {
    const at = e.target.closest("[data-at]")?.dataset.at;
    if (at) return add(at);
    const go = e.target.closest("[data-go]")?.dataset.go;
    if (go === "phone") { open(location.href, "vbs-phone", "width=390,height=844"); return; }
    if (go) return show(go, go === "names" ? "Click a section to copy its command" : go === "click" ? "Now click a button or a link" : "", go === "publish");
    if (e.target.closest("[data-undo]")) { if (view === "section") chosen = { ...chosen, held: true, from: scrollY }; return ask("/__vbs/undo", {}, "Going back…"); }
    if (e.target.closest("[data-more]")) { chosen = { ...chosen, more: !chosen.more }; drawSection(); $("[data-more]")?.focus(); return; }
    const turn = Number(e.target.closest("[data-turn]")?.dataset.turn ?? 0), step = e.target.closest("[data-step]");
    if (turn !== 0) {
      const s = sectionNow(), list = listOf(s), next = list[(list.findIndex((d) => d.name === s.now) + turn + list.length) % list.length];
      s.now = next.name;
      chosen = { ...chosen, held: true, from: scrollY };
      drawSection();
      $('[data-turn="' + turn + '"]')?.focus();
      return ask("/__vbs/set", { name: "design:" + page + "/" + s.id, value: next.name }, "Trying " + next.name + "…");
    }
    if (!step) return;
    const box = step.closest("[data-try]"), t = [...data.tries, ...data.touches].find((x) => x.name === box.dataset.try);
    t.now = t.all[(t.all.indexOf(t.now) + Number(step.dataset.step) + t.all.length) % t.all.length];
    box.querySelector("span:nth-child(3)").textContent = t.now;
    if (t.says) box.nextElementSibling.textContent = t.says[t.now];
    return ask("/__vbs/set", { name: t.name, value: t.now }, "Trying " + t.now + "…");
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
    if (view === "section") {
      // Buttons inside a section still work, so a row can be swiped while choosing. Links would leave the page.
      if (e.target.closest("a, [type=submit]")) e.preventDefault();
      const id = e.target.closest("[data-section]")?.dataset.section;
      if (!data.sections.some((s) => s.id === id)) return;
      const other = id !== chosen.id;
      chosen = { ...chosen, id, held: true, from: scrollY };
      if (other) { says.textContent = ""; drawSection(); }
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
  const kept = (() => { try { return JSON.parse(sessionStorage.getItem("vbs")) ?? {}; } catch { return {}; } })();
  if (STAY.includes(kept.view)) {
    const same = kept.page === page && kept.view === "section" && typeof kept.top === "number";
    if (same) chosen = { ...kept.chosen, held: true };
    show(kept.view).then(() => {
      menu.classList.add("still");
      const [name, step, turn] = kept.focus ?? [];
      (name ? $('[data-try="' + name + '"] [data-step="' + step + '"]') : turn ? $('[data-turn="' + turn + '"]') : null)?.focus();
      if (!same) return;
      settle(kept.top);
      // Pictures and fonts that come later move things once more.
      const last = () => { settle(kept.top); chosen.held = kept.chosen.held; history.scrollRestoration = "auto"; };
      if (document.readyState === "complete") last(); else addEventListener("load", last, { once: true });
    });
  }
})();`;
