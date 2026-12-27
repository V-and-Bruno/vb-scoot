// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { existsSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { BACKGROUNDS, BACKGROUND_FOR, FOOTERS, FORMS, HEADERS, HEROES, HERO_NAMES, LOOKS, MOODS, PALETTES, PALETTE_NAMES, colorsOf, palettesOf, sendingOf, type Mood } from "../catalog/index.ts";
import { addFolder, addImage, bandCss, sayOf } from "../src/assets.ts";
import { buildSite } from "../src/build.ts";
import { contrast } from "../src/color.ts";
import { openApp } from "../src/dev.ts";
import { doctor } from "../src/doctor.ts";
import { Guide } from "../src/guide.ts";
import { PUBLISH, help } from "../src/manual.ts";
import { newProject } from "../src/new.ts";
import { missingPictures, putPicture } from "../src/pictures.ts";
import { SETTINGS, setting, settingHelp, settingsHelp } from "../src/settings.ts";
import { toolbar, tries } from "../src/toolbar.ts";
import type { Project } from "../src/project.ts";
import { library, must, NOTES, place } from "./help.ts";

const HERO = { title: "Books for everyone", text: "Come in and take a story home.", action: { label: "Ask us", to: "/" }, points: ["Free to join", "Open every day", "Near the park"] };
function site(t: unknown, sections: [string, string, Record<string, unknown>][], mode: "static" | "web" = "static"): Project {
  const p = newProject(place(t), mode, false);
  p.save("src/data/brand.json", { name: "Blue Shelf", tagline: "Books", description: "A library in Ajman.", email: "hello@blueshelf.ae", phone: "+971 50 123 4567", address: null });
  p.savePage({ name: "home", path: "/", title: "Blue Shelf", description: "A small library in Ajman where everyone can borrow a book and ask us.", access: "guest", menu: "Home", brandOnly: false, sections: sections.map(([id, section]) => ({ id, section })) });
  for (const [id, , content] of sections) p.save(`src/data/home/${id}.json`, content);
  return p;
}
const picture = async (file: string): Promise<string> => { writeFileSync(file, await sharp({ create: { width: 600, height: 400, channels: 3, background: "#8a4b2a" } }).png().toBuffer()); return file; };

test("words can be read on every palette, on every ground", () => {
  assert.ok(PALETTE_NAMES.length >= 50);
  for (const mood of Object.keys(MOODS) as Mood[]) assert.ok(palettesOf(mood).length >= 6 && palettesOf(mood).length <= 10, mood);
  for (const name of PALETTE_NAMES) for (const own of [null, "#c02626", "#f4c20d"]) {
    const c = colorsOf(name, own);
    for (const [what, a, b, least] of [["text", c.ink, c.ground, 7], ["text on soft", c.ink, c.soft, 7], ["text on cards", c.ink, c.card, 7], ["faint text", c.faint, c.ground, 4.5], ["faint text on soft", c.faint, c.soft, 4.5], ["faint text on cards", c.faint, c.card, 4.5], ["links", c.link, c.soft, 4.5], ["links on cards", c.link, c.card, 4.5], ["buttons", c.onMain, c.main, 4.5], ["second", c.onSecond, c.second, 4.5], ["dark band", c.onDeep, c.deep, 7], ["faint on dark", c.deepFaint, c.deepCard, 4.5], ["links on dark", c.deepLink, c.deepCard, 4.5], ["fields", c.field, c.ground, 3]] as const) assert.ok(contrast(a, b) >= least - 0.02, `${name}${own ?? ""}: ${what} ${a} on ${b} is ${contrast(a, b).toFixed(2)}`);
  }
  assert.equal(new Set(PALETTE_NAMES.map((n) => PALETTES[n].main + PALETTES[n].second)).size, PALETTE_NAMES.length, "no two are the same");
});

test("there is a lot to choose from, and every name leads somewhere", (t) => {
  assert.ok(HERO_NAMES.length >= 30);
  assert.equal(new Set(HERO_NAMES.map((n) => { const { says: _, group: _g, ...rest } = HEROES[n] as unknown as Record<string, unknown>; return JSON.stringify(rest); })).size, HERO_NAMES.length, "no two heroes are the same");
  assert.ok(Object.keys(BACKGROUNDS).length >= 8);
  assert.ok(Object.keys(FORMS).length >= 5 && Object.keys(FORMS).length <= 10);
  assert.deepEqual(Object.keys(BACKGROUND_FOR).sort(), Object.keys(MOODS).sort());
  const p = newProject(place(t), "static", false);
  const css = p.text("src/views/styles/backgrounds.css");
  for (const b of Object.keys(BACKGROUNDS)) if (b !== "none") assert.ok(css.includes(`[data-fx="${b}"]`), b);
  const header = p.text("src/views/components/site/Header.scoot"), footer = p.text("src/views/components/site/Footer.scoot");
  for (const h of Object.keys(HEADERS)) assert.ok(header.includes(`"${h}"`), h);
  for (const f of Object.keys(FOOTERS)) assert.ok(footer.includes(`"${f}"`), f);
  assert.match(bandCss(p), /@utility on-deep/);
});

