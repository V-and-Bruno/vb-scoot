// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSite } from "../src/build.ts";
import { FIRST, nameEvent, openApp, type Handler } from "../src/dev.ts";
import { controller } from "../src/tables.ts";
import { doctor } from "../src/doctor.ts";
import { library, place } from "./help.ts";

const ORIGIN = "http://localhost:4600";
/** A browser that remembers its cookies. */
function browser(handle: Handler) {
  const jar = new Map<string, string>();
  return async (path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}) => {
    const r = await handle(new Request(ORIGIN + path, { method, redirect: "manual", headers: { origin: ORIGIN, ...(body === undefined ? {} : { "content-type": "application/json" }), ...(jar.size === 0 ? {} : { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") }), ...headers }, ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }) }));
    for (const c of r.headers.getSetCookie()) { const [pair = ""] = c.split(";"); const at = pair.indexOf("="); if (/max-age=0/i.test(c) || pair.slice(at + 1) === "") jar.delete(pair.slice(0, at)); else { jar.set(pair.slice(0, at), pair.slice(at + 1)); assert.match(c, /HttpOnly/i); assert.match(c, /SameSite=Lax/i); } }
    const text = await r.text();
    return { status: r.status, text, headers: r.headers, json: () => JSON.parse(text) as any };
  };
}

for (const auth of [1, 2] as const) test(`a web app from the first question to the last right (${auth === 1 ? "Better Auth" : "JWT"})`, async (t) => {
  const { p } = library(place(t), auth);
  assert.equal(controller(p, "OpeningHours").address, "/api/opening-hours");
  await buildSite(p);
  assert.deepEqual(doctor(p).filter((x) => x.level === "error"), []);
  const app = await openApp(p);
  t.after(() => app.close());
  const visitor = browser(app.handle), admin = browser(app.handle), staff = browser(app.handle);

  await t.test("a visitor", async () => {
    const home = await visitor("/");
    assert.equal(home.status, 200);
    for (const part of ["Borrow a book today", "application/ld+json", 'data-event="click_ask_us"', 'name="question"', "Nothing here yet."]) assert.ok(home.text.includes(part), part);
    assert.match(home.headers.get("content-security-policy")!, /default-src 'self'/);
    assert.equal((await visitor("/team")).headers.get("location"), "/admin/login?next=%2Fteam");
    assert.equal((await visitor("/api/loans")).status, 401);
    assert.equal((await visitor("/api/questions")).status, 401, "questions can be sent but not read");
    assert.equal((await visitor("/admin/api/people")).status, 401);
    assert.deepEqual((await visitor("/api/questions", "POST", { email: "a@b.ae", question: "Open?", loan_id: 1 })).json(), { ok: true }, "the answer shows nothing that is stored");
    assert.equal((await visitor("/api/questions", "POST", { email: "nope", question: "Open?" })).status, 400);
    assert.equal((await visitor("/api/questions", "POST", { email: "a@b.ae", question: "x", website_url: "spam" })).status, 200);
    const form = await visitor("/api/questions", "POST", "email=c%40d.ae&question=Hi", { "content-type": "application/x-www-form-urlencoded", referer: `${ORIGIN}/` });
    assert.equal(form.status, 303);
    assert.equal((await visitor("/api/questions", "POST", "email=c%40d.ae&question=Hi", { "content-type": "application/x-www-form-urlencoded", origin: "https://evil.example" })).status, 403);
    assert.equal((await visitor("/api/books", "POST", { title: "x", state: "in" })).status, 401);
    assert.equal((await visitor("/nothing")).status, 404);
    assert.equal((await visitor("/api/opening-hours")).status, 401, "a route of your own starts closed");
  });
  await t.test("the first sign-in asks for a new password", async () => {
    assert.equal((await admin("/admin/api/login", "POST", { ...FIRST, password: "wrong" })).status, 401);
    assert.equal((await admin("/admin/api/login", "POST", FIRST)).status, 200);
    assert.equal((await admin("/admin/api/overview")).status, 403);
    assert.equal((await admin("/api/loans")).status, 403);
    assert.equal((await admin("/admin/api/password", "POST", { old: FIRST.password, password: "short" })).status, 400);
    assert.equal((await admin("/admin/api/password", "POST", { old: FIRST.password, password: "a good long one" })).status, 200);
    const overview = (await admin("/admin/api/overview")).json();
    assert.deepEqual(overview.tables.map((x: any) => [x.name, x.total]), [["books", 0], ["loans", 0], ["questions", 2]]);
  });
  await t.test("records: add, relate, search, change, remove", async () => {
    const book = (await admin("/api/books", "POST", { title: "Dune & sand", pages: 412, state: "in" })).json();
    assert.equal(book.id, 1);
    assert.equal((await admin("/api/books", "POST", { title: "x", pages: 1.5, state: "lost" })).json().fields.state, "Choose one of: in, out.");
    const strange = await admin("/api/books", "POST", { title: "Lost", state: "in", notes: "Signed copy" });
    assert.equal(strange.status, 400); assert.match(strange.json().error, /no field "notes" in books, so nothing was saved. The fields are: title, pages, state/);
    assert.equal((await admin("/api/books?q=Lost")).json().total, 0);
    assert.equal((await admin("/api/loans", "POST", { reader: "Sam", due_on: "2027-02-30", book_id: 1 })).status, 400, "a day that does not exist");
    assert.equal((await admin("/api/loans", "POST", { reader: "Sam", due_on: "2027-02-20", book_id: 9 })).status, 400, "a book that does not exist");
    assert.equal((await admin("/api/loans", "POST", { reader: "Sam", due_on: "2027-02-20", book_id: 1 })).status, 201);
    assert.equal((await admin("/api/opening-hours")).json().hello, "opening_hours");
    assert.deepEqual((await admin("/api/loans?q=sa")).json().names, { book_id: { 1: "Dune & sand" } });
    assert.equal((await admin("/api/books/1", "DELETE")).status, 409, "a loan still belongs to it");
    assert.equal((await admin("/api/books/1", "PUT", { state: "out" })).json().title, "Dune & sand");
    const [asked] = (await admin("/api/questions?q=a@b")).json().rows;
    assert.deepEqual([asked.loan_id, asked.book_id], [null, null], "a visitor cannot tie a record to somebody's loan");
    assert.equal((await visitor("/api/questions", "POST", { email: "b@b.ae", question: "This one?", book_id: 1 })).status, 201);
    assert.equal((await admin("/api/questions?q=b@b.ae")).json().names.book_id[1], "Dune & sand");
    assert.equal((await visitor("/api/questions", "POST", { email: "b@b.ae", question: "This one?", book_id: 77 })).status, 400);
    assert.ok((await visitor("/")).text.includes("Dune &amp; sand"));
    assert.ok((await admin("/team")).text.includes("20 Feb 2027"));
  });
  await t.test("employees can only do what the tables allow", async () => {
    assert.equal((await admin("/admin/api/people", "POST", { name: "Noor", email: "noor@blueshelf.ae", role: "employee", password: "first password" })).status, 201);
    assert.equal((await staff("/admin/api/login", "POST", { email: "Noor@blueshelf.ae", password: "first password" })).status, 200);
    assert.equal((await staff("/admin/api/password", "POST", { old: "first password", password: "second password" })).status, 200);
    assert.equal((await staff("/api/loans")).status, 200);
    assert.equal((await staff("/api/loans/1", "PUT", { reader: "Max" })).status, 403);
    assert.equal((await staff("/api/questions")).status, 403);
    assert.equal((await staff("/api/books", "POST", { title: "New", state: "in" })).status, 201);
    for (const path of ["/admin/api/people", "/admin/api/rules", "/admin/api/pages/home"]) assert.equal((await staff(path)).status, 403, path);
    assert.deepEqual((await staff("/admin/api/overview")).json().tables.map((x: any) => x.name), ["books", "loans"]);
    const people = (await admin("/admin/api/people")).json();
    assert.ok(!JSON.stringify(people).includes("scrypt") && people.every((x: any) => x.password === undefined));
    const me = people.find((x: any) => x.role === "admin");
    assert.equal((await admin(`/admin/api/people/${me.id}`, "PUT", { role: "employee" })).status, 409, "the last admin stays");
    const noor = people.find((x: any) => x.role === "employee");
    assert.equal((await admin(`/admin/api/people/${noor.id}`, "PUT", { password: "set by the admin" })).status, 200);
    assert.equal((await staff("/api/loans")).status, 401, "a new password ends the old sign-in");
  });
  await t.test("a page can be renamed and moved from its card", async () => {
    const pages = (await admin("/admin/api/overview")).json().pages;
    const moving = pages.find((x: any) => !x.fixed);
    assert.ok(moving, "the site under test needs a second open page");
    const meta = `/admin/api/pages/${moving.name}/meta`;
    assert.equal((await visitor(meta, "PUT", { label: "No" })).status, 401);
    assert.equal((await admin(meta, "PUT", { path: "/admin/x" })).status, 400);
    assert.equal((await admin(meta, "PUT", { path: "Not A Path" })).status, 400);
    assert.equal((await admin("/admin/api/pages/home/meta", "PUT", { path: "/start" })).status, 400);
    assert.equal((await admin(meta, "PUT", { label: "Our crew", title: "Meet the crew" })).status, 200);
    assert.equal((await admin(meta, "PUT", { path: "/our-crew" })).status, 200);
    const there = await admin("/our-crew");
    assert.equal(there.status, 200);
    assert.ok(there.text.includes("<title>Meet the crew</title>") && (moving.label === "" || there.text.includes("Our crew")));
    assert.equal((await admin(moving.path)).status, 302);
    assert.equal((await admin(meta, "PUT", { path: "", label: "", title: "" })).status, 200);
    assert.equal((await admin(moving.path)).status, 200);
    assert.equal((await admin("/our-crew")).status, 404);
  });
  await t.test("the page editor and the rules", async () => {
    const page = (await admin("/admin/api/pages/home")).json();
    page.sections[0].content.title = "Read more <b>";
    assert.equal((await admin("/admin/api/pages/home", "PUT", { sections: page.sections })).status, 400);
    page.sections[0].content.title = "Read more today";
    assert.ok((await admin("/admin/api/pages/home/preview", "POST", { sections: page.sections })).text.includes("Read more today"));
    assert.ok(!(await visitor("/")).text.includes("Read more today"));
    assert.equal((await admin("/admin/api/pages/home", "PUT", { sections: page.sections })).status, 200);
    assert.ok((await visitor("/")).text.includes("Read more today"));
    assert.equal((await admin("/admin/api/pages/home", "DELETE")).status, 200);
    assert.ok((await visitor("/")).text.includes("Borrow a book today"));
    const rules = (await admin("/admin/api/rules")).json();
    assert.equal((await admin("/admin/api/rules", "PUT", { ...rules, redirects: [{ from: "/admin", to: "/" }] })).status, 400);
    assert.equal((await admin("/admin/api/rules", "PUT", { ...rules, blocked: ["local"] })).status, 400);
    assert.equal((await admin("/admin/api/rules", "PUT", { ...rules, maintenance: true, redirects: [{ from: "/old", to: "/" }] })).status, 200);
    assert.equal((await visitor("/")).status, 503);
    assert.equal((await visitor("/old")).status, 301);
    assert.equal((await admin("/")).status, 200);
    await admin("/admin/api/rules", "PUT", { ...rules, maintenance: false });
  });
  await t.test("signing out, and too many tries", async () => {
    assert.equal((await admin("/admin/api/logout", "POST", {})).status, 200);
    assert.equal((await admin("/admin/api/overview")).status, 401);
    let last = 0;
    for (let i = 0; i < 9; i += 1) last = (await visitor("/admin/api/login", "POST", { email: "noor@blueshelf.ae", password: "guess" })).status;
    assert.equal(last, 401);
    assert.match((await visitor("/admin/api/login", "POST", { email: "noor@blueshelf.ae", password: "set by the admin" })).json().error, /Too many tries/);
  });
  if (auth === 1) await t.test("a click gets the name the user chose", () => {
    assert.equal(nameEvent(p, "home", "hero", "Ask us", "Ask from the top!"), null);
    assert.equal(p.events["home/hero/Ask us"], "ask_from_the_top");
    assert.match(nameEvent(p, "home", "hero", "Nope", "x")!, /Only buttons/);
  });
});
