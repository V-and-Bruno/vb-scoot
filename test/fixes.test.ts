// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join as joinPath } from "node:path";
import { test } from "node:test";
import { anchorsOf, colorsOf, paletteFromNotes, sendingOf } from "../catalog/index.ts";
import { checkRecord, Refused } from "../runtime/data.ts";
import { doctor } from "../src/doctor.ts";
import { digest, join, replaceFact } from "../src/facts.ts";
import { checkFacts, Guide } from "../src/guide.ts";
import { checkTitle, wantsOnePage } from "../src/guide/content.ts";
import { help } from "../src/manual.ts";
import { newProject } from "../src/new.ts";
import { HOME } from "../src/project.ts";
import { checkShape } from "../src/schema.ts";
import { setting } from "../src/settings.ts";
import { must, place } from "./help.ts";

test("notes keep earlier facts when paraphrased, digest keeps contact and prices, and facts can be corrected", (t) => {
  const original = "Tidewater Clay is a small pottery studio in Cornwall. Email hello@tidewater.example, phone +44 1234 567890. Classes cost £45. Open Tuesday to Saturday, 10 am to 5 pm.";
  const paraphrase = "Tidewater Clay is a pottery studio located in Cornwall. We offer evening wheel classes on Thursdays.";
  const joined = join(original, paraphrase);
  assert.ok(joined.notes.includes("hello@tidewater.example"));
  assert.ok(joined.notes.includes("£45"));
  assert.ok(joined.notes.includes("+44 1234 567890"));
  assert.ok(joined.notes.includes("Thursday"));

  // Duplicate paraphrase adds nothing
  const again = join(joined.notes, "Tidewater Clay is a small pottery studio in Cornwall.");
  assert.equal(again.added.length, 0);

  // digest prioritizes contact and terms inside a tight budget
  const bloated = `${original}\n\n${"We enjoy making mugs and bowls in our quiet workshop. ".repeat(20)}`;
  const short = digest(bloated, 260);
  assert.ok(short.length <= 260);
  assert.ok(short.includes("hello@tidewater.example") || short.includes("£45"));

  // replaceFact updates exact unique matches and rejects missing/ambiguous ones
  assert.equal(replaceFact("Open 10 to 4 daily.", "10 to 4", "9 to 5"), "Open 9 to 5 daily.");
  assert.throws(() => replaceFact("Open 10 to 4.", "11 to 6", "9 to 5"), (e: unknown) => (e as { problem?: { code: string } }).problem?.code === "correct.none");
  assert.throws(() => replaceFact("10 to 4 on Mon. 10 to 4 on Tue.", "10 to 4", "9 to 5"), (e: unknown) => (e as { problem?: { code: string } }).problem?.code === "correct.many");

  // Guide.correct updates saved notes and warns where old words still appear
  const g = new Guide(newProject(place(t), "static", false));
  must(g, original);
  assert.match(g.correct("10 am to 5 pm", "9 am to 4 pm"), /9 am to 4 pm/);
  assert.ok(g.p.notes.includes("9 am to 4 pm"));
  assert.ok(!g.p.notes.includes("10 am to 5 pm"));
});

test("example.com addresses are accepted when present in the user's notes and refused otherwise", () => {
  const shape = { email: { type: "text" as const, max: 100 } };
  assert.throws(() => checkShape({ email: "hi@example.com" }, shape, "brand", { images: [], tables: {}, paths: [], said: "A small studio." }), /placeholder|fake|fill|example/i);
  assert.doesNotThrow(() => checkShape({ email: "hi@example.com" }, shape, "brand", { images: [], tables: {}, paths: [], said: "Write to hi@example.com." }));
});

test("static sites with only an email default ready-made forms to email (mailto) and doctor stays clean", (t) => {
  const p = newProject(place(t), "static", false);
  p.save("src/data/brand.json", { name: "Tidewater Clay", tagline: "Pottery", description: "A studio.", email: "hello@tidewater.example", phone: null, address: null });
  const send = sendingOf(p.config, p.brand);
  assert.equal(send.to, "email");
  assert.equal(send.ready, true);
  assert.equal(send.action, "mailto:hello@tidewater.example");

  p.savePage({ name: "home", path: "/", title: "Tidewater Clay", description: "A small pottery studio where visitors can write to us by email.", access: "guest", menu: "Home", brandOnly: false, sections: [{ id: "message", section: "message" }] });
  p.save("src/data/home/message.json", { title: "Write to us", kind: "contact", button: "Send", thanks: "Thanks." });
  const problems = doctor(p).filter((x) => x.code === "forms.nowhere");
  assert.equal(problems.length, 0);
});

