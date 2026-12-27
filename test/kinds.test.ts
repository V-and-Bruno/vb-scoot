// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { truncateSync } from "node:fs";
import { test } from "node:test";
import { SECTION_NAMES } from "../catalog/index.ts";
import { KINDS, LIKELY, MOST } from "../catalog/kinds.ts";
import { buildSite } from "../src/build.ts";
import { checkFacts, datesIn, Guide } from "../src/guide.ts";
import { tokens } from "../src/manual.ts";
import { newProject } from "../src/new.ts";
import { missingPictures } from "../src/pictures.ts";
import { must, place } from "./help.ts";
import { SAMPLES } from "./samples.ts";

/** A site whose first page is waiting for its sections. */
function open(t: unknown, notes: string, pictures: Record<string, string> = {}, files: string[] = []): Guide {
  const p = newProject(place(t), "static", false);
  p.write("context/notes.md", `Our library is called Blue Shelf. ${notes}`);
  p.save("src/data/brand.json", { name: "Blue Shelf", tagline: "Books", description: "A library.", email: null, phone: "+971 50 123 4567", address: null });
  p.save("src/data/images.json", Object.fromEntries(Object.entries(pictures).map(([n, alt]) => [n, { file: `src/assets/images/${n}.jpg`, alt }])));
  for (const f of files) p.write(`public/${f}`, "x");
  p.savePage({ name: "home", path: "/", title: "Blue Shelf", description: "A small library where everyone can borrow a book and ask us anything.", access: "guest", menu: "Home", brandOnly: false, sections: [] });
  const g = new Guide(p);
  g.go("page:home");
  return g;
}
const offered = (g: Guide): string[] => { const text = g.next(); return Object.keys(KINDS).filter((k) => new RegExp(`^\\d+\\. ${k}: `, "m").test(text)); };
const no = (section: string, notes: string, content: unknown): void => assert.throws(() => checkFacts(notes, section, content, section), /not something the user told us/, `${section}: ${JSON.stringify(content)}`);
const yes = (section: string, notes: string, content: unknown): void => assert.doesNotThrow(() => checkFacts(notes, section, content, section));

test("a newer kind says what it is in under twelve words, and has a rule for when it is offered", () => {
  for (const [k, kind] of Object.entries(KINDS)) assert.ok(kind.says.split(/\s+/).length < 12, k);
  assert.deepEqual(Object.keys(LIKELY), Object.keys(KINDS));
});

test("a newer kind is offered only when the notes speak of it, and never too many at once", (t) => {
  assert.deepEqual(offered(open(t, "Readers borrow books and ask questions.")), []);
  assert.deepEqual(offered(open(t, "We have two branches. We hold workshops and concerts.")), ["places", "events"]);
  assert.deepEqual(offered(open(t, "We won a prize. Everything we sell has a warranty of two years.")), ["products", "awards", "promise"]);
  assert.deepEqual(offered(open(t, "Our partners help us. We restore old books.")), [], "both need pictures");
  assert.deepEqual(offered(open(t, "Our partners help us.", { a: "logo of Mint Press", b: "logo of the school", c: "logo of a shop" })), ["logos"]);
  assert.deepEqual(offered(open(t, "We restore old books.", { a: "a torn book", b: "the same book, repaired" })), ["beforeafter"]);
  assert.deepEqual(offered(open(t, "We made a video. There is a price list.")), [], "nothing to show yet");
  assert.deepEqual(offered(open(t, "See https://youtu.be/abc_12.", {}, ["prices.pdf"])), ["video", "download"]);
  assert.deepEqual(offered(open(t, "We opened on 3 March 2012.")), [], "that day is over");
  assert.deepEqual(offered(open(t, "The new room opens on 14 March 2099.")), ["countdown"]);
  const all = "Events, news, a shop, branches, awards, a guarantee, delivery, sizes, our process, courses. I started it. ".repeat(2);
  assert.equal(offered(open(t, all, { a: "one thing", b: "two things" })).length, MOST);
});

