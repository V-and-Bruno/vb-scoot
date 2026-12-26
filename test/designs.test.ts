// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { CLASHES, DESIGNS, EDGES, EFFECTS, EFFECT_KINDS, MOVES, SECTIONS, SECTION_NAMES, clash, designFor, designsOf, fitOf, kindOf } from "../catalog/index.ts";
import { addImage, addLogo } from "../src/assets.ts";
import { buildSite } from "../src/build.ts";
import { doctor } from "../src/doctor.ts";
import { newProject } from "../src/new.ts";
import { HOME, type Project } from "../src/project.ts";
import { checkShape } from "../src/schema.ts";
import { clashesOn, fitting, setting } from "../src/settings.ts";
import { place } from "./help.ts";
import { PICTURES, SAMPLES } from "./samples.ts";

const css = (kind: string): string => readFileSync(join(HOME, "template/effects", `${kind}.css`), "utf8");
async function site(t: unknown, sections: [string, string, string?][], pictures = false): Promise<Project> {
  const p = newProject(place(t), "static", false);
  p.save("src/data/brand.json", { name: "Blue Shelf", tagline: "Books", description: "A library in Ajman.", email: "hello@blueshelf.ae", phone: "+971 50 123 4567", address: "Park Street 4" });
  if (pictures) {
    const file = join(dirname(p.root), "a.png");
    writeFileSync(file, await sharp({ create: { width: 600, height: 400, channels: 3, background: "#8a4b2a" } }).png().toBuffer());
    for (const name of PICTURES) await addImage(p, file, `sample picture ${name}`, name);
  }
  p.savePage({ name: "home", path: "/", title: "Blue Shelf", description: "A small library in Ajman where everyone can borrow a book and ask us.", access: "guest", menu: "Home", brandOnly: false, sections: sections.map(([id, section]) => ({ id, section })) });
  for (const [id, section, style] of sections) p.save(`src/data/home/${id}.json`, { ...SAMPLES[section], ...(style === undefined ? {} : { style }) });
  return p;
}

test("every design is a file, says what it is, and has edges the table knows", () => {
  for (const [section, all] of Object.entries(DESIGNS)) {
    assert.ok(Object.hasOwn(SECTIONS, section), section);
    const files = existsSync(join(HOME, "template/designs", section)) ? readdirSync(join(HOME, "template/designs", section)).map((f) => f.replace(".scoot", "")).sort() : [];
    assert.deepEqual(files, Object.keys(all).slice(1).sort(), `${section}: the first design is the section itself, every other one has a file`);
    for (const [name, d] of Object.entries(all)) {
      assert.match(name, /^[a-z]{3,12}$/);
      assert.ok(d.says.length >= 10 && d.says.length <= 90, `${section}/${name}`);
      const fit = fitOf(section, name);
      assert.ok(Object.hasOwn(EDGES, fit.top) && Object.hasOwn(EDGES, fit.bottom) && Object.hasOwn(MOVES, fit.move), `${section}/${name}`);
    }
    // So there is always one that fits, whatever stands next to it.
    assert.ok(Object.entries(all).some(([n, d]) => { const f = fitOf(section, n); return f.top === "open" && f.bottom === "open" && f.move === "still" && d.photo !== true && d.min === undefined && d.max === undefined; }), `${section} has a calm design that goes with everything`);
  }
});

test("every design of every section can be built", async (t) => {
  const all = SECTION_NAMES.filter((s) => !kindOf(s).web && s !== "hero" && s !== "message").flatMap((s) => (designsOf(s).length === 0 ? [[s, s]] : designsOf(s).map((d) => [`${s}-${d}`, s, d])) as [string, string, string?][]);
  for (const [, s] of all) assert.ok(SAMPLES[s] !== undefined, `test/samples.ts has words for ${s}`);
  const p = await site(t, all, true);
  for (const [id, s] of all) checkShape(p.content("home", id)!, kindOf(s as "text").shape, id, p.known);
  await buildSite(p);
  const html = p.text("dist/client/index.html").replace(/<script[\s\S]*?<\/script>/g, "");
  for (const [id] of all) assert.ok(html.includes(`data-section="${id}"`), id);
  assert.ok(!/undefined|\[object Object\]|NaN/.test(html));
  assert.ok(!/<img(?![^>]*\balt=)/.test(html), "every picture has a description");
  const [style, script] = ["css", "js"].map((x) => readFileSync(join(p.path("dist/client/assets"), readdirSync(p.path("dist/client/assets")).find((f) => f.startsWith("site-") && f.endsWith(`.${x}`))!)));
  assert.ok(style!.length < 260_000 && script!.length < 90_000, `${style!.length} and ${script!.length} bytes, before they are made small`);
});

