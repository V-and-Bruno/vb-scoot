// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { ScootError } from "./errors.ts";
import { Refused } from "./refused.ts";
import { FIELD_TYPES, columnsOf, fieldName, label, nameColumn, nameOf, oneOf, parentName, pascal, singular, snake, type FieldType, type Kept, type Parent, type TableField, type TableSpec } from "./spec.ts";

// How a description of tables becomes SQL. The command line and the running app use this same file, so both always agree.
// Nothing here may need Node.js: it also runs inside a Worker and in the browser.

export const SQL: Record<FieldType, string> = { string: "TEXT", text: "TEXT", email: "TEXT", phone: "TEXT", integer: "INTEGER", decimal: "REAL", boolean: "INTEGER", date: "TEXT", choice: "TEXT" };
export const MOST = { tables: 40, fields: 40, columns: 90, rows: 2000, bytes: 2_000_000 } as const;

// ---- names ----

/** Words SQLite never takes as the name of a table or a column. */
const NEVER = new Set("add all alter and as autoincrement between case check collate commit constraint create default deferrable delete distinct drop else escape except exists foreign from group having in index insert intersect into is isnull join limit not nothing notnull null on or order primary references returning select set table then to transaction union unique update using values when where".split(" "));
/** Words that would only cause trouble: the rest of SQL, words of TypeScript, and names the framework uses itself. */
const BETTER_NOT = new Set("abort action after always analyze any array asc async attach await before begin boolean break by cascade cast catch class column conflict const constructor continue cross crud current current_date current_time current_timestamp database db debugger declare deferred desc detach do each end enum exclude exclusive explain export extends fail false filter finally first following for full function generated glob if ignore immediate implements import indexed initially inner instanceof instead integer interface intersect key last left let like materialized match module namespace natural new no nulls number object of offset others outer over package partition plan pragma preceding private protected public query raise range real recursive regexp reindex release rename replace require restrict return right rollback row rows savepoint schema sql static string super switch tables temp temporary text this throw ties trigger true try type typeof unbounded undefined vacuum var view virtual void while window with within without yield id created_at updated_at website_url rowid oid".split(" "));
const OURS = new Set(["user", "users", "session", "sessions", "account", "accounts", "verification", "verifications", "settings", "admin", "api", "pages", "form", "forms", "messages"]);
const FORBIDDEN = ["user", "session", "account", "verification"];
const own = (name: string): boolean => /^(?:vbs|d1|sqlite|cf)_/.test(name);

/** The last gate before a name becomes SQL. */
export function safeName(name: string): string {
  if (!/^[a-z][a-z0-9_]{0,59}$/.test(name) || NEVER.has(name) || own(name) || FORBIDDEN.includes(name)) throw new ScootError("table.word", `${JSON.stringify(name)} cannot be the name of a table or a field.`, "Use another word, with small letters only.", { why: "The database uses it for something else." });
  return name;
}
/** The name inside the database for what a person wrote. People never see it. */
export function innerName(said: string, kind: "list" | "field", taken: (name: string) => boolean): string {
  const plain = snake(said.replaceAll("ß", "ss").replace(/[äöüÄÖÜ]/g, (c) => `${c}e`).normalize("NFD").replace(/\p{M}/gu, "").replace(/[øØ]/g, "o").replace(/[æÆ]/g, "ae")).slice(0, 30).replace(/_+$/, "");
  let name = plain === "" ? kind : plain;
  if (own(name)) name = `my_${name}`;
  if (NEVER.has(name) || BETTER_NOT.has(name) || (kind === "list" && OURS.has(name)) || (kind === "field" && (FORBIDDEN.includes(name) || name.endsWith("_id")))) name = `${name}_${kind}`;
  if (!taken(name)) return name;
  for (let n = 2; ; n += 1) if (!taken(`${name}_${n}`)) return `${name}_${n}`;
}

// ---- from descriptions to SQL ----

export type Shot = Record<string, Record<string, string>>;
/** What the tables look like inside the database, with everything that was put away. */
export const shotOf = (kept: Kept): Shot => Object.fromEntries([...inOrder(kept.tables), ...kept.away].map((t) => [t.name, Object.fromEntries([...[...t.fields, ...(t.away?.fields ?? [])].map((f) => [f.name, SQL[f.type]]), ...[...t.belongsTo, ...(t.away?.belongsTo ?? [])].map((b) => [b.field, `INTEGER REFERENCES ${safeName(b.table)}(id)`])])]));
export function mergeShot(before: Shot, now: Shot): Shot {
  const out: Shot = { ...before };
  for (const [name, columns] of Object.entries(now)) out[name] = { ...out[name], ...columns };
  return out;
}