test("every hero, header and footer can be built, with and without pictures", async (t) => {
  const p = site(t, HERO_NAMES.map((n) => [n, "hero", { ...HERO, style: n }]));
  for (const [header, footer, look] of [["classic", "columns", "clean"], ["simple", "center", "round"]] as const) {
    p.setConfig({ header, footer, look });
    await buildSite(p);
    const html = p.text("dist/client/index.html");
    for (const n of HERO_NAMES) assert.ok(html.includes(`id="${n}"`), n);
    assert.ok(!/undefined|\[object Object\]/.test(html.replace(/<script[\s\S]*?<\/script>/g, "")));
    assert.match(html, /data-menu|<header/);
  }
  // Every top on one page: that is the one thing wrong here, and the doctor says so.
  assert.deepEqual(doctor(p).filter((x) => x.level === "error").map((x) => x.code), ["access.top"]);
  await addImage(p, await picture(join(dirname(p.root), "a.png")), "a wall of old books", "books");
  assert.match(putPicture(p, "home/cinema", "books"), /the picture in "Cinema" on the page "home"/);
  await buildSite(p);
  assert.match(p.text("dist/client/index.html"), /alt="a wall of old books"/);
});

test("a missing picture is named with its place, and one command puts one there", async (t) => {
  const p = site(t, [["hero", "hero", { ...HERO, style: "collage" }], ["team", "team", { title: "Us", items: [{ name: "Mona", role: "Books" }] }], ["faq", "faq", { title: "Ask", items: [{ question: "Open?", answer: "Yes." }, { question: "Free?", answer: "Yes." }] }]]);
  assert.deepEqual(missingPictures(p).map((x) => x.at), ["home/hero", "home/hero/image2", "home/hero/image3", "home/team/items.0.image"]);
  const said = doctor(p).filter((x) => x.code === "image.place");
  assert.equal(said.length, 2, "one for each section, not one for each picture");
  assert.match(said[1]!.what, /the photo of Mona in "Team" on the page "home"/);
  assert.equal(said[1]!.run, "vbs image photo.jpg --at home/team/items.0.image");
  await addImage(p, await picture(join(dirname(p.root), "b.png")), "Mona at her desk", "mona");
  putPicture(p, "home/team/items.0.image", "mona");
  assert.equal(missingPictures(p).length, 3);
  assert.throws(() => putPicture(p, "home/faq", "mona"), /is not a place/);
  await buildSite(p);
  const html = p.text("dist/client/index.html");
  assert.ok(html.includes('data-empty="image2"') && !html.includes('data-empty="items.0.image"'));
});

test("a folder of pictures: names that say something are taken, others are listed", async (t) => {
  assert.equal(sayOf("fresh-bread-on-a-table.jpg"), "fresh bread on a table");
  for (const f of ["IMG_2041.jpg", "WhatsApp Image 2025-01-02.jpeg", "photo1.png", "x.png"]) assert.equal(sayOf(f), null, f);
  const p = newProject(place(t), "static", false), folder = dirname(p.root);
  await picture(join(folder, "IMG_2041.png")); await picture(join(folder, "old-books.png"));
  assert.deepEqual(await addFolder(p, folder), { added: ["old-books"], skipped: ["IMG_2041.png"] });
});

test("forms go where the user wants", async (t) => {
  const brand = { name: "Blue Shelf", phone: "+971 50 123 4567" };
  assert.equal(sendingOf({ mode: "static", forms: null }, brand).action, "https://wa.me/971501234567");
  assert.equal(sendingOf({ mode: "static", forms: null }, { ...brand, phone: null }).ready, false);
  assert.equal(sendingOf({ mode: "web", forms: null }, brand).to, "database");
  const p = site(t, [["message", "message", { title: "Write to us", form: "quote", thanks: "Thank you." }]]);
  await buildSite(p);
  assert.match(p.text("dist/client/index.html"), /data-send="whatsapp" data-number="971501234567"/);
  setting(p, "forms", "web3forms");
  assert.match(doctor(p).find((x) => x.code === "forms.nowhere")!.fix, /web3forms\.com/);
  assert.throws(() => setting(p, "forms", "web3forms abc"), /not a Web3Forms key/);
  assert.throws(() => setting(p, "forms", "other http://plain.example/f"), /not the address of a form/);
  assert.throws(() => setting(p, "forms", "database"), /no database/);
  setting(p, "forms", "other https://forms.example/f/abc");
  await buildSite(p);
  assert.match(p.text("dist/client/index.html"), /action="https:\/\/forms\.example\/f\/abc"/);
  const rules = p.text("dist/client/_headers");
  assert.match(rules, /form-action 'self' https:\/\/forms\.example;/);
  assert.match(rules, /connect-src 'self' https:\/\/forms\.example/);
});

