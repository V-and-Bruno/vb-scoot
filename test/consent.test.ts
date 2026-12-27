// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { test } from "node:test";
import { BANNERS, BANNER_FOR, CONSENT_WORDS, LEGAL, LOOKS, PALETTES, bannerOf, colorsOf, legalDesign, type LegalName, type PaletteName } from "../catalog/index.ts";
import { buildSite, generate } from "../src/build.ts";
import { contrast } from "../src/color.ts";
import { doctor } from "../src/doctor.ts";
import { legalDesk, sameName } from "../src/legal-desk.ts";
import { draft, gaps, isRead, legalOf, markRead, mustBeRead, stampOfLegal, unread } from "../src/legal.ts";
import { newProject } from "../src/new.ts";
import type { Project } from "../src/project.ts";
import { setting } from "../src/settings.ts";
import type { PageSpec } from "../src/spec.ts";
import { forGoogle, readChoice, writeChoice } from "../runtime/consent.ts";
import { BROWSER, browser, serve } from "./browser.ts";
import { library, place } from "./help.ts";

function oak(t: unknown): Project {
  const p = newProject(join(place(t), "oak"), "static", false);
  p.write("context/notes.md", "Oak Cycles hires out bikes in Leeds, UK. Email hello@oak.example.");
  p.save("src/data/brand.json", { name: "Oak Cycles", tagline: "Bikes for every road", description: "Bike hire in Leeds", email: "hello@oak.example", phone: null, address: null });
  p.savePage({ name: "home", path: "/", title: "Bike hire in Leeds", description: "Hire a bike for a day or a week in Leeds, with a helmet and a lock.", access: "guest", menu: "Home", brandOnly: false, sections: [{ id: "message", section: "message" }] } as PageSpec);
  p.save("src/data/home/message.json", { title: "Ask us", text: "We answer within a day.", form: "contact", thanks: "Thank you." });
  p.setConfig({ motion: "none" });
  return p;
}
const codes = (p: Project): string[] => doctor(p).map((x) => x.code).filter((x) => /^(?:legal|consent)/.test(x));

test("there are 24 banners and five designs of each page, and every look has its own", () => {
  assert.equal(Object.keys(BANNERS).length, 24);
  assert.equal(new Set(Object.values(BANNERS).map(({ place: at, shape, icon, draw }) => JSON.stringify([at, shape, icon, draw]))).size, 24, "no two are the same");
  assert.ok(Object.values(BANNERS).filter((b) => b.icon === null).length >= 6);
  for (const n of Object.keys(BANNERS)) assert.match(n, /^[a-z]{3,12}$/);
  assert.equal(new Set(Object.values(BANNER_FOR)).size, Object.keys(LOOKS).length);
  assert.equal(bannerOf({ banner: "nonsense", look: "warm" }), BANNER_FOR.warm);
  for (const kind of ["privacy", "terms"] as LegalName[]) {
    assert.equal(Object.keys(LEGAL[kind]).length, 5);
    for (const look of Object.keys(LOOKS)) assert.ok(Object.hasOwn(LEGAL[kind], legalDesign(kind, "auto", look)));
  }
  for (const [lang, w] of Object.entries(CONSENT_WORDS)) { assert.deepEqual(Object.keys(w).sort(), Object.keys(CONSENT_WORDS["en"]!).sort(), lang); assert.match(w.text, /\{uses\}/, lang); }
});

test("the words on dark and coloured banners can be read in every palette", () => {
  for (const n of Object.keys(PALETTES) as PaletteName[]) {
    const c = colorsOf(n, null);
    for (const [what, ink, ground] of [["dark", c.onDeep, c.deep], ["dark, small", c.deepFaint, c.deep], ["dark, link", c.deepLink, c.deep], ["main", c.onMain, c.main]] as const) assert.ok(contrast(ink, ground) >= 4.5, `${n}: ${what} ${contrast(ink, ground).toFixed(2)}`);
  }
});

test("an answer is kept, and asked again when something new is added", () => {
  const cookie = writeChoice(["stats"], "abc", true, new Date("2026-05-01T10:00:00Z"));
  assert.match(cookie, /^site_consent=abc\.2026-05-01\.stats; path=\/; max-age=15552000; samesite=lax; secure$/);
  assert.deepEqual(readChoice(`a=1; ${cookie}`, "abc"), ["stats"]);
  assert.deepEqual(readChoice(writeChoice([], "abc", false), "abc"), []);
  assert.equal(readChoice(cookie, "new"), null);
  assert.equal(readChoice("", "abc"), null);
  assert.deepEqual([forGoogle(["stats"])["analytics_storage"], forGoogle(["stats"])["ad_storage"], forGoogle([])["analytics_storage"]], ["granted", "denied", "denied"]);
});