test("full dates are found in the notes, and unclear ones are not guessed", () => {
  assert.deepEqual(datesIn("On 14th of March 2027, May 2, 2027, 2027-06-01, 25.12.2027 and 12/31/2027."), ["14 March 2027", "2 May 2027", "1 June 2027", "25 December 2027", "31 December 2027"]);
  assert.deepEqual(datesIn("On 3/4/2027, on 31 February 2027, in March 2027, on 5 May."), []);
});

test("facts in the newer kinds come from the user", () => {
  const notes = 'We have shops at Park Street 4 and in Sharjah. We deliver to Al Jurf. In 2024 we got the prize Library of the Year from the Culture Club. The book swap is on Friday 14 May at 6 pm. We repair every bag for free. Mona Haddad says: "I grew up without books. I want more." The tall shelf is 210 cm.';
  yes("places", notes, { items: [{ name: "Sharjah branch", address: "Sharjah" }, { name: "Park Street", address: "Park Street 4", hours: "Friday 18:00" }] });
  no("places", notes, { items: [{ name: "Dubai Marina", address: "Sharjah" }] });
  no("places", notes, { items: [{ name: "Sharjah", address: "Harbour Road" }] });
  yes("area", notes, { names: ["Al Jurf", "Sharjah"] }); no("area", notes, { names: ["Al Jurf", "Corniche"] });
  yes("awards", notes, { items: [{ title: "Library of the Year", from: "Culture Club", year: "2024" }] });
  no("awards", notes, { items: [{ title: "Library of the Year", year: "2023" }] }); no("awards", notes, { items: [{ title: "Gold star hospitality" }] });
  yes("events", notes, { items: [{ when: "Friday 14 May, 18:00", title: "Book swap" }] });
  no("events", notes, { items: [{ when: "Friday 14 June", title: "Book swap" }] }); no("events", notes, { items: [{ when: "Monday", title: "Book swap" }] }); no("events", notes, { items: [{ when: "14 May", title: "Poetry evening" }] });
  yes("promise", notes, { title: "Our promise", text: "We repair every bag for free." });
  no("promise", notes, { title: "Our promise", text: "You get a full refund." }); no("promise", notes, { title: "Our promise", text: "We repair it for life." });
  yes("owner", notes, { quote: "I grew up without books. I want more.", name: "Mona Haddad" });
  no("owner", notes, { quote: "I grew up without books. I love my readers.", name: "Mona Haddad" }); no("owner", notes, { quote: "I want more.", name: "Omar Saleh" });
  yes("specs", notes, { rows: [{ cells: ["Tall", "210 cm"] }] }); no("specs", notes, { rows: [{ cells: ["Tall", "9 kg"] }] });
});

test("dates, videos and files are chosen from what is there", (t) => {
  const g = open(t, "The new room opens on 14 March 2099 at 6 pm. A film: https://youtu.be/abc_12", {}, ["tour.mp4", "prices.pdf"]);
  must(g, "hero, video, countdown, download");
  const p = g.p;
  g.go("section:home/video");
  assert.match(g.next(), /one of "\/tour\.mp4", "https:\/\/youtu\.be\/abc_12"/);
  assert.equal(g.answer('{"title":"A film","video":"https://youtu.be/other"}').ok, false);
  must(g, { title: "A film", video: "https://youtu.be/abc_12" });
  assert.deepEqual(missingPictures(p).map((x) => x.at).filter((x) => x.includes("video")), ["home/video"]);
  g.go("section:home/video"); must(g, { title: "A film", video: "/tour.mp4" });
  assert.deepEqual(missingPictures(p).filter((x) => x.at.includes("video")), [], "a video of your own shows its first moment");
  truncateSync(p.path("public/tour.mp4"), 26 * 1024 * 1024);
  g.go("section:home/video"); assert.match(g.answer('{"title":"A film","video":"/tour.mp4"}').text, /larger than 25 MB/);
  g.go("section:home/countdown");
  assert.equal(g.answer('{"title":"Opening","day":"15 March 2099"}').ok, false);
  assert.match(g.answer('{"title":"Opening","day":"14 March 2099","time":"6 pm"}').text, /not a time/);
  must(g, { title: "Opening", day: "14 March 2099", time: "18:00" });
  g.go("section:home/download");
  must(g, { title: "To take home", items: [{ title: "Prices", file: "/prices.pdf" }] });
});