/** parents before children */
export function inOrder(tables: TableSpec[]): TableSpec[] {
  const out: TableSpec[] = [];
  const visit = (t: TableSpec, path: string[]): void => {
    if (out.includes(t)) return;
    if (path.includes(t.name)) throw new ScootError("table.circle", `These tables belong to each other in a circle: ${[...path, t.name].join(", ")}.`, "Remove one belongsTo.", { where: `context/db/${t.name}.json` });
    for (const b of t.belongsTo) {
      if (b.table === t.name) continue;
      const parent = tables.find((x) => x.name === b.table);
      if (parent === undefined) throw new ScootError("table.parent", `"${t.name}" belongs to "${b.table}", but there is no such table.`, `Describe the table "${b.table}", or remove the belongsTo.`, { where: `context/db/${t.name}.json`, run: `vbs go table:${t.name}` });
      visit(parent, [...path, t.name]);
    }
    out.push(t);
  };
  tables.forEach((t) => visit(t, []));
  return out;
}

/** The statements that lead from one shot to the next. Only ever adds. */
export function additions(before: Shot, now: Shot): string[] {
  const sql: string[] = [];
  for (const [name, columns] of Object.entries(now)) {
    const old = before[safeName(name)];
    Object.keys(columns).forEach(safeName);
    if (old === undefined) {
      sql.push(`CREATE TABLE ${name} (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n${Object.entries(columns).map(([c, type]) => `  ${c} ${type},\n`).join("")}  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP\n);`);
      for (const [c, type] of Object.entries(columns)) if (type.includes("REFERENCES")) sql.push(`CREATE INDEX ${name}_${c} ON ${name} (${c});`);
      continue;
    }
    for (const [c, type] of Object.entries(columns)) {
      if (old[c] === undefined) { sql.push(`ALTER TABLE ${name} ADD COLUMN ${c} ${type};`); if (type.includes("REFERENCES")) sql.push(`CREATE INDEX ${name}_${c} ON ${name} (${c});`); }
      else if (old[c] !== type) throw new ScootError("table.type", `The field "${c}" of "${name}" would change from ${old[c]} to ${type}.`, `Give the changed field a new name, such as "${c}_new". The old values stay safe.`, { where: `context/db/${name}.json`, why: "Changing the kind of a field that already holds data can destroy it.", run: `vbs go table:${name}` });
    }
  }
  return sql;
}

// ---- taking values over when the kind of a field changes ----

