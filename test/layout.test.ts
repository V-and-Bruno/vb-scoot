// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test } from "node:test";
import { FOOTERS, HEADERS, HERO_NAMES, heroOf } from "../catalog/index.ts";
import { buildSite } from "../src/build.ts";
import { newProject } from "../src/new.ts";
import type { Project } from "../src/project.ts";
import { BROWSER, browser, serve } from "./browser.ts";
import { place } from "./help.ts";
import { SAMPLES } from "./samples.ts";

const skip = BROWSER === undefined ? "there is no browser on this computer" : false;
const WIDTHS = [390, 768, 1280, 1600];
const HERO = { title: "Pottery made by hand", text: "A small studio by the sea where you can make your own.", action: { label: "Ask us", to: "/#contact" }, points: ["Made by hand", "Small batches", "By the sea"] };
function put(p: Project, name: string, sections: [string, unknown][]): void {
  p.savePage({ name, path: name === "home" ? "/" : `/${name}`, title: `The page ${name}`, description: "A page for measuring, with a top, a few sections and an end.", access: "guest", menu: name === "home" ? "Home" : null, brandOnly: false, sections: sections.map(([section, words]) => ({ id: section, section, ...(section === "hero" ? { design: (words as { style: string }).style } : {}) })) });
  for (const [section, words] of sections) p.save(`src/data/${name}/${section}.json`, words);
}
const start = (t: unknown): Project => {
  const p = newProject(place(t), "static", false);
  p.save("src/data/brand.json", { name: "Tidewater Clay", tagline: "Pottery by the sea", description: "A small studio.", email: "hello@tidewater.test", phone: "+971 50 123 4567", address: null });
  return p;
};
/** The left edge and the right edge of everything that holds the words of a page, and whether the page can be moved sideways. */
const EDGES = `(() => { const at = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)].join("-"); };
  const wide = [...document.querySelectorAll("header.sticky > div, main .wrap, footer .wrap, main .max-w-6xl")].filter((e) => e.offsetWidth > 0);
  const words = document.querySelector("[data-hero] h1"), brand = document.querySelector("header a").getBoundingClientRect();
  return { edges: [...new Set(wide.map(at))], count: wide.length, title: Math.round(words.getBoundingClientRect().left), brand: Math.round(brand.left), sideways: document.documentElement.scrollWidth - innerWidth }; })()`;
interface Edges { edges: string[]; count: number; title: number; brand: number; sideways: number }

test("header, page top, sections and footer share one left edge on every width", { skip }, async (t) => {
  const p = start(t);
  HERO_NAMES.forEach((style, i) => put(p, i === 0 ? "home" : style, [["hero", { ...HERO, style }], ["features", SAMPLES["features"]], ["split", { ...SAMPLES["split"], image: undefined, action: undefined }], ["contact", SAMPLES["contact"]]]));
  await buildSite(p);
  const site = await serve(p.path("dist/client")), b = await browser();
  try {
    for (const width of WIDTHS) {
      await b.size(width);
      const left = width >= 768 ? Math.max(32, (width - 1152) / 2) : 16;
      for (const [i, name] of HERO_NAMES.entries()) {
        // Every design once, and one of each arrangement on the other widths.
        if (width !== 1280 && HERO_NAMES.findIndex((n) => heroOf(n).place === heroOf(name).place) !== i) continue;
        await b.open(`${site.url}${i === 0 ? "/" : `/${name}`}`);
        const e = await b.run<Edges>(EDGES), h = heroOf(name), at = `${name} at ${width}`;
        assert.deepEqual(e.edges, [`${left}-${width - left}`], at);
        assert.ok(e.count >= (h.place === "half" ? 5 : 6), `${at}: ${e.count}`);
        assert.equal(e.sideways, 0, at);
        assert.equal(e.brand, left, at);
        if (["left", "bottom", "split", "half"].includes(h.place)) assert.equal(e.title, left, `the title of ${at}`);
      }
    }
  } finally { await b.close(); site.close(); }
});