test("removing a section keeps its words so choosing it again brings them back", (t) => {
  const g = new Guide(newProject(place(t), "static", false));
  must(g, "Tidewater Clay makes mugs. Email hi@tidewater.example.");
  must(g, { name: "Tidewater Clay", tagline: "Mugs", description: "A small studio making mugs." });
  for (const a of ["1", "1", "1", "1", "1", "1", "1", "done"]) must(g, a);
  must(g, { pages: [{ name: "home", title: "Tidewater Clay", description: "A small studio making mugs for people who enjoy handmade pottery." }] });
  if (g.current?.id === "details") must(g, "none");
  must(g, "hero, features, contact");
  g.go("section:home/features");
  const words = { title: "What we make", items: [{ icon: "star", title: "Mugs", text: "Simple everyday mugs." }, { icon: "heart", title: "Bowls", text: "Warm serving bowls." }, { icon: "sun", title: "Plates", text: "Flat dinner plates." }] };
  must(g, words);
  g.go("page:home");
  const removed = must(g, "short: hero, contact");
  assert.match(removed, /No longer on the page: features/);
  assert.match(removed, /vbs undo/);
  g.go("page:home");
  const back = must(g, "hero, features, contact");
  assert.match(back, /Back with the words from before: features/);
  assert.equal(g.p.content("home", "features")?.["title"], "What we make");
});

test("one-page anchor menu picks up to 5 sections and keeps contact visible", () => {
  const parts = ["hero", "features", "steps", "split", "faq", "hours", "pricing", "contact"].map((s) => ({ id: s, section: s, content: s === "features" ? { title: "Classes" } : {} }));
  const menu = anchorsOf("/", parts);
  assert.equal(menu.length, 5);
  assert.equal(menu[0]?.label, "Classes");
  assert.ok(!menu.some((x) => x.to.endsWith("#hero")));
  assert.ok(menu.some((x) => x.to.endsWith("#contact")));
});

test("invented promises from real runs are refused unless present in the user's words", () => {
  for (const claim of ["All skill levels welcome", "No prior experience needed", "Leave with two finished pieces", "All materials included", "Small groups", "Experienced teachers", "Locally sourced clay", "Food-safe glaze", "Walk-ins welcome", "Gift vouchers available", "Open seven days a week", "Limited places", "Top-rated studio"]) {
    assert.throws(() => checkFacts("A pottery studio in Cornwall.", "features", { title: claim }, "features"), (e: unknown) => (e as { problem?: { code: string } }).problem?.code === "fact.unknown", claim);
  }
  assert.doesNotThrow(() => checkFacts("Beginner classes in small groups. All materials are included.", "features", { title: "Small groups", text: "No prior experience needed. Materials included." }, "features"));
});

test("named colours in the brief pick the palette in code and keep terracotta with a teal accent", (t) => {
  const brief = "Please make a website for Tidewater Clay in Norfolk. The colours should be calm and earthy: teal (#145561), terracotta and cream. Email hello@tidewaterclay.example.";
  assert.equal(paletteFromNotes(brief), "terracotta");
  assert.equal(paletteFromNotes("Our library is called Blue Shelf, in Ajman."), null);
  const c = colorsOf("terracotta", "#145561");
  assert.equal(c.main, "#145561");
  assert.equal(c.second, "#b5532e");
  assert.equal(c.ground, "#fffaf5");

  const g = new Guide(newProject(place(t), "static", false));
  must(g, brief);
  assert.equal(g.p.config.palette, "terracotta");
  assert.equal(g.p.config.accent, "#145561");
  assert.ok(!g.steps.some((s) => s.id === "mood" || s.id === "palette"), "named colours skip mood and palette questions");
});

test("one-page brief creates home in code without asking the model for pages", (t) => {
  const brief = "Tidewater Clay is a small pottery studio in Norfolk. I want one page with our classes and hours. Email hello@tidewaterclay.example.";
  assert.equal(wantsOnePage(brief), true);
  assert.equal(wantsOnePage("We want a home page and another page for classes."), false);
  assert.equal(wantsOnePage("Please build three pages: home, classes and contact."), false);

  const g = new Guide(newProject(place(t), "static", false));
  must(g, brief);
  must(g, { name: "Tidewater Clay", tagline: "Pottery by hand", description: "A small pottery studio in Norfolk making ceramics in small batches." });
  assert.deepEqual(g.p.pages.map((p) => p.name), ["home"]);
  assert.ok(!g.steps.some((s) => s.id === "pages"), "one-page brief skips the pages question");
});