/** SQL that turns the value of one kind into another, or into NULL when it does not fit. Only names go in, never values. */
export function turned(from: FieldType, to: FieldType, column: string): string {
  const x = safeName(column);
  if (from === to || (from === "boolean" && ["integer", "decimal"].includes(to)) || (from === "integer" && to === "decimal")) return x;
  if (to === "integer" && from === "decimal") return `CASE WHEN ${x} = CAST(${x} AS INTEGER) THEN CAST(${x} AS INTEGER) END`;
  const said = from === "boolean" ? `CASE ${x} WHEN 1 THEN 'Yes' WHEN 0 THEN 'No' END` : from === "decimal" ? `CASE WHEN ${x} = CAST(${x} AS INTEGER) THEN CAST(CAST(${x} AS INTEGER) AS TEXT) ELSE CAST(${x} AS TEXT) END` : from === "integer" ? `CAST(${x} AS TEXT)` : x;
  const t = `trim(${said})`, n = `replace(${t}, ',', '.')`;
  switch (to) {
    case "text": return said;
    case "choice": return said;
    case "string": return `CASE WHEN length(${said}) <= 300 THEN ${said} END`;
    case "email": return `CASE WHEN ${said} LIKE '%_@_%._%' AND ${said} NOT GLOB '*[ <>"]*' AND length(${said}) - length(replace(${said}, '@', '')) = 1 THEN ${said} END`;
    case "phone": return `CASE WHEN length(${said}) BETWEEN 5 AND 24 AND ${said} NOT GLOB '*[^0-9 ()+-]*' AND instr(substr(${said}, 2), '+') = 0 THEN ${said} END`;
    case "boolean": return `CASE lower(${t}) WHEN '1' THEN 1 WHEN 'yes' THEN 1 WHEN 'true' THEN 1 WHEN '0' THEN 0 WHEN 'no' THEN 0 WHEN 'false' THEN 0 END`;
    // A number that would come back different, such as 007, does not fit: its zeros would be lost.
    case "integer": return `CASE WHEN CAST(CAST(${t} AS INTEGER) AS TEXT) = ${t} AND abs(CAST(${t} AS INTEGER)) <= 9007199254740991 THEN CAST(${t} AS INTEGER) END`;
    // One comma with one or two digits after it is a decimal comma. 1,200 could mean two things, so it does not fit.
    case "decimal": return `CASE WHEN length(${t}) <= 16 AND ltrim(${n}, '-') GLOB '[0-9]*' AND ltrim(${n}, '-') NOT GLOB '0[0-9]*' AND substr(${n}, 2) NOT GLOB '*[^0-9.]*' AND ${n} NOT GLOB '*.*.*' AND ${n} NOT GLOB '*.' AND (instr(${t}, ',') = 0 OR ${t} GLOB '*,[0-9]' OR ${t} GLOB '*,[0-9][0-9]') THEN CAST(${n} AS REAL) END`;
    case "date": { const iso = `substr(${t}, 7, 4) || '-' || substr(${t}, 4, 2) || '-' || substr(${t}, 1, 2)`; return `CASE WHEN ${t} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(${t}) = ${t} THEN ${t} WHEN ${t} GLOB '[0-9][0-9].[0-9][0-9].[0-9][0-9][0-9][0-9]' AND date(${iso}) = ${iso} THEN ${iso} END`; }
  }
}
/** Text that stays the same text can stay where it is. Everything else gets a new column. */
const stays = (from: FieldType, to: FieldType): boolean => SQL[from] === SQL[to] && to !== "date";
export interface Take { table: string; from: TableField; to: TableField }
/** Fields whose kind differs between two descriptions, in both directions. */
export function takesOf(now: Kept, next: Kept): Take[] {
  const out: Take[] = [];
  for (const t of next.tables) {
    const old = [...now.tables, ...now.away].find((x) => x.name === t.name);
    if (old === undefined) continue;
    // A field that was put away still holds values, so bringing it back with another kind has to take them over too.
    const had = [...old.fields, ...(old.away?.fields ?? [])];
    for (const to of t.fields) {
      const same = had.find((f) => f.name === to.name);
      const from = same ?? had.find((f) => ((to.was ?? []).includes(f.name) || (f.was ?? []).includes(to.name)) && !t.fields.some((x) => x.name === f.name));
      if (from !== undefined && (from.type !== to.type || from.name !== to.name)) out.push({ table: t.name, from, to });
    }
  }
  return out;
}
const takeSql = ({ table, from, to }: Take): string => `UPDATE ${safeName(table)} SET ${safeName(to.name)} = ${turned(from.type, to.type, from.name)} WHERE ${to.name} IS NULL OR (${turned(to.type, from.type, to.name)}) IS NOT ${from.name};`;
/** Rows whose value would not survive. `?` is the list of choices, as JSON. */
export const misfits = ({ table, from, to }: Take): { from: string; choices: string | null } => {
  const x = turned(from.type, to.type, from.name);
  return { from: `FROM ${safeName(table)} WHERE ${from.name} IS NOT NULL AND ((${x}) IS NULL${to.type === "choice" ? ` OR (${x}) NOT IN (SELECT value FROM json_each(?))` : ""})`, choices: to.type === "choice" ? JSON.stringify(to.values ?? []) : null };
};
/** Everything the database has to do between two descriptions. */
export const sqlBetween = (now: Kept, next: Kept): string[] => [...additions(shotOf(now), shotOf(next)), ...takesOf(now, next).filter((x) => x.from.name !== x.to.name).map(takeSql)];

// ---- descriptions: keeping them whole ----

