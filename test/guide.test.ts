// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { accentFor, contrast, isNeon, readable, textOn } from "../src/color.ts";
import { checkFacts, counts, Guide, ownPrices } from "../src/guide.ts";
import { chunks, ITEMS, manual, tokens, wholeManual } from "../src/manual.ts";
import { newProject } from "../src/new.ts";
import { readAnswer } from "../src/schema.ts";
import { compileScoot } from "../src/scoot-file.ts";
import { SECTIONS } from "../catalog/index.ts";
import { library, make, must, NOTES, place } from "./help.ts";

test("answers are read the way small models write them", () => {
  for (const text of ['{"a":1}', '```json\n{"a":1}\n```', 'Here you go:\n{"a":1,}\nHope it helps!']) assert.deepEqual(readAnswer(text), { a: 1 });
  assert.throws(() => readAnswer("no json here"), /not valid JSON/);
});

test("a choice can be a number, a name or a sentence", (t) => {
  for (const [answer, look] of [["2", "warm"], ["2. warm", "warm"], ["I choose bold", "bold"], ['{"choice": 4}', "tech"], ["Elegant", "elegant"]] as const) {
    const g = new Guide(newProject(place(t), "static", false));
    must(g, NOTES); must(g, { name: "Blue Shelf", tagline: "Books", description: "A library in Ajman." }); must(g, "warm"); must(g, "1"); must(g, answer);
    assert.equal(g.p.config.look, look);
  }
});

