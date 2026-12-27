// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { checkRecord, fromVisitor } from "../runtime/data.ts";
import { wholeTexts } from "../src/schema.ts";
import { doctor } from "../src/doctor.ts";
import { Guide } from "../src/guide.ts";
import { checkFacts, together } from "../src/guide/facts.ts";
import { placeRows, readRows, rowsOf } from "../src/guide/rows.ts";
import { migrate } from "../src/tables.ts";
import { DatabaseSync } from "node:sqlite";
import { missingOn } from "../src/guide/missing.ts";
import { opens } from "../src/guide/content.ts";
import type { Json } from "../src/schema.ts";
import { offered, takenOn, takes, titleOf } from "../src/guide/tables.ts";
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
  must(g, { fields: [{ name: "name", type: "string", required: true }, { name: "email", type: "email", required: true }, { name: "state", type: "choice", values: ["new", "fixed"], required: true }, { name: "price", type: "decimal", required: true }, { name: "ready_by", type: "date", required: true }] });
  for (const name of ["state", "price", "ready_by"]) assert.equal(g.p.table("repairs")!.fields.find((f) => f.name === name)!.required, false, name);
  g.go("page:machines"); must(g, "hero, form, steps"); g.go("section:machines/form"); must(g, { title: "What is broken?", table: "repairs", columns: ["name", "email", "price", "ready_by"], button: "Send", thanks: "Thank you." });
  assert.deepEqual((g.p.content("machines", "form")!["columns"] as string[]).filter((x) => /state|price|ready/.test(x)), [], "a visitor does not know the price");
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
  g.go("page:book"); must(g, "short hero, form"); g.go("section:book/form");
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
  assert.deepEqual(wholeTexts(shape, { text: "Welcome at 17:00, building in small groups at 17:30, dinner at the long bench at 19:00, the last screw is in at 19:45".slice(0, 100) }, "x"), { text: "Welcome at 17:00, building in small groups at 17:30, dinner at the long bench at 19:00." });
  assert.equal(code(() => wholeTexts(shape, { text: "a ".repeat(60).slice(0, 100) }, "x")), "content.cut");
});

const TIMES = "Oak Yard is a shared workshop in Ajman. Guests can send a class signup.\n\nClasses: First Stool is on Saturday at 10:00, AED 220, with Huda. Box Making is on Thursday at 18:00, AED 150, with Omar. Turn a Bowl is on Sunday at 11:00, AED 280, with Huda.\n\nCompanies can rent the yard. It takes 3 hours and costs AED 4500 with dinner.\n\nA page with news. On 10 April 2027 there is a flea market for tools.";
function pages(t: TestContext): Guide {
  const g = new Guide(newProject(place(t), "web", false));
  must(g, TIMES);
  for (const [name, description] of [["home", "A shared workshop in Ajman for people who like to build."], ["classes", "Learn to build with our teachers."], ["companies", "An evening for a whole team."], ["news", "What happens at the yard."]] as const) g.p.savePage({ name, path: name === "home" ? "/" : `/${name}`, title: name, description, access: "guest", menu: name, sections: [] } as unknown as Parameters<typeof g.p.savePage>[0]);
  return g;
}

