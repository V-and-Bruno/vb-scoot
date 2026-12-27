// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { existsSync, renameSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { generate } from "./build.ts";
import { PANEL_CHANGES } from "./cloud.ts";
import { ScootError } from "./errors.ts";
import type { Project } from "./project.ts";
import { isObject } from "./schema.ts";
import { FIELD_TYPES, type Kept, type TableSpec } from "./spec.ts";
import { fitColumns, mergeKept, mergeShot, safeName, shotOf, type Shot } from "./table-core.ts";

// Admins change tables in the panel. This brings those changes into the files of the project, so both always tell the same.

/** Ask a database something. @returns the rows, or null when it does not have that table */
export type AskDb = (query: string) => Record<string, unknown>[] | null;
const FILE = /^(\d{4,})_panel_(\d+)_[a-z0-9]{6}\.sql$/;
const folder = "src/db/migrations";
const filesOf = (p: Project): string[] => p.files(folder).map((f) => f.slice(folder.length + 1));
const strange = (what: string): never => { throw new ScootError("pull.strange", `The site sent something unexpected: ${what}.`, "Nothing was changed. Try again, and if it stays, ask for help.", { run: "vbs doctor --prompt" }); };

/** The changes of the panel that this project does not have yet, oldest first. */
export function missing(p: Project, ask: AskDb): string[] {
  const mine = new Set(filesOf(p));
  return (ask(PANEL_CHANGES) ?? []).map((r) => String(r["name"])).filter((name) => { if (!FILE.test(name)) strange(`a change called ${JSON.stringify(name.slice(0, 60))}`); return !mine.has(name); });
}

/** What came from outside is checked before it becomes files with code in them. */
function readKept(sent: unknown): Kept {
  const v: unknown = typeof sent === "string" ? JSON.parse(sent) : sent;
  const list = (x: unknown): any[] => (Array.isArray(x) ? x : strange("a list is missing"));
  const text = (x: unknown): boolean => x === undefined || (typeof x === "string" && x.length <= 300);
  const table = (t: any): TableSpec => {
    if (!isObject(t) || !text(t["says"]) || !text(t["label"]) || !text(t["one"])) strange("a table without a shape");
    safeName(String(t.name));
    if (!["nothing", "read", "add"].includes(t.public) || !["nothing", "read", "edit"].includes(t.employees)) strange("rights nobody knows");
    for (const x of [t, t.away ?? { fields: [], belongsTo: [] }]) {
      for (const f of list(x.fields)) { safeName(String(f.name)); if (!FIELD_TYPES.includes(f.type) || !text(f.label) || (f.type === "choice" && !(Array.isArray(f.values) && f.values.every((y: unknown) => typeof y === "string")))) strange(`the field ${String(f.name)}`); }
      for (const b of list(x.belongsTo)) { safeName(String(b.table)); safeName(String(b.field)); if (!text(b.label)) strange(`the relation ${String(b.field)}`); }
    }
    return t;
  };
  return isObject(v) ? { tables: list(v["tables"]).map(table), away: list(v["away"]).map(table) } : strange("no description of the tables");
}
/** Only what the panel itself can write: it adds, and takes values over. */
const HARMLESS = /^(?:CREATE TABLE [a-z]\w* \([\w\s,()]*\);|CREATE INDEX \w+ ON \w+ \(\w+\);|ALTER TABLE \w+ ADD COLUMN \w+ [A-Z]+(?: REFERENCES \w+\(id\))?;|UPDATE \w+ SET \w+ = [^;]*;)$/;