test("messages in a web app are checked, kept, and read only by people who sign in", async (t) => {
  const { p } = library(place(t));
  const home = p.page("home")!;
  p.savePage({ ...home, sections: [...home.sections, { id: "message", section: "message" }] });
  p.save("src/data/home/message.json", { title: "Write to us", form: "contact", thanks: "Thank you." });
  await buildSite(p);
  const app = await openApp(p);
  t.after(() => app.close());
  const post = (path: string, body: unknown) => app.handle(new Request(`http://localhost:4600${path}`, { method: "POST", headers: { origin: "http://localhost:4600", "content-type": "application/json" }, body: JSON.stringify(body) }));
  assert.equal((await post("/api/form/home/message", { name: "Mona", email: "mona@b.ae", message: "Hello" })).status, 201);
  const wrong = await post("/api/form/home/message", { name: "Mona", email: "nope" });
  assert.equal(wrong.status, 400);
  assert.deepEqual(Object.keys(((await wrong.json()) as any).fields), ["email", "message"]);
  assert.equal((await post("/api/form/home/faq", {})).status, 404);
  assert.equal((await post("/api/form/team/message", {})).status, 404);
  assert.equal((await app.handle(new Request("http://localhost:4600/admin/api/messages"))).status, 401);
});

test("the guide asks for the look in small steps", (t) => {
  const g = new Guide(newProject(place(t), "static", false));
  must(g, `${NOTES} Our colour is #7a1fa2. We are open 9 am to 6 pm.`);
  must(g, { name: "Blue Shelf", tagline: "Books", description: "A library in Ajman.", phone: "+971 50 123 4567" });
  must(g, "calm");
  assert.ok(g.next().split("\n").filter((l) => /^\d+\. /.test(l)).length <= 10);
  assert.match(must(g, "sage"), /The main colour is #7a1fa2, as the user said/);
  assert.equal(g.p.config.accent, "#7a1fa2");
  must(g, "2"); must(g, "3"); must(g, "dark");
  assert.match(g.next(), /1\. waves/, "the backgrounds that suit the colours come first");
  must(g, "1"); must(g, "light");
  must(g, "1");
  assert.match(must(g, "done"), /vbs image <folder>/);
  must(g, { pages: [{ name: "home", title: "Blue Shelf library", description: "A small library in Ajman where everyone can borrow a book and ask us anything." }, { name: "contact", title: "Ask Blue Shelf", description: "Write to our small library in Ajman, call us or come by and take a book home." }] });
  if (g.current?.id === "details") must(g, "none");
  must(g, "short hero, hours");
  assert.ok(!/cinema/.test(g.next()), "a design that needs a photo is not offered without one");
  must(g, "marquee");
  assert.match(g.next(), /"points"/);
  must(g, { title: "Books for everyone", text: "Come in and take a story home.", action: { label: "Ask us", to: "/contact" }, points: ["Many books", "Kind people", "Near you"] });
  assert.equal(g.p.content("home", "hero")!["style"], "marquee");
  must(g, { title: "Come by", items: [{ day: "Every day", time: "9:00 to 18:00" }] });
  assert.match(must(g, "short hero, cta"), /ready-made form was added/);
});

test("settings explain themselves, and publishing is never far away", (t) => {
  const p = site(t, [["hero", "hero", HERO]]);
  const all = settingsHelp(p);
  for (const name of Object.keys(SETTINGS)) { assert.ok(all.includes(`  ${name}`), name); assert.match(settingHelp(p, name), new RegExp(`vbs set ${name} `)); }
  assert.match(all, /vbs docs publish/);
  for (const [, command] of PUBLISH) if (command.startsWith("vbs")) assert.ok(help("publish").includes(command));
  assert.throws(() => setting(p, "palette", "neon"), /neon/);
  setting(p, "hero:home", "giant");
  assert.equal(p.content("home", "hero")!["style"], "giant");
  assert.deepEqual(tries(p, "home").map((x) => x.name), ["hero:home", "palette", "background", "look", "header", "footer", "motion"]);
  assert.doesNotThrow(() => new Function(toolbar()));
  for (const l of Object.values(LOOKS)) assert.ok(existsSync(p.path("vbs.json")) && l.font.length > 0);
});