test("prices, dates and class times get to the page they belong to", (t) => {
  const g = pages(t), of = (name: string): string[] => missingOn(g.p, g.p.page(name)!);
  assert.equal(of("classes").length, 3); assert.match(of("companies")[0]!, /AED 4500/); assert.match(of("news")[0]!, /10 April 2027/); assert.equal(of("home").length, 0);
  g.go("page:classes"); must(g, "hero, steps");
  assert.match(g.go("section:classes/steps"), /does not say these yet[\s\S]*Box Making is on Thursday/);
  const text = must(g, { title: "How a class goes", items: [{ title: "Pick a class", text: "Every class has one teacher." }, { title: "Build it", text: "You take home what you made." }] });
  assert.match(text, /The section "classes" was added/);
  const row = (title: string, day: string, time: string, who: string, place: string): object => ({ title, day, time, who, place });
  g.go("section:classes/classes");
  must(g, { title: "Every week in the yard", items: [row("First Stool", "Saturday", "10:00", "Huda", "AED 220"), row("First Stool", "Saturday", "10:00", "Huda", "AED 220"), row("Box Making", "Thursday", "18:00", "Omar", "AED 150"), row("Turn a Bowl", "Sunday", "11:00", "Huda", "AED 280")] });
  assert.equal((g.p.content("classes", "classes")!["items"] as object[]).length, 3, "the same class twice is one too many");
  assert.deepEqual(of("classes"), []);
  assert.match(g.go("section:classes/classes"), /All of these belong into this list[\s\S]*First Stool[\s\S]*Box Making[\s\S]*Turn a Bowl/);
  // A price that stands elsewhere on the page does not make up for a class that is gone.
  must(g, { title: "Every week in the yard", items: [row("First Stool", "Saturday", "10:00", "Huda", "AED 220"), row("Box Making", "Thursday", "18:00", "Omar", "AED 150 to AED 280")] });
  assert.deepEqual(of("classes").map((x) => x.slice(0, 11)), ["Turn a Bowl"]);
  // A section that is left out hands its facts to another one, and each is added once.
  g.go("page:companies"); must(g, "hero, steps");
  g.go("section:companies/steps"); assert.match(must(g, "drop"), /The section "text" was added[\s\S]*AED 4500/);
  g.go("section:companies/text"); assert.match(must(g, "drop"), /The section "features" was added/);
  g.go("section:companies/features"); assert.doesNotMatch(must(g, "drop"), /was added/);
});

test("a section that brings a missing price is not refused as a repeat", (t) => {
  const g = pages(t), items = [{ title: "Welcome", text: "Everyone arrives, washes hands and chooses wooden boards together." }, { title: "Building", text: "Everybody builds benches while teachers explain hammers and chisels." }];
  g.go("page:companies"); must(g, "hero, steps, faq");
  g.go("section:companies/steps"); must(g, { title: "How an evening goes", items });
  const faq = (more: string) => ({ title: "Good to know", items: [{ question: "What happens first?", answer: items[0]!.text }, { question: "And after that?", answer: `${items[1]!.text}${more}` }] });
  g.go("section:companies/faq"); assert.match(g.answer(JSON.stringify(faq(""))).text, /section\.repeat/);
  must(g, faq(" It takes 3 hours and costs AED 4500 with dinner."));
  assert.deepEqual(missingOn(g.p, g.p.page("companies")!), []);
});

test("an event is on a date the user gave", () => {
  const say = (when: string) => code(() => checkFacts("The camp runs from 6 July 2027 to 17 July 2027.", "events", { title: "The camp", items: [{ when, title: "The camp starts" }] }, "events"));
  assert.equal(say("7 July 2027"), "fact.unknown"); assert.equal(say("6 July 2027"), undefined); assert.equal(say("17 July 2027"), undefined);
});

test("two offers do not add up unless the user said so", () => {
  const say = (notes: string) => code(() => checkFacts(notes, "text", { title: "Plans", body: "The plan is AED 180 a month, plus the AED 60 day pass." }, "text"));
  assert.equal(say("The plan is AED 180 a month. A day pass is AED 60."), "price.plus");
  assert.equal(say("The plan is AED 180 a month. You pay AED 60 on top for a day pass."), undefined);
});

test("people choose the class they sign up for, and only that", (t) => {
  const g = yard(t), save = (name: string, says: string, belongsTo: string[]): TableSpec => { const spec = { name, says, fields: [{ name: "title", type: "string", required: true }, ...(belongsTo.length > 0 ? [{ name: "email", type: "email", required: true }] : [])], belongsTo: belongsTo.map((table) => ({ table, field: `${table.replace(/e?s$/, "")}_id` })), public: "nothing", employees: "edit" } as TableSpec; g.p.save(`context/db/${name}.json`, spec); return spec; };
  const classes = save("classes", "A class with a teacher.", []), camps = save("camp_signups", "A child who comes to the camp.", ["classes"]), signups = save("class_signups", "A class signup with the name, email and which class.", ["classes"]);
  assert.equal(offered(signups, classes), true); assert.equal(offered(camps, classes), false);
  assert.equal(offered({ ...camps, says: "A signup of which member." }, { ...classes, name: "members" }), false, "never names of people");
  g.go("page:classes"); must(g, "hero, form, steps"); g.go("section:classes/form");
  assert.match(must(g, { title: "Come and build", table: "class_signups", columns: ["title", "email"], button: "Sign up", thanks: "Thank you. We write back soon." }), /People choose the class by name/);
  assert.deepEqual(g.p.content("classes", "form")!["columns"], ["title", "email", "class_id"]);
  assert.equal(g.p.table("classes")!.public, "nothing", "the list itself stays closed");
});

