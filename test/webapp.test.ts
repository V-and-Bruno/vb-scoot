// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { checkRecord, fromVisitor } from "../runtime/data.ts";
import { wholeTexts } from "../src/schema.ts";
import { doctor } from "../src/doctor.ts";
import { Guide } from "../src/guide.ts";
import { together } from "../src/guide/facts.ts";
import { takenOn, takes } from "../src/guide/tables.ts";
import { newProject } from "../src/new.ts";
import type { TableSpec } from "../src/spec.ts";
import { must, place } from "./help.ts";

// What a long ride through a large web app got wrong.
const SAID = "Oak Yard is a shared workshop in Ajman. Guests can send a booking, a class signup and a repair request. Box Making is on Thursday at 18:00, with Omar. First Stool is on Saturday at 10:00, with Huda. The saw is loud, so everyone wears ear protection near it. A repair costs nothing, you only pay for the parts we order.";
function yard(t: TestContext): Guide {
  const g = new Guide(newProject(place(t), "web", false));
  must(g, SAID);
  for (const name of ["bookings", "class_signups", "repairs", "machines"]) g.p.save(`context/db/${name}.json`, { name, says: `One of the ${name}.`, fields: [{ name: "name", type: "string", required: true }, ...(name === "machines" ? [] : [{ name: "email", type: "email", required: true }])], belongsTo: [], public: "nothing", employees: "edit" });
  for (const name of ["home", "book", "classes", "machines"]) g.p.savePage({ name, path: name === "home" ? "/" : `/${name}`, title: name, description: "A page of the workshop for people who like to build things.", access: "guest", menu: name, brandOnly: false, sections: [] });
  return g;
}
const code = (f: () => unknown): string | undefined => { try { f(); return undefined; } catch (e) { return (e as { problem?: { code: string } }).problem?.code; } };

test("a page where people come to send something gets the form for it, each page its own", (t) => {
  const g = yard(t);
  assert.deepEqual(takes(g.p).map((x) => x.name).sort(), ["bookings", "class_signups", "repairs"]);
  assert.equal(takenOn(g.p, "machines"), undefined);
  for (const [page, table] of [["book", "bookings"], ["classes", "class_signups"]] as const) {
    assert.equal(takenOn(g.p, page)?.name, table);
    g.go(`page:${page}`);
    assert.match(must(g, "hero, text"), /A form was added/);
    assert.deepEqual(g.p.page(page)!.sections.map((s) => s.section), ["hero", "form", "text"]);
    assert.match(g.go(`section:${page}/form`), new RegExp(`This form is for: ${table}`));
    must(g, { title: "Come and build with us", table, columns: ["name", "email"], button: "Send it", thanks: "Thank you. We write back soon." });
  }
});

test("a visitor is never asked for the state of their own request, and machines have names", (t) => {
  const g = yard(t);
  g.go("table:repairs");
  must(g, { fields: [{ name: "name", type: "string", required: true }, { name: "email", type: "email", required: true }, { name: "state", type: "choice", values: ["new", "fixed"], required: true }] });
  assert.equal(g.p.table("repairs")!.fields.find((f) => f.name === "state")!.required, false);
  g.go("table:machines");
  must(g, { fields: [{ name: "area", type: "string", required: true }] });
  assert.deepEqual(g.p.table("machines")!.fields.map((f) => f.name), ["name", "area"]);
});

test("a class keeps its own day, time and teacher", () => {
  const at = (x: object): string | undefined => code(() => together(SAID, { items: [x] }, "classes"));
  assert.equal(at({ title: "Box Making", day: "Thursday", time: "18:00", who: "Omar" }), undefined);
  assert.equal(at({ title: "Box Making", day: "Saturday", time: "18:00" }), "fact.mixed");
  assert.equal(at({ title: "Box Making", day: "Thursday", time: "10:00" }), "fact.mixed");
  assert.equal(at({ title: "Box Making", day: "Thursday", time: "18:00", who: "Huda" }), "fact.mixed");
  assert.equal(at({ title: "Open evening", day: "Saturday" }), undefined);
});

test("a section that says the same again is not taken, and another alphabet neither", (t) => {
  const g = yard(t);
  g.p.savePage({ ...g.p.page("home")!, sections: [{ id: "features", section: "features" }, { id: "steps", section: "steps" }] });
  const items = [["Box Making", "Thursday evenings with Omar."], ["First Stool", "Saturday mornings with Huda."], ["Shared workshop", "Everyone builds together in Ajman."]].map(([title, text]) => ({ title, text }));
  g.go("section:home/features"); must(g, { title: "Build with other people", items: items.map((x) => ({ icon: "tool", ...x })) });
  g.go("section:home/steps");
  const twice = g.answer(JSON.stringify({ title: "People build together", items }));
  assert.ok(!twice.ok); assert.match(twice.text, /section\.repeat[\s\S]*ear protection/);
  const mixed = g.answer(JSON.stringify({ title: "Wear ear protection 状态", items }));
  assert.ok(!mixed.ok); assert.match(mixed.text, /text\.alphabet/);
  g.go("tables"); must(g, { tables: [{ name: "tools", says: "A tool and its 状态." }] });
  assert.equal(g.p.table("tools")!.says, "A tool and its.");
});

