// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { build as esbuild } from "esbuild";
import { sql as drizzleSql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { buildSite } from "../src/build.ts";
import { FIRST, applyMigrations, localD1, openApp } from "../src/dev.ts";
import { ScootError } from "../src/errors.ts";
import * as L from "../src/lists.ts";
import { HOME, type Project } from "../src/project.ts";
import { mustKnowAll, missing, pull, type AskDb } from "../src/pull.ts";
import { Refused } from "../src/refused.ts";
import { fieldName, nameOf, oneOf, type FieldType, type Kept, type TableField, type TableSpec } from "../src/spec.ts";
import { MOST, after, additions, fitColumns, inOrder, innerName, inWords, keptText, mergeKept, misfits, readAction, safeName, shotOf, sqlBetween, takesOf, tidy, turned, type Action, type Draft, type DraftField, type DraftParent } from "../src/table-core.ts";
import { live } from "../runtime/live.ts";
import * as own from "../runtime/tables.ts";
import { library, place } from "./help.ts";

const field = (name: string, type: FieldType, extra: Partial<TableField> = {}): TableField => ({ name, type, required: false, ...extra });
const table = (name: string, fields: TableField[], extra: Partial<TableSpec> = {}): TableSpec => ({ name, says: `${name} records`, fields, belongsTo: [], public: "nothing", employees: "nothing", ...extra });
const kept = (...tables: TableSpec[]): Kept => ({ tables, away: [] });
const draftField = (label: string, type: FieldType, extra: Partial<DraftField> = {}): DraftField => ({ name: null, label, type, required: false, ...extra });
const parent = (table: string, field: string, extra: Partial<DraftParent> = {}): DraftParent => ({ field, table, required: false, ...extra });
const draft = (parts: Partial<Draft> = {}): Draft => ({ name: null, label: "Things", one: "Thing", says: "", fields: [draftField("Name", "string")], belongsTo: [], both: [], public: "nothing", employees: "nothing", ...parts });
const draftOf = (t: TableSpec, change: Partial<Draft> = {}): Draft => ({
  name: t.name, label: nameOf(t), one: oneOf(t), says: t.says,
  fields: t.fields.map((f) => draftField(fieldName(f), f.type, { name: f.name, required: f.required, ...(f.values === undefined ? {} : { values: f.values }) })),
  belongsTo: t.belongsTo.map((b) => parent(b.table, b.field, { required: b.optional !== true })),
  both: [], public: t.public, employees: t.employees, ...change,
});
const save = (d: Draft): Exclude<Action, { do: "undo" }> => ({ do: "save", draft: d });
const refuses = (fn: () => unknown, status: number, message?: RegExp): Refused => {
  try { fn(); } catch (e) {
    assert.ok(e instanceof Refused, `expected Refused, got ${String(e)}`);
    const refused = e as Refused;
    assert.equal(refused.status, status);
    if (message !== undefined) assert.match(refused.message, message);
    return refused;
  }
  assert.fail("expected a refusal");
};

test("table-core: names, order, additions and SQL kinds", async (t) => {
  assert.equal(safeName("books"), "books");
  for (const bad of ["select", "user", "session", "account", "verification", "vbs_changes", "d1_migrations", "BadName", "1book", ""]) assert.throws(() => safeName(bad), ScootError);
  assert.equal(innerName("Order Items", "list", () => false), "order_items");
  assert.equal(innerName("", "field", () => false), "field");
  assert.equal(innerName("User", "field", () => false), "user_field");
  assert.equal(innerName("Session", "list", () => false), "session_list");
  assert.equal(innerName("Users", "field", () => false), "users");
  assert.equal(innerName("name", "field", (n) => n === "name"), "name_2");
  assert.equal(innerName("vbs_thing", "list", () => false), "my_vbs_thing");
  assert.equal(innerName("book_id", "field", () => false), "book_id_field");
  assert.equal(innerName("Straße", "list", () => false), "strasse");
  assert.equal(innerName("Café", "field", () => false), "cafe");

  const grand = table("grands", [field("title", "string")]);
  const parentTable = table("parents", [field("name", "string")], { belongsTo: [{ table: "grands", field: "grand_id" }] });
  const child = table("children", [field("name", "string")], { belongsTo: [{ table: "parents", field: "parent_id" }, { table: "children", field: "parent_id_self" }] });
  assert.deepEqual(inOrder([child, parentTable, grand]).map((x) => x.name), ["grands", "parents", "children"]);
  assert.throws(() => inOrder([table("a", [], { belongsTo: [{ table: "missing", field: "missing_id" }] })]), (e: unknown) => e instanceof ScootError && e.problem.code === "table.parent");
  const a = table("a", [field("name", "string")], { belongsTo: [{ table: "b", field: "b_id" }] });
  const b = table("b", [field("name", "string")], { belongsTo: [{ table: "a", field: "a_id" }] });
  assert.throws(() => inOrder([a, b]), (e: unknown) => e instanceof ScootError && e.problem.code === "table.circle");

  const before = shotOf(kept(grand));
  const nowTable = table("parents", [field("name", "string")], { belongsTo: [{ table: "grands", field: "grand_id" }] });
  const sql = additions(before, shotOf(kept(grand, nowTable)));
  assert.match(sql[0]!, /^CREATE TABLE parents \(/);
  assert.match(sql[0]!, /grand_id INTEGER REFERENCES grands\(id\)/);
  assert.match(sql[0]!, /created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP/);
  assert.ok(sql.includes("CREATE INDEX parents_grand_id ON parents (grand_id);"));
  const added = additions(shotOf(kept(grand)), shotOf({ tables: [table("grands", [field("title", "string"), field("online", "boolean")])], away: [] }));
  assert.deepEqual(added, ["ALTER TABLE grands ADD COLUMN online INTEGER;"]);
  assert.throws(() => additions(shotOf(kept(grand)), shotOf(kept(table("grands", [field("title", "integer")])))), (e: unknown) => e instanceof ScootError && e.problem.code === "table.type");

  const { sql: db } = localD1(join(place(t), "kinds.db"));
  t.after(() => db.close());
  const one = (from: FieldType, to: FieldType, value: string | number | null): unknown => {
    const bound = (from === "integer" || from === "boolean") && typeof value === "number" ? BigInt(value) : value;
    return (db.prepare(`SELECT (${turned(from, to, "v")}) AS out FROM (SELECT ? AS v)`).get(bound) as { out: unknown }).out;
  };
  assert.equal(one("string", "integer", "42"), 42);
  assert.equal(one("string", "integer", "-12"), -12);
  assert.equal(one("string", "integer", "007"), null);
  assert.equal(one("string", "integer", " 12 "), 12);
  assert.equal(one("string", "integer", "12.5"), null);
  assert.equal(one("string", "decimal", "1,50"), 1.5);
  assert.equal(one("string", "decimal", "1.50"), 1.5);
  assert.equal(one("string", "decimal", "1,200"), null);
  assert.equal(one("string", "decimal", "1.234,50"), null);
  assert.equal(one("string", "decimal", "-12.25"), -12.25);
  assert.equal(one("string", "decimal", "00.5"), null);
  assert.equal(one("string", "date", "2026-04-03"), "2026-04-03");
  assert.equal(one("string", "date", "03.04.2026"), "2026-04-03");
  assert.equal(one("string", "date", "31.02.2026"), null);
  assert.equal(one("string", "date", "03/04/2026"), null);
  assert.equal(one("string", "boolean", "Yes"), 1);
  assert.equal(one("string", "boolean", "false"), 0);
  assert.equal(one("string", "boolean", "maybe"), null);
  assert.equal(one("boolean", "string", 1), "Yes");
  assert.equal(one("boolean", "string", 0), "No");
  assert.equal(one("boolean", "integer", 1), 1);
  assert.equal(one("integer", "string", 12), "12");
  assert.equal(one("integer", "boolean", 1), 1);
  assert.equal(one("integer", "boolean", 5), null);
  assert.equal(one("decimal", "integer", 2), 2);
  assert.equal(one("decimal", "integer", 2.5), null);
  assert.equal(one("decimal", "string", 2), "2");
  assert.equal(one("decimal", "string", 1.25), "1.25");
  assert.equal(one("date", "string", "2026-04-03"), "2026-04-03");
  assert.equal(one("string", "email", "a@b.co"), "a@b.co");
  assert.equal(one("string", "email", "nope"), null);
  assert.equal(one("string", "phone", "+971 50 123 4567"), "+971 50 123 4567");
  assert.equal(one("string", "phone", "call me"), null);
  assert.equal(one("string", "choice", "red"), "red");
});

test("table-core: change descriptions, away and back, kinds, fills and wording", (t) => {
  assert.equal(keptText(tidy(kept(table("a", [field("x", "string")])))), keptText(kept(table("a", [field("x", "string")]))));
  assert.notEqual(keptText(kept(table("a", [field("x", "string")]))), keptText(kept(table("a", [field("x", "text")]))));

  const books = table("books", [field("title", "string", { required: true }), field("pages", "integer")], { label: "Books", one: "Book" });
  const loans = table("loans", [field("reader", "string")], { belongsTo: [{ table: "books", field: "book_id" }], label: "Loans", one: "Loan" });
  const start = kept(books, loans);

  const renamed = after(start, save(draftOf(books, { label: "Library books", fields: draftOf(books).fields.map((f) => (f.label === "Title" ? { ...f, label: "Book title" } : f)) }))).next;
  const renamedBooks = renamed.tables.find((x) => x.name === "books")!;
  assert.equal(renamedBooks.name, "books");
  assert.equal(renamedBooks.label, "Library books");
  assert.equal(fieldName(renamedBooks.fields[0]!), "Book title");
  assert.deepEqual(sqlBetween(start, renamed), []);
  const renameWords = inWords(start, renamed, { books: 2 }, false).map((x) => x.text).join(" ");
  assert.match(renameWords, /"Books" is now called "Library books"/);
  assert.match(renameWords, /"Title" is now called "Book title"/);

  const removed = after(start, save(draftOf(books, { fields: draftOf(books).fields.filter((f) => f.name === "title") }))).next;
  const hidden = removed.tables.find((x) => x.name === "books")!;
  assert.deepEqual(hidden.fields.map((f) => f.name), ["title"]);
  assert.deepEqual(hidden.away?.fields.map((f) => f.name), ["pages"]);
  assert.deepEqual(sqlBetween(start, removed), []);
  assert.ok(inWords(start, removed, { books: 3 }, false).some((l) => l.text.includes('"Pages" is put away')));
  const restored = after({ tables: removed.tables, away: removed.away } as Kept, save(draftOf(hidden, { fields: [...draftOf(hidden).fields, draftField("Pages", "integer", { name: "pages" })] }))).next;
  assert.deepEqual(restored.tables.find((x) => x.name === "books")!.fields.map((f) => f.name), ["title", "pages"]);
  assert.equal(restored.tables.find((x) => x.name === "books")!.away, undefined);

  const parked = after(start, { do: "away", table: "books" });
  assert.deepEqual(parked.next.tables.map((x) => x.name), ["loans"]);
  assert.equal(parked.next.tables[0]!.belongsTo.length, 0);
  assert.equal(parked.next.tables[0]!.away?.belongsTo[0]?.with, true);
  assert.deepEqual(parked.next.away.map((x) => x.name), ["books"]);
  assert.ok(inWords(start, parked.next, { books: 2, loans: 1 }, false).some((l) => l.text.includes('"Books" is put away') && l.text.includes("Its 2 records stay")));
  const returned = after(parked.next, { do: "back", table: "books" });
  assert.deepEqual(returned.next.tables.map((x) => x.name), ["loans", "books"]);
  assert.equal(returned.next.tables.find((x) => x.name === "loans")!.belongsTo[0]?.table, "books");
  assert.equal(returned.next.tables.find((x) => x.name === "loans")!.belongsTo[0]?.with, undefined);
  assert.ok(inWords(parked.next, returned.next, { books: 2, loans: 1 }, false).some((l) => l.text.includes('"Books" comes back, with all its 2 records.')));

  const stringPages = table("books", [field("title", "string"), field("pages", "string")]);
  const changed = after(kept(stringPages), save(draftOf(stringPages, { fields: draftOf(stringPages).fields.map((f) => (f.name === "pages" ? { ...f, type: "integer" } : f)) })));
  const newPages = changed.next.tables.find((x) => x.name === "books")!.fields.find((f) => f.name !== "title")!;
  assert.equal(newPages.name, "pages_2");
  assert.deepEqual(newPages.was, ["pages"]);
  assert.deepEqual(changed.next.tables.find((x) => x.name === "books")!.away?.fields.map((f) => f.name), ["pages"]);
  const take = takesOf(kept(stringPages), changed.next)[0]!;
  assert.equal(take.from.name, "pages");
  assert.equal(take.from.type, "string");
  assert.equal(take.to.name, "pages_2");
  assert.equal(take.to.type, "integer");
  const changeSql = sqlBetween(kept(stringPages), changed.next);
  assert.ok(changeSql.some((s) => s.startsWith("ALTER TABLE books ADD COLUMN pages_2 INTEGER")));
  assert.ok(changeSql.some((s) => s.startsWith("UPDATE books SET pages_2 = CASE")));
  assert.ok(inWords(kept(stringPages), changed.next, { books: 4 }, false).some((l) => l.text.includes('"Pages" changes from "Short text" to "Whole number". Its values come along.')));

  // A field that was put away keeps its values. Bringing it back with another kind still converts and checks them.
  const withAway = kept(table("books", [field("title", "string")], { away: { fields: [field("year", "string")], belongsTo: [] } }));
  const backAsKind = after(withAway, save(draftOf(withAway.tables[0]!, { fields: [...draftOf(withAway.tables[0]!).fields, draftField("Year", "integer", { name: "year" })] })));
  const hiddenTake = takesOf(withAway, backAsKind.next)[0]!;
  assert.equal(hiddenTake.from.name, "year");
  assert.equal(hiddenTake.from.type, "string");
  assert.equal(hiddenTake.to.name, "year_2");
  assert.equal(hiddenTake.to.type, "integer");
  assert.ok(sqlBetween(withAway, backAsKind.next).some((s) => s.startsWith("UPDATE books SET year_2 = CASE")));
  assert.ok(inWords(withAway, backAsKind.next, { books: 1 }, false).some((l) => l.text.includes('"Year" comes back, with its values.')));

  // Same storage kind (text to email) keeps the column name but still has to check every present value.
  const emails = table("people", [field("contact", "string")]);
  const asEmail = after(kept(emails), save(draftOf(emails, { fields: draftOf(emails).fields.map((f) => ({ ...f, type: "email" })) }))).next;
  const sameColumn = takesOf(kept(emails), asEmail)[0]!;
  assert.deepEqual([sameColumn.from.name, sameColumn.from.type, sameColumn.to.name, sameColumn.to.type], ["contact", "string", "contact", "email"]);
  assert.deepEqual(sqlBetween(kept(emails), asEmail), []);

  const choiceTable = table("books", [field("tag", "string")]);
  const asChoice = after(kept(choiceTable), save(draftOf(choiceTable, { fields: draftOf(choiceTable).fields.map((f) => ({ ...f, type: "choice", values: ["red", "blue"] })) }))).next;
  const choiceTake = takesOf(kept(choiceTable), asChoice)[0]!;
  const miss = misfits(choiceTake);
  assert.equal(miss.choices, JSON.stringify(["red", "blue"]));
  const { sql: db } = localD1(join(place(t), "misfits.db"));
  try {
    db.exec("CREATE TABLE books (tag TEXT); INSERT INTO books VALUES ('red'),('green'),(NULL);");
    const n = (db.prepare(`SELECT count(*) AS n ${miss.from}`).get(miss.choices) as { n: number }).n;
    assert.equal(n, 1);
  } finally { db.close(); }

  const notes = table("notes", [field("title", "string")]);
  const withRequired = draftOf(notes, { fields: [...draftOf(notes).fields, draftField("Summary", "string", { required: true, fill: { value: "New" } }), draftField("Author", "string", { required: true, fill: { empty: true } })] });
  const filled = after(kept(notes), save(withRequired));
  assert.deepEqual(filled.fills, [{ column: "summary", fill: { value: "New" } }, { column: "author", fill: { empty: true } }]);
  assert.equal(filled.next.tables[0]!.fields.find((f) => f.name === "summary")!.required, true);

  const tags = table("tags", [field("title", "string")], { public: "read" });
  const open = table("books", [field("title", "string")], { public: "read" });
  const linked = after(kept(open, tags), save(draft({ name: null, label: "Notes", fields: [draftField("Body", "text")], both: ["books", "tags"], public: "read" })));
  assert.ok(linked.next.tables.some((t) => t.name === "notes_books" && t.fields.length === 0));
  assert.ok(linked.next.tables.some((t) => t.name === "notes_tags" && t.fields.length === 0));
  const note = linked.next.tables.find((t) => t.name === "notes")!;
  assert.equal(note.fields.length, 1);
  assert.equal(note.belongsTo.length, 0);
  const labels = after(kept(open, tags), save(draft({ name: null, label: "Labels", fields: [draftField("Body", "text")], both: ["books"], public: "read" })));
  const pair = labels.next.tables.find((t) => t.name === "labels_books")!;
  assert.deepEqual(pair.belongsTo.map((b) => b.table).sort(), ["books", "labels"]);
  assert.equal(pair.public, "read");

  // Three-way merge keeps what both sides changed.
  const base = table("books", [field("title", "string")]);
  const before = kept(base);
  const theirs = kept(table("books", [field("title", "string"), field("isbn", "string")], { label: "Library" }));
  const mine = kept(table("books", [field("title", "string"), field("shelf", "integer")]));
  const merged = mergeKept(before, theirs, mine).tables[0]!;
  assert.equal(merged.label, "Library");
  assert.deepEqual(merged.fields.map((f) => f.name), ["title", "isbn", "shelf"]);

  const fit = table("books", [field("title_2", "string", { was: ["title"] }), field("pages", "integer", { required: true })], { belongsTo: [{ table: "authors", field: "author_id", optional: true }], away: { fields: [field("old", "string")], belongsTo: [] } });
  assert.deepEqual(fitColumns(fit, ["title", "old", "pages"], false, false), ["title_2", "pages"]);
  assert.deepEqual(fitColumns(fit, [], true, false), ["pages"]);
  assert.deepEqual(fitColumns(fit, [], false, false), ["title_2"]);
  assert.deepEqual(fitColumns(table("pairs", [], { belongsTo: [{ table: "a", field: "a_id" }, { table: "b", field: "b_id" }] }), [], false, false), ["a_id"]);

  // Validation of the shape sent by the panel.
  refuses(() => readAction({ do: "explode" }), 400);
  refuses(() => readAction({ do: "save", draft: { label: "", fields: [] } }), 400, /name/);
  refuses(() => readAction({ do: "save", draft: { label: "X", fields: [{ label: "A", type: "wrong" }] } }), 400);
  const duplicate = refuses(() => readAction({ do: "save", draft: { label: "X", fields: [{ label: "A", type: "string" }, { label: "a", type: "text" }] } }), 400);
  assert.ok(duplicate.fields["field-1"]);
  refuses(() => readAction({ do: "save", draft: { label: "X", fields: [{ label: "A", type: "choice", values: ["one"] }] } }), 400);
  refuses(() => readAction({ do: "save", draft: { label: "X", fields: Array.from({ length: MOST.fields + 1 }, (_, i) => ({ label: `F${i}`, type: "string" })) } }), 400);
  refuses(() => readAction({ do: "save", draft: { label: "X", fields: [{ label: "A", type: "string" }] }, rows: Array.from({ length: MOST.rows + 1 }, () => []) }), 400);
  refuses(() => readAction({ do: "save", draft: { label: "X", fields: [{ label: "A", type: "string" }], belongsTo: Array.from({ length: 11 }, () => ({ field: null, table: "books" })) } }), 400);
  const cleaned = readAction({ do: "save", draft: { label: "X", public: "evil", employees: "evil", fields: [{ label: "A", type: "string" }], rows: [] } }) as Extract<Action, { do: "save" }>;
  assert.deepEqual([cleaned.draft.public, cleaned.draft.employees], ["nothing", "nothing"]);
  assert.equal("rows" in cleaned, false);
  assert.deepEqual(readAction({ do: "undo" }), { do: "undo" });

  const booksKept = kept(table("books", [field("title", "string")], { label: "Books" }), table("loans", [field("reader", "string")], { label: "Loans", belongsTo: [{ table: "books", field: "book_id" }] }));
  refuses(() => after(booksKept, save(draft({ label: "books", fields: [draftField("Name", "string")] }))), 400, /already is a list/);
  refuses(() => after(booksKept, save(draft({ name: "missing", label: "Missing" }))), 404);
  refuses(() => after(booksKept, save(draft({ name: "books", label: "Books", fields: [] }))), 400, /at least one field/);
  refuses(() => after(booksKept, save(draft({ name: "books", label: "Books", fields: [draftField("Name", "string", { name: "gone" })] }))), 400);
  refuses(() => after(booksKept, save(draft({ name: "books", label: "Books", fields: [draftField("Name", "string")], belongsTo: [parent("missing", null as unknown as string)] }))), 400);
  refuses(() => after(booksKept, { do: "back", table: "books" }), 404);
  refuses(() => after(booksKept, { do: "away", table: "missing" }), 404);
  refuses(() => after(kept(table("a", [field("x", "string")], { label: "A" }), table("b", [field("x", "string")], { label: "B", belongsTo: [{ table: "a", field: "a_id" }] })), save(draft({ name: "a", label: "A", fields: [draftField("X", "string", { name: "x" })], belongsTo: [parent("b", null as unknown as string)] }))), 400, /circle/);

  const wideFields = Array.from({ length: 40 }, (_, i) => field(`f${i}`, "string"));
  const wideAway = Array.from({ length: 51 }, (_, i) => field(`old${i}`, "string"));
  refuses(() => after(kept(table("wide", wideFields, { away: { fields: wideAway, belongsTo: [] } })), save(draft({ name: "wide", label: "Wide", fields: wideFields.map((f) => draftField(f.name, "string", { name: f.name })) }))), 400, /too many fields/);

  const manyTables = kept(...Array.from({ length: MOST.tables }, (_, i) => table(`list${i}`, [field("name", "string")], { label: `List ${i}`, one: `Item ${i}` })));
  refuses(() => after(manyTables, save(draft({ label: "One more", fields: [draftField("Name", "string")] }))), 400, /at most 40 lists/);

  const cycleBase = kept(
    table("a", [field("name", "string")], { label: "A" }),
    table("b", [field("name", "string")], { label: "B", belongsTo: [{ table: "a", field: "a_id" }] }),
  );
  refuses(() => after(cycleBase, save(draftOf(cycleBase.tables[0]!, { belongsTo: [parent("b", null as unknown as string)] }))), 400);
});

test("lists: reading cells, encodings, dates, numbers, kinds, understanding and CSV", () => {
  assert.deepEqual(L.readCells("Name\tAge\nAnn\t20\n"), [["Name", "Age"], ["Ann", "20"]]);
  assert.deepEqual(L.readCells("Name;Price\nA;1,50\n"), [["Name", "Price"], ["A", "1,50"]]);
  assert.deepEqual(L.readCells("\uFEFFName,Note\r\n\"Smith, John\",\"Line1\nLine2\"\r\n\"He said \"\"hi\"\"\",ok\r\n"), [["Name", "Note"], ["Smith, John", "Line1\nLine2"], ['He said "hi"', "ok"]]);
  assert.deepEqual(L.readCells("'=SUM(A1),'+1,'hello,plain\n"), [["=SUM(A1)", "+1", "'hello", "plain"]]);
  assert.deepEqual(L.readCells("\n\nA,,\n,,\nB,x,\n"), [["A", ""], ["B", "x"]]);

  const utf8 = new TextEncoder().encode("Grüße مرحبا");
  assert.equal(L.decode(utf8), "Grüße مرحبا");
  assert.equal(L.decode(new Uint8Array([0xef, 0xbb, 0xbf, 0x41])), "A");
  assert.equal(L.decode(new Uint8Array([0x80, 0xe9])), "€é");
  assert.equal(L.decode(new Uint8Array([0xff, 0xfe, 0x41, 0x00, 0xc4, 0x00])), "AÄ");
  assert.equal(L.decode(new Uint8Array([0xfe, 0xff, 0x00, 0x41, 0x00, 0xc4])), "AÄ");

  assert.equal(L.dateOf("2026-04-03T12:30:00Z", "day"), "2026-04-03");
  assert.equal(L.dateOf("2026-04-03 12:30", "day"), "2026-04-03");
  assert.equal(L.dateOf("03.04.2026", "month"), "2026-04-03");
  assert.equal(L.dateOf("03/04/2026", "day"), "2026-04-03");
  assert.equal(L.dateOf("03/04/2026", "month"), "2026-03-04");
  assert.equal(L.dateOf("2026/4/3", "day"), "2026-04-03");
  assert.equal(L.dateOf("03/04/26", "day"), "2026-04-03");
  assert.equal(L.dateOf("3 Apr 2026", "day"), "2026-04-03");
  assert.equal(L.dateOf("3-Apr-26", "day"), "2026-04-03");
  assert.equal(L.dateOf("Apr 3, 2026", "day"), "2026-04-03");
  assert.equal(L.dateOf("2026-02-30", "day"), null);
  assert.equal(L.dateOf("31/04/2026", "day"), null);
  assert.equal(L.dateOf("not a date", "day"), null);
  assert.deepEqual([L.dateStyle(["03/04/2026", "13/04/2026"]), L.dateStyle(["03/04/2026", "03/13/2026"]), L.dateStyle(["03/04/2026", "04/05/2026"]), L.dateStyle([])], ["day", "month", "both", "day"]);

  assert.equal(L.numberOf("$1,234.50"), 1234.5);
  assert.equal(L.numberOf("AED 90"), 90);
  assert.equal(L.numberOf("90 AED"), 90);
  assert.equal(L.numberOf("€ 12,5"), 12.5);
  assert.equal(L.numberOf("12,5 €"), 12.5);
  assert.equal(L.numberOf("1 234,56"), 1234.56);
  assert.equal(L.numberOf("1.234,56"), 1234.56);
  assert.equal(L.numberOf("1.234.567"), 1234567);
  assert.equal(L.numberOf("1234,56"), 1234.56);
  assert.equal(L.numberOf("-12.5"), -12.5);
  assert.equal(L.numberOf("007"), 7);
  assert.equal(L.numberOf("12px"), null);
  assert.equal(L.numberOf("1e5"), null);
  assert.equal(L.numberOf(""), null);

  assert.equal(L.cellAs("", "string", "day"), null);
  for (const yes of ["yes", "YES", "true", "1", "ja", "oui"]) assert.equal(L.cellAs(yes, "boolean", "day"), true, yes);
  for (const no of ["no", "false", "0", "nein", "non"]) assert.equal(L.cellAs(no, "boolean", "day"), false, no);
  assert.equal(L.cellAs("maybe", "boolean", "day"), "maybe");
  assert.equal(L.cellAs("03/04/2026", "date", "month"), "2026-03-04");
  assert.equal(L.cellAs("nope", "date", "day"), "nope");
  assert.equal(L.cellAs("1,50", "decimal", "day"), 1.5);
  assert.equal(L.cellAs("x", "integer", "day"), "x");
  assert.equal(L.cellAs("BLUE", "choice", "day", ["red", "blue"]), "blue");
  assert.equal(L.cellAs("green", "choice", "day", ["red", "blue"]), "green");
  assert.equal(L.cellAs("  hi  ", "string", "day"), "hi");

  assert.equal(L.kindOf("Email", ["a@b.co", "C@D.AE"], false).type, "email");
  assert.equal(L.kindOf("Phone", ["+971 50 123 4567", "050 123 4567"], false).type, "phone");
  assert.equal(L.kindOf("Answer", ["yes", "No", "true"], false).type, "boolean");
  assert.equal(L.kindOf("Birthday", ["03.04.2026", "2027-01-01"], false).type, "date");
  assert.deepEqual(L.kindOf("Code", ["007", "12"], false), { type: "string" });
  assert.deepEqual(L.kindOf("Pages", ["12", "345"], false), { type: "integer" });
  assert.deepEqual(L.kindOf("Price", ["12", "90"], false), { type: "decimal" });
  assert.deepEqual(L.kindOf("Total", ["12,5", "90"], false), { type: "decimal" });
  assert.deepEqual(L.kindOf("Notes", ["short", "a".repeat(121)], false), { type: "text" });
  assert.deepEqual(L.kindOf("State", ["in", "out", "in", "out", "in", "out", "in", "out"], true), { type: "string" });
  assert.deepEqual(L.kindOf("State", ["in", "out", "in", "out", "in", "out", "in", "out"], false), { type: "choice", values: ["in", "out"] });
  assert.deepEqual(L.kindOf("Name", [], false), { type: "string" });

  const cells = [
    ["Customer", "Email", "Price", "When"],
    ["Ann", "ann@mail.com", "12,50", "03/04/2026"],
    ["Bob", "bob@mail.com", "4", "03/13/2026"],
  ];
  const read = L.understand(cells);
  assert.equal(read.named, true);
  assert.deepEqual(read.columns.map((c) => c.label), ["Customer", "Email", "Price", "When"]);
  assert.deepEqual(read.columns.map((c) => c.type), ["string", "email", "decimal", "date"]);
  assert.equal(read.columns[0]!.required, true);
  assert.equal(read.style, "month");
  assert.deepEqual(read.rows, cells.slice(1));
  const noHeader = L.understand([["Ann", "ann@mail.com"], ["Bob", "bob@mail.com"]], false);
  assert.equal(noHeader.named, false);
  assert.deepEqual(noHeader.columns.map((c) => c.label), ["Field 1", "Field 2"]);
  assert.equal(noHeader.columns[0]!.required, true);
  const blanks = L.understand([["Customer", "Customer", "Email"], ["Ann", "x", "a@b.co"], ["Bob", "", "c@d.co"]], true);
  assert.deepEqual(blanks.columns.map((c) => c.label), ["Customer", "Customer 2", "Email"]);
  assert.deepEqual(blanks.columns.map((c) => c.required), [true, false, false]);
  const missing = L.understand([["Customer", "Email"], ["Ann", "a@b.co"], ["", "c@d.co"]], true);
  assert.equal(missing.columns[0]!.required, false);

  const csv = L.asCsv([
    ["Name", "Formula", "Note", "Number", "Null"],
    ["Ann", "=1+1", 'He said "hi"\nnext', -5, null],
    ["Bob", "+2", "a,b;c", 3.5, "x"],
  ]);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.endsWith("\r\n"));
  assert.ok(csv.includes("'=1+1"));
  assert.ok(csv.includes("'+2"));
  assert.ok(csv.includes('"He said ""hi""\nnext"'));
  assert.ok(csv.includes('-5,'));
  assert.ok(csv.includes("a,b;c\"") || csv.includes('"a,b;c"'));
  assert.deepEqual(L.readCells(csv), [
    ["Name", "Formula", "Note", "Number", "Null"],
    ["Ann", "=1+1", 'He said "hi"\nnext', "-5", ""],
    ["Bob", "+2", "a,b;c", "3.5", "x"],
  ]);
});

test("runtime: table routes, check, change, undo, stale views and relations", async (t) => {
  const { p } = library(place(t), 1);
  await buildSite(p);
  const app = await openApp(p);
  t.after(() => app.close());
  const ORIGIN = "http://localhost:4600";
  function browser() {
    const jar = new Map<string, string>();
    return async (path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}) => {
      const r = await app.handle(new Request(ORIGIN + path, { method, redirect: "manual", headers: { origin: ORIGIN, ...(body === undefined ? {} : { "content-type": "application/json" }), ...(jar.size === 0 ? {} : { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") }), ...headers }, ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }) }));
      for (const c of r.headers.getSetCookie()) { const [pair = ""] = c.split(";"); const at = pair.indexOf("="); if (/max-age=0/i.test(c) || pair.slice(at + 1) === "") jar.delete(pair.slice(0, at)); else jar.set(pair.slice(0, at), pair.slice(at + 1)); }
      const text = await r.text();
      return { status: r.status, text, headers: r.headers, json: () => JSON.parse(text) as any };
    };
  }
  const admin = browser(), admin2 = browser(), staff = browser(), visitor = browser();
  const login = async (b: ReturnType<typeof browser>, email: string, password: string) => assert.equal((await b("/admin/api/login", "POST", { email, password })).status, 200);
  const newPassword = async (b: ReturnType<typeof browser>, oldPassword: string, password: string) => assert.equal((await b("/admin/api/password", "POST", { old: oldPassword, password })).status, 200);
  await login(admin, FIRST.email, FIRST.password);
  await newPassword(admin, FIRST.password, "a good long password");
  await login(admin2, FIRST.email, "a good long password");
  assert.equal((await admin("/admin/api/people", "POST", { name: "Noor", email: "noor@blueshelf.ae", role: "employee", password: "first password" })).status, 201);
  await login(staff, "noor@blueshelf.ae", "first password");
  await newPassword(staff, "first password", "second password");

  const stampOf = async (b = admin): Promise<string> => (await b("/admin/api/tables")).json().stamp as string;
  const check = async (stamp: string, action: unknown, b = admin) => b("/admin/api/tables/check", "POST", { stamp, action });
  const change = async (stamp: string, action: unknown, b = admin) => b("/admin/api/tables/change", "POST", { stamp, action });

  // only a signed-in admin may change tables
  const start = await admin("/admin/api/tables");
  assert.equal(start.status, 200);
  const startJson = start.json();
  const stamp0 = startJson.stamp as string;
  assert.ok(Array.isArray(startJson.tables) && startJson.tables.length >= 3);
  assert.equal((await visitor("/admin/api/tables")).status, 401);
  assert.equal((await staff("/admin/api/tables")).status, 403);

  // check and apply a new list, with validation and access rules
  const notesDraft: Draft = draft({
    label: "Notes", one: "Note", says: "A note for the team.",
    fields: [
      draftField("Title", "string", { required: true }),
      draftField("Body", "text"),
      draftField("Done", "boolean"),
      draftField("Due", "date"),
      draftField("Code", "string"),
    ],
  });
  const actionNew = save(notesDraft);
  const checkNew = await check(stamp0, actionNew);
  assert.equal(checkNew.status, 200);
  const checkedNew = checkNew.json();
  assert.equal(checkedNew.name, "notes");
  assert.equal(checkedNew.stops.length, 0);
  assert.equal(checkedNew.asks.length, 0);
  assert.match(checkedNew.sql, /CREATE TABLE notes/);
  assert.ok(checkedNew.lines.some((l: any) => l.text.includes('A new list "Notes"')));
  assert.equal((await change(stamp0, actionNew, staff)).status, 403);
  assert.equal((await change(stamp0, actionNew, visitor)).status, 401);
  const made = await change(stamp0, actionNew);
  assert.equal(made.status, 200);
  assert.equal(made.json().name, "notes");
  const stamp1 = await stampOf();
  assert.notEqual(stamp1, stamp0);
  assert.deepEqual((await admin("/api/notes")).json(), { rows: [], total: 0, names: {} });
  assert.equal((await visitor("/api/notes")).status, 401);
  assert.equal((await staff("/api/notes")).status, 403);
  const note = await admin("/api/notes", "POST", { title: "First", body: "Hello", done: true, due: "2027-02-20", code: "42" });
  assert.equal(note.status, 200);
  assert.equal(note.json().title, "First");
  assert.equal(note.json().done, true);
  assert.equal((await admin("/api/notes", "POST", { title: "", due: "9999-99-99" })).status, 400);
  const badDate = await admin("/api/notes", "POST", { title: "Second", due: "9999-99-99" });
  assert.equal(badDate.status, 400);
  assert.match(badDate.json().fields.due, /Write a date/);
  assert.equal((await admin("/api/notes/999", "GET")).status, 404);
  assert.equal((await admin("/api/notes?page=bad&size=bad")).status, 200);

  // must-fill for records that already exist, and fills
  const currentNotes = async (): Promise<TableSpec> => (await admin("/admin/api/tables")).json().tables.find((x: any) => x.name === "notes");
  const addRequired = async (stamp: string, withFill: boolean) => {
    const t = await currentNotes();
    const fields = draftOf(t).fields.concat(draftField("Summary", "string", { required: true, ...(withFill ? { fill: { value: "From the panel" } } : {}) }));
    return draftOf(t, { fields });
  };
  const askDraft = await addRequired(stamp1, false);
  const askCheck = (await check(stamp1, save(askDraft))).json();
  assert.equal(askCheck.asks.length, 1);
  assert.equal(askCheck.asks[0].column, "summary");
  assert.equal(askCheck.asks[0].records, 1);
  assert.equal((await change(stamp1, save(askDraft))).status, 400);
  const fillDraft = await addRequired(stamp1, true);
  const fillCheck = (await check(stamp1, save(fillDraft))).json();
  assert.equal(fillCheck.asks.length, 0);
  assert.ok(fillCheck.lines.some((l: any) => l.text.includes('1 record gets what you chose for "Summary".')));
  assert.equal((await change(stamp1, save(fillDraft))).status, 200);
  const stamp2 = await stampOf();
  assert.equal((await admin("/api/notes")).json().rows[0].summary, "From the panel");
  assert.equal((await admin("/api/notes", "POST", { title: "Later" })).status, 400);

  // two admins at once: the second has a stale stamp and is told to look again
  const addNoteField = async (d: DraftField): Promise<Draft> => { const t = await currentNotes(); return draftOf(t, { fields: draftOf(t).fields.concat(d) }); };
  const firstDraft = await addNoteField(draftField("Pinned", "boolean"));
  const secondDraft = await addNoteField(draftField("Colour", "choice", { values: ["red", "blue"] }));
  const stale = await change(stamp2, save(firstDraft), admin);
  assert.equal(stale.status, 200);
  const stamp3 = await stampOf(admin2);
  assert.notEqual(stamp3, stamp2);
  const late = await change(stamp2, save(secondDraft), admin2);
  assert.equal(late.status, 409);
  assert.match(late.json().error, /changed the lists in the meantime/);
  const secondFresh = await addNoteField(draftField("Colour", "choice", { values: ["red", "blue"] }));
  assert.equal((await change(stamp3, save(secondFresh), admin2)).status, 200);
  const stamp4 = await stampOf();

  // bad values stop a change of kind, and save reports what does not fit
  const noteId = note.json().id as number;
  assert.equal((await admin(`/api/notes/${noteId}`, "PUT", { code: "A1" })).status, 200);
  const withCodeBad = await currentNotes();
  assert.equal(withCodeBad.fields.find((f) => f.name === "code")?.type, "string");
  const badKindDraft = draftOf(withCodeBad, { fields: draftOf(withCodeBad).fields.map((f) => (f.name === "code" ? { ...f, type: "integer" } : f)) });
  const badKind = (await check(stamp4, save(badKindDraft))).json();
  assert.equal(badKind.stops.length, 1);
  assert.match(badKind.stops[0].text, /1 of 1 record says something that does not fit/);
  assert.deepEqual(badKind.stops[0].examples, ["A1"]);
  assert.equal((await change(stamp4, save(badKindDraft))).status, 400);
  assert.equal((await admin(`/api/notes/${noteId}`, "PUT", { code: "42" })).status, 200);

  // A put away field keeps its values. Bringing it back with another kind checks those values (rather than silently creating an empty column).
  const putCodeAway = draftOf(await currentNotes(), { fields: draftOf(await currentNotes()).fields.filter((f) => f.name !== "code") });
  assert.equal((await change(stamp4, save(putCodeAway))).status, 200);
  const stamp5 = await stampOf();
  const restoreAsEmail = draftOf(await currentNotes(), { fields: draftOf(await currentNotes()).fields.concat(draftField("Code", "email", { name: "code" })) });
  const hiddenCheck = (await check(stamp5, save(restoreAsEmail))).json();
  assert.equal(hiddenCheck.stops.length, 1);
  assert.match(hiddenCheck.stops[0].text, /does not fit/);
  assert.equal((await change(stamp5, save(restoreAsEmail))).status, 400);
  const restoreAsInteger = draftOf(await currentNotes(), { fields: draftOf(await currentNotes()).fields.concat(draftField("Code", "integer", { name: "code" })) });
  const converted = await change(stamp5, save(restoreAsInteger));
  assert.equal(converted.status, 200);
  const stamp6 = await stampOf();
  const convertedRow = (await admin("/api/notes")).json().rows[0];
  assert.equal(convertedRow.code_2, 42);
  // an old form that still sends the old field name keeps working
  assert.equal((await admin(`/api/notes/${convertedRow.id}`, "PUT", { code: "43" })).json().code_2, 43);

  // undo newest change, and undo with a stale stamp refused
  const list6 = (await admin("/admin/api/tables")).json();
  assert.equal(list6.changes[0].undo, true);
  assert.equal(list6.changes.slice(1).every((x: any) => x.undo === false), true);
  const undoAction = { do: "undo" };
  assert.equal((await change(stamp5, undoAction)).status, 409);
  const undo = await change(stamp6, undoAction);
  assert.equal(undo.status, 200);
  const afterUndo = await currentNotes();
  assert.equal(afterUndo.fields.some((f) => f.name === "code" || f.name === "code_2"), false);
  assert.ok(afterUndo.away?.fields.some((f) => f.name === "code" || f.name === "code_2"));
  const stamp7 = await stampOf();
  assert.equal((await change(stamp7, undoAction)).status, 200);
  const afterSecondUndo = await currentNotes();
  assert.ok(afterSecondUndo.fields.some((f) => f.name === "code_2"));
  assert.equal(afterSecondUndo.away?.fields.some((f) => f.name === "code"), true);

  // a list can be put away and brought back with its records
  const stamp8 = await stampOf();
  const parked = await change(stamp8, { do: "away", table: "notes" });
  assert.equal(parked.status, 200);
  const stamp9 = await stampOf();
  const list9 = (await admin("/admin/api/tables")).json();
  assert.equal(list9.tables.some((x: any) => x.name === "notes"), false);
  assert.deepEqual(list9.away.map((x: any) => x.name), ["notes"]);
  assert.equal(list9.away[0].total, 1);
  assert.equal((await admin("/api/notes")).status, 404);
  assert.equal((await change(stamp9, { do: "back", table: "notes" })).status, 200);
  const stamp10 = await stampOf();
  assert.equal((await admin("/api/notes")).json().total, 1);

  // a required field added empty stays null for existing records until edited
  const emptyDraft = draftOf(await currentNotes(), { fields: draftOf(await currentNotes()).fields.concat(draftField("Reviewer", "string", { required: true, fill: { empty: true } })) });
  const emptyCheck = (await check(stamp10, save(emptyDraft))).json();
  assert.ok(emptyCheck.lines.some((l: any) => /no "Reviewer" yet\./.test(l.text)));
  assert.equal((await change(stamp10, save(emptyDraft))).status, 200);
  const stamp11 = await stampOf();
  assert.equal((await admin("/api/notes")).json().rows[0].reviewer, null);

  // CSV export escapes formulas and shows yes/no and labels
  const formula = await admin("/api/notes", "POST", { title: "=SUM(A1)", summary: "ok", reviewer: "Noor", done: true });
  assert.equal(formula.status, 200);
  const csv = await admin("/admin/api/tables/notes/csv");
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get("content-type")!, /text\/csv/);
  assert.ok(csv.text.startsWith("Number,Title,"));
  assert.ok(csv.text.includes("Number,Title,"));
  assert.deepEqual(L.readCells(csv.text)[2]![1], "=SUM(A1)");
  assert.equal(L.readCells(csv.text)[1]!.includes("Yes"), true);
  assert.equal((await staff("/admin/api/tables/notes/csv")).status, 404);
  assert.equal((await admin("/admin/api/tables/missing/csv")).status, 404);

  // CSV rows brought in with a new list: all or none, errors per row
  const stamp12 = await stampOf();
  const importDraft = draft({
    label: "Visitors", fields: [draftField("Name", "string", { required: true }), draftField("Age", "integer"), draftField("Coming", "boolean")],
  });
  const badRows = { ...save(importDraft), rows: [["Ann", "30", true], ["Bob", "not a number", "maybe"], ["", "4", false]] } as any;
  const badImport = (await check(stamp12, badRows)).json();
  assert.equal(badImport.wrongTotal, 2);
  assert.equal(badImport.wrongRows.length >= 2, true);
  assert.equal(badImport.wrongTotal > 0, true);
  assert.equal((await change(stamp12, badRows)).status, 400);
  const goodRows = { ...save(importDraft), rows: [["Ann", "30", true], ["Bob", "4", false], ["Céline", null, null]] } as any;
  assert.equal((await change(stamp12, goodRows)).status, 200);
  const stamp13 = await stampOf();
  const visitors = (await admin("/api/visitors")).json();
  assert.equal(visitors.total, 3);
  assert.deepEqual(visitors.rows.map((r: any) => [r.name, r.age, r.coming]), [["Céline", null, false], ["Bob", 4, false], ["Ann", 30, true]]);
  assert.equal((await admin("/api/visitors?q=%25")).json().total, 3);
  assert.equal((await admin("/api/visitors?page=1&size=2")).json().rows.length, 2);
  assert.equal((await admin("/api/visitors?page=not-a-number&size=not-a-number")).status, 200);

  // a hidden relation still blocks removing the record it points at
  const stamp14 = await stampOf();
  const childDraft = draft({ label: "Ratings", fields: [draftField("Stars", "integer", { required: true })], belongsTo: [parent("notes", null as unknown as string, { required: true })] });
  assert.equal((await change(stamp14, save(childDraft))).status, 200);
  // a list made here that visitors may read does not tell them what a closed list says
  const openDraft = draft({ label: "Praises", public: "read", fields: [draftField("Stars", "integer", { required: true })], belongsTo: [parent("notes", null as unknown as string, { required: true })] });
  assert.equal((await change(await stampOf(), save(openDraft))).status, 200);
  const hidden = (await admin("/api/notes")).json().rows[0];
  assert.equal((await admin("/api/praises", "POST", { stars: 5, note_id: hidden.id })).status, 200);
  assert.deepEqual((await visitor("/api/praises")).json().names, {});
  assert.ok(Object.keys((await admin("/api/praises")).json().names).includes("note_id"));
  assert.equal((await admin(`/api/praises/${(await admin("/api/praises")).json().rows[0].id}`, "DELETE")).status, 200);
  const stamp15 = await stampOf();
  const rating = await admin("/api/ratings", "POST", { stars: 5, note_id: visitors.rows[0].id + 1000 });
  assert.equal(rating.status, 400);
  const noteRow = (await admin("/api/notes")).json().rows[0];
  const okRating = await admin("/api/ratings", "POST", { stars: 5, note_id: noteRow.id });
  assert.equal(okRating.status, 200);
  assert.equal((await admin(`/api/notes/${noteRow.id}`, "DELETE")).status, 409);
  assert.equal((await change(stamp15, { do: "away", table: "ratings" })).status, 200);
  const stamp16 = await stampOf();
  assert.equal((await admin(`/api/notes/${noteRow.id}`, "DELETE")).status, 409, "a relation that was put away still blocks it");
  assert.equal((await change(stamp16, { do: "back", table: "ratings" })).status, 200);
  const stamp17 = await stampOf();
  assert.equal((await admin(`/api/ratings/${okRating.json().id}`, "DELETE")).status, 200);
  assert.equal((await admin(`/api/notes/${noteRow.id}`, "DELETE")).status, 200);
  void stamp13;
});

test("runtime: stale view retries on the D1 batch guard and fresh required fields", async (t) => {
  const dir = place(t);
  const { d1, sql } = localD1(join(dir, "guard.db"));
  t.after(() => sql.close());
  sql.exec(`
    CREATE TABLE vbs_changes (number INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, what TEXT NOT NULL, sql TEXT NOT NULL, before TEXT NOT NULL, after TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE books (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, isbn TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
  `);
  const db = drizzle(d1 as any) as any;
  const baseBook = table("books", [field("title", "string")]);
  const withIsbn = table("books", [field("title", "string"), field("isbn", "string", { required: true })]);
  const keptA = kept(baseBook);
  const keptB = kept(withIsbn);
  const now = Date.now();
  sql.prepare("INSERT INTO vbs_changes (number, name, what, sql, before, after, who, at) VALUES (1, ?, ?, ?, ?, ?, ?, ?)").run(
    "0001_panel_1_abcdef.sql", "First", "ALTER TABLE books ADD COLUMN isbn TEXT;", JSON.stringify(keptA), JSON.stringify(keptB), "Admin", now,
  );
  const l = live(keptA, 0, {});
  const view = await l.look(db);
  assert.equal(view.number, 1);
  assert.equal(view.fresh("books").has("isbn"), true);
  const books = view.cruds["books"]!;

  // A record saved with a form opened before the required field existed is allowed, and gets null.
  const oldFormRow = await books.add(db, { title: "Opened before" });
  assert.equal(oldFormRow.isbn, null);
  // Another admin changes the tables while this Worker still holds the old view; the next write is retried after looking again.
  const beforeCount = (sql.prepare("SELECT count(*) AS n FROM books").get() as { n: number }).n;
  sql.prepare("INSERT INTO vbs_changes (number, name, what, sql, before, after, who, at) VALUES (2, ?, ?, ?, ?, ?, ?, ?)").run(
    "0002_panel_2_ghijkl.sql", "Second", "ALTER TABLE books ADD COLUMN isbn TEXT;", JSON.stringify(keptB), JSON.stringify(keptB), "Admin", Date.now(),
  );
  await books.add(db, { title: "After stale" });
  const afterCount = (sql.prepare("SELECT count(*) AS n FROM books").get() as { n: number }).n;
  assert.equal(afterCount, beforeCount + 1, "the failed batch rolled back, then one row was added on retry");
  assert.equal((sql.prepare("SELECT count(*) AS n FROM books WHERE title = ?").get("After stale") as { n: number }).n, 1);

  // No fresh fields once the change is old: the required isbn must be sent.
  sql.exec("DELETE FROM vbs_changes");
  sql.prepare("INSERT INTO vbs_changes (number, name, what, sql, before, after, who, at) VALUES (3, ?, ?, ?, ?, ?, ?, ?)").run(
    "0003_panel_3_mnopqr.sql", "Old", "", JSON.stringify(keptA), JSON.stringify(keptB), "Admin", Date.now() - 2 * 3_600_000,
  );
  const oldView = await live(keptA, 0, {}).look(db);
  assert.equal(oldView.fresh("books").has("isbn"), false);
  await assert.rejects(oldView.cruds["books"]!.add(db, { title: "No isbn" }), (e: unknown) => e instanceof Refused && e.status === 400);
  await oldView.cruds["books"]!.add(db, { title: "Yes isbn", isbn: "123" });
});

test("runtime: localD1 guard actually fails an old view without retrying forever", async (t) => {
  const dir = place(t);
  const { d1, sql } = localD1(join(dir, "guard-direct.db"));
  t.after(() => sql.close());
  sql.exec(`
    CREATE TABLE vbs_changes (number INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, what TEXT NOT NULL, sql TEXT NOT NULL, before TEXT NOT NULL, after TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE books (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
  `);
  const db = drizzle(d1 as any) as any;
  sql.prepare("INSERT INTO vbs_changes (number, name, what, sql, before, after, who, at) VALUES (1, ?, ?, ?, ?, ?, ?, ?)").run(
    "0001_panel_1_abcdef.sql", "First", "", JSON.stringify(kept(table("books", [field("title", "string")]))), JSON.stringify(kept(table("books", [field("title", "string")]))), "Admin", Date.now(),
  );
  const l = live(kept(table("books", [field("title", "string")])), 0, {});
  const view = await l.look(db);
  // Insert a newer change directly, without refreshing the cached view, then use the old crud's write path.
  sql.prepare("INSERT INTO vbs_changes (number, name, what, sql, before, after, who, at) VALUES (2, ?, ?, ?, ?, ?, ?, ?)").run(
    "0002_panel_2_ghijkl.sql", "Second", "", JSON.stringify(kept(table("books", [field("title", "string")]))), JSON.stringify(kept(table("books", [field("title", "string")]))), "Admin", Date.now(),
  );
  // Manually reproduce write(): guard + insert. The guard must make the batch fail.
  const guard = db.update(own.changes).set({ name: drizzleSql`NULL` as any }).where(drizzleSql`${own.changes.number} = (SELECT max(number) FROM ${own.changes}) AND ${own.changes.name} <> ${view.name}`);
  await assert.rejects(async () => db.batch([guard, db.insert(view.tables["books"]!.table).values({ title: "Nope" })]), (e: unknown) => /NOT NULL constraint failed: vbs_changes/.test(String((e as Error).message ?? e)));
  assert.equal((sql.prepare("SELECT count(*) AS n FROM books").get() as { n: number }).n, 0);
});

test("pull: panel changes become files, stop deploy, and number collisions move only unapplied project files", async (t) => {
  const dir = place(t);
  const { p } = library(dir, 1);
  await buildSite(p);
  const before = p.kept;
  const notesAdded = after(before, save(draft({ label: "Notes", says: "A note.", fields: [draftField("Title", "string", { required: true })] }))).next;
  const sql = sqlBetween(before, notesAdded).join("\n");
  const firstName = `${nextPrefix(p)}_panel_1_abcdef.sql`;
  const row = { number: 1, name: firstName, what: 'A new list "Notes" with 1 field: Title.', sql, before: JSON.stringify(before), after: JSON.stringify(notesAdded) };
  const live = new Map<string, Record<string, unknown>>([[firstName, row]]);
  const applied = new Set<string>(p.files("src/db/migrations").map((f) => f.split("/").at(-1)!));
  const ask: AskDb = (query) => {
    if (query.startsWith("SELECT number, name FROM vbs_changes")) return [...live.values()].map((r) => ({ number: r.number, name: r.name }));
    const one = /^SELECT number, name, what, sql, before, after FROM vbs_changes WHERE number = (\d+)$/.exec(query);
    if (one) return [...live.values()].filter((r) => Number(r.number) === Number(one[1]));
    if (query === "SELECT name FROM d1_migrations") return [...applied].map((name) => ({ name }));
    return null;
  };
  assert.deepEqual(missing(p, ask), [firstName]);
  assert.throws(() => mustKnowAll(p, ask), (e: unknown) => e instanceof ScootError && e.problem.code === "deploy.behind" && e.problem.run === "vbs pull");
  const said = pull(p, ask);
  assert.deepEqual(said, [row.what]);
  assert.equal(p.has(`src/db/migrations/${firstName}`), true);
  assert.equal(p.text(`src/db/migrations/${firstName}`).includes("CREATE TABLE notes"), true);
  assert.equal(JSON.stringify(p.kept.tables).includes("notes"), true);
  const migrated = p.json<Record<string, unknown>>("context/db/_migrated.json", {});
  assert.ok("notes" in migrated && "vbs_changes" in migrated);
  assert.deepEqual(missing(p, ask), []);
  assert.equal(pull(p, ask).length, 0);
  assert.equal(p.files("src/db/migrations").filter((f) => f.includes("_panel_1_")).length, 1);
  const local = localD1(join(dir, "check.db"));
  applied.add(firstName);
  local.sql.exec("CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)");
  // Applying the migration brings the new table into SQLite, and doing it twice changes nothing.
  const firstRun = applyMigrations(p, local.sql);
  assert.ok(firstRun.includes(firstName));
  assert.deepEqual(applyMigrations(p, local.sql), []);
  local.sql.close();

  // A number that collides with a project migration that has not been applied to the live site is renamed, while applied ones stay.
  const before2 = notesAdded;
  const after2 = after(before2, save(draft({ label: "Tasks", fields: [draftField("Name", "string", { required: true })] }))).next;
  const secondNumber = nextPrefix(p);
  const secondName = `${secondNumber}_panel_2_ghijkl.sql`;
  const collisionRow = { number: 2, name: secondName, what: 'A new list "Tasks" with 1 field: Name.', sql: sqlBetween(before2, after2).join("\n"), before: JSON.stringify(before2), after: JSON.stringify(after2) };
  live.set(collisionRow.name, collisionRow);
  const project = p;
  const localName = `${secondNumber}_local.sql`;
  project.write(`src/db/migrations/${localName}`, "CREATE TABLE local_only (id INTEGER PRIMARY KEY);\n");
  const localDb = localD1(project.path(".vbs/local.db"));
  applyMigrations(project, localDb.sql);
  localDb.sql.close();
  const moved = pull(project, ask);
  const movedNumber = String(Number(secondNumber) + 1).padStart(4, "0");
  const movedName = `${movedNumber}_local.sql`;
  assert.deepEqual(moved, [collisionRow.what]);
  assert.equal(project.has(`src/db/migrations/${localName}`), false);
  assert.equal(project.has(`src/db/migrations/${secondName}`), true);
  assert.equal(project.has(`src/db/migrations/${movedName}`), true);
  assert.equal(project.files("src/db/migrations").filter((f) => f.endsWith("_local.sql")).length, 1);
  const dbAfter = new DatabaseSync(project.path(".vbs/local.db"));
  const names = dbAfter.prepare("SELECT name FROM d1_migrations ORDER BY name").all().map((r) => String(r.name));
  dbAfter.close();
  assert.ok(names.includes(movedName));
  assert.equal(names.includes(localName), false);
  // A malformed answer from the live site is refused instead of written into files.
  live.set("evil.sql", { ...collisionRow, number: 3, name: "evil.sql", sql: "DROP TABLE books;" });
  assert.throws(() => pull(project, ask), (e: unknown) => e instanceof ScootError && e.problem.code === "pull.strange");
});
function nextPrefix(p: Project): string {
  const nums = p.files("src/db/migrations").map((f) => Number.parseInt(f.split("/").at(-1) ?? "0", 10) || 0);
  return String(Math.max(0, ...nums) + 1).padStart(4, "0");
}

test("admin UI: routes, bundle, access control and rendered Tables views", async (t) => {
  const dir = place(t);
  const { p } = library(dir, 1);
  await buildSite(p);
  const app = await openApp(p);
  t.after(() => app.close());

  // Built admin HTML routes serve the panel shell and built admin bundle includes the Tables UI.
  for (const route of ["/admin", "/admin/tables", "/admin/tables/new", "/admin/tables/books"]) {
    const res = await app.handle(new Request(`http://localhost:4600${route}`));
    assert.equal(res.status, 200, route);
    const html = await res.text();
    assert.match(html, /<div id="root"><\/div>/);
    assert.match(html, /\/assets\/admin-[a-f0-9]+\.js/);
    assert.match(html, /\/assets\/admin-[a-f0-9]+\.css/);
  }
  const adminJsFile = p.files("dist/client/assets").find((f) => /admin-[a-f0-9]+\.js$/.test(f));
  assert.ok(adminJsFile, "built admin JS bundle exists");
  const adminBundle = readFileSync(p.path(adminJsFile), "utf8");
  for (const phrase of ["Add or change tables", "Keep something new", "Change this table", "Something missing?", "Make these changes", "Show the SQL"]) {
    assert.ok(adminBundle.includes(phrase), `admin bundle includes ${JSON.stringify(phrase)}`);
  }

  // Non-admins cannot call Tables API routes (even check/change/undo).
  const ORIGIN = "http://localhost:4600";
  const jar = new Map<string, string>();
  const req = async (path: string, method = "GET", body?: unknown) => {
    const r = await app.handle(new Request(ORIGIN + path, {
      method,
      headers: {
        origin: ORIGIN,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(jar.size === 0 ? {} : { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }));
    for (const c of r.headers.getSetCookie()) {
      const [pair = ""] = c.split(";");
      const at = pair.indexOf("=");
      if (/max-age=0/i.test(c) || pair.slice(at + 1) === "") jar.delete(pair.slice(0, at));
      else jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
    return r;
  };
  assert.equal((await req("/admin/api/tables")).status, 401);
  assert.equal((await req("/admin/api/tables/check", "POST", { stamp: "0", action: { do: "undo" } })).status, 401);
  assert.equal((await req("/admin/api/tables/change", "POST", { stamp: "0", action: { do: "undo" } })).status, 401);
  assert.equal((await req("/admin/api/login", "POST", FIRST)).status, 200);
  assert.equal((await req("/admin/api/password", "POST", { old: FIRST.password, password: "admin long password" })).status, 200);
  assert.equal((await req("/admin/api/people", "POST", { name: "Sam", email: "sam@blueshelf.ae", role: "employee", password: "first staff pass" })).status, 201);
  assert.equal((await req("/admin/api/tables")).status, 200);
  assert.equal((await req("/admin/api/logout", "POST", {})).status, 200);
  assert.equal((await req("/admin/api/login", "POST", { email: "sam@blueshelf.ae", password: "first staff pass" })).status, 200);
  assert.equal((await req("/admin/api/password", "POST", { old: "first staff pass", password: "second staff pass" })).status, 200);
  assert.equal((await req("/admin/api/tables")).status, 403);
  assert.equal((await req("/admin/api/tables/check", "POST", { stamp: "0", action: { do: "undo" } })).status, 403);
  assert.equal((await req("/admin/api/tables/change", "POST", { stamp: "0", action: { do: "undo" } })).status, 403);

  // Render the actual React admin UI components to static HTML and verify admin vs non-admin views and flows.
  const nodePaths: string[] = [];
  for (let at = HOME; ; at = dirname(at)) {
    if (existsSync(join(at, "node_modules"))) nodePaths.push(join(at, "node_modules"));
    if (dirname(at) === at) break;
  }
  const ssrEntry = join(dir, "ssr-admin.mjs");
  await esbuild({
    stdin: {
      contents: `
        export { createElement } from "react";
        export { renderToStaticMarkup } from "react-dom/server";
        export { PanelShell, Start } from ${JSON.stringify(join(HOME, "runtime/admin/main.tsx"))};
        export { Records, RecordEditor } from ${JSON.stringify(join(HOME, "runtime/admin/records.tsx"))};
        export { TablesList, NewTablePicker, TableEditor, CheckView, DoneView, IDEAS, KIND_INFO, draftFromTable, toUiDraft, buildSaveAction } from ${JSON.stringify(join(HOME, "runtime/admin/tables.tsx"))};
        export { Sheet } from "@/views/components/ui/sheet";
        export { TooltipProvider } from "@/views/components/ui/tooltip";
      `,
      resolveDir: HOME,
      loader: "ts",
    },
    outfile: ssrEntry,
    bundle: true,
    format: "esm",
    platform: "node",
    jsx: "automatic",
    nodePaths,
    external: ["node:*"],
    banner: { js: 'import { createRequire as __r } from "node:module"; const require = __r("file:///C:/x.js");' },
    alias: {
      "@/views/components/ui": join(HOME, "template/ui"),
      "@/helpers/hooks": join(HOME, "template/hooks"),
    },
  });
  const ui = await import(pathToFileURL(ssrEntry).href);
  const { createElement, renderToStaticMarkup } = ui;
  const render = (el: unknown): string => renderToStaticMarkup(createElement(ui.TooltipProvider, null, el as any));

  const books = table("books", [field("title", "string", { required: true }), field("pages", "integer")], {
    label: "Books", one: "Book", says: "Every book on the shelf.", public: "read", employees: "edit",
    away: { fields: [field("isbn", "string")], belongsTo: [] },
  });
  const loans = table("loans", [field("reader", "string", { required: true })], {
    label: "Loans", one: "Loan", says: "Who borrowed what.", belongsTo: [{ table: "books", field: "book_id" }],
  });
  const adminMe = { person: { id: "1", name: "Ada", email: "ada@example.com", role: "admin" as const, mustChange: false }, site: "Blue Shelf", stage: "development", messages: false, layers: 3 as const, logo: null };
  const staffMe = { ...adminMe, person: { ...adminMe.person, id: "2", name: "Sam", role: "employee" as const } };
  const overview = { tables: [{ ...books, total: 12, edit: true }, { ...loans, total: 4, edit: true }], pages: [] };
  const emptyOverview = { tables: [], pages: [] };
  const noop = () => {};

  // Admin vs non-admin sidebar and start cards.
  const adminPanelHtml = render(createElement(ui.PanelShell, { me: adminMe, path: "/admin", overview: { is: "ready", data: overview }, reloadOverview: noop, changed: noop }));
  assert.ok(adminPanelHtml.includes('href="/admin/tables"'));
  assert.ok(adminPanelHtml.includes("Add or change tables"));
  const adminEmptyHtml = render(createElement(ui.Start, { me: adminMe, data: emptyOverview }));
  assert.ok(adminEmptyHtml.includes("Add or change tables"));
  assert.ok(adminEmptyHtml.includes('href="/admin/tables/new"'));
  assert.ok(adminEmptyHtml.includes("Keep something new"));

  const staffPanelHtml = render(createElement(ui.PanelShell, { me: staffMe, path: "/admin", overview: { is: "ready", data: overview }, reloadOverview: noop, changed: noop }));
  assert.ok(!staffPanelHtml.includes('href="/admin/tables"'));
  assert.ok(!staffPanelHtml.includes("Add or change tables"));
  const staffOnTablesRouteHtml = render(createElement(ui.PanelShell, { me: staffMe, path: "/admin/tables", overview: { is: "ready", data: overview }, reloadOverview: noop, changed: noop }));
  assert.ok(staffOnTablesRouteHtml.includes("Hello, Sam"), "non-admin falls back to Start instead of Tables UI");
  assert.ok(!staffOnTablesRouteHtml.includes("Keep something new"));

  // Records list & form links for admin vs employee.
  const adminRecordsHtml = render(createElement(ui.Records, { table: { ...books, edit: true }, tables: [books, loans], changed: noop, admin: true }));
  assert.ok(adminRecordsHtml.includes('href="/admin/tables/books"'));
  assert.ok(adminRecordsHtml.includes("Change this table"));
  assert.ok(adminRecordsHtml.includes('href="/admin/api/tables/books/csv"'));
  const staffRecordsHtml = render(createElement(ui.Records, { table: { ...books, edit: true }, tables: [books, loans], changed: noop, admin: false }));
  assert.ok(!staffRecordsHtml.includes("Change this table"));

  const adminFormHtml = render(createElement(ui.Sheet, { open: true }, createElement(ui.RecordEditor, { table: { ...books, edit: true }, tables: [books, loans], row: null, one: "book", admin: true, close: noop, saved: noop })));
  assert.ok(adminFormHtml.includes("Something missing?"));
  assert.ok(adminFormHtml.includes("Add a field"));
  assert.ok(adminFormHtml.includes('href="/admin/tables/books"'));
  const staffFormHtml = render(createElement(ui.Sheet, { open: true }, createElement(ui.RecordEditor, { table: { ...books, edit: true }, tables: [books, loans], row: null, one: "book", admin: false, close: noop, saved: noop })));
  assert.ok(!staffFormHtml.includes("Something missing?"));

  // List view: active tables, put-away tables, changes history + Undo button, and no forbidden jargon.
  const tablesData = {
    stamp: "2:0002_panel_2_abc.sql",
    team: true,
    tables: [{ ...books, total: 12 }, { ...loans, total: 4 }],
    away: [{ name: "archived_notes", label: "Archived notes", total: 3 }],
    changes: [
      { number: 2, what: 'A new field "Pages".', who: "Ada", at: Date.UTC(2026, 3, 3, 10, 0), undo: true },
      { number: 1, what: 'A new list "Books".', who: "Ada", at: Date.UTC(2026, 3, 2, 9, 0), undo: false },
    ],
  };
  const listHtml = render(createElement(ui.TablesList, { data: tablesData, onNew: noop, onEdit: noop, onAway: noop, onBack: noop, onUndo: noop }));
  for (const text of ["Books", "12 records", "A book has many loans.", "Each loan belongs to one book.", "Keep something new", "Put away", "Archived notes", "3 records", "Bring back", "Changes", 'A new field &quot;Pages&quot;.', "Undo"]) {
    assert.ok(listHtml.includes(text), `list view includes ${text}`);
  }
  assert.equal((listHtml.match(/Undo<\/button>/g) ?? []).length, 1, "only newest change gets an Undo button");
  for (const jargon of [/migration/i, /schema/i, /column/i, /foreign key/i, /varchar/i]) {
    assert.doesNotMatch(listHtml, jargon);
  }

  // Keep something new: spreadsheet import, 8 ready-made ideas (none payments/bookings), empty start.
  const newHtml = render(createElement(ui.NewTablePicker, { onBack: noop, onPick: noop }));
  assert.equal(ui.IDEAS.length, 8);
  for (const idea of ["Customers", "Orders to follow up", "Stock", "Tasks", "Events", "Members", "Documents list", "Suppliers"]) {
    assert.ok(newHtml.includes(idea), `ideas include ${idea}`);
  }
  assert.ok(newHtml.includes("From a list you have"));
  assert.ok(newHtml.includes("Choose a CSV file"));
  assert.ok(newHtml.includes("Start empty"));

  // Single-table editor: fields, kinds, put-away fields, relations, access warning, live preview.
  const booksUi = ui.toUiDraft(ui.draftFromTable(books));
  const editorHtml = render(createElement(ui.TableEditor, {
    data: tablesData, existing: tablesData.tables[0], draft: booksUi, imported: null,
    checkState: { is: "idle" }, onChange: noop, onChangeImported: noop, onBack: noop, onAway: noop, onCheck: noop,
  }));
  for (const text of ["Name and description", "Fields", "Must be filled in", "Bring back Isbn", "A book has many loans.", "Who may do what", "Open to the whole internet", "How staff will see the form", "Check changes"]) {
    assert.ok(editorHtml.includes(text), `editor includes ${text}`);
  }

  // Check -> Confirm view: inWords, asks, stops, SQL fold-out, and Undo label.
  const checkedWithIssues = {
    stamp: tablesData.stamp,
    name: "books",
    lines: [
      { text: 'A new field "Phone". Your 12 records keep everything.' },
      { text: 'Everyone on the internet can also see "Phone".', care: true as const },
    ],
    sql: "ALTER TABLE books ADD COLUMN phone TEXT;",
    asks: [{ column: "phone", label: "Phone", records: 12, place: { list: "fields" as const, at: 0 } }],
    stops: [{ label: "Pages", text: "1 of 12 records says something that does not fit.", examples: ["A1"] }],
    wrongRows: [],
    wrongTotal: 0,
  };
  const checkHtml = render(createElement(ui.CheckView, {
    data: tablesData, title: 'Change "Books"', action: { do: "save", draft: ui.draftFromTable(books) }, checked: checkedWithIssues, uiDraft: booksUi,
    onBack: noop, onReload: noop, onRecheck: noop, onDone: noop,
  }));
  for (const text of ["What will change", "Your 12 records keep everything.", "Pages cannot change yet", "A1", "What should existing records get?", "Give them one value", "Leave empty until edited", "Show the SQL", "ALTER TABLE books ADD COLUMN phone TEXT;", "Make these changes"]) {
    assert.ok(checkHtml.includes(text), `check view includes ${text}`);
  }
  const undoCheckHtml = render(createElement(ui.CheckView, {
    data: tablesData, title: "Undo the newest change", action: { do: "undo" },
    checked: { stamp: tablesData.stamp, name: "", lines: [{ text: '"Pages" is put away.' }], sql: "", asks: [], stops: [], wrongRows: [], wrongTotal: 0 },
    onBack: noop, onReload: noop, onRecheck: noop, onDone: noop,
  }));
  assert.ok(undoCheckHtml.includes("Undo this change"));

  // Done view.
  const doneHtml = render(createElement(ui.DoneView, {
    title: "All done", lines: [{ text: 'A new field "Phone".' }], tableName: "books", tableLabel: "Books", canOpen: true, onList: noop,
  }));
  assert.ok(doneHtml.includes("All done"));
  assert.ok(doneHtml.includes('href="/admin/records/books"'));
  assert.ok(doneHtml.includes("Open Books"));
  assert.ok(doneHtml.includes("Back to tables"));

  // CSV row conversion tracks sourceColumn across field reorders and kind edits.
  const csvDraft = ui.toUiDraft({
    name: null, label: "Orders", one: "Order", says: "",
    fields: [draftField("Customer", "string", { required: true }), draftField("Price", "decimal"), draftField("When", "date")],
    belongsTo: [], both: [], public: "nothing", employees: "nothing",
  }, true);
  // Swap Customer and Price after import; rows must still map each original column to the moved field.
  const reordered = { ...csvDraft, fields: [csvDraft.fields[1]!, csvDraft.fields[0]!, csvDraft.fields[2]!] };
  const built = ui.buildSaveAction(reordered, { rows: [["Ann", "12,50", "03/04/2026"]], style: "month", ambiguous: true, include: true });
  assert.deepEqual(built.rows, [[12.5, "Ann", "2026-03-04"]]);
});