test("a whole app is made by answering, and nothing is left open", (t) => {
  const { p, g } = library(place(t));
  assert.equal(g.current, null);
  assert.deepEqual(p.tables.map((x) => x.name), ["books", "loans", "questions"]);
  assert.deepEqual(p.table("loans")!.belongsTo, [{ table: "books", field: "book_id" }], "the word book did not become a second copy of the relation");
  assert.equal(p.table("questions")!.public, "add", "the form opened its table for adding, not for reading");
  const sql = p.files("src/db/migrations").map((f) => p.text(f)).join("\n");
  for (const name of ["user", "books", "loans", "questions"]) assert.equal(sql.split(`CREATE TABLE ${name} (`).length, 2, name);
  assert.deepEqual(p.content("home", "form")!["columns"], ["email", "question"], "the form asks what is needed and nothing a visitor cannot know");
  assert.match(p.text("src/routes.ts"), /router\.post\("\/api\/questions", \[QuestionsController, "store"\]\)\.as\("questions\.store"\)\.access\("guest"\)/);
  assert.match(p.text("src/routes.ts"), /router\.get\("\/api\/questions", .*\.access\("admin"\)/);
});

test("facts the user never gave are refused, and saying them opens the way", (t) => {
  const { g } = library(place(t));
  const hero = (text: string) => ({ title: "Borrow a book", text, action: { label: "Ask us", to: "/#form" } });
  for (const lie of ["Trusted by 500 readers.", "Rated 5 stars.", "Write to info@blueshelf.com.", "Save 20% now.", "Since 1998.", "Loved by thousands of readers.", "Call +971 50 123.", "Write to hello@blueshelf"]) {
    g.go("section:home/hero");
    const turn = g.answer(JSON.stringify(hero(lie)));
    assert.equal(turn.ok, false, lie);
    assert.match(turn.text, /fact\.unknown/);
  }
  assert.equal(g.answer(JSON.stringify(hero("Joining costs AED 90 a year. Call +971 50 123 4567."))).ok, true);
  g.say("We opened in 1998.");
  g.go("section:home/hero");
  assert.equal(g.answer(JSON.stringify(hero("Here since 1998."))).ok, true);
});

test("a wrong answer changes nothing", (t) => {
  const { p, g } = library(place(t));
  const before = p.files("src").concat(p.files("context")).map((f) => p.text(f)).join();
  for (const [step, answer] of [["section:home/hero", "{}"], ["section:home/hero", '{"title":"x","text":"y","action":{"label":"Go","to":"/nowhere"}}'], ["table:books", '{"fields":[{"name":"title","type":"rocket"}]}'], ["pages", '{"pages":[{"name":"admin","title":"Admin","description":"The admin."}]}'], ["tables", '{"tables":[{"name":"users"}]}'], ["page:home", "99"], ["section:home/form", '{"title":"Ask","table":"questions","columns":["phone"],"button":"Send","thanks":"Thanks"}']] as const) {
    g.go(step);
    const turn = g.answer(answer);
    assert.equal(turn.ok, false, `${step} ${answer}`);
    assert.match(turn.text, /^STOP /);
    assert.match(turn.text, /\nNext: {2}/);
    assert.match(turn.text, /\nRun: {3}/);
    g.finish(step);
  }
  assert.equal(p.files("src").concat(p.files("context")).map((f) => p.text(f)).join(), before);
});

test("back, forward and jumping", (t) => {
  const { g } = library(place(t));
  g.go("look");
  assert.match(g.go("back"), /The colours/);
  assert.match(g.go("forward"), /The look/);
  assert.match(g.go("7"), /STEP 7 of/);
  assert.throws(() => g.go("section:home/heroo"), /There is no step/);
});

test("every question fits a small memory", (t) => {
  const { g } = library(place(t));
  g.say("More to say. ".repeat(400));
  for (const step of g.steps) assert.ok(tokens(step.ask()) < 1600, `${step.id}: ${tokens(step.ask())}`);
});

test("the manual: single items are small, the whole one warns, parts lose nothing", () => {
  for (const [name, text] of Object.entries(ITEMS)) assert.ok(tokens(text) < 900, `${name}: ${tokens(text)}`);
  assert.match(wholeManual(false), /^CAREFUL: the whole manual is about \d+ tokens/);
  assert.equal(wholeManual(true), manual());
  const all = chunks().join("\n");
  for (const name of Object.keys(ITEMS)) assert.ok(all.includes(`## ${name}\n`));
  for (const name of Object.keys(SECTIONS)) assert.ok(name in ITEMS);
});

test("a column kind never changes, new columns are added, nothing is dropped", (t) => {
  const { p, g } = library(place(t));
  const old = p.files("src/db/migrations");
  g.go("table:books");
  assert.match(g.answer('{"fields":[{"name":"title","type":"integer","required":true}]}').text, /table\.type/);
  p.save("context/db/books.json", { ...p.table("books")!, fields: [{ name: "title", type: "string", required: true }] });
  g.go("table:books");
  must(g, { fields: [{ name: "title", type: "string", required: true }, { name: "author", type: "string", required: true }] });
  const change = p.files("src/db/migrations").filter((f) => !old.includes(f)).map((f) => p.text(f)).join("");
  assert.equal(change.trim(), "ALTER TABLE books ADD COLUMN author TEXT;");
});

test("colours: neon is calmed, text stays readable", () => {
  assert.ok(isNeon("#39ff14") && isNeon("#00ffff") && !isNeon("#1f5fd6") && !isNeon("#c2500f"));
  assert.notEqual(accentFor("#39ff14", "#ffffff").accent, "#39ff14");
  for (const c of ["#ffd400", "#1f5fd6", "#777777", "#c02626"]) { assert.ok(contrast(readable(c, "#ffffff"), "#ffffff") >= 4.5); assert.ok(contrast(textOn(c), c) >= 4.4, c); }
});

test(".scoot keeps its line numbers and refuses scripts", () => {
  const out = compileScoot('---\nimport A from "x";\nconst n = 1;\n---\n<p class="a">{n}</p>\n<!-- a note -->', "a.scoot").split("\n");
  assert.match(out[4]!, /<p class="a">/);
  assert.match(out[5]!, /\{\/\* a note \*\/\}/);
  assert.throws(() => compileScoot("<p>x</p>", "a.scoot"), /three dashes/);
  assert.throws(() => compileScoot("---\n---\n<script>alert(1)</script>", "a.scoot"), /script/);
});

test("relations point the right way, and details of people never open by an answer", (t) => {
  const { p, g } = library(place(t));
  assert.ok(!g.steps.some((s) => ["see:loans", "see:questions"].includes(s.id)), "not even asked");
  assert.ok(!g.steps.some((s) => s.id === "link:books"), "a parent cannot belong to its own children, so it is not asked");
  g.go("table:books");
  const sentence = g.answer('{"fields":[{"name":"title","type":"string","required":true},{"name":"shelf","type":"choice","values":["Members aged 20 to 45","B"],"required":true}]}');
  assert.match(sentence.text, /too long for a choice/);
  must(g, { fields: [{ name: "title", type: "string", required: true }, { name: "owner_phone", type: "phone", required: false }] });
  assert.equal(p.table("books")!.public, "nothing");
});

test("a number block counts things and a team has names", (t) => {
  const { p, g } = library(place(t));
  g.say("Our team: Noor Haddad leads the library. We have 4000 books and 320 readers.");
  g.go("page:home");
  assert.match(must(g, "hero, stats, team, records, form"), /"team" was left out: it has its place on \/team/);
  g.go("page:team"); must(g, "team, records");
  g.go("section:home/stats");
  assert.match(g.answer('{"items":[{"value":"4000","label":"Books"},{"value":"971501234567","label":"Phone"}]}').text, /not a quantity/);
  must(g, { items: [{ value: "4000", label: "Books" }, { value: "320", label: "Readers" }] });
  g.go("section:team/team");
  assert.match(g.answer('{"title":"Our team","items":[{"name":"Librarian","role":"Helper"}]}').text, /not something the user told us/);
  must(g, { title: "Our team", items: [{ name: "Noor Haddad", role: "Leads the library" }] });
  assert.ok(p.content("team", "team") !== null);
});

test("a page for sending something always gets a form", (t) => {
  const { p, g } = library(place(t));
  g.go("tables"); must(g, { tables: [{ name: "enquiries", says: "One question from someone new." }] });
  must(g, "1");
  must(g, { fields: [{ name: "payment_status", type: "choice", values: ["paid", "open"], required: true }, { name: "name", type: "string", required: true }, { name: "phone", type: "phone", required: true }], employees: "edit" });
  g.go("pages"); must(g, { pages: [{ name: "enquiry", title: "Send an enquiry", description: "Write to our small library in Ajman and we will gladly answer you.", access: "guest" }] });
  g.go("page:home"); must(g, "short: hero, records");
  g.go("page:enquiry");
  assert.match(must(g, "hero, steps"), /A form was added/);
  assert.deepEqual(p.pages.find((x) => x.name === "enquiry")!.sections.map((s) => s.id), ["hero", "form", "steps"]);
  g.go("section:enquiry/form");
  must(g, { title: "Ask us", table: "enquiries", columns: ["payment_status", "name"], button: "Send", thanks: "Thank you." });
  assert.deepEqual(p.content("enquiry", "form")!["columns"], ["name", "phone"], "nobody outside knows the payment status");
});

test("numbers to be proud of are asked for only when the user gave some", () => {
  assert.equal(counts("Members aged 20 to 45. Phone +971 50 123 4567, a month costs AED 250, a visit 40 AED. Open 6 am to 11 pm since 2015."), 0);
  assert.equal(counts("We have 300 members, 12 coaches and 4 halls."), 3);
});

test("a promise the user never made is not made for them", () => {
  for (const x of ["Unlimited visits", "No commitment", "Free trial for all", "Cancel anytime"]) assert.throws(() => checkFacts("A gym in Ajman.", "pricing", { title: x }, "pricing"), /not something the user told us/, x);
  assert.doesNotThrow(() => checkFacts("A gym with unlimited visits.", "pricing", { title: "Unlimited visits" }, "pricing"));
});

test("a price stays with what the user named", () => {
  const content = { groups: [{ name: "All", items: [{ name: "Single visit", price: "AED 40" }, { name: "Boxing", price: "AED 40" }, { name: "Mobility" }] }] };
  assert.match(ownPrices("A month costs AED 250, a single visit AED 40. Classes: boxing, mobility.", content)[0]!, /no price for Boxing,/);
  assert.deepEqual(content.groups[0]!.items.map((x) => x.price), ["AED 40", undefined, undefined]);
});

test("what the notes settle is not asked, and nothing is said twice on a page", (t) => {
  const g = new Guide(newProject(place(t), "static", false));
  must(g, "Our shop is Blue Shelf. People write to us on WhatsApp. Phone +971 50 123 4567, email hi@blueshelf.ae.");
  must(g, { name: "Blue Shelf", tagline: "Books", description: "A shop with books for everyone." });
  assert.equal(g.p.brand.phone, "+971 50 123 4567"); assert.equal(g.p.brand.email, "hi@blueshelf.ae");
  assert.ok(!g.steps.some((s) => s.id === "forms"));
  for (const a of ["1", "1", "1", "1", "1", "1", "1", "done"]) must(g, a);
  must(g, { pages: [{ name: "home", title: "Blue Shelf shop", description: "A friendly shop with books for everyone, where you can always ask us for more." }] });
  assert.match(g.answer("hero, features, cta").text, /details\.other/, "sections are never saved as words of the user");
  must(g, "none"); must(g, "hero, features, hero, cta, cta");
  assert.deepEqual(g.p.page("home")!.sections.map((s) => s.id), ["hero", "features", "cta"]);
  must(g, "center");
  must(g, { title: "Books for you", text: "Come in and take a story home.", action: { label: "Ask us", to: "tel:+971501234567" } });
  assert.match(JSON.stringify(g.answer(JSON.stringify({ title: "Books for you!", items: [{ icon: "book", title: "Many", text: "So many books." }, { icon: "heart", title: "Kind", text: "Kind people." }, { icon: "star", title: "Near", text: "Close to you." }] }))), /already has the title/);
});

test("the same answers always give the same code", (t) => {
  // Made twice from nothing, not copied. Only the random sign-in key and the diary of answers with its times may differ.
  const files = (): Map<string, string> => {
    const dir = place(t);
    make(dir, 1);
    return new Map(readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)).filter((f) => !/[\\/](\.dev\.vars|\.vbs[\\/].*)$/.test(f)).map((f) => [f.slice(dir.length), readFileSync(f, "utf8")]));
  };
  const [one, two] = [files(), files()];
  assert.ok(one.size > 80, `${one.size} files`);
  assert.deepEqual([...one.keys()].filter((f) => one.get(f) !== two.get(f)), []);
  assert.deepEqual([...one.keys()], [...two.keys()]);
});