const LISTS = "Oak Yard is a shared workshop in Ajman. Guests can send a class signup.\n\nClasses: First Stool is a class for beginners on Saturday at 10:00, 4 hours, 8 places, AED 220, with Huda. Box Making is on Thursday at 18:00, 2 hours, 6 places, AED 150, with Omar.\n\nMachines: The table saw is AED 40 an hour, the lathe AED 35 an hour. The kiln is AED 90 an hour and needs a safety class.";
test("a list starts with what the user named, and nothing is made up", (t) => {
  const g = new Guide(newProject(place(t), "web", false));
  must(g, LISTS);
  const table = (name: string, says: string): void => g.p.save(`context/db/${name}.json`, { name, says, fields: [], belongsTo: [], public: "nothing", employees: "edit" });
  table("classes", "A class with a teacher."); table("machines", "A machine people can use."); table("class_signups", "Which class somebody wants."); table("members", "A person who comes often.");
  g.go("table:classes");
  assert.match(must(g, { fields: [{ name: "title", type: "string", required: true }, { name: "teacher", type: "string", required: true }, { name: "day", type: "date", required: true }, { name: "start_time", type: "string", required: true }, { name: "duration", type: "integer", required: true }, { name: "number_of_places", type: "integer", required: true }, { name: "price", type: "decimal", required: true }, { name: "level", type: "string", required: true }] }), /"day" is a day of the week/);
  assert.equal(g.p.table("classes")!.fields.find((f) => f.name === "day")!.type, "choice");
  g.go("table:machines"); must(g, { fields: [{ name: "name", type: "string", required: true }, { name: "hourly_price", type: "decimal", required: true }, { name: "safety_class", type: "boolean", required: true }] });
  const ids = g.steps.map((s) => s.id);
  assert.ok(ids.includes("rows:classes") && ids.includes("rows:machines")); assert.ok(!ids.includes("rows:class_signups") && !ids.includes("rows:members"), "never what visitors send, never people");
  // The model mixes up two teachers, two prices and two numbers, and invents a class.
  const text = (g.go("rows:classes"), must(g, { rows: [
    { title: "First Stool", teacher: "Omar", day: "Saturday", start_time: "10:00", duration: 8, number_of_places: 4, price: 150, level: "beginners" },
    { title: "Box Making", teacher: "Omar", day: "Monday", start_time: "18:00", duration: 2, number_of_places: 6, price: 150, level: "beginners" },
    { title: "Glass Blowing", teacher: "Huda", day: "Friday", price: 90 }, { title: "box making", teacher: "Omar" }] }));
  assert.match(text, /did not name it: Glass Blowing/);
  assert.deepEqual(rowsOf(g.p, "classes"), [
    { title: "First Stool", teacher: null, day: "Saturday", start_time: "10:00", duration: 4, number_of_places: 8, price: 220, level: "beginners" },
    { title: "Box Making", teacher: "Omar", day: null, start_time: "18:00", duration: 2, number_of_places: 6, price: 150, level: null }]);
  g.go("rows:machines"); must(g, { rows: [{ name: "Table saw", hourly_price: 35, safety_class: true }, { name: "Lathe", hourly_price: 40 }, { name: "Kiln", hourly_price: 90, safety_class: true }] });
  assert.deepEqual(rowsOf(g.p, "machines").map((r) => [r["name"], r["hourly_price"], r["safety_class"]]), [["Table saw", 40, null], ["Lathe", 35, null], ["Kiln", 90, true]]);
  assert.match((g.go("rows:machines"), must(g, "none")), /in the database already/); assert.equal(rowsOf(g.p, "machines").length, 3, "a second answer does not lose them");
});

