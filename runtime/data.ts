// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { asc, count, desc, eq, inArray, like, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "./auth.ts";
import { Refused } from "../src/refused.ts";
import { askerOf, forTeam, offered, personOf, titleOf } from "../src/guide/tables.ts";
import { columnName, columnsOf, nameColumn, nameOf, oneOf, strangers, type FieldType, type TableSpec } from "../src/spec.ts";
import * as own from "./tables.ts";

export { Refused };
export type Row = Record<string, unknown> & { id: number };
export interface Table { spec: TableSpec; table: any; all: () => Record<string, Table> }

/** The tables as they are now. Admins change them in the panel while the site runs, so every request looks here (runtime/live.ts fills it). */
export interface View { stamp: string; name: string; tables: Record<string, Table>; away: TableSpec[]; /** must-fill fields that are so new that open forms do not have them yet */ fresh(table: string): Set<string>; again(): Promise<void> }
const views = new WeakMap<object, View>();
export const setView = (db: Db, view: View): void => { views.set(db, view); };
export const viewOf = (db: Db): View | undefined => views.get(db);

/** Writes together with a check that the tables are still the ones we know. If an admin changed them a moment ago, nothing is written. */
async function write(db: Db, work: any[]): Promise<any[]> {
  const view = views.get(db);
  if (view === undefined) return db.batch(work as [any]);
  // Only when the newest change is another one, this tries to set a NOT NULL column to NULL, which the database refuses.
  const guard = db.update(own.changes).set({ name: sql`NULL` as any }).where(sql`${own.changes.number} = (SELECT max(number) FROM ${own.changes}) AND ${own.changes.name} <> ${view.name}`);
  return (await db.batch([guard, ...work] as [any])).slice(1);
}
const isOld = (e: unknown): boolean => { for (let x = e as any; x instanceof Error; x = x.cause) if (/(?:UNIQUE|NOT NULL) constraint failed: vbs_changes/.test(x.message)) return true; return false; };

/** A form that was opened before the kind of a field changed still sends the old name. Its value is taken along. */
function renamed(spec: TableSpec, input: Record<string, unknown>): Record<string, unknown> {
  const out = { ...input };
  for (const f of spec.fields) if (!(f.name in out)) { const old = f.was?.findLast((w) => w in out); if (old !== undefined) out[f.name] = plain(f.type, out[old]); }
  return out;
}
const YES = /^(?:1|yes|true|on)$/i;
const plain = (to: FieldType, v: unknown): unknown => {
  if (typeof v !== "string") return typeof v === "boolean" && to !== "boolean" ? (v ? "Yes" : "No") : v;
  if (to === "decimal") return v.trim().replace(/,(?=\d{1,2}$)/, ".");
  if (to === "boolean") return YES.test(v.trim());
  if (to === "date") return v.trim().replace(/^(\d\d)\.(\d\d)\.(\d{4})$/, "$3-$2-$1");
  return v;
};

/** Only the team says that a booking is confirmed or paid. What a visitor sends for it does not count. */
export function fromVisitor(spec: TableSpec, input: Record<string, unknown>): Record<string, unknown> {
  const team = spec.fields.filter((f) => !f.required && f.type !== "string" && f.type !== "text" && forTeam(spec, f.name)).map((f) => f.name);
  return Object.fromEntries(Object.entries(input).filter(([name]) => !team.includes(name)));
}

/** What a visitor sent that is not kept: fields the list does not have, and what only the team fills in. */
export function leftOut(spec: TableSpec, input: Record<string, unknown>, all: Record<string, TableSpec>): string[] {
  const kept = fromVisitor(spec, input), closed = spec.belongsTo.filter((b) => all[b.table] === undefined || !offered(spec, all[b.table]!)).map((b) => b.field);
  return Object.entries(input).filter(([k, v]) => v !== "" && v !== null && (strangers(spec, input).includes(k) || !(k in kept) || closed.includes(k))).map(([k]) => k);
}

