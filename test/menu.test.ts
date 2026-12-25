// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { CLASHES, DESIGNS, EDGES, EFFECT_KINDS } from "../catalog/index.ts";
import { picture, table, withTable } from "../scripts/fit.ts";
import { dev } from "../src/dev.ts";
import { ScootError } from "../src/errors.ts";
import { History } from "../src/history.ts";
import { help } from "../src/manual.ts";
import { use } from "../src/mcp.ts";
import { newProject } from "../src/new.ts";
import type { Project } from "../src/project.ts";
import { choices, setting, settingHelp } from "../src/settings.ts";
import { place } from "./help.ts";
import { SAMPLES } from "./samples.ts";

function site(t: unknown): Project {
  const p = newProject(place(t), "static", false);
  const sections = [["hero", "hero"], ["features", "features"], ["partners", "partners", "slider"], ["partners-2", "partners", "row"], ["cta", "cta"]] as const;
  p.savePage({ name: "home", path: "/", title: "Blue Shelf", description: "A small library in Ajman where everyone can borrow a book and ask us.", access: "guest", menu: "Home", brandOnly: false, sections: sections.map(([id, section]) => ({ id, section, ...(section === "hero" ? { design: "center" } : {}) })) });
  for (const [id, section, style] of sections) p.save(`src/data/home/${id}.json`, { ...(section === "hero" ? { title: "Borrow a book today", text: "Come in and look around.", action: { label: "Ask us", to: "/" }, style: "center" } : SAMPLES[section]), ...(style === undefined ? {} : { style }) });
  return p;
}
const problem = (f: () => unknown): ScootError["problem"] => { try { f(); } catch (e) { if (e instanceof ScootError) return e.problem; throw e; } throw new Error("nothing went wrong"); };

test("the picture and the table say what the rules say", () => {
  const read = (file: string): string => readFileSync(new URL(`../docs/${file}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
  const svg = read("media/fit.svg"), page = read("designs.md");
  assert.equal(svg, picture(), "run: node scripts/fit.ts");
  assert.equal(page, withTable(page), "run: node scripts/fit.ts");
  // Read back from the picture itself, not from what drew it.
  const pairs = [...svg.matchAll(/data-pair="(\w+)-(\w+)" data-fits="(yes|no)"/g)];
  assert.equal(pairs.length, Object.keys(EDGES).length ** 2);
  for (const [, a, b, fits] of pairs) assert.equal(fits === "yes", CLASHES[a as "band"]?.[b as "band"] === undefined, `${a} then ${b}`);
  assert.ok(!/<script|<image|href=/.test(svg));
  for (const edge of Object.keys(EDGES)) assert.ok(table().includes(`**\`${edge}\`**`) && help("fit").includes(`- ${edge}: `), edge);
  for (const [, name] of read("media/designs.svg").matchAll(/class="c">(\w+)</g)) assert.ok(name! in DESIGNS["features"]!, name);
});

test("a beginner who writes it a little differently is understood, or told the exact command", (t) => {
  const p = site(t);
  assert.equal(setting(p, "home/features", "rail"), "Saved.");
  assert.equal(setting(p, "design", "home/features stack"), "Saved.");
  assert.equal(p.content("home", "features")!["style"], "stack");
  assert.match(settingHelp(p, "design:home/features"), /stack .*\(now\)/);
  assert.match(settingHelp(p, "design:home/partners-2"), /do not fit here[\s\S]*slider +not next to "partners": two coloured bands/);
  assert.match(setting(p, "design:home/partners-2", "slider"), /^Saved, but[\s\S]*Designs that fit here: row[\s\S]*vbs undo/);
  assert.equal(problem(() => setting(p, "design", "stack")).run, "vbs set design:home/features stack");
  assert.equal(problem(() => setting(p, "hero", "giant")).run, "vbs set hero:home giant");
  assert.match(problem(() => settingHelp(p, "design:home/featurs")).fix, /Did you mean "features"/);
  assert.match(problem(() => setting(p, "cards", "wobble")).what, /not a choice for cards/);
  for (const k of EFFECT_KINDS) assert.ok(settingHelp(p, "effects").includes(`${k}: `));
});

