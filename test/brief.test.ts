// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test, type TestContext } from "node:test";
import { PALETTES, colorsOf, kindOf, paletteFromNotes } from "../catalog/index.ts";
import { buildSite } from "../src/build.ts";
import { Guide } from "../src/guide.ts";
import { wantsOnePage } from "../src/guide/content.ts";
import { doctor } from "../src/doctor.ts";
import { apart, checkFacts } from "../src/guide/facts.ts";
import { newProject } from "../src/new.ts";
import { must, place } from "./help.ts";

// A long brief of a made-up shop, with more dishes than a short prompt holds.
const DISHES = ["Soups", "Pies", "Salads", "Stews", "Breads", "Cakes"].map((group, g) => `${group}: ${[1, 2, 3, 4, 5].map((n) => `${["Garden", "Harbour", "Orchard", "Meadow", "Winter"][n - 1]} ${group.toLowerCase().slice(0, -1)}, ${n}00 g with herbs and bread, ${20 + g * 5 + n} AED.`).join(" ")}`);
const SAID = `The shop is Plum Lane. Same day delivery in Ajman. Build the single home page (browse and order). Visit us at Festival City Hall.\n${DISHES.join("\n")}\nTo order, chat with us on WhatsApp: +971 50 765 4321.\nThe main colour is green #0C7C45.`;
function shop(t: TestContext, said = SAID): Guide {
  const g = new Guide(newProject(place(t), "static", false));
  must(g, said); must(g, { name: "Plum Lane", tagline: "Food by hand", description: "A small shop that cooks by hand and delivers in Ajman." });
  return g;
}
const code = (f: () => unknown): string | undefined => { try { f(); return undefined; } catch (e) { return (e as { problem?: { code: string } }).problem?.code; } };

test("a long menu is shown whole where its words are written, and it has room for every group", (t) => {
  const g = shop(t);
  assert.ok(SAID.length > 1600);
  g.p.savePage({ ...g.p.page("home")!, sections: [{ id: "menu", section: "menu" }] });
  g.go("section:home/menu");
  for (const line of DISHES) assert.ok(g.next().includes(line), line);
  assert.ok((kindOf("menu").shape as unknown as { groups: { max: number } }).groups.max >= DISHES.length);
});

test("a single home page is one page, unless the sentence names another", (t) => {
  assert.deepEqual(shop(t).p.pages.map((p) => p.name), ["home"]);
  assert.equal(wantsOnePage("Build one landing page."), true);
  assert.equal(wantsOnePage("Build one home page and a contact page."), false);
  assert.equal(wantsOnePage("Build the home page first."), false);
});

test("what the user said counts with or without a hyphen, and what they did not say is still refused", () => {
  const about = (notes: string, text: string) => code(() => checkFacts(notes, "features", { title: "Fresh food", text }, "features"));
  assert.equal(about(SAID, "Same-day delivery in Ajman."), undefined);
  assert.equal(about(SAID, "Next-day delivery in Ajman."), "fact.unknown");
  assert.equal(about(SAID, "Free delivery in Ajman."), "fact.unknown");
});

test("an event needs a date, and a place called Festival City is no event", (t) => {
  const when = (x: string, notes = "Eat fresh food today, now or soon. We meet every Friday and on 14 March.") => code(() => checkFacts(notes, "events", { title: "Fresh food", items: [{ when: x, title: "Fresh food" }] }, "events"));
  for (const x of ["Today", "Now", "Soon"]) assert.equal(when(x), "events.when", x);
  for (const x of ["Every Friday", "14 March"]) assert.equal(when(x), undefined, x);
  const g = shop(t);
  g.go("page:home");
  assert.doesNotMatch(g.next(), /\bevents\b/);
});

test("a green brand gets colours that go with green", (t) => {
  assert.equal(shop(t).p.config.accent?.toLowerCase(), "#0c7c45");
  const name = paletteFromNotes("The main colour is green #0C7C45.")!;
  assert.doesNotMatch(PALETTES[name].says, /blue/);
  const [r, , b] = [1, 3, 5].map((i) => Number.parseInt(colorsOf(name, "#0c7c45").second.slice(i, i + 2), 16)) as [number, number, number];
  assert.ok(b < 150 || r > b, `the second colour of ${name} is a strong blue`);
  assert.match(PALETTES[paletteFromNotes("Our colour is green.")!].says, /^\W*(?:\w+ )?green/);
});