test("the first rows go into the database once, and only into an empty list", (t) => {
  const p = newProject(place(t), "web", false), spec: TableSpec = { name: "classes", says: "A class.", fields: [{ name: "title", type: "string", required: true }, { name: "price", type: "decimal", required: false }], belongsTo: [], public: "nothing", employees: "edit" };
  p.save("context/db/classes.json", spec); p.save("context/rows/classes.json", [{ title: "Sam's \"first\"; stool", price: 220 }, { title: "Box Making", price: null }]);
  const sql = p.text(migrate(p, "-- core")!), titles = (db: DatabaseSync): unknown[] => db.prepare("SELECT title, price FROM classes ORDER BY id").all().map((r) => [r["title"], r["price"]]);
  const db = new DatabaseSync(":memory:"); db.exec(sql);
  assert.deepEqual(titles(db), [["Sam's \"first\"; stool", 220], ["Box Making", null]]);
  assert.equal(migrate(p, "-- core"), null, "once");
  assert.deepEqual(placeRows(p, [spec]), []);
  const own = new DatabaseSync(":memory:"); own.exec(sql.slice(0, sql.indexOf("INSERT INTO"))); own.exec("INSERT INTO classes (title) VALUES ('My own')"); own.exec(sql.slice(sql.indexOf("INSERT INTO")));
  assert.deepEqual(titles(own), [["My own", null]], "what the team wrote stays as it is");
  assert.deepEqual(readRows(p, spec, [{ title: "Unknown" }]).rows, []);
});

test("the notes of a customer stay, also when there is a list of notes", (t) => {
  const g = new Guide(newProject(place(t), "web", false));
  must(g, "Oak Yard repairs bikes in Ajman. We keep customers with a name and notes, and repair notes.");
  for (const name of ["customers", "notes"]) g.p.save(`context/db/${name}.json`, { name, says: "A row.", fields: [], belongsTo: [], public: "nothing", employees: "edit" });
  g.go("table:customers"); must(g, { fields: [{ name: "name", type: "string", required: true }, { name: "notes", type: "text" }] });
  assert.deepEqual(g.p.table("customers")!.fields.map((f) => f.name), ["name", "notes"]);
});

const SHOP = "Oak Yard repairs bikes in Ajman. It is an app for the team.\n\nCustomers: name, phone, email and notes. Repairs: which customer, the kind of bike, what is wrong and the state. Parts: name and price.\n\nPages: repairs with a form for a repair request. A workshop page for the team with the open repairs and the parts.";
const shop = (t: TestContext): Guide => {
  const g = new Guide(newProject(place(t), "web", false)); must(g, SHOP);
  const table = (name: string, says: string, fields: TableSpec["fields"], parent?: string): void => g.p.save(`context/db/${name}.json`, { name, says, fields, belongsTo: parent === undefined ? [] : [{ table: parent, field: `${parent.slice(0, -1)}_id` }], public: "nothing", employees: "edit" });
  table("customers", "A customer.", [{ name: "name", type: "string", required: true }, { name: "phone", type: "phone", required: true }]); table("repairs", "A repair of a customer's bike.", [], "customers"); table("parts", "A part we have.", [{ name: "name", type: "string", required: true }]);
  return g;
};
test("a request of a visitor says who is asking, and the team need not type it", (t) => {
  const g = shop(t); g.go("table:repairs");
  assert.match(must(g, { fields: [{ name: "bike_kind", type: "string", required: true }, { name: "problem", type: "text", required: true }] }), /so your team knows who is asking/);
  const repairs = g.p.table("repairs")!;
  assert.deepEqual(repairs.fields.map((f) => [f.name, f.required]), [["name", false], ["email", false], ["phone", false], ["bike_kind", true], ["problem", true]]);
  const own = { bike_kind: "city", problem: "flat tyre" };
  assert.throws(() => checkRecord(repairs, own, false, true), /Name is needed/, "a visitor says who they are");
  assert.equal(checkRecord(repairs, { ...own, name: "Lina", email: "lina@mail.example" }, false, true)["customer_id"], null);
  assert.equal(checkRecord(repairs, { ...own, customer_id: 3 })["name"], null, "the team only links the customer");
  assert.throws(() => checkRecord(repairs, own), /Customer is needed/);
  assert.equal(checkRecord(repairs, { ...own, name: "Lina", email: "lina@mail.example", customer_id: null })["customer_id"], null, "the request of a visitor can be changed before the customer is linked");
  g.p.savePage({ name: "repairs", path: "/repairs", title: "Repairs", description: "Ask for a repair.", menu: "Repairs", access: "guest", brandOnly: false, sections: [{ id: "form", section: "form" }] });
  const content: Json = { table: "repairs", columns: ["bike_kind", "problem"] }; opens(g.p, g.p.page("repairs")!, "form", content);
  assert.deepEqual([...(content["columns"] as string[])].sort(), ["bike_kind", "email", "name", "phone", "problem"]);
});