const awayOf = (t: TableSpec): { fields: TableField[]; belongsTo: Parent[] } => ({ fields: t.away?.fields ?? [], belongsTo: t.away?.belongsTo ?? [] });
const withAway = (t: TableSpec, away: { fields: TableField[]; belongsTo: Parent[] }): TableSpec => { const { away: _, ...rest } = t; return away.fields.length + away.belongsTo.length === 0 ? rest : { ...rest, away }; };
/** Nothing is in two places, relations never lead to a table that was put away, and they come back together with it. */
export function tidy(kept: Kept): Kept {
  const names = new Set(kept.tables.map((t) => t.name));
  const clean = (t: TableSpec): TableSpec => {
    const all = awayOf(t);
    const on = [...t.belongsTo.filter((b) => names.has(b.table)), ...all.belongsTo.filter((b) => b.with === true && names.has(b.table) && !t.belongsTo.some((x) => x.field === b.field)).map(({ with: _, ...b }) => b)];
    const off = [...t.belongsTo.filter((b) => !names.has(b.table)).map((b): Parent => ({ ...b, with: true })), ...all.belongsTo].filter((b, i, list) => !on.some((x) => x.field === b.field) && list.findIndex((x) => x.field === b.field) === i);
    return withAway({ ...t, belongsTo: on }, { fields: all.fields.filter((f) => !t.fields.some((x) => x.name === f.name)), belongsTo: off });
  };
  return { tables: kept.tables.map(clean), away: kept.away.filter((t) => !names.has(t.name)) };
}
/** Whatever the database already holds stays in the description: what is not in use any more is put away. */
export function keepAll(now: Kept, next: Kept): Kept {
  const all = [...next.tables, ...next.away];
  const whole = (t: TableSpec): TableSpec => {
    const old = [...now.tables, ...now.away].find((x) => x.name === t.name);
    if (old === undefined) return t;
    const mine = awayOf(t), theirs = awayOf(old);
    const has = new Set([...t.fields, ...mine.fields].map((f) => f.name)), leads = new Set([...t.belongsTo, ...mine.belongsTo].map((b) => b.field));
    return withAway(t, { fields: [...mine.fields, ...[...old.fields, ...theirs.fields].filter((f) => !has.has(f.name))], belongsTo: [...mine.belongsTo, ...[...old.belongsTo, ...theirs.belongsTo].filter((b) => !leads.has(b.field))] });
  };
  return tidy({ tables: next.tables.map(whole), away: [...next.away.map(whole), ...[...now.tables, ...now.away].filter((t) => !all.some((x) => x.name === t.name))] });
}
const steady = (v: unknown): unknown => Array.isArray(v) ? v.map(steady) : typeof v === "object" && v !== null ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, steady(x)])) : v;
const text = (v: unknown): string => JSON.stringify(steady(v));
const sorted = (all: TableSpec[]): TableSpec[] => [...all].sort((a, b) => a.name.localeCompare(b.name));
export const keptText = (k: Kept): string => text({ tables: sorted(k.tables), away: sorted(k.away) });
/** Bring a change that was made in one place into another, where something else may have changed since. */
export function mergeKept(before: Kept, after: Kept, mine: Kept): Kept {
  const find = (k: Kept, name: string) => [...k.tables, ...k.away].find((t) => t.name === name);
  const pick = <T>(b: T, a: T, m: T): T => (text(b) === text(a) ? m : a);
  const lists = <T extends object>(key: (x: T) => string, b: T[], a: T[], m: T[]): T[] => {
    const byKey = (list: T[], k: string) => list.find((x) => key(x) === k);
    return [...a.filter((x) => byKey(m, key(x)) !== undefined || byKey(b, key(x)) === undefined || text(byKey(b, key(x))) !== text(x)).map((x) => { const m1 = byKey(m, key(x)), b1 = byKey(b, key(x)); return m1 === undefined || b1 === undefined ? x : pick(b1, x, m1); }), ...m.filter((x) => byKey(a, key(x)) === undefined && byKey(b, key(x)) === undefined)];
  };
  const one = (name: string): TableSpec | null => {
    const b = find(before, name), a = find(after, name), m = find(mine, name);
    if (a === undefined) return m ?? null;
    if (b === undefined || m === undefined) return a;
    const { fields: f1, belongsTo: p1, away: w1, ...restB } = b, { fields: f2, belongsTo: p2, away: w2, ...restA } = a, { fields: f3, belongsTo: p3, away: w3, ...restM } = m;
    const rest = Object.fromEntries([...new Set([...Object.keys(restA), ...Object.keys(restM)])].map((k) => [k, pick((restB as any)[k], (restA as any)[k], (restM as any)[k])]).filter(([, v]) => v !== undefined)) as unknown as TableSpec;
    return withAway({ ...rest, fields: lists((f) => f.name, f1, f2, f3), belongsTo: lists((x) => x.field, p1, p2, p3) }, { fields: lists((f) => f.name, w1?.fields ?? [], w2?.fields ?? [], w3?.fields ?? []), belongsTo: lists((x) => x.field, w1?.belongsTo ?? [], w2?.belongsTo ?? [], w3?.belongsTo ?? []) });
  };
  const names = [...new Set([...after.tables, ...after.away, ...mine.tables, ...mine.away].map((t) => t.name))];
  const isAway = (k: Kept, name: string): boolean => k.away.some((t) => t.name === name);
  const all = names.map(one).filter((t) => t !== null);
  const hidden = (name: string): boolean => find(after, name) === undefined ? isAway(mine, name) : pick(isAway(before, name), isAway(after, name), find(mine, name) === undefined ? isAway(after, name) : isAway(mine, name));
  return keepAll(after, { tables: all.filter((t) => !hidden(t.name)), away: all.filter((t) => hidden(t.name)) });
}
/** The columns a section shows, after fields were changed or put away. A form also asks for whatever has to be filled in. */
export function fitColumns(t: TableSpec, columns: readonly string[], form: boolean, visitor: boolean): string[] {
  const now = columnsOf(t);
  const out = columns.map((c) => (now.includes(c) ? c : t.fields.find((f) => f.was?.includes(c))?.name)).filter((c) => c !== undefined);
  if (form) out.push(...t.fields.filter((f) => f.required).map((f) => f.name), ...(visitor ? [] : t.belongsTo.filter((b) => !b.optional).map((b) => b.field)));
  const all = [...new Set(out)];
  return all.length > 0 ? all : [t.fields.length === 0 ? now[0] ?? "id" : nameColumn(t)];
}