test("a number given for chat opens the chat, not a phone call", (t) => {
  const links = (g: Guide): string => { g.p.savePage({ ...g.p.page("home")!, sections: [{ id: "hero", section: "hero" }] }); g.go("section:home/hero"); return /Links can lead to: (.*)/.exec(g.next())![1]!; };
  assert.match(links(shop(t)), /^https:\/\/wa\.me\/971507654321/);
  assert.doesNotMatch(links(shop(t)), /tel:/);
  assert.match(links(shop(t, `${SAID} You can also call us.`)), /tel:\+971507654321/);
});

test("order buttons open the chat, and the contact section always has the number", (t) => {
  const g = shop(t), cta = { title: "Food for today", text: "Fresh food." };
  g.p.savePage({ ...g.p.page("home")!, sections: [{ id: "cta", section: "cta" }, { id: "contact", section: "contact" }] });
  const to = (label: string): unknown => { g.go("section:home/cta"); must(g, { ...cta, action: { label, to: "/#contact" } }); return (g.p.content("home", "cta")!["action"] as { to: string }).to; };
  assert.equal(to("Order now"), "https://wa.me/971507654321");
  assert.equal(to("Visit us"), "/#contact");
  g.go("section:home/contact"); must(g, { title: "Say hello", text: "Fresh food in Ajman." });
  assert.equal(g.p.content("home", "contact")!["phone"], "+971 50 765 4321");
});

test("a long price list goes on the site whole, a short one stays as it was chosen", (t) => {
  const chosen = (said: string, short = ""): string[] => { const g = shop(t, said); g.go("page:home"); must(g, `${short}hero, contact`); return g.p.page("home")!.sections.map((s) => s.section); };
  assert.deepEqual(chosen(SAID), ["hero", "menu", "contact"]);
  assert.deepEqual(chosen("Plum Lane is one page. A cake costs 60 AED. WhatsApp +971 50 765 4321.", "short "), ["hero", "contact"]);
});

test("words that only say nothing is there are not shown, and one sentence is not put under every dish", (t) => {
  const g = shop(t);
  g.p.savePage({ ...g.p.page("home")!, sections: [{ id: "menu", section: "menu" }, { id: "contact", section: "contact" }] });
  g.go("section:home/contact"); must(g, { title: "Say hello", email: "left out", hours: "Left out." });
  const contact = g.p.content("home", "contact")!;
  assert.equal(contact["email"], undefined); assert.equal(contact["hours"], undefined);
  const dish = (name: string, text: string): object => ({ name, text });
  g.go("section:home/menu"); must(g, { title: "Food by hand", groups: [{ name: "Soups", items: ["Garden soup", "Harbour soup", "Orchard soup"].map((x) => dish(x, "Fresh food in Ajman.")).concat(dish("Meadow soup", "With herbs and bread.")) }] });
  assert.deepEqual((g.p.content("home", "menu")!["groups"] as { items: { text?: string }[] }[])[0]!.items.map((x) => x.text), [undefined, undefined, undefined, "With herbs and bread."]);
});