test("effects are one word each, and only for people who like movement", () => {
  for (const kind of EFFECT_KINDS) {
    assert.ok(Object.hasOwn(EFFECTS[kind].all, "none"), kind);
    for (const name of Object.keys(EFFECTS[kind].all)) if (name !== "none") assert.ok(css(kind).includes(`[data-${kind}="${name}"]`) || readFileSync(join(HOME, "runtime/effects", kind === "extras" ? "extras.ts" : "touches.ts"), "utf8").includes(name), `${kind}: ${name}`);
  }
});

test("neighbours that clash are never chosen, and a person hears why", async (t) => {
  assert.match(clash({ top: "open", bottom: "pile", move: "scroll" }, { top: "over", bottom: "open", move: "still" })!, /slides under/);
  assert.match(clash({ top: "open", bottom: "open", move: "glide" }, { top: "open", bottom: "open", move: "glide" })!, /both do the same/);
  for (const row of Object.values(CLASHES)) assert.ok(!Object.hasOwn(row, "open"), "calm space goes with everything");
  for (const section of Object.keys(DESIGNS)) for (const above of ["open", "band", "picture", "pile", "over"] as const) {
    const fit = { top: "open", bottom: above, move: "swipe" } as const, words = SAMPLES[section]!;
    const chosen = designFor(section, words, "seed", { above: fit, page: [], pictures: true, still: false });
    assert.equal(designFor(section, words, "seed", { above: fit, page: [], pictures: true, still: false }), chosen, "always the same");
    assert.equal(clash(fit, fitOf(section, chosen)), null, `${section} after ${above}`);
  }
  const p = await site(t, [["partners", "partners", "slider"], ["partners-2", "partners", "slider"], ["features", "features", "cards"]]);
  assert.equal(clashesOn(p, p.page("home")!).length, 1);
  const said = doctor(p).find((x) => x.code === "design.clash")!;
  assert.match(said.what, /"partners" and "partners-2" on the page "home" do not go together: two coloured bands touch/);
  assert.match(setting(p, "design:home/features", "rail"), /^Saved\.$/);
  assert.equal(p.content("home", "features")!["style"], "rail");
  assert.ok(fitting(p, "home", "features").includes("stack"));
  assert.throws(() => setting(p, "design:home/features", "wobble"), /wobble/);
});

test("collage hero has no empty placeholder tile and wide wordmark logos do not repeat the brand name", async (t) => {
  const p = await site(t, [["hero", "hero"]], true);
  p.savePage({ name: "home", path: "/", title: "Blue Shelf", description: "A small library in Ajman where everyone can borrow a book and ask us.", access: "guest", menu: "Home", brandOnly: false, sections: [{ id: "hero", section: "hero", design: "collage" }] });
  p.save("src/data/home/hero.json", { title: "Books by the sea", text: "A small library in Ajman.", action: { label: "Ask us", to: "/#hero" }, image: PICTURES[0], image2: PICTURES[1], image3: PICTURES[2] });

  const wideLogo = join(dirname(p.root), "wide-logo.png");
  writeFileSync(wideLogo, await sharp({ create: { width: 240, height: 80, channels: 3, background: "#0c7c45" } }).png().toBuffer());
  await addLogo(p, wideLogo);
  await buildSite(p);
  const wideHtml = p.text("dist/client/index.html");
  assert.ok(wideHtml.includes("col-span-3 row-span-6"), "trio collage main photo fills all 6 rows");
  assert.ok(!wideHtml.includes("bg-primary/15"), "trio collage has no empty placeholder tile");
  assert.ok(wideHtml.includes("min-w-0"), "split hero grid children guard against narrow-screen overflow");
  assert.ok(wideHtml.includes('<span class="sr-only">Blue Shelf</span>'), "wide wordmark logo hides duplicate visible brand text");

  const squareLogo = join(dirname(p.root), "square-logo.png");
  writeFileSync(squareLogo, await sharp({ create: { width: 128, height: 128, channels: 3, background: "#0c7c45" } }).png().toBuffer());
  await addLogo(p, squareLogo);
  await buildSite(p);
  const squareHtml = p.text("dist/client/index.html");
  assert.ok(squareHtml.includes("<span>Blue Shelf</span>"), "square icon logo keeps visible brand name beside it");
});