test("a page for the team shows two lists when it speaks of two", (t) => {
  const g = shop(t);
  g.p.savePage({ name: "workshop", path: "/workshop", title: "Workshop", description: "The open repairs and the parts for the team.", menu: "Workshop", access: "employee", brandOnly: false, sections: [] });
  g.go("page:workshop"); assert.match(must(g, "records"), /2 lists: repairs, parts/);
  const ids = (): string[] => g.p.page("workshop")!.sections.map((s) => s.id);
  assert.deepEqual(ids(), ["records", "records-2"]);
  g.go("section:workshop/records"); must(g, { title: "Bikes to fix", table: "repairs", columns: ["customer_id"], empty: "All done." });
  g.go("section:workshop/records-2"); assert.match(g.next(), /Tables: parts \(/, "the next list is another one");
  assert.match(g.answer(JSON.stringify({ title: "More bikes", table: "repairs", columns: ["customer_id"], empty: "All done." })).text, /shows "repairs" already/);
  must(g, { title: "On the shelf", table: "parts", columns: ["name"], empty: "No parts." });
  g.go("page:workshop"); must(g, "records"); assert.deepEqual(ids(), ["records"], "a list that was taken off stays off");
});

test("a linked row is called by its person", () => {
  const spec = (name: string, fields: TableSpec["fields"], parent?: string): TableSpec => ({ name, says: "", fields, belongsTo: parent === undefined ? [] : [{ table: parent, field: `${parent.slice(0, -1)}_id` }], public: "nothing", employees: "edit" });
  const line = (name: string, type: TableSpec["fields"][number]["type"] = "string"): TableSpec["fields"][number] => ({ name, type, required: false });
  const repairs = spec("repairs", [line("name"), line("email", "email"), line("bike_kind")], "customers"), names = { customer_id: { 4: "Omar" } };
  assert.equal(titleOf(repairs, { id: 1, name: null, bike_kind: "city", customer_id: 4 }, names), "Omar, city");
  assert.equal(titleOf(repairs, { id: 1, name: "Lina", bike_kind: "city", customer_id: null }, names), "Lina, city");
  assert.equal(titleOf(repairs, { id: 7, name: null, bike_kind: null, customer_id: null }), "Repair 7");
  assert.equal(titleOf(spec("repairs", [line("bike_kind")], "customers"), { id: 1, bike_kind: "city", customer_id: 4 }, names), "Omar, city");
  assert.equal(titleOf(spec("pets", [line("name")], "customers"), { id: 1, name: "Rex", customer_id: 4 }, names), "Rex");
  assert.equal(titleOf(spec("bikes", [line("name")]), { id: 1, name: "Pine" }), "Pine");
});

test("a fresh site has no wrong spaces", (t) => {
  assert.deepEqual(doctor(newProject(place(t), "web", false)).filter((x) => x.code === "space.step").map((x) => x.where), []);
});
