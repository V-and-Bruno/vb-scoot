// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { designFor } from "../catalog/index.ts";
import { currencyOf } from "../src/facts.ts";
import { doctor } from "../src/doctor.ts";
import { Guide } from "../src/guide.ts";
import { answersFor, isThin, kindOfPage, openQuestions } from "../src/guide/ask.ts";
import { missingOn, toSay } from "../src/guide/missing.ts";
import { newProject } from "../src/new.ts";
import { lostPrices } from "../src/repeats.ts";
import { setting } from "../src/settings.ts";
import { help } from "../src/manual.ts";
import { controller } from "../src/tables.ts";
import { must, place } from "./help.ts";

// What a page needs to say, who is asked for it, and how little is too little.
const SAID = "Oak Yard repairs bikes in Ajman. Visitors can send a repair request. A small service costs AED 80.\n\nThe address is Palm Street 8, Ajman. We are open Monday to Saturday from 9:00 to 19:00.";
function shop(t: TestContext): Guide {
  const g = new Guide(newProject(place(t), "web", false)); must(g, SAID);
  g.p.save("context/db/repairs.json", { name: "repairs", says: "A repair of a bike.", fields: [{ name: "name", type: "string", required: true }, { name: "email", type: "email", required: true }, { name: "problem", type: "text", required: true }], belongsTo: [], public: "nothing", employees: "edit" });
  g.p.save("src/data/brand.json", { name: "Oak Yard", tagline: "Bikes that run", description: "A bike workshop in Ajman." });
  g.go("pages"); must(g, { pages: ["home", "contact", "repairs", "about"].map((name) => ({ name, title: `Oak Yard ${name}`, description: `The ${name} page of the bike workshop, for people who want their bike to run well again.` })) });
  return g;
}