/** Bring in every change that is missing. Nothing is written before all of them have been read and fit. @returns what changed, in words */
export function pull(p: Project, ask: AskDb): string[] {
  const names = missing(p, ask);
  if (names.length === 0) return [];
  const rows = names.map((name) => (ask(`SELECT number, name, what, sql, before, after FROM vbs_changes WHERE number = ${Number(FILE.exec(name)![2])}`) ?? []).find((r) => r["name"] === name) ?? strange(`${name} is gone`));
  const done = new Set((ask("SELECT name FROM d1_migrations") ?? []).map((r) => String(r["name"])));

  let kept = p.kept, shot: Shot = {};
  const { vbs_changes: panel, ...now } = p.json<Shot>("context/db/_migrated.json", {});
  const said: string[] = [], files = new Map<string, string>();
  for (const row of rows) {
    const sql = String(row["sql"]);
    // Statements are written with one ; at the end of each, and no text of a person is ever in them.
    for (const one of sql.split(/(?<=;)\n/).filter((x) => x.trim() !== "")) if (!HARMLESS.test(one.trim())) strange("a change that does more than add");
    const before = readKept(row["before"]), after = readKept(row["after"]);
    const [was, is] = [shotOf(before), shotOf(after)];
    for (const [table, columns] of Object.entries(is)) {
      const twice = Object.keys(columns).find((c) => was[table]?.[c] === undefined && now[table]?.[c] !== undefined);
      if (twice !== undefined) throw new ScootError("pull.twice", `The panel and this project both added "${was[table] === undefined ? table : `${table}.${twice}`}".`, "Go back to before it was added here, then bring in the change of the panel.", { why: "Only one of them can stay, and VB Scoot does not guess which.", run: "vbs history" });
    }
    kept = mergeKept(before, after, kept);
    shot = mergeShot(shot, is);
    said.push(String(row["what"]));
    files.set(String(row["name"]), `-- Made in the panel, change ${String(row["number"])}.\n${sql}${sql === "" ? "" : "\n"}`);
  }

  // Numbers that collide: the file that is not in use on the site yet moves up, never the other one.
  let top = Math.max(...[...done, ...files.keys(), ...filesOf(p)].map((f) => Number.parseInt(f, 10) || 0));
  const first = Math.min(...[...files.keys()].map((f) => Number.parseInt(f, 10)));
  const moves = filesOf(p).filter((f) => !done.has(f) && Number.parseInt(f, 10) >= first).map((f) => [f, f.replace(/^\d+/, String(++top).padStart(4, "0"))] as const);
  const local = p.path(".vbs/local.db");
  if (moves.length > 0 && existsSync(local)) {
    const db = new DatabaseSync(local);
    try { for (const [from, to] of moves) db.prepare("UPDATE d1_migrations SET name = ? WHERE name = ?").run(to, from); } catch { /* it was never used */ } finally { db.close(); }
  }
  for (const [from, to] of moves) renameSync(p.path(folder, from), p.path(folder, to));
  for (const [name, sql] of files) p.write(`${folder}/${name}`, sql);

  writeKept(p, kept);
  p.save("context/db/_migrated.json", { ...(panel === undefined ? {} : { vbs_changes: panel }), ...mergeShot(now, shot) });
  follow(p, kept);
  generate(p);
  return said;
}
function writeKept(p: Project, kept: Kept): void {
  for (const t of p.tables) if (!kept.tables.some((x) => x.name === t.name)) p.remove(`context/db/${t.name}.json`);
  for (const t of kept.tables) p.save(`context/db/${t.name}.json`, t);
  if (kept.away.length > 0) p.save("context/db/_away.json", kept.away); else p.remove("context/db/_away.json");
}
/** Pages show the changed fields, and the guide does not ask again what an admin has decided. */
function follow(p: Project, kept: Kept): void {
  for (const page of p.pages) for (const s of page.sections) {
    const content = p.content(page.name, s.id), t = kept.tables.find((x) => x.name === content?.["table"]);
    if (content === null || t === undefined || !Array.isArray(content["columns"])) continue;
    p.save(`src/data/${page.name}/${s.id}.json`, { ...content, columns: fitColumns(t, content["columns"].map(String), s.section === "form", page.access === "guest") });
  }
  if (!p.has("context/guide.json")) return;
  const state = p.json<{ at: string | null; done: string[] }>("context/guide.json", { at: null, done: [] });
  p.save("context/guide.json", { ...state, done: [...new Set([...state.done, ...kept.tables.flatMap((t) => [`table:${t.name}`, `link:${t.name}`, `see:${t.name}`])])] });
}
/** Stop before the live site and the project could go apart. */
export function mustKnowAll(p: Project, ask: AskDb): void {
  const names = missing(p, ask);
  if (names.length > 0) throw new ScootError("deploy.behind", `The tables of the live site were changed in the panel ${names.length === 1 ? "once" : `${names.length} times`}, and this project does not know it yet.`, "Bring that in first, then put the site online again.", { run: "vbs pull" });
}