test("a shop sends people to a chat about the right thing, and prices stay where they belong", (t) => {
  const g = open(t, "We sell a linen bag for AED 45. We also have a lamp. People order on WhatsApp.");
  must(g, "short hero, products");
  g.go("section:home/products");
  assert.match(g.next(), /https:\/\/wa\.me\/971501234567/);
  const action = { label: "Order", to: "https://wa.me/971501234567" };
  assert.match(must(g, { title: "Our things", items: [{ name: "Linen bag", price: "AED 45", action }, { name: "Lamp", price: "AED 45", action }] }), /no price for Lamp/);
  const [bag, lamp] = g.p.content("home", "products")!["items"] as { price?: string; action: { to: string } }[];
  assert.equal(bag!.action.to, "https://wa.me/971501234567?text=Hello%2C%20I%20would%20like%20to%20ask%20about%3A%20Linen%20bag");
  assert.deepEqual([bag!.price, lamp!.price], ["AED 45", undefined]);
});

test("a table has a cell for each column", (t) => {
  const g = open(t, "Our shelves come in two sizes.");
  must(g, "short hero, specs");
  g.go("section:home/specs");
  assert.match(g.answer('{"title":"Sizes","heads":["Shelf","Room"],"rows":[{"cells":["Small","Hall"]},{"cells":["Tall","Hall","Oak"]}]}').text, /2 columns, but this row has 3 cells/);
});

test("every question about a newer kind fits a small memory", (t) => {
  const pictures = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`logo-${i}`, `the logo of partner number ${i}`]));
  const g = open(t, `WhatsApp. https://youtu.be/abc 14 March 2099. ${"There is more to say about this. ".repeat(200)}`, pictures, ["prices.pdf", "tour.mp4"]);
  const page = g.p.page("home")!;
  for (const [i, k] of Object.keys(KINDS).entries()) {
    g.p.savePage({ ...page, sections: [{ id: "contact", section: "contact" }, { id: k, section: k }] });
    if (i === 0) assert.ok(tokens(g.steps.find((s) => s.id === "page:home")!.ask()) < 1600);
    g.p.save(`src/data/home/${k}.json`, SAMPLES[k]);
    const size = tokens(g.steps.find((s) => s.id === `section:home/${k}`)!.ask());
    assert.ok(size < 1600, `${k}: ${size}`);
  }
});

test("nothing of another site is loaded, and an older project gets the newer sections", async (t) => {
  const p = open(t, "").p;
  p.savePage({ ...p.page("home")!, sections: [{ id: "video", section: "video" }, { id: "countdown", section: "countdown" }] });
  p.save("src/data/home/video.json", { ...SAMPLES["video"], image: undefined });
  p.save("src/data/home/countdown.json", SAMPLES["countdown"]);
  p.remove("src/views/sections/video.scoot");
  await buildSite(p);
  const html = p.text("dist/client/index.html");
  assert.ok(!/<iframe|<video|(?:src|poster)="https?:/.test(html));
  assert.match(html, /<a href="https:\/\/www\.youtube\.com\/watch\?v=abc" target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /<time dateTime="2099-03-14T18:00">14 March 2099, 18:00<\/time>/, "the date is there without a script");
  for (const s of SECTION_NAMES) assert.ok(p.has(`src/views/sections/${s}.scoot`), s);
});