test("open questions are asked once, together, and the answers reach their page", (t) => {
  const g = shop(t), text = g.go("details");
  assert.match(text, /\(Repairs\) What happens after somebody sends a repair\?/); assert.match(text, /\(Home\) Why do people choose you\?/); assert.match(text, /Never make up an answer/);
  assert.doesNotMatch(text, /What does it cost/, "the user said it already");
  const n = openQuestions(g.p).findIndex((x) => x.page === "repairs") + 1, before = openQuestions(g.p).length;
  assert.match(g.answer("We call people back.").text, /no numbers/); assert.match(g.answer("40: Yes").text, /no question 40/);
  assert.match(must(g, `${n}: Karim calls you the same day.\n${n === 1 ? 2 : 1}: not sure`), new RegExp(`1 of ${before} answered. They are used on: repairs`));
  assert.equal(answersFor(g.p.notes, "repairs")[0]![1], "Karim calls you the same day.");
  assert.equal(openQuestions(g.p).length, before - 1, "it is not asked again");
  assert.ok(missingOn(g.p, g.p.page("repairs")!).some((x) => /Karim/.test(x)), "the page does not say it yet");
  assert.ok(toSay(g.p, g.p.page("repairs")!, { id: "steps", section: "steps" }).some((x) => /Karim/.test(x)), "the question about a section brings it along");
  g.go("page:repairs"); assert.match(g.next(), /A good plan for this page: [\d, ]+ \(form, steps/); must(g, "form, steps");
  g.go("section:repairs/form"); must(g, { title: "Tell us about your bike", table: "repairs", columns: ["problem"], button: "Send", thanks: "Thank you." });
  assert.equal(g.p.content("repairs", "form")!["text"], "Karim calls you the same day.", "there are words beside the form");
});

test("a page that says almost nothing is refused, unless the user wants it short", (t) => {
  const g = shop(t); g.go("details"); must(g, "none"); assert.ok(g.current!.id !== "details", "nobody has to answer");
  assert.equal(kindOfPage(g.p, g.p.page("repairs")!), "form"); assert.equal(kindOfPage(g.p, g.p.page("contact")!), "contact"); assert.equal(kindOfPage(g.p, g.p.page("about")!), "info");
  g.go("page:repairs"); const no = g.answer("hero, form").text;
  assert.match(no, /page\.thin/); assert.match(no, /answer: short \d+, \d+/);
  must(g, no.match(/answer: (short [\d, ]+\d)/)![1]!);
  assert.deepEqual([g.p.page("repairs")!.short, g.p.page("repairs")!.sections.map((s) => s.section)], [true, ["hero", "form"]]);
  assert.ok(!openQuestions(g.p).some((x) => x.page === "repairs"), "a short page asks for nothing");
  g.p.savePage({ ...g.p.page("about")!, sections: [{ id: "text", section: "text" }] }); g.p.save("src/data/about/text.json", { title: "About us", body: "We repair bikes." });
  assert.ok(isThin(g.p, g.p.page("about")!)); assert.ok(doctor(g.p).some((x) => x.code === "page.thin" && /about/.test(x.what)));
  setting(g.p, "short:about", "yes"); assert.ok(!isThin(g.p, g.p.page("about")!)); setting(g.p, "short:about", "no"); assert.ok(isThin(g.p, g.p.page("about")!));
});

test("the menu keeps the order of the user, with contact at the end", (t) => {
  const g = shop(t);
  assert.deepEqual(g.p.pages.map((x) => x.name), ["home", "repairs", "about", "contact"]);
});

test("small things a first user stumbled over", (t) => {
  const g = shop(t);
  assert.equal(currencyOf(SAID), "AED"); assert.equal(currencyOf("Bread is $4."), "$"); assert.equal(currencyOf("Bread is 4€ a loaf."), "€"); assert.equal(currencyOf("Free for all, since 1990."), null);
  g.p.setConfig({ layers: 3 }); assert.equal(controller(g.p, "low parts").layer, "employee"); assert.match(g.p.text("src/routes.custom.ts"), /low-parts.*access\("employee"\)/);
  for (const seed of ["a", "b", "c", "d", "e", "f", "g", "h"]) assert.notEqual(designFor("split", { title: "Visit us", text: "Come in.", points: ["+971 50 555 0177", "hello@oakyard.example", "Palm Street 8"] }, seed, { page: [], pictures: false, still: false }), "stay");
  // How to reach the rows is in the help, also under the words people try first.
  for (const word of ["api", "login", "crud"]) assert.match(help(word), /POST \/admin\/api\/login/);
  assert.match(help("where"), /vbs next/); assert.throws(() => help("repairs of bikes"), (e: { problem?: { fix: string } }) => /vbs docs api/.test(e.problem!.fix));
  // A title that is taken is named before anybody writes it again.
  g.p.savePage({ ...g.p.page("about")!, sections: [{ id: "hero", section: "hero" }, { id: "features", section: "features" }] }); g.p.save("src/data/about/hero.json", { title: "Bikes that run well", text: "We repair them." });
  assert.match(g.go("section:about/features"), /Titles that are taken: "Bikes that run well"/);
  // A price in a list of the site is not lost.
  g.p.save("context/db/bikes.json", { name: "bikes", says: "A bike to rent.", fields: [{ name: "name", type: "string", required: true }, { name: "price_per_day", type: "decimal", required: true }], belongsTo: [], public: "read", employees: "edit" });
  g.p.write("context/notes.md", "The city bike Ox is AED 120 a day.\n"); g.p.save("context/rows/bikes.json", [{ name: "Ox", price_per_day: 120 }]);
  assert.equal(lostPrices(g.p).length, 1);
  g.p.savePage({ ...g.p.page("home")!, sections: [{ id: "records", section: "records" }] }); g.p.save("src/data/home/records.json", { title: "Our bikes", table: "bikes", columns: ["name", "price_per_day"] });
  assert.equal(lostPrices(g.p).length, 0);
});

test("a page is about its own subject, and visitors hear nothing about the back room", (t) => {
  const g = shop(t), add = (name: string, fields: string[], belongsTo: { field: string; table: string }[] = [], open: "read" | "nothing" = "nothing"): void => g.p.save(`context/db/${name}.json`, { name, says: `One of the ${name}.`, fields: fields.map((x) => ({ name: x, type: x === "email" ? "email" : "string", required: true })), belongsTo, public: open, employees: "edit" });
  add("courses", ["title", "teacher"]); add("signups", ["name", "email"], [{ field: "course_id", table: "courses" }]); add("parts", ["name", "left"]);
  g.p.savePage({ ...g.p.page("about")!, name: "courses", path: "/courses", title: "Courses at Oak Yard", description: "Learn to fix your own bike with people who do it every day.", menu: "Courses", sections: [] });
  // Signups belong to a course, so people sign up on the page of the courses, also when nobody says "form".
  g.go("page:courses"); assert.match(must(g, "hero, features"), /A form was added, so visitors can send their signup/);
  assert.match(g.go("section:courses/features"), /This page is only about courses\. .*Repairs.* do not write about/);
  const item = (title: string): object => ({ icon: "tool", title, text: `${title} at Oak Yard.` });
  assert.match(must(g, { title: "What you learn", items: [item("Chains"), item("Gears"), item("Tyres"), item("Parts")] }), /only your team works with it: Parts/);
  assert.equal((g.p.content("courses", "features")!["items"] as object[]).length, 3);
  // A list visitors may not read is not offered to them at all.
  g.go("page:repairs"); assert.doesNotMatch(g.next(), /\brecords\b/);
  add("bikes", ["name"], [], "read"); assert.match(g.go("page:home"), /\d+\. records\b/); g.go("page:repairs"); assert.doesNotMatch(g.next(), /good plan[^\n]*records/, "a repair is not about the bikes to rent");
  g.p.savePage({ ...g.p.page("home")!, sections: [{ id: "records", section: "records" }] });
  assert.match(g.go("section:home/records"), /Tables: bikes \(name\)(?!;)/);
  must(g, { title: "Bikes to rent - Oak Yard Ajman", table: "bikes", columns: ["name"] }); assert.equal(g.p.content("home", "records")!["title"], "Bikes to rent");
  g.p.savePage({ ...g.p.page("courses")!, sections: [] }); assert.doesNotMatch(g.go("page:courses"), /\d+\. records\b/, "bikes have no place on the page of the courses");
  for (const seed of ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"]) assert.notEqual(designFor("features", { title: "What we do", items: [item("A"), item("B"), item("C")] }, seed, { page: [], pictures: false, still: false }), "numbers", "nothing to count here");
});