/** Check a record against its table. `partial` is for an edit: only the fields that were sent. */
export function checkRecord(spec: TableSpec, input: Record<string, unknown>, partial = false, visitor = false, fresh: Set<string> = new Set()): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const wrong: Record<string, string> = {};
  input = renamed(spec, input);
  const asker = askerOf(spec), person = personOf(spec)?.field, known = asker.length > 0 && String(input["name"] ?? input["email"] ?? "").trim() !== "";
  for (const f of [...spec.fields, ...spec.belongsTo.map((b) => ({ name: b.field, type: "integer" as const, required: !visitor && b.optional !== true && !(known && b.field === person), values: undefined }))]) {
    if (partial && !(f.name in input)) continue;
    const raw = typeof input[f.name] === "string" ? (input[f.name] as string).trim() : input[f.name];
    if (f.type === "boolean") { out[f.name] = raw === true || raw === 1 || (typeof raw === "string" && YES.test(raw)); continue; }
    if (raw === undefined || raw === null || raw === "") {
      if ((f.required || (visitor && asker.includes(f.name))) && !(raw === undefined && fresh.has(f.name))) wrong[f.name] = `${columnName(spec, f.name, [])} is needed.`;
      else out[f.name] = null;
      continue;
    }
    if (f.type === "integer" || f.type === "decimal") {
      const n = typeof raw === "string" || typeof raw === "number" ? Number(raw) : NaN;
      if (!Number.isFinite(n) || (f.type === "integer" && !Number.isSafeInteger(n))) wrong[f.name] = f.type === "integer" ? "Write a whole number, like 12." : "Write a number, like 12.50.";
      out[f.name] = n;
      continue;
    }
    const text = String(raw);
    out[f.name] = text;
    if (f.type === "email" && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(text)) wrong[f.name] = "Write an email address, like sam@mail.com.";
    else if (f.type === "phone" && !/^\+?[\d ()-]{5,24}$/.test(text)) wrong[f.name] = "Write a phone number, like +971 50 123 4567.";
    else if (f.type === "date") { const d = /^\d{4}-\d\d-\d\d$/.test(text) ? new Date(`${text}T00:00:00Z`) : null; if (d === null || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== text) wrong[f.name] = "Write a date like 2026-12-31."; }
    else if (f.type === "choice" && !f.values!.includes(text)) wrong[f.name] = `Choose one of: ${f.values!.join(", ")}.`;
    else if (text.length > (f.type === "text" ? 10_000 : 300)) wrong[f.name] = "This is too long.";
  }
  // Nothing is thrown away in silence. A visitor cannot repair a form, so there the log of the developer names what was left out.
  if (!visitor) for (const name of strangers(spec, input)) wrong[name] = `There is no field "${name}" in ${spec.name.replaceAll("_", " ")}, so nothing was saved. The fields are: ${columnsOf(spec).join(", ")}.`;
  if (Object.keys(wrong).length > 0) throw new Refused(400, Object.values(wrong)[0]!, wrong);
  return out;
}

async function checkParents(db: Db, t: Table, values: Record<string, unknown>): Promise<void> {
  for (const b of t.spec.belongsTo) {
    if (values[b.field] === undefined || values[b.field] === null) continue;
    const parent = t.all()[b.table]!;
    const [hit] = await db.select({ id: parent.table.id }).from(parent.table).where(eq(parent.table.id, values[b.field] as number));
    if (hit === undefined) throw new Refused(400, `There is no such ${oneOf(parent.spec).toLowerCase()}.`, { [b.field]: "Choose one from the list." });
  }
}
export interface Ask { q?: string | undefined; sort?: string | undefined; down?: boolean; page?: number; size?: number; may?: ((t: TableSpec) => boolean) | undefined }

