// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { ABOUT, COMMANDS, COMMAND_NAMES, ITEMS, help, index, tokens } from "../src/manual.ts";
import { SECTION_NAMES } from "../catalog/index.ts";
import { addFolder, whyLeft } from "../src/assets.ts";
import { Guide } from "../src/guide.ts";
import { readRows } from "../src/guide/rows.ts";
import { use } from "../src/mcp.ts";
import { newProject } from "../src/new.ts";
import type { Project } from "../src/project.ts";
import { checkRecord, leftOut, Refused } from "../runtime/data.ts";
import type { TableSpec } from "../src/spec.ts";
import { place } from "./help.ts";

// Two reviews by small models: commands were hard to find, and data went missing without a word.

const table = (name: string, fields: TableSpec["fields"], belongsTo: TableSpec["belongsTo"] = []): TableSpec => ({ name, says: `The ${name}.`, fields, belongsTo, public: "nothing", employees: "edit" });
const customers = table("customers", [{ name: "name", type: "string", required: true }]);
const app = (): Project => {
  const p = newProject(place(null), "web", false);
  p.save("context/db/customers.json", customers);
  p.save("context/db/notes.json", table("notes", [{ name: "title", type: "string", required: true }], [{ table: "customers", field: "customer_id" }]));
  return p;
};
const fieldsOf = (p: Project, name: string): string[] => p.table(name)!.fields.map((f) => f.name);

test("the list of commands is the list of commands: none is missing, none is made up", () => {
  const code = readFileSync(new URL("../src/cli.ts", import.meta.url), "utf8");
  const real = [...code.slice(code.indexOf("const COMMANDS"), code.indexOf("const SAME")).matchAll(/^ {2}(?:async )?([a-z]+)\(.*\{/gm)].map((m) => m[1]!);
  assert.ok(real.length > 25, String(real.length));
  assert.deepEqual([...COMMAND_NAMES].sort(), [...new Set(real)].sort());
  for (const name of COMMAND_NAMES) assert.match(help(name), new RegExp(`vbs .*\\b${name}\\b`), name);
  for (const group of Object.keys(COMMANDS)) assert.ok(help("commands").includes(`${group}:`));
});
test("every topic is listed with what it is about, and one page is enough", () => {
  const all = Object.values(ABOUT).flatMap((g) => Object.keys(g));
  assert.deepEqual([...new Set([...all, ...SECTION_NAMES])].sort(), Object.keys(ITEMS).sort());
  for (const word of ["topics", "index", "all"]) assert.equal(help(word), index());
  assert.ok(tokens(index()) < 1200, String(tokens(index())));
});
test("words people try lead somewhere", () => {
  for (const word of ["picture", "image", "photo", "image.place", "alt"]) assert.match(help(word), /--at home\/hero/, word);
  assert.match(help("vbs image"), /vbs image <file>/);
  const p = app();
  assert.match(help("customers", p), /\/api\/customers/); assert.match(help("note", p), /customer_id: the number/);
  assert.throws(() => help("zebra"), /no help for "zebra"/);
});
test("a field that was asked for is kept, or the answer says why not", () => {
  const p = app(), g = new Guide(p);
  for (const type of ["text", "longtext", "textarea", "string"]) {
    g.go("table:customers");
    assert.ok(g.answer(JSON.stringify({ fields: [{ name: "name", type: "string", required: true }, { name: "notes", type, required: false }] })).ok, type);
    assert.deepEqual(fieldsOf(p, "customers"), ["name", "notes"], type);
  }
  g.go("table:customers");
  const said = g.answer(JSON.stringify({ fields: [{ name: "name", type: "string", required: true }, { name: "city", type: "string", required: false }, { name: "city", type: "text", required: false }, { name: "id", type: "integer", required: false }] })).text;
  assert.match(said, /"city" was there twice/); assert.match(said, /"id" was left out/);
  g.go("table:customers");
  assert.match(g.answer(JSON.stringify({ fields: [{ name: "name", type: "string", required: true }] })).text, /"city" was there before/);
});
test("rows are never dropped in silence", () => {
  const p = newProject(place(null), "web", false);
  new Guide(p).say("We have two machines. The Lathe costs AED 35 an hour. The Saw costs AED 40 an hour.");
  const t = table("machines", [{ name: "name", type: "string", required: true }, { name: "price", type: "decimal", required: false }]);
  const row = { name: "Lathe", price: 35 };
  assert.throws(() => readRows(p, t, Array.from({ length: 21 }, () => row)), /21 rows/);
  assert.throws(() => readRows(p, t, [row, { title: "Saw" }]), /Row 2 has no "name"/);
  const { notes } = readRows(p, t, [{ ...row, colour: "red" }, row]);
  assert.match(notes.join("\n"), /colour/); assert.match(notes.join("\n"), /kept once: Lathe/);
});
test("the app refuses what it cannot keep, and knows what of a visitor's form is left out", () => {
  const notes = table("notes", [{ name: "title", type: "string", required: true }, { name: "state", type: "choice", required: false, values: ["open", "done"] }], [{ table: "customers", field: "customer_id" }]);
  assert.throws(() => checkRecord(customers, { name: "Lina", notes: "Likes tea" }), (e: unknown) => e instanceof Refused && e.status === 400 && /no field "notes"/.test(e.message) && "notes" in e.fields);
  assert.throws(() => checkRecord(customers, { nmae: "Lina" }, true), /no field "nmae"/);
  assert.deepEqual(checkRecord(customers, { id: 3, created_at: 1, name: "Lina" }), { name: "Lina" }, "a whole row can be sent back");
  assert.deepEqual(leftOut(notes, { title: "Hello", state: "done", customer_id: 1, colour: "red", website_url: "" }, { customers, notes }).sort(), ["colour", "customer_id", "state"]);
  assert.equal(checkRecord({ ...customers, fields: [{ ...customers.fields[0]!, was: ["title"] }] }, { title: "Lina" })["name"], "Lina", "an open form still sends the old name");
  assert.deepEqual(leftOut(notes, { title: "Hello", state: "" }, { customers, notes }), []);
});
test("pictures: a folder names every file it leaves out, and a model can put one in its place", async () => {
  const p = app(), folder = place(null); mkdirSync(folder, { recursive: true });
  await sharp({ create: { width: 40, height: 30, channels: 3, background: "#888" } }).jpeg().toFile(join(folder, "fresh-bread-on-a-table.jpg"));
  for (const f of ["IMG_1.HEIC", "IMG_2.jpg"]) writeFileSync(join(folder, f), "x");
  const { added, skipped } = await addFolder(p, folder);
  assert.deepEqual(added, ["fresh-bread-on-a-table"]); assert.equal(skipped.length, 2); assert.match(whyLeft("IMG_1.HEIC"), /Save it as JPG/); assert.match(whyLeft("IMG_2.jpg"), /--alt/);
  p.savePage({ name: "home", path: "/", title: "Home", description: "Bread.", access: "guest", menu: "Home", order: 0, brandOnly: false, sections: [{ id: "split", section: "split" }] });
  p.save("src/data/home/split.json", { title: "Our bread", text: "Baked every day." });
  assert.match(help("pictures", p), /Waiting now:\n- home\/split: a clear photo/);
  const done = await use(p, "scoot_image", { file: added[0], at: "home/split" }, false);
  assert.equal(done.failed, false, done.text); assert.equal(p.content("home", "split")!["image"], added[0]);
  assert.doesNotMatch(help("pictures", p), /Waiting now/);
});