// ---- what an admin wants to change ----

export type Fill = { value: unknown } | { empty: true };
export interface DraftField { name: string | null; label: string; type: FieldType; required: boolean; values?: string[]; /** what records that already exist get */ fill?: Fill }
export interface DraftParent { field: string | null; table: string; required: boolean; fill?: Fill }
export interface Draft { name: string | null; label: string; one: string; says: string; fields: DraftField[]; belongsTo: DraftParent[]; /** tables where both sides can have many of each other */ both: string[]; public: TableSpec["public"]; employees: TableSpec["employees"] }
export type Action = { do: "save"; draft: Draft; rows?: unknown[][] } | { do: "away" | "back"; table: string } | { do: "undo" };

const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const words = (v: unknown, most: number): string => (typeof v === "string" ? v : "").replace(/[\p{Cc}\p{Cf}]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, most);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const oneOfThese = <T extends string>(v: unknown, all: readonly T[], otherwise: T): T => all.find((x) => x === v) ?? otherwise;
const fillOf = (v: unknown): { fill?: Fill } => { const f = obj(v); return "value" in f ? { fill: { value: f["value"] } } : f["empty"] === true ? { fill: { empty: true } } : {}; };
const nameOrNull = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
/** What the panel sent, checked. Nothing else gets further. */
export function readAction(sent: unknown): Action {
  const a = obj(sent);
  if (a["do"] === "undo") return { do: "undo" };
  if (a["do"] === "away" || a["do"] === "back") return { do: a["do"], table: String(a["table"] ?? "") };
  if (a["do"] !== "save") throw new Refused(400, "This change is not known.");
  const d = obj(a["draft"]);
  if (list(d["fields"]).length > MOST.fields) throw new Refused(400, `A list can have at most ${MOST.fields} fields.`);
  if (list(d["belongsTo"]).length > 10 || list(d["both"]).length > 10) throw new Refused(400, "A list can belong to at most 10 others.");
  const wrong: Record<string, string> = {};
  const fields = list(d["fields"]).map((v, i): DraftField => {
    const f = obj(v), type = FIELD_TYPES.find((x) => x === f["type"]);
    if (type === undefined) wrong[`field-${i}`] = "Choose what kind of field this is.";
    const values = type === "choice" ? [...new Set(list(f["values"]).map((x) => words(x, 60)).filter(Boolean))] : undefined;
    if (values !== undefined && (values.length < 2 || values.length > 50)) wrong[`values-${i}`] = "Write 2 to 50 answers to choose from, one on each line.";
    const said = words(f["label"], 60);
    if (said === "") wrong[`field-${i}`] = "Give this field a name.";
    return { name: nameOrNull(f["name"]), label: said, type: type ?? "string", required: f["required"] === true, ...(values === undefined ? {} : { values }), ...fillOf(f["fill"]) };
  });
  fields.forEach((f, i) => { if (f.label !== "" && fields.findIndex((x) => x.label.toLowerCase() === f.label.toLowerCase()) < i) wrong[`field-${i}`] = `There are two fields called "${f.label}". Give one of them another name.`; });
  const called = words(d["label"], 40);
  if (called === "") wrong["label"] = "Give the list a name, such as Customers.";
  if (Object.keys(wrong).length > 0) throw new Refused(400, Object.values(wrong)[0]!, wrong);
  const rows = a["rows"] === undefined ? undefined : list(a["rows"]).map(list);
  if (rows !== undefined && rows.length > MOST.rows) throw new Refused(400, `At most ${MOST.rows.toLocaleString("en")} records can be brought in at once. This list has ${rows.length.toLocaleString("en")}.`);
  return { do: "save", ...(rows === undefined || rows.length === 0 ? {} : { rows }), draft: {
    name: nameOrNull(d["name"]), label: called, one: words(d["one"], 40) || singular(called), says: words(d["says"], 160), fields,
    belongsTo: list(d["belongsTo"]).map((v) => { const b = obj(v); return { field: nameOrNull(b["field"]), table: String(b["table"] ?? ""), required: b["required"] === true, ...fillOf(b["fill"]) }; }),
    both: [...new Set(list(d["both"]).map(String))],
    public: oneOfThese(d["public"], ["nothing", "read", "add"], "nothing"), employees: oneOfThese(d["employees"], ["nothing", "read", "edit"], "nothing"),
  } };
}
const drop = <T extends object>(v: T): T => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)) as T;