test("a site with one page has a menu, and it jumps to the right place under every header", { skip }, async (t) => {
  const p = start(t), names = ["features", "steps", "split", "faq", "hours", "contact"];
  put(p, "home", [["hero", { ...HERO, style: "center" }], ...names.map((n): [string, unknown] => [n, { ...SAMPLES[n], ...(n === "features" ? { title: "Our classes" } : {}), ...(n === "split" ? { image: undefined } : {}) }]), ["cta", SAMPLES["cta"]]]);
  const b = await browser();
  try {
    for (const [i, header] of Object.keys(HEADERS).entries()) {
      p.setConfig({ header, footer: Object.keys(FOOTERS)[i % 5]! });
      await buildSite(p);
      const site = await serve(p.path("dist/client"));
      try {
        for (const width of [390, 768, 1280]) {
          await b.size(width);
          await b.open(`${site.url}/`);
          const at = `${header} at ${width}`;
          const seen = await b.run<{ labels: string[]; shown: boolean; button: boolean; sideways: number; high: number; rows: number }>(`(() => { const nav = document.querySelector("header nav:not([data-drawer] nav)"), menu = document.querySelector("[data-menu]"); return { labels: [...document.querySelectorAll("[data-drawer] nav a")].map((a) => a.firstChild.textContent), shown: (nav?.offsetWidth ?? 0) > 0, button: menu.offsetWidth > 0, sideways: document.documentElement.scrollWidth - innerWidth, high: document.querySelector("header").offsetHeight, rows: new Set([...(nav?.children ?? [])].map((a) => a.offsetTop)).size }; })()`);
          assert.deepEqual(seen.labels, ["Our classes", "How it works", "About", "Questions", "Find us"], at);
          assert.equal(seen.shown, !seen.button, `${at}: the menu or its button, never both or none`);
          if (width === 1280 && header !== "simple") assert.equal(seen.shown, true, `${at}: five short links must show inline at 1280 px`);
          assert.equal(seen.sideways, 0, at);
          assert.ok(seen.high <= 112 && seen.rows <= 1, `${at}: ${seen.high} high`);
          const box = seen.shown ? "header nav:not([data-drawer] nav)" : "[data-drawer] nav";
          for (const id of ["features", "contact"]) {
            const jump = await b.run<{ there: boolean; gap: number; title: number }>(`(async () => { scrollTo(0, 0); const menu = document.querySelector("[data-menu]"); ${seen.shown ? "" : "menu.querySelector('summary').click();"} const link = document.querySelector('${box} a[href="/#${id}"]') ?? document.querySelector('header a[href="/#${id}"]'); link.click(); await new Promise((d) => setTimeout(d, 60)); const low = document.querySelector("header").getBoundingClientRect().bottom, s = document.getElementById("${id}"); return { there: location.hash === "#${id}" && !menu.open, gap: s.getBoundingClientRect().top - low, title: s.querySelector("h2").getBoundingClientRect().top - low }; })()`);
            const last = id === "contact"; // the end of the page may come first
            assert.ok(jump.there && jump.title >= 0 && jump.gap >= -48 && (last || jump.gap <= 16), `${at}, ${id}: ${JSON.stringify(jump)}`);
          }
        }
      } finally { site.close(); }
    }
  } finally { await b.close(); }
});

test("waves and hills backgrounds cover the full width at 390 px and 1280 px across the whole animation", { skip }, async (t) => {
  const p = start(t);
  put(p, "home", [["hero", { ...HERO, style: "center" }], ["contact", SAMPLES["contact"]]]);
  const b = await browser();
  try {
    for (const background of ["waves", "hills"] as const) {
      p.setConfig({ background, motion: "sharp" });
      await buildSite(p);
      const site = await serve(p.path("dist/client"));
      try {
        for (const width of [390, 1280]) {
          await b.size(width);
          await b.open(`${site.url}/`);
          const res = await b.run<{ ok: boolean; detail: string }>(`(() => {
            const fx = document.querySelector("[data-fx]");
            if (!fx) return { ok: false, detail: "missing [data-fx]" };
            const box = fx.getBoundingClientRect();
            const problems = [];
            for (const pseudo of ["::before", "::after"]) {
              const s = getComputedStyle(fx, pseudo);
              const left = parseFloat(s.left) || 0;
              const w = parseFloat(s.width) || 0;
              if ("${background}" === "waves") {
                for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
                  const tx = -0.5 * w * frac;
                  const l = left + tx;
                  const r = left + w + tx;
                  if (l > 1 || r < box.width - 1) problems.push(pseudo + "@" + frac + ": [" + Math.round(l) + "," + Math.round(r) + "] vs " + Math.round(box.width));
                }
              } else {
                if (left > 1 || left + w < box.width - 1) problems.push(pseudo + ": [" + Math.round(left) + "," + Math.round(left + w) + "] vs " + Math.round(box.width));
              }
            }
            return { ok: problems.length === 0, detail: problems.join("; ") };
          })()`);
          assert.equal(res.ok, true, `${background} at ${width}: ${res.detail}`);
        }
      } finally { site.close(); }
    }
  } finally { await b.close(); }
});
