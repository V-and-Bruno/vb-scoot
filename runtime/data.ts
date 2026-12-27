// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { and, asc, count, desc, eq, inArray, like, or, type SQL } from "drizzle-orm";
import type { Db } from "./auth.ts";
import { askerOf, forTeam, offered, personOf, titleOf } from "../src/guide/tables.ts";
import { columnsOf, label, nameColumn, singular, strangers, type TableSpec } from "../src/spec.ts";

/** A mistake the person can fix: it says which field and what to do. */
export class Refused extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409 | 429;
  readonly fields: Record<string, string>;
  constructor(status: Refused["status"], message: string, fields: Record<string, string> = {}) { super(message); this.status = status; this.fields = fields; }
}
export type Row = Record<string, unknown> & { id: number };
export interface Table { spec: TableSpec; table: any; all: () => Record<string, Table> }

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
export function checkRecord(spec: TableSpec, input: Record<string, unknown>, partial = false, visitor = false): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const wrong: Record<string, string> = {};
  const asker = askerOf(spec), person = personOf(spec)?.field, known = asker.length > 0 && String(input["name"] ?? input["email"] ?? "").trim() !== "";
  for (const f of [...spec.fields, ...spec.belongsTo.map((b) => ({ name: b.field, type: "integer" as const, required: !visitor && !(known && b.field === person), values: undefined }))]) {
    if (partial && !(f.name in input)) continue;
    const raw = typeof input[f.name] === "string" ? (input[f.name] as string).trim() : input[f.name];
    if (f.type === "boolean") { out[f.name] = raw === true || raw === "true" || raw === 1 || raw === "on"; continue; }
    if (raw === undefined || raw === null || raw === "") {
      if (f.required || (visitor && asker.includes(f.name))) wrong[f.name] = `${label(f.name)} is needed.`;
      else out[f.name] = null;
      continue;
    }
    if (f.type === "integer" || f.type === "decimal") {
      const n = Number(raw);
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
    if (hit === undefined) throw new Refused(400, `There is no such ${singular(b.table).replaceAll("_", " ")}.`, { [b.field]: "Choose one from the list." });
  }
}
export interface Ask { q?: string | undefined; sort?: string | undefined; down?: boolean; page?: number; size?: number; may?: ((t: TableSpec) => boolean) | undefined }

/** The ready-made functions of one table. src/helpers/functions/server/ gives them names such as addMember. */
export const crud = (t: Table) => {
  const { spec, table } = t;
  const by = (id: number): SQL => eq(table.id, id);
  const get = async (db: Db, id: number): Promise<Row> => {
    const [row] = Number.isSafeInteger(id) ? await db.select().from(table).where(by(id)) : [];
    if (row === undefined) throw new Refused(404, `This ${singular(spec.name).replaceAll("_", " ")} does not exist.`);
    return row as Row;
  };
  return {
    spec,
    async list(db: Db, ask: Ask = {}): Promise<{ rows: Row[]; total: number; names: Record<string, Record<number, string>> }> {
      const size = Math.min(100, Math.max(1, ask.size ?? 50));
      const words = ask.q?.trim().slice(0, 60);
      const where = words ? or(...spec.fields.filter((f) => !["integer", "decimal", "boolean"].includes(f.type)).map((f) => like(table[f.name], `%${words.replace(/[%_]/g, " ")}%`))) : undefined;
      const column = table[ask.sort !== undefined && [...columnsOf(spec), "id", "created_at"].includes(ask.sort) ? ask.sort : "id"];
      const [rows, [total]] = await Promise.all([
        db.select().from(table).where(where).orderBy(ask.down === false ? asc(column) : desc(column)).limit(size).offset((Math.max(1, ask.page ?? 1) - 1) * size) as unknown as Promise<Row[]>,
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
    },
    get,
    async add(db: Db, input: Record<string, unknown>, visitor = false): Promise<Row> {
      const values = checkRecord(spec, visitor ? fromVisitor(spec, input) : input, false, visitor);
      // A visitor may only point at records that the form offers. The team fills in the rest.
      if (visitor) for (const b of spec.belongsTo) if (!offered(spec, t.all()[b.table]!.spec)) values[b.field] = null;
      await checkParents(db, t, values);
      return ((await db.insert(table).values(values).returning()) as Row[])[0]!;
    },
    /** All or none. */
    async addMany(db: Db, inputs: Record<string, unknown>[]): Promise<number> {
      const values = inputs.map((x) => checkRecord(spec, x));
      for (const v of values) await checkParents(db, t, v);
      const [first, ...rest] = values.map((v) => db.insert(table).values(v));
      if (first !== undefined) await db.batch([first, ...rest]);
      return values.length;
    },
    async edit(db: Db, id: number, input: Record<string, unknown>): Promise<Row> {
      await get(db, id);
      const values = checkRecord(spec, input, true);
      await checkParents(db, t, values);
      if (Object.keys(values).length > 0) await db.update(table).set(values).where(by(id));
      return get(db, id);
    },
    async remove(db: Db, id: number): Promise<void> {
      await get(db, id);
      for (const other of Object.values(t.all())) for (const b of other.spec.belongsTo.filter((x) => x.table === spec.name)) {
        const [row] = await db.select({ n: count() }).from(other.table).where(and(eq(other.table[b.field], id)));
        if ((row?.n ?? 0) > 0) throw new Refused(409, `${row!.n} ${other.spec.name.replaceAll("_", " ")} still belong to it. Remove or move them first.`);
      }
      await db.delete(table).where(by(id));
    },
  };
};
export type Crud = ReturnType<typeof crud>;