test("the pages say what the site really does, and changed words stay", (t) => {
  const p = oak(t);
  assert.deepEqual(codes(p), ["legal.none"]);
  assert.match(setting(p, "legal", "eu"), /responsible/);
  generate(p);
  const text = p.text("src/data/legal/privacy.json");
  assert.match(text, /With the contact form we get: /);
  assert.match(text, /GDPR/);
  assert.match(text, /hello@oak\.example/);
  assert.ok(gaps(p, "privacy").length >= 3);
  assert.doesNotMatch(JSON.stringify(gaps(p, "terms").map((x) => text.includes(x))), /true/, "what is missing is never shown to visitors");
  setting(p, "legal", "pages");
  generate(p);
  assert.doesNotMatch(p.text("src/data/legal/privacy.json"), /GDPR|say yes/);
  const own = { ...p.json<Record<string, unknown>>("src/data/legal/terms.json", {}), title: "Our rules" };
  p.save("src/data/legal/terms.json", own);
  assert.deepEqual(generate(p), []);
  assert.match(p.text("src/data/legal/terms.json"), /Our rules/);
  // A page that the user made is theirs.
  p.savePage({ ...p.page("home")!, name: "privacy", path: "/privacy" });
  assert.deepEqual(legalOf(p), ["terms"]);
});

test("the real site waits until a person has read both pages, and again after every change", async (t) => {
  const p = oak(t);
  setting(p, "legal", "pages");
  generate(p);
  assert.deepEqual(unread(p), ["privacy", "terms"]);
  p.setConfig({ stage: "production" });
  await assert.rejects(buildSite(p), /confirmed the privacy and the terms/);
  await buildSite(p, true);
  assert.ok(doctor(p).some((x) => x.code === "legal.unread" && x.level === "error"));
  assert.throws(() => { sameName(p, ""); }, /not the name/);
  assert.throws(() => { sameName(p, "yes"); }, /not the name/);
  sameName(p, " oak cycles ");
  assert.throws(() => { markRead(p, "privacy", "preview", "old"); }, /changed while/);
  for (const n of legalOf(p)) markRead(p, n, "preview", stampOfLegal(p, n));
  mustBeRead(p);
  await buildSite(p);
  // Other words, or a site that does something else: read it again.
  p.save("src/data/legal/terms.json", { ...p.json<Record<string, unknown>>("src/data/legal/terms.json", {}), intro: "New." });
  assert.ok(!isRead(p, "terms") && isRead(p, "privacy"));
  setting(p, "consent", "global");
  assert.ok(!isRead(p, "privacy"));
  assert.doesNotThrow(() => new Function(legalDesk(p)), "the box in the preview is a script that can run");
});

test("a model cannot confirm in the place of the owner", (t) => {
  const p = oak(t);
  setting(p, "legal", "pages");
  generate(p);
  const cli = fileURLToPath(new URL("../bin/vbs.js", import.meta.url));
  const r = spawnSync(process.execPath, [cli, "confirm", "privacy"], { cwd: p.root, input: "\n\n\n\n\n\n\n\n\nOak Cycles\n", encoding: "utf8" });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /Only the owner/);
  assert.ok(!isRead(p, "privacy"));
});

test("a web app shows the pages too, and its privacy page knows its own forms", async (t) => {
  const { p } = library(place(t));
  setting(p, "legal", "global");
  await buildSite(p, true);
  assert.match(p.text("src/routes.ts"), /"\/privacy"/);
  assert.match(JSON.stringify(draft(p, "privacy")), /database of this site/);
});