test("every question shows the form of its answer", (t) => {
  const g = new Guide(newProject(place(t), "static", false)), last = (): string => g.next().slice(g.next().indexOf("Send it with:"));
  assert.match(g.next(), /all of it together in ONE answer: plain text/);
  assert.match(last(), /vbs answer '<everything they said>'/);
  assert.match(last(), /vbs answer --file answer\.txt/);
  must(g, NOTES);
  assert.match(last(), /vbs answer '\{ … \}'/);
  must(g, { name: "Blue Shelf", tagline: "Books", description: "A library in Ajman." });
  assert.match(last(), /vbs answer <number> /);
  assert.doesNotMatch(last(), /--file/);
});

test("the road only goes forward, also when an answer brings new questions", (t) => {
  const g = new Guide(newProject(place(t), "blank", false)), at = (): number => Number(/^STEP (\d+) of/m.exec(g.next())![1]);
  let far = g.far, step = at();
  assert.equal(far, 0);
  for (const answer of [NOTES, "web", { name: "Blue Shelf", tagline: "Books", description: "A library in Ajman." }, "1", "1", "1"]) {
    must(g, answer);
    assert.ok(g.far > far && g.far < 1, `${far} to ${g.far}`);
    assert.equal(at(), step + 1);
    far = g.far; step = at();
  }
});

test("five pages bring the question about the menu, and a group is kept", (t) => {
  const g = new Guide(newProject(place(t), "static", false));
  must(g, NOTES); must(g, { name: "Blue Shelf", tagline: "Books", description: "A library in Ajman." }); must(g, "1"); must(g, "1"); must(g, "1");
  for (const name of ["home", "books", "events", "join", "visit"]) g.p.savePage({ name, path: name === "home" ? "/" : `/${name}`, title: name, description: "A page of the library.", access: "guest", menu: name, brandOnly: false, sections: [] });
  const nav = g.steps.find((s) => s.id === "nav")!;
  assert.throws(() => nav.take('{"groups":[{"name":"More","pages":["home","join"]}]}'), /not a page that can go here/);
  nav.take('{"groups":[{"name":"More","pages":["join","visit"]}]}');
  assert.equal(g.p.page("visit")!.group, "More");
  nav.take("none");
  assert.equal(g.p.page("visit")!.group, undefined);
});