test("what the user says later is asked for alone, and what is there stays", (t) => {
  const g = yard(t);
  g.say("Add a page for the summer camp with a camp registration for parents. Children build a boat.");
  assert.match(g.go("pages"), /said last:[\s\S]*summer camp[\s\S]*stay as they are: home, book/);
  const page = (name: string): object => ({ name, title: `The ${name} of Oak Yard`, description: "A page of the workshop for people who like to build things.", access: "admin" });
  const old = g.answer(JSON.stringify({ pages: [page("home"), page("book")] }));
  assert.ok(!old.ok); assert.match(old.text, /pages\.there[\s\S]*summer camp/);
  must(g, { pages: [page("home"), page("camp")] });
  assert.equal(g.p.page("home")!.access, "guest"); assert.ok(g.p.page("camp"));
  g.go("tables"); must(g, { tables: [] });
  g.go("tables"); must(g, { tables: [{ name: "camp_registrations", says: "One child for the camp." }, { name: "opening_hours", says: "When we are open." }] });
  assert.ok(g.p.table("camp_registrations")); assert.equal(g.p.table("opening_hours"), undefined);
});

test("a form fills the list its page is about, and steps are numbered once", (t) => {
  const g = yard(t);
  g.go("page:machines"); must(g, "hero, form, steps");
  g.go("section:machines/form");
  const form = (table: string): object => ({ title: "Something is broken", table, columns: ["name"], button: "Tell us", thanks: "Thank you for telling us." });
  const wrong = g.answer(JSON.stringify(form("machines")));
  assert.ok(!wrong.ok); assert.match(wrong.text, /form\.table[\s\S]*"repairs"/);
  g.go("page:book"); must(g, "hero, form"); g.go("section:book/form");
  assert.ok(!g.answer(JSON.stringify(form("repairs"))).ok); must(g, form("bookings"));
  g.go("section:machines/steps"); must(g, { title: "How a visit goes", items: [{ title: "1. Send a booking", text: "Tell us the day." }, { title: "Step 2: Build with Omar", text: "Bring your idea." }] });
  assert.deepEqual((g.p.content("machines", "steps")!["items"] as { title: string }[]).map((x) => x.title), ["Send a booking", "Build with Omar"]);
});

test("a list that comes after its page still gets a form, with a way to answer", (t) => {
  const g = yard(t);
  g.go("page:machines"); must(g, "hero, text");
  g.p.savePage({ ...g.p.page("machines")!, name: "lending", path: "/lending" });
  g.p.save("context/db/lending_requests.json", { name: "lending_requests", says: "A tool that goes out for a weekend.", fields: [{ name: "tool", type: "string", required: true }], belongsTo: [], public: "nothing", employees: "edit" });
  g.go("table:lending_requests");
  const text = must(g, { fields: [{ name: "tool", type: "string", required: true }, { name: "state", type: "choice", required: true, values: ["out", "back", "late"] }], belongsTo: [] });
  assert.match(text, /A form was added to "lending"/);
  assert.deepEqual(g.p.table("lending_requests")!.fields.map((f) => [f.name, f.required]), [["name", true], ["email", true], ["tool", true], ["state", false]]);
  assert.deepEqual(g.p.page("lending")!.sections.map((s) => s.section), ["hero", "text", "form"]);
  // A page that promises a form gets one, also when its name says nothing about the list.
  assert.equal(takenOn(g.p, "families", "How it works, the price and a booking form.")?.name, "bookings");
  assert.equal(takenOn(g.p, "home", "How it works, the price and a booking form."), undefined);
});

test("a visitor cannot confirm or pay their own booking", () => {
  const spec: TableSpec = { name: "bookings", says: "A booking.", belongsTo: [], public: "add", employees: "edit", fields: [{ name: "name", type: "string", required: true }, { name: "state", type: "choice", required: false, values: ["asked", "confirmed"] }, { name: "paid", type: "boolean", required: false }, { name: "notes", type: "text", required: false }] };
  const sent = { name: "Sam", state: "confirmed", paid: true, notes: "Two people" };
  assert.deepEqual(checkRecord(spec, fromVisitor(spec, sent), false, true), { name: "Sam", state: null, paid: false, notes: "Two people" });
  assert.deepEqual(checkRecord(spec, sent), sent, "the team can");
});

test("a text that was stopped at its limit ends with a whole sentence", () => {
  const shape = { text: { type: "text", max: 100 }, items: { type: "list", min: 1, max: 3, of: { text: { type: "text", max: 100 } } } } as const;
  const cut = "Visit us at Harbour Lane 12 in Ajman, near the harbour. We are open on Saturday and Sunday from 9:00 to 20:00".slice(0, 100);
  const short = "Open every day from 9:00 to 20:00";
  assert.deepEqual(wholeTexts(shape, { text: short, items: [{ text: cut }] }, "x"), { text: short, items: [{ text: "Visit us at Harbour Lane 12 in Ajman, near the harbour." }] });
  assert.equal(code(() => wholeTexts(shape, { text: "a, ".repeat(40).slice(0, 100) }, "x")), "content.cut");
});

test("a fresh site has no wrong spaces", (t) => {
  assert.deepEqual(doctor(newProject(place(t), "web", false)).filter((x) => x.code === "space.step").map((x) => x.where), []);
});
