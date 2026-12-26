// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { doctor } from "../src/doctor.ts";
import { Guide } from "../src/guide.ts";
import { newProject } from "../src/new.ts";
import { rideAlong } from "../src/ride.ts";
import { must, place } from "./help.ts";

const SAID = "Our shop is Plum Lane. We bake plum cakes by hand in Ajman. People chat with us on WhatsApp to order. A cake costs 60 AED.";
const BRAND = { name: "Plum Lane", tagline: "Cakes by hand", description: "A small shop that bakes plum cakes by hand in Ajman." };
function shop(t: TestContext, said = SAID): Guide {
  const g = new Guide(newProject(place(t), "static", false));
  must(g, said); must(g, BRAND);
  return g;
}
function page(g: Guide): void {
  g.p.savePage({ name: "home", path: "/", title: "Plum Lane cakes", description: "Plum cakes made by hand in Ajman, for every day and for parties.", access: "guest", menu: "Home", brandOnly: false, sections: [{ id: "cta", section: "cta" }] });
  g.p.save("src/data/home/cta.json", { title: "Cakes for today", text: "Made by hand.", action: { label: "See the cakes", to: "/" } });
}
const warned = (g: Guide): boolean => doctor(g.p).some((x) => x.code === "contact.none" && x.level === "warning");

test("a missing way to order is asked for, and then the page can use it", (t) => {
  const g = shop(t);
  assert.equal(g.current?.id, "contact");
  assert.match(g.next(), /WhatsApp number with its country code/);
  for (const [answer, says] of [["Call us any time", /no phone number and no email/], ["050 765 4321", /country code/]] as const) {
    const turn = g.answer(answer);
    assert.ok(!turn.ok); assert.match(turn.text, says); assert.equal(g.p.brand.phone, null);
  }
  assert.doesNotMatch(g.p.notes, /050 765/);
  assert.match(must(g, "WhatsApp +971 50 765 4321, or cakes@plumlane.example"), /Visitors will see \+971 50 765 4321 and cakes@plumlane\.example\. Ask the user/);
  assert.equal(g.p.brand.phone, "+971 50 765 4321"); assert.equal(g.p.brand.email, "cakes@plumlane.example");
  assert.match(g.p.notes, /plum cakes by hand[\s\S]*\+971 50 765 4321/);
  assert.notEqual(g.current?.id, "contact");
  page(g);
  g.go("section:home/cta");
  assert.match(g.next(), /Links can lead to: https:\/\/wa\.me\/971507654321/);
  assert.equal(warned(g), false);
});

test("without an answer the site can go on, and the doctor says what is missing", (t) => {
  const g = shop(t);
  assert.match(must(g, "none"), /Visitors cannot reach the business yet/);
  assert.notEqual(g.current?.id, "contact");
  page(g);
  assert.ok(warned(g));
  g.p.save("src/data/home/cta.json", { title: "Cakes for today", text: "Made by hand.", action: { label: "Order", to: "https://orders.example/plum" } });
  assert.equal(warned(g), false);
  g.go("contact"); must(g, "+971 50 765 4321");
  assert.equal(g.p.brand.phone, "+971 50 765 4321");
});

test("it is not asked when the user already said it, and an older finished site stays finished", (t) => {
  const told = shop(t, `${SAID} Our number is +971 50 765 4321.`);
  assert.ok(!told.steps.some((s) => s.id === "contact"));
  const old = shop(t);
  old.p.save("context/guide.json", { at: null, done: old.steps.map((s) => s.id).filter((id) => id !== "contact") });
  assert.ok(!doctor(old.p).some((x) => x.code === "guide.open"));
});

test("a model that answers alone is never asked for the number", async (t) => {
  const g = shop(t), asked: string[] = [];
  const server = createServer((req, res) => { let body = ""; req.on("data", (x) => { body += x; }).on("end", () => { asked.push(body); res.end(JSON.stringify({ choices: [{ message: { content: "+971 50 000 1111" } }] })); }); });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  await rideAlong(g, { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`, model: null, maxTokens: 50 }, 1, () => {});
  assert.ok(asked.length > 0);
  assert.ok(asked.every((x) => !x.includes("How should visitors reach you")));
  assert.equal(g.p.brand.phone, null);
  assert.ok(g.state.done.includes("contact"));
});