/** @returns the description after an action, and the inner name of the table it was about. `busy` says which names something else already uses. */
export function after(now: Kept, action: Exclude<Action, { do: "undo" }>, busy: (name: string) => boolean = () => false): { next: Kept; name: string; fills: { column: string; fill: Fill }[] } {
  const every = [...now.tables, ...now.away];
  if (action.do !== "save") {
    const [from, to] = action.do === "away" ? [now.tables, now.away] : [now.away, now.tables];
    const t = from.find((x) => x.name === action.table);
    if (t === undefined) throw new Refused(404, "This list is not there any more.");
    const rest = from.filter((x) => x !== t), more = [...to, t];
    const next = action.do === "away" ? { tables: rest, away: more } : { tables: more, away: rest };
    if (next.tables.length > MOST.tables) throw new Refused(400, `A site can have at most ${MOST.tables} lists. Put one away first.`);
    return { next: tidy(next), name: t.name, fills: [] };
  }
  const { draft } = action;
  const old = draft.name === null ? undefined : now.tables.find((t) => t.name === draft.name);
  if (draft.name !== null && old === undefined) throw new Refused(404, "This list is not there any more.");
  if (now.tables.some((t) => t !== old && nameOf(t).toLowerCase() === draft.label.toLowerCase())) throw new Refused(400, `There already is a list called "${draft.label}".`, { label: "This name is taken." });
  if (now.tables.length + (old === undefined ? 1 : 0) + draft.both.length > MOST.tables) throw new Refused(400, `A site can have at most ${MOST.tables} lists. Put one away first.`);
  const taken = (name: string): boolean => busy(name) || every.some((t) => t.name === name || pascal(t.name) === pascal(name) || pascal(singular(t.name)) === pascal(singular(name)));
  const name = old?.name ?? innerName(draft.label, "list", taken);
  const hidden = old === undefined ? { fields: [], belongsTo: [] } : awayOf(old);
  const known = [...(old?.fields ?? []), ...hidden.fields], leads = [...(old?.belongsTo ?? []), ...hidden.belongsTo];
  const used = new Set([...known.map((f) => f.name), ...leads.map((b) => b.field)]);
  const inner = (said: string): string => { const n = innerName(said, "field", (x) => used.has(x) || used.has(`${x}_id`)); used.add(n); return n; };
  const fills: { column: string; fill: Fill }[] = [];
  const said = (n: string, l: string): string | undefined => (label(n) === l ? undefined : l);
  const fields = draft.fields.map((d, i): TableField => {
    const before = d.name === null ? undefined : known.find((f) => f.name === d.name);
    if (d.name !== null && (before === undefined || draft.fields.findIndex((x) => x.name === d.name) !== i)) throw new Refused(400, `The field "${d.label}" is not there any more.`, { [`field-${i}`]: "Not there any more." });
    let column = before?.name ?? inner(d.label), was = before?.was;
    if (before !== undefined && before.type !== d.type && !stays(before.type, d.type)) {
      was = [...(before.was ?? []), before.name];
      column = inner(before.name.replace(/_\d+$/, ""));
    }
    if (d.fill !== undefined) fills.push({ column, fill: d.fill });
    return drop({ name: column, type: d.type, required: d.required, values: d.values, label: said(column, d.label), was }) as TableField;
  });
  const belongsTo = draft.belongsTo.map((d): Parent => {
    const before = d.field === null ? undefined : leads.find((b) => b.field === d.field);
    const parent = now.tables.find((t) => t.name === (before?.table ?? d.table));
    if (parent === undefined || (d.field !== null && before === undefined)) throw new Refused(400, "The list it should belong to is not there any more.");
    let column = before?.field ?? "";
    if (column === "") { const base = singular(parent.name).slice(0, 40); column = `${base}_id`; for (let n = 2; used.has(column); n += 1) column = `${base}_${n}_id`; used.add(column); }
    if (d.fill !== undefined) fills.push({ column, fill: d.fill });
    const twin = draft.belongsTo.filter((x) => x.table === parent.name).length > 1 && before === undefined && draft.belongsTo.findIndex((x) => x.table === parent.name) !== draft.belongsTo.indexOf(d);
    return drop({ table: parent.name, field: column, optional: d.required ? undefined : true, label: before?.label ?? (twin ? `${oneOf(parent)} ${column.replace(/\D/g, "")}`.trim() : undefined) }) as Parent;
  });
  if (fields.length === 0 && belongsTo.length < 2) throw new Refused(400, "Add at least one field.", { fields: "Add at least one field." });
  const plain = drop({ name, says: draft.says, fields, belongsTo, public: draft.public, employees: draft.employees, label: said(name, draft.label), one: label(singular(name)) === draft.one && said(name, draft.label) === undefined ? undefined : draft.one }) as TableSpec;
  const table = withAway(plain, hidden);
  const links = draft.both.map((other): TableSpec => {
    const t = now.tables.find((x) => x.name === other);
    if (t === undefined || other === name) throw new Refused(400, "Choose another list for this.");
    const both = { ...table, name }, title = `${draft.label} and ${nameOf(t).toLowerCase()}`;
    const link = innerName(`${name}_${other}`, "list", (x) => taken(x) || x === name);
    return drop({ name: link, says: `Which ${draft.label.toLowerCase()} and ${nameOf(t).toLowerCase()} go together.`, fields: [], belongsTo: [both, t].map((x) => ({ table: x.name, field: `${singular(x.name)}_id` })), public: draft.public === "read" && t.public === "read" ? "read" : "nothing", employees: draft.employees, label: title, one: "Pair" } as TableSpec);
  });
  const tables = [...(old === undefined ? [...now.tables, table] : now.tables.map((t) => (t === old ? table : t))), ...links];
  const next = keepAll(now, { tables, away: now.away });
  try { inOrder(next.tables); } catch { throw new Refused(400, `This would go round in a circle: "${draft.label}" would belong to something that already belongs to it.`, { belongsTo: "Choose another list." }); }
  const wide = next.tables.find((t) => columnsOf(t).length + awayOf(t).fields.length + awayOf(t).belongsTo.length > MOST.columns);
  if (wide !== undefined) throw new Refused(400, `"${nameOf(wide)}" has too many fields, with the ones that were put away. Make a second list that belongs to it.`);
  return { next, name, fills };
}