test("whatever sections are chosen, every page has a button that opens the chat", async (t) => {
  const html = async (said: string): Promise<string> => {
    const g = shop(t, said);
    g.p.savePage({ ...g.p.page("home")!, sections: [{ id: "menu", section: "menu" }] });
    g.p.save("src/data/home/menu.json", { title: "Food by hand", groups: [{ name: "Soups", items: [{ name: "Garden soup" }] }] });
    await buildSite(g.p);
    return g.p.text("dist/client/index.html");
  };
  const chat = await html(SAID), calls = await html(`${SAID} You can also call us.`);
  assert.match(chat, /href="https:\/\/wa\.me\/971507654321"[^>]*>[^]{0,200}Order on WhatsApp/); assert.doesNotMatch(chat, /href="tel:/);
  assert.match(calls, /href="tel:\+971507654321"/);
});

test("a mark that is laid over its box belongs to one kind of section, so it cannot cover the words of another", () => {
  const styles = readdirSync("template/effects").filter((f) => f.endsWith(".css")).map((f) => readFileSync(`template/effects/${f}`, "utf8")).join("\n");
  const marks = [...styles.matchAll(/^\[(data-[a-z-]+)\] \{ position: absolute/gm)].map((m) => m[1]!);
  assert.ok(marks.includes("data-edge"));
  const files = readdirSync("template/designs", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".scoot"));
  for (const mark of marks) {
    const kinds = new Set(files.filter((f) => new RegExp(`\\b${mark}(?![\\w-])`).test(readFileSync(`template/designs/${f}`, "utf8"))).map((f) => f.split(/[\\/]/)[0]));
    assert.ok(kinds.size <= 1, `${mark} is used in ${[...kinds].join(", ")}`);
  }
});

test("two places are not one address, and one address stays whole", () => {
  assert.equal(apart("Our stands are at Harbour Village and Plum Garden City.", "Harbour Village, Plum Garden City"), "Harbour Village / Plum Garden City");
  assert.equal(apart("Visit us:\n- Harbour Village\n- Plum Garden City", "Harbour Village and Plum Garden City"), "Harbour Village / Plum Garden City");
  assert.equal(apart("We are at Park Street 4, Ajman.", "Park Street 4, Ajman"), "Park Street 4, Ajman");
  assert.equal(apart("We are in Ajman. The house is Park Street 4.", "Park Street 4, Ajman"), "Park Street 4, Ajman");
  assert.equal(apart("Find us in the Hill and Sons building.", "Hill and Sons building"), "Hill and Sons building");
});

test("the smallest order is not the price of a thing", () => {
  const notes = "Orders start from AED 200. Delivery is AED 15. Party boxes cost AED 205. Soup is AED 30.";
  const say = (text: string) => code(() => checkFacts(notes, "features", { title: "Party boxes", text }, "features"));
  assert.equal(say("Party boxes from 200 AED."), "price.from");
  assert.equal(say("Party boxes from AED 15."), "price.from");
  assert.equal(say("Party boxes from AED 205."), undefined);
  assert.equal(say("Orders from AED 200."), undefined);
});

test("the number opens the chat, the menu has a button, and each place has its own map", async (t) => {
  const page = async (said: string): Promise<string> => {
    const g = shop(t, said);
    g.p.savePage({ ...g.p.page("home")!, sections: [{ id: "menu", section: "menu" }, { id: "contact", section: "contact" }] });
    g.p.save("src/data/home/menu.json", { title: "Food", groups: [{ name: "Soups", items: [{ name: "Garden soup" }] }] });
    g.p.save("src/data/home/contact.json", { title: "Find us", phone: "+971 50 765 4321", address: "Harbour Village / Plum Garden City" });
    await buildSite(g.p);
    return g.p.text("dist/client/index.html");
  };
  const chat = await page(SAID), main = chat.slice(chat.indexOf('id="menu"'), chat.indexOf("<footer"));
  assert.match(main.slice(0, main.indexOf('id="contact"')), /href="https:\/\/wa\.me\/971507654321"[^>]*>Order on WhatsApp/);
  assert.match(main.slice(main.indexOf('id="contact"')), /href="https:\/\/wa\.me\/971507654321"[^>]*>\+971 50 765 4321/);
  assert.equal((main.match(/query=(?:Harbour%20Village|Plum%20Garden%20City)"/g) ?? []).length, 2);
});

test("the doctor names a section that only repeats another one, and prices that got lost", (t) => {
  const g = shop(t, "The shop is Plum Lane. Build one page. Garden soup costs AED 30. Harbour pie costs AED 45. Call +971 50 765 4321.");
  const items = [["Garden soup", "Cooked slowly every morning, AED 30."], ["Fresh herbs", "Picked behind the kitchen window."], ["Warm bread", "Baked before anyone wakes up."]].map(([title, text]) => ({ icon: "leaf", title, text }));
  g.p.savePage({ ...g.p.page("home")!, sections: [{ id: "features", section: "features" }, { id: "steps", section: "steps" }, { id: "text", section: "text" }] });
  g.p.save("src/data/home/features.json", { title: "Our kitchen", items });
  g.p.save("src/data/home/steps.json", { title: "Kitchen", items: items.map(({ title, text }) => ({ title, text })) });
  g.p.save("src/data/home/text.json", { title: "Our beginning", body: "Grandmother planted plums along the narrow lane, and neighbours came asking for lunch." });
  const said = (c: string) => doctor(g.p).filter((x) => x.code === c).map((x) => x.what);
  assert.deepEqual(said("section.repeat").map((x) => /^"([^"]+)"/.exec(x)![1]), ["steps"]);
  assert.match(said("price.lost")[0]!, /Harbour pie costs AED 45/); assert.doesNotMatch(said("price.lost")[0]!, /Garden soup/);
});
