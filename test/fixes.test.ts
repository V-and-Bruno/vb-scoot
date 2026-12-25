// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test } from "node:test";
import { anchorsOf, sendingOf } from "../catalog/index.ts";
import { doctor } from "../src/doctor.ts";
import { digest, join, replaceFact } from "../src/facts.ts";
import { checkFacts, Guide } from "../src/guide.ts";
import { newProject } from "../src/new.ts";
import { checkShape } from "../src/schema.ts";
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
  must(g, "hero, features, contact");
  g.go("section:home/features");
  const words = { title: "What we make", items: [{ icon: "star", title: "Mugs", text: "Simple everyday mugs." }, { icon: "heart", title: "Bowls", text: "Warm serving bowls." }, { icon: "sun", title: "Plates", text: "Flat dinner plates." }] };
  must(g, words);
  g.go("page:home");
  const removed = must(g, "hero, contact");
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