test("a third section that moves with the scrolling is not offered", (t) => {
  const p = site(t), page = p.page("home")!;
  p.savePage({ ...page, sections: ["features", "a", "features-2", "b", "features-3"].map((id) => ({ id, section: id.startsWith("f") ? "features" : "text" })) });
  for (const id of ["a", "b"]) p.save(`src/data/home/${id}.json`, SAMPLES["text"]);
  for (const id of ["features", "features-2", "features-3"]) p.save(`src/data/home/${id}.json`, { ...SAMPLES["features"], style: id === "features-3" ? "cards" : "stack" });
  assert.match(choices(p, "home", "features-3").find((c) => c.name === "stack")!.clash!.why, /third section/);
  assert.equal(choices(p, "home", "features-2").find((c) => c.name === "stack")!.clash, null);
});

test("a model lists and sets how things look, and nothing else", async (t) => {
  const p = site(t);
  assert.match((await use(p, "scoot_set", { name: "design" }, false)).text, /home\/features +cards/);
  assert.match((await use(p, "scoot_set", { name: "design:home/features" }, false)).text, /stack +large cards/);
  assert.deepEqual(await use(p, "scoot_set", { name: "design:home/features", value: "stack" }, false), { text: "Saved.", failed: false });
  assert.equal(p.content("home", "features")!["style"], "stack");
  await use(p, "scoot_set", { name: "cards", value: "none" }, false);
  assert.equal(p.config.cards, "none");
  const before = p.text("vbs.json");
  for (const [name, value] of [["stage", "production"], ["public:books", "read"], ["forms", "whatsapp +971501234567"], ["url", "https://a.com"], ["mode", "web"]]) assert.equal((await use(p, "scoot_set", { name, value }, false)).failed, true, name);
  assert.equal(p.text("vbs.json"), before);
});

test("the scooter menu tries a design, takes it back, and never shows an old page", async (t) => {
  const p = site(t);
  const { server, stop } = await dev(p, 0, () => {});
  t.after(stop);
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (path: string, body: unknown, origin = at) => fetch(at + path, { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) });
  const look = async (): Promise<any> => (await fetch(`${at}/__vbs/tries?page=home`)).json();
  const page = async (): Promise<string> => (await fetch(`${at}/`)).text();
  const first = await look();
  assert.deepEqual(first.sections.map((s: any) => s.id), ["hero", "features", "partners", "partners-2", "cta"]);
  assert.match(first.sections[3].all.find((d: any) => d.name === "slider").near, /"partners" next to it: two coloured bands/);
  assert.equal(first.undo, false);
  assert.match(await page(), /toolbar\.js\?1"/);
  // Two clicks right after each other: the second one counts, and the page waits for it.
  assert.equal((await post("/__vbs/set", { name: "design:home/features", value: "stack" })).status, 200);
  assert.equal((await post("/__vbs/set", { name: "design:home/features", value: "rail" })).status, 200);
  assert.match(await page(), /data-move="swipe"/);
  assert.equal(new History(p.root).list()[0]!.what, "design:home/features is rail");
  assert.equal((await post("/__vbs/undo", {})).status, 200);
  assert.equal(p.content("home", "features")!["style"], "stack");
  assert.match(await page(), /data-move="pile"/);
  // Taking back the colours brings the exact colour of the brand back too.
  p.setConfig({ accent: "#1f5fd6" });
  await post("/__vbs/set", { name: "palette", value: "sage" });
  assert.equal(p.config.accent, null);
  await post("/__vbs/undo", {}); await post("/__vbs/undo", {});
  assert.deepEqual([p.config.palette, p.config.accent, p.content("home", "features")!["style"]], ["ocean", "#1f5fd6", "cards"]);
  assert.equal((await look()).undo, false);
  assert.equal((await post("/__vbs/undo", {})).status, 400);
  // Only how things look, only what exists, only from this page.
  for (const name of ["stage", "public:books", "design:nowhere/features", "design:home/nothing"]) assert.equal((await post("/__vbs/set", { name, value: "production" })).status, 400, name);
  assert.equal((await post("/__vbs/set", { name: "palette", value: "sage" }, "https://evil.example")).status, 403);
  assert.equal(p.config.stage, "development");
  // vbs undo in the terminal goes back to the state before the last one, so nothing unsaved may be lying around.
  await page();
  assert.equal(new History(p.root).save("nothing"), false, "a try and its build leave nothing unsaved");
});