test("in a browser: asked once, above everything, nothing loaded before a yes", { skip: BROWSER === undefined }, async (t) => {
  const p = oak(t);
  setting(p, "legal", "eu");
  setting(p, "uses", "stats ads");
  p.write("public/count.js", "window.counted = (window.counted ?? 0) + 1;");
  p.write("src/views/layouts/Base.scoot", p.text("src/views/layouts/Base.scoot").replace("</body>", '<script type="text/plain" data-consent="stats" src="/count.js"></script></body>'));
  await buildSite(p, true);
  assert.deepEqual(doctor(p).filter((x) => x.code.startsWith("access.")), []);
  const s = await serve(p.path("dist/client")), b = await browser();
  try {
    await b.size(1280, 800);
    await b.open(s.url);
    const shown = (): Promise<boolean> => b.run<boolean>('(() => { const x = document.querySelector("[data-consent-banner]").getBoundingClientRect(); return x.height > 0; })()');
    assert.ok(await shown());
    assert.equal(await b.run('document.activeElement === document.body'), true, "it takes no focus");
    // Every banner, on three widths, closed and open.
    const looks = Object.values(BANNERS).map(({ place: at, shape, icon }) => [at, shape, icon !== null]);
    const wrong = async (width: number, height: number): Promise<string[]> => { await b.size(width, height); return b.run<string[]>(`(async () => {
      const box = document.querySelector("[data-consent-banner]"), ask = box.querySelector("[data-ask]"), out = [];
      for (const open of [false, true]) { if (open) box.querySelector("[data-ask-more]")?.click();
        for (const [place, shape, icon] of ${JSON.stringify(looks)}) {
          box.dataset.place = place; box.dataset.shape = shape; ask.querySelector("[data-ask-mark]")?.remove();
          if (icon) ask.insertAdjacentHTML("afterbegin", '<span data-ask-mark="line"><svg viewBox="0 0 24 24"></svg></span>');
          await new Promise(requestAnimationFrame);
          const name = [place, shape, innerWidth, open].join(" "), r = box.getBoundingClientRect(), [no, yes] = ["no", "yes"].map((x) => box.querySelector('[data-answer="' + x + '"]')), a = no.getBoundingClientRect(), c = yes.getBoundingClientRect(), A = getComputedStyle(no), C = getComputedStyle(yes);
          if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(name + ": outside the window");
          if (box.scrollWidth > box.clientWidth + 1) out.push(name + ": wider than its box");
          if (box.scrollHeight <= box.clientHeight + 1) for (const [x, y] of [[r.left + r.width / 2, r.top + r.height / 2], [c.left + 9, c.top + 9]]) if (!box.contains(document.elementFromPoint(x, y))) out.push(name + ": something lies on it");
          if (A.backgroundColor !== C.backgroundColor || A.color !== C.color || A.fontSize !== C.fontSize || Math.abs(a.height - c.height) > 1 || Math.abs(a.width - c.width) > 24) out.push(name + ": yes and no differ");
          if (a.height < 44) out.push(name + ": small buttons");
        } }
      return out; })()`); };
    // A header of its own that claims the highest place still lies below.
    await b.run('document.body.insertAdjacentHTML("beforeend", "<div style=\\"position:fixed;inset:0;z-index:2147483647;pointer-events:auto\\"></div>")');
    for (const [w, h] of [[1280, 800], [820, 1100], [360, 740]] as const) { await b.open(s.url); await b.run('document.body.insertAdjacentHTML("beforeend", "<div style=\\"position:fixed;inset:0;z-index:2147483647\\"></div>")'); assert.deepEqual(await wrong(w, h), []); }
    await b.size(1280, 800);
    await b.open(s.url);
    const click = (q: string): Promise<unknown> => b.run(`document.querySelector(${JSON.stringify(q)}).click()`);
    const state = (): Promise<unknown[]> => b.run('[document.cookie.split(".").at(-1), window.counted ?? 0]');
    const soon = (): Promise<unknown> => b.run("new Promise((r) => setTimeout(r, 150))");
    assert.deepEqual(await state(), ["", 0]);
    assert.equal(await b.run('document.querySelectorAll("[data-use]:checked").length'), 0, "nothing is ticked beforehand");
    await click('[data-answer="no"]');
    await soon();
    assert.deepEqual(await state(), ["none", 0]);
    await b.open(s.url);
    assert.equal(await shown(), false, "asked once");
    // Changed on the privacy page.
    await b.open(`${s.url}/privacy`);
    await b.run('document.querySelector("#page-stats").click(); document.querySelector("[data-consent-form]").requestSubmit()');
    await soon();
    assert.deepEqual(await state(), ["stats", 1]);
    await b.open(s.url);
    await soon();
    assert.deepEqual(await state(), ["stats", 1]);
    // Taken back with the link at the end of every page: the cookies go, and the page starts again without the script.
    await b.run('document.cookie = "_ga=1; path=/"; document.querySelector("[data-consent-open]").click()');
    assert.ok(await shown());
    assert.equal(await b.run('document.activeElement.closest("[data-consent-banner]") !== null'), true, "who opens it is taken there");
    await click('[data-answer="no"]');
    await b.run("new Promise((r) => setTimeout(r, 700))").catch(() => undefined);
    assert.deepEqual(await state(), ["none", 0]);
    assert.ok(!(await b.run<string>("document.cookie")).includes("_ga"));
  } finally { await b.close(); s.close(); }
});