// ---- in words ----

export const KIND: Record<FieldType, string> = { string: "Short text", text: "Long text", integer: "Whole number", decimal: "Price or decimal", boolean: "Yes or no", date: "Date", email: "Email", phone: "Phone", choice: "One of a list" };
export interface Line { text: string; care?: true }
export const some = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
const and = (items: string[]): string => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

/** What will change, in sentences for people who have never heard of a database. */
export function inWords(now: Kept, next: Kept, records: Record<string, number>, team: boolean): Line[] {
  const out: Line[] = [];
  const say = (t: string, care = false): void => { out.push(care ? { text: t, care } : { text: t }); };
  const open = (t: TableSpec, old?: TableSpec): void => {
    if (t.public === "read" && old?.public !== "read") { const people = t.fields.filter((f) => ["email", "phone"].includes(f.type)); say(`Everyone on the internet can see everything in "${nameOf(t)}"${people.length > 0 ? `, also ${and(people.map((f) => `"${fieldName(f)}"`))}` : ""}. Signing in is not needed.`, true); }
    else if (t.public === "read" && old !== undefined) { const fresh = t.fields.filter((f) => !old.fields.some((x) => x.name === f.name || f.was?.includes(x.name))); if (fresh.length > 0) say(`Everyone on the internet can also see ${and(fresh.map((f) => `"${fieldName(f)}"`))}, because "${nameOf(t)}" is open to visitors.`, true); }
    if (t.public === "add" && old?.public !== "add") say(`Visitors can send in a new record for "${nameOf(t)}", but cannot see any.`);
    if (t.public === "nothing" && old !== undefined && old.public !== "nothing") say(`Visitors can no longer ${old.public === "read" ? "see" : "add to"} "${nameOf(t)}".`);
    if (team && t.employees !== old?.employees) say(`Employees can ${{ nothing: "not see", read: "see, but not change,", edit: "see and change" }[t.employees]} "${nameOf(t)}".`);
  };
  const leads = (t: TableSpec, b: Parent): string => { const p = next.tables.find((x) => x.name === b.table)!; return `Each ${oneOf(t).toLowerCase()} belongs to one ${parentName(b, p).toLowerCase()}. One ${oneOf(p).toLowerCase()} can have many ${nameOf(t).toLowerCase()}.`; };
  for (const t of next.tables) {
    const old = now.tables.find((x) => x.name === t.name), n = records[t.name] ?? 0;
    if (old === undefined) {
      if (now.away.some((x) => x.name === t.name)) say(`"${nameOf(t)}" comes back${n > 0 ? `, with ${n === 1 ? "its record" : `all its ${some(n, "record")}`}` : ""}.`);
      else if (t.fields.length === 0) say(`A new list "${nameOf(t)}", to say which ones go together. Both can have many of each other.`);
      else say(`A new list "${nameOf(t)}" with ${some(t.fields.length, "field")}: ${and(t.fields.map(fieldName))}.`);
      if (t.fields.length > 0) t.belongsTo.forEach((b) => say(leads(t, b)));
      open(t);
      continue;
    }
    const safe = n === 0 ? "" : n === 1 ? " Your record keeps everything." : ` Your ${some(n, "record")} keep everything.`;
    if (nameOf(old) !== nameOf(t)) say(`"${nameOf(old)}" is now called "${nameOf(t)}".`);
    else if (oneOf(old) !== oneOf(t)) say(`One of them is now called "${oneOf(t)}".`);
    if (old.says !== t.says) say("The short description is different.");
    const gone = new Set<string>();
    for (const f of t.fields) {
      const from = old.fields.find((x) => x.name === f.name) ?? old.fields.find((x) => (f.was?.includes(x.name) || x.was?.includes(f.name)) && !t.fields.some((y) => y.name === x.name));
      const back = from === undefined ? old.away?.fields.find((x) => x.name === f.name || f.was?.includes(x.name)) : undefined;
      if (from === undefined) {
        say(back !== undefined || old.away?.fields.some((x) => x.name === f.name) ? `The field "${fieldName(f)}" comes back, with its values.` : `A new field "${fieldName(f)}".${safe}`);
        if (back !== undefined && back.type !== f.type) say(`"${fieldName(f)}" changes from "${KIND[back.type]}" to "${KIND[f.type]}".${n > 0 ? " Its values come along." : ""}`);
        if (f.required) say(`"${fieldName(f)}" must be filled in from now on.`);
        continue;
      }
      gone.add(from.name);
      if (fieldName(from) !== fieldName(f)) say(`"${fieldName(from)}" is now called "${fieldName(f)}".`);
      if (from.type !== f.type) say(`"${fieldName(f)}" changes from "${KIND[from.type]}" to "${KIND[f.type]}".${n > 0 ? " Its values come along." : ""}`);
      if (from.required !== f.required) say(f.required ? `"${fieldName(f)}" must be filled in from now on.` : `"${fieldName(f)}" can be left empty from now on.`);
      if (from.type === "choice" && f.type === "choice") {
        const more = f.values!.filter((v) => !from.values!.includes(v)), less = from.values!.filter((v) => !f.values!.includes(v));
        if (more.length > 0) say(`"${fieldName(f)}" also offers ${and(more.map((v) => `"${v}"`))}.`);
        if (less.length > 0) say(`"${fieldName(f)}" no longer offers ${and(less.map((v) => `"${v}"`))}. Records that say so keep it until someone changes them.`);
        if (more.length + less.length === 0 && text(from.values) !== text(f.values)) say(`The answers of "${fieldName(f)}" are in a new order.`);
      }
    }
    for (const f of old.fields.filter((x) => !gone.has(x.name))) say(`"${fieldName(f)}" is put away. Nobody sees it any more, its values stay, and you can bring it back.`);
    for (const b of t.belongsTo) {
      const from = old.belongsTo.find((x) => x.field === b.field);
      if (from === undefined) say(`${leads(t, b)}${old.away?.belongsTo.some((x) => x.field === b.field) ? " What was chosen before comes back." : ""}`);
      else if (from.optional !== b.optional) say(b.optional ? `A ${oneOf(t).toLowerCase()} may also have no ${parentName(b).toLowerCase()}.` : `Each ${oneOf(t).toLowerCase()} must have a ${parentName(b).toLowerCase()} from now on.`);
    }
    for (const b of old.belongsTo.filter((x) => !t.belongsTo.some((y) => y.field === x.field))) say(`"${nameOf(t)}" no longer shows the ${parentName(b, now.tables.find((x) => x.name === b.table)).toLowerCase()}. What was chosen stays, and you can bring it back.`);
    const order = (x: TableSpec): string => text(x.fields.map((f) => f.name).filter((c) => t.fields.some((f) => f.name === c) && old.fields.some((f) => f.name === c)));
    if (order(old) !== order(t)) say("The fields are in a new order.");
    open(t, old);
  }
  for (const t of now.tables) if (!next.tables.some((x) => x.name === t.name)) { const n = records[t.name] ?? 0; say(`"${nameOf(t)}" is put away. Nobody sees it any more.${n > 0 ? ` ${n === 1 ? "Its record stays" : `Its ${some(n, "record")} stay`}, and you can bring everything back.` : " You can bring it back."}`); }
  return out;
}