test("mechanical section/page titles and stand-in placeholder sentences are refused", (t) => {
  const page = { name: "classes", path: "/classes", title: "Classes", description: "Pottery classes in Norfolk.", access: "guest" as const, menu: "Classes", brandOnly: false, sections: [] };
  assert.throws(() => checkTitle("Tidewater Clay classes - text", "Tidewater Clay", page, { id: "text", section: "text" }), (e: unknown) => (e as { problem?: { code: string } }).problem?.code === "title.mechanical");
  assert.throws(() => checkTitle("Tidewater Clay — classes", "Tidewater Clay", page, { id: "hero", section: "hero" }), (e: unknown) => (e as { problem?: { code: string } }).problem?.code === "title.mechanical");
  assert.throws(() => checkTitle("Features", "Tidewater Clay", page, { id: "features", section: "features" }), (e: unknown) => (e as { problem?: { code: string } }).problem?.code === "title.mechanical");
  assert.throws(() => checkTitle("Text next to a picture", "Tidewater Clay", page, { id: "split", section: "split" }, "a text next to a picture"), (e: unknown) => (e as { problem?: { code: string } }).problem?.code === "title.mechanical");
  assert.doesNotThrow(() => checkTitle("Three ways to get your hands in clay", "Tidewater Clay", page, { id: "hero", section: "hero" }));
  assert.doesNotThrow(() => checkTitle("Contact", "Tidewater Clay", page, { id: "contact", section: "contact" }));

  const contact = checkShape({ title: "Contact", address: "address to follow" }, { title: { type: "text", max: 80 }, address: { type: "text", max: 160, optional: true } }, "contact", { images: [], tables: {}, paths: [] });
  assert.equal(contact["address"], undefined, "optional 'address to follow' is stripped");

  const shape = { text: { type: "text" as const, max: 120 } };
  const known = { images: [], tables: {}, paths: [], said: "Tidewater Clay teaches pottery in Norfolk." };
  for (const filler of ["New: classes are now running. News and updates will appear here.", "New classes — check back for updates.", "More details coming soon."]) {
    assert.throws(() => checkShape({ text: filler }, shape, "banner", known), (e: unknown) => (e as { problem?: { code: string } }).problem?.code === "content.fake", filler);
  }

  // Guide header choices omit "simple" unless the user asks for a menu button only
  const g = new Guide(newProject(place(t), "static", false));
  must(g, "Tidewater Clay makes mugs in Norfolk. Email hello@tidewaterclay.example.");
  const headerStep = g.steps.find((s) => s.id === "header")!;
  assert.ok(!/\bsimple\b/i.test(headerStep.ask()), "default header choices do not offer menu-only simple header");
});

test("number words like three and six count as the same fact as digits 3 and 6", () => {
  const notes = "Tidewater Clay offers our three classes, including a six-week wheel course and twenty-four kiln shelves.";
  assert.doesNotThrow(() => checkFacts(notes, "features", { title: "3 classes", text: "Try our 6-week wheel course with 24 shelves." }, "features"));
  assert.throws(() => checkFacts(notes, "features", { title: "5 classes", text: "Join 50 students." }, "features"), (e: unknown) => (e as { problem?: { code: string } }).problem?.code === "fact.unknown");
});

test("PR 1 P0 fixes: invalid dates return 400, dates are not saved as phone numbers, docs keep hero/contact topics, hero recovery command is right, and wipe/tabs CSS is not duplicated", (t) => {
  // Invalid calendar date throws Refused(400), not RangeError(500)
  const spec = { name: "events", says: "Events", fields: [{ name: "on", type: "date" as const, required: true }], belongsTo: [], public: "nothing" as const, employees: "edit" as const };
  assert.throws(() => checkRecord(spec, { on: "2026-99-99" }), (e: unknown) => e instanceof Refused && e.status === 400);
  assert.equal(checkRecord(spec, { on: "2026-12-31" })["on"], "2026-12-31");

  // Dates and year ranges in notes are never captured as brand.phone
  const g = new Guide(newProject(place(t), "static", false));
  must(g, "Tidewater Clay is a small pottery studio in Cornwall open from 2024-2026, next kiln opening on 2026-12-27.");
  must(g, { name: "Tidewater Clay", tagline: "Pottery by hand", description: "A small pottery studio in Cornwall making stoneware in small batches." });
  assert.equal(g.p.brand.phone, null, "date in notes must not become brand.phone");
  assert.ok(g.steps.some((s) => s.id === "contact"), "contact step is still asked when only dates appeared");
  assert.throws(() => must(g, "We open on 2026-12-27"), /no phone number and no email/i);

  // vbs docs hero and vbs docs contact keep both guide topic text and section shape
  const heroDoc = help("hero");
  assert.ok(heroDoc.includes("vbs set hero:home cinema"), "hero doc keeps guide topic");
  assert.ok(heroDoc.includes('Section "hero"'), "hero doc keeps section shape");
  const contactDoc = help("contact");
  assert.ok(contactDoc.includes("vbs go contact"), "contact doc keeps guide topic");
  assert.ok(contactDoc.includes('Section "contact"'), "contact doc keeps section shape");

  // vbs set hero <page> <design> suggests hero:<page> <design>
  const p = newProject(place(t), "static", false);
  p.savePage({ name: "home", path: "/", title: "Home", description: "A small pottery studio in Cornwall where visitors can take classes.", access: "guest", menu: "Home", brandOnly: false, sections: [{ id: "hero", section: "hero" }] });
  p.save("src/data/home/hero.json", { title: "Tidewater Clay", text: "A small pottery studio in Cornwall.", action: { label: "Ask us", to: "/#hero" } });
  assert.throws(() => setting(p, "hero", "home cinema"), (e: unknown) => (e as { problem?: { run?: string } }).problem?.run === "vbs set hero:home cinema");

  // parts.css no longer duplicates wipe/tabs selectors owned by more.css
  const partsCss = readFileSync(joinPath(HOME, "template/effects/parts.css"), "utf8");
  assert.ok(!partsCss.includes('[data-move="wipe"]'), "parts.css must not duplicate wipe slider handle CSS");
  assert.ok(!partsCss.includes('[data-move="tabs"]'), "parts.css must not duplicate tabs CSS");
});