test("the banner's names belong to it alone, so its styles touch nothing else", () => {
  const css = readFileSync(new URL("../template/effects/consent.css", import.meta.url), "utf8");
  // data-buttons, for example, is a setting on <html>: a rule for it would reach every button of the site.
  assert.deepEqual([...new Set([...css.matchAll(/\[data-([a-z-]+)/g)].map((m) => m[1]!))].filter((x) => !/^(?:consent|ask|use-list)|^(?:motion|answer|place|shape)$/.test(x)), []);
  for (const line of css.split("\n")) if (/\[data-(?:place|shape)/.test(line)) assert.doesNotMatch(line, /(?<!\[data-consent-banner\])\[data-(?:place|shape)=/);
});

test("in a browser: every design of the privacy page and the terms fits, on a phone too", { skip: BROWSER === undefined }, async (t) => {
  const p = oak(t), b = await browser();
  setting(p, "legal", "eu");
  setting(p, "uses", "stats ads extras");
  p.setConfig({ gtm: "GTM-TEST123" });
  try {
    for (let i = 0; i < 5; i += 1) {
      p.setConfig({ privacy: Object.keys(LEGAL.privacy)[i]!, terms: Object.keys(LEGAL.terms)[i]!, look: Object.keys(LOOKS)[i]! });
      const { problems } = await buildSite(p, true);
      assert.deepEqual(problems.filter((x) => x.code.startsWith("access.")), []);
      const s = await serve(p.path("dist/client"));
      for (const page of ["privacy", "terms"]) for (const width of [360, 1280]) {
        await b.size(width);
        await b.open(`${s.url}/${page}`);
        const [wide, button, parts] = await b.run<[number, number, number]>('(() => { for (const x of document.querySelectorAll("details")) x.open = true; return [document.documentElement.scrollWidth, document.querySelector("[data-consent-form] button")?.getBoundingClientRect().width ?? 0, document.querySelectorAll("[id^=part-] h2").length]; })()');
        assert.equal(wide, width, `${page} ${i} at ${width}`);
        assert.ok(button < 240, `${page} ${i}: the button is ${button} wide`);
        assert.ok(parts >= 8);
      }
      s.close();
    }
  } finally { await b.close(); }
});

test("in a browser: Google Tag Manager waits for a yes, and never comes without a question", { skip: BROWSER === undefined }, async (t) => {
  const p = oak(t);
  p.setConfig({ gtm: "GTM-TEST123", stage: "production" });
  assert.deepEqual(codes(p), ["consent.none", "legal.none"]);
  await buildSite(p);
  const b = await browser();
  // The tag is caught before it is added, so that the test asks nobody on the internet.
  const seen = 'window.tags = []; const add = document.head.append; document.head.append = function (x) { if (x.src) window.tags.push(x.src); else add.call(this, x); };';
  try {
    let s = await serve(p.path("dist/client"));
    await b.open(s.url);
    assert.equal(await b.run('document.querySelectorAll("script[src*=googletagmanager]").length'), 0, "no question, no counting");
    s.close();
    setting(p, "legal", "global");
    generate(p);
    for (const n of legalOf(p)) markRead(p, n, "preview", stampOfLegal(p, n));
    await buildSite(p);
    s = await serve(p.path("dist/client"));
    await b.open(s.url);
    await b.run(seen);
    assert.deepEqual(await b.run('[...document.querySelectorAll("[data-ask-buttons] button")].map((x) => x.textContent)'), ["Reject", "Accept"]);
    assert.equal(await b.run('document.querySelectorAll("script[src*=googletagmanager]").length + window.tags.length'), 0);
    await b.run('document.querySelector("[data-answer=yes]").click()');
    assert.deepEqual(await b.run("window.tags"), ["https://www.googletagmanager.com/gtm.js?id=GTM-TEST123"]);
    const told = await b.run<unknown[]>('window.dataLayer.map((x) => x[0] === "consent" ? [x[1], x[2].analytics_storage, x[2].ad_storage] : x.event)');
    assert.deepEqual(told, [["default", "denied", "denied"], ["update", "granted", "denied"], "gtm.js"]);
    s.close();
  } finally { await b.close(); }
});