/** The ready-made functions of one table. src/helpers/functions/server/ gives them names such as addMember. */
export const crud = (built: Table) => {
  const { name } = built.spec;
  /** Do something with the table as it is now, and once more when it changed in that very moment. */
  const on = async <T>(db: Db, work: (t: Table, fresh: Set<string>) => Promise<T>): Promise<T> => {
    for (let turn = 1; ; turn += 1) {
      const view = views.get(db);
      const t = view === undefined ? built : Object.hasOwn(view.tables, name) ? view.tables[name]! : null;
      if (t === null) throw new Refused(404, "This list was put away.");
      try { return await work(t, view?.fresh(name) ?? new Set()); } catch (e) { if (view === undefined || turn > 3 || !isOld(e)) throw e; await view.again(); }
    }
  };
  const get = async (db: Db, id: number, { spec, table }: Table): Promise<Row> => {
    const [row] = Number.isSafeInteger(id) ? await db.select().from(table).where(eq(table.id, id)) : [];
    if (row === undefined) throw new Refused(404, `This ${oneOf(spec).toLowerCase()} does not exist.`);
    return row as Row;
  };
  return {
    list: (db: Db, ask: Ask = {}): Promise<{ rows: Row[]; total: number; names: Record<string, Record<number, string>> }> => on(db, async (t) => {
      const { spec, table } = t;
      const size = Math.min(100, Math.max(1, Number.isSafeInteger(ask.size) ? ask.size! : 50));
      const page = Number.isSafeInteger(ask.page) && ask.page! > 0 ? ask.page! : 1;
      const words = searchable(ask.q);
      const where = words ? or(...spec.fields.filter((f) => !["integer", "decimal", "boolean"].includes(f.type)).map((f) => like(table[f.name], `%${words}%`))) : undefined;
      const column = table[ask.sort !== undefined && [...columnsOf(spec), "id", "created_at"].includes(ask.sort) ? ask.sort : "id"];
      const [rows, [total]] = await Promise.all([
        db.select().from(table).where(where).orderBy(ask.down === false ? asc(column) : desc(column)).limit(size).offset((page - 1) * size) as unknown as Promise<Row[]>,
        db.select({ n: count() }).from(table).where(where),
      ]);
      const names: Record<string, Record<number, string>> = {};
      for (const b of spec.belongsTo) {
        const ids = [...new Set(rows.map((row) => row[b.field] as number | null).filter((id) => id !== null))];
        const parent = t.all()[b.table]!;
        const found = ids.length === 0 ? [] : ((await db.select().from(parent.table).where(inArray(parent.table.id, ids))) as Row[]);
        // Names are only for those who may read that list. A bike everyone can see does not say whose it is.
        if (ask.may !== undefined && !ask.may(parent.spec)) continue;
        // A repair is easier to recognise by its customer, one step further.
        const person = personOf(parent.spec), far: Record<string, Record<number, string>> = {};
        if (person !== undefined && ask.may?.(t.all()[person.table]!.spec) === true) {
          const people = t.all()[person.table]!, who = [...new Set(found.map((row) => row[person.field] as number | null).filter((id) => id !== null))];
          far[person.field] = who.length === 0 ? {} : Object.fromEntries(((await db.select().from(people.table).where(inArray(people.table.id, who))) as Row[]).map((row) => [row.id, String(row[nameColumn(people.spec)] ?? row.id)]));
        }
        names[b.field] = Object.fromEntries(found.map((row) => [row.id, titleOf(parent.spec, row, far)]));
      }
      return { rows, total: total?.n ?? 0, names };
    }),
    get: (db: Db, id: number): Promise<Row> => on(db, (t) => get(db, id, t)),
    add: (db: Db, input: Record<string, unknown>, visitor = false): Promise<Row> => on(db, async (t, fresh) => {
      const values = checkRecord(t.spec, visitor ? fromVisitor(t.spec, input) : input, false, visitor, fresh);
      // A visitor may only point at records that the form offers. The team fills in the rest.
      if (visitor) for (const b of t.spec.belongsTo) if (!offered(t.spec, t.all()[b.table]!.spec)) values[b.field] = null;
      await checkParents(db, t, values);
      return (await write(db, [db.insert(t.table).values(values).returning()]))[0][0] as Row;
    }),
    /** All or none. */
    addMany: (db: Db, inputs: Record<string, unknown>[]): Promise<number> => on(db, async (t, fresh) => {
      const values = inputs.map((x) => checkRecord(t.spec, x, false, false, fresh));
      for (const v of values) await checkParents(db, t, v);
      if (values.length > 0) await write(db, values.map((v) => db.insert(t.table).values(v)));
      return values.length;
    }),
    edit: (db: Db, id: number, input: Record<string, unknown>): Promise<Row> => on(db, async (t) => {
      await get(db, id, t);
      const values = checkRecord(t.spec, input, true);
      await checkParents(db, t, values);
      if (Object.keys(values).length > 0) await write(db, [db.update(t.table).set(values).where(eq(t.table.id, id))]);
      return get(db, id, t);
    }),
    remove: (db: Db, id: number): Promise<void> => on(db, async (t) => {
      await get(db, id, t);
      for (const other of Object.values(t.all())) for (const b of other.spec.belongsTo.filter((x) => x.table === name)) {
        const [row] = await db.select({ n: count() }).from(other.table).where(eq(other.table[b.field], id));
        if ((row?.n ?? 0) > 0) throw new Refused(409, `${row!.n} ${nameOf(other.spec).toLowerCase()} still belong to it. Remove or move them first.`);
      }
      // What was put away may still lead here. It must be whole when it comes back.
      const view = views.get(db);
      const hidden = view === undefined ? [] : [...view.away.flatMap((x) => [...x.belongsTo, ...(x.away?.belongsTo ?? [])].map((b) => ({ x, b }))), ...Object.values(view.tables).flatMap(({ spec: x }) => (x.away?.belongsTo ?? []).map((b) => ({ x, b })))].filter(({ b }) => b.table === name);
      for (const { x, b } of hidden) {
        const [row] = await db.all<{ n: number }>(sql`SELECT count(*) AS n FROM ${sql.identifier(x.name)} WHERE ${sql.identifier(b.field)} = ${id}`);
        if ((row?.n ?? 0) > 0) throw new Refused(409, `Something in "${nameOf(x)}" that was put away still belongs to it. An admin can bring it back under "Add or change tables" and remove it there first.`);
      }
      await write(db, [db.delete(t.table).where(eq(t.table.id, id))]);
    }),
  };
};
/** D1 takes at most 50 bytes for what is searched. */
const searchable = (q: string | undefined): string => { let words = q?.trim().slice(0, 48).replace(/[%_]/g, " ").trim() ?? ""; while (new TextEncoder().encode(words).length > 48) words = words.slice(0, -1); return words; };
export type Crud = ReturnType<typeof crud>;
