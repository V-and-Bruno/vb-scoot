// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { desc, gt } from "drizzle-orm";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import type { Db } from "./auth.ts";
import { crud, setView, type Crud, type Table, type View } from "./data.ts";
import { keptText } from "../src/table-core.ts";
import type { Kept, TableSpec } from "../src/spec.ts";
import * as own from "./tables.ts";

/** The tables as they are at this moment: the ones the site was built with, or newer ones from the panel. */
export interface Live extends View { number: number; kept: Kept; specs: TableSpec[]; cruds: Record<string, Crud> }

const drizzled = (t: TableSpec): unknown => sqliteTable(t.name, {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ...Object.fromEntries(t.fields.map((f) => [f.name, f.type === "decimal" ? real(f.name) : f.type === "integer" ? integer(f.name) : f.type === "boolean" ? integer(f.name, { mode: "boolean" }) : text(f.name)])),
  ...Object.fromEntries(t.belongsTo.map((b) => [b.field, integer(b.field)])),
  created_at: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});
/** Short, and different whenever the description is. */
const stampOf = (name: string, kept: Kept): string => { let n = 5381; for (const c of keptText(kept)) n = ((n * 33) ^ c.charCodeAt(0)) >>> 0; return `${name}/${n.toString(36)}`; };
const HOUR = 3_600_000;

export function live(built: Kept, change: number, schema: Record<string, unknown>) {
  const make = (kept: Kept, name: string, number: number, before: Kept | null, until: number, own: boolean): Omit<Live, "again"> => {
    const tables: Record<string, Table> = Object.fromEntries(kept.tables.map((spec) => [spec.name, { spec, table: own && schema[spec.name] ? schema[spec.name] : drizzled(spec), all: () => tables }]));
    const fresh: Record<string, Set<string>> = Object.fromEntries(kept.tables.map((t) => { const old = before?.tables.find((x) => x.name === t.name); return [t.name, new Set(old === undefined ? [] : [...t.fields.filter((f) => f.required && !old.fields.some((x) => x.name === f.name)).map((f) => f.name), ...t.belongsTo.filter((b) => !old.belongsTo.some((x) => x.field === b.field)).map((b) => b.field)])]; }));
    return { kept, specs: kept.tables, away: kept.away, tables, cruds: Object.fromEntries(Object.entries(tables).map(([n, t]) => [n, crud(t)])), name, number, stamp: stampOf(name, kept), fresh: (table) => (Date.now() < until ? fresh[table] ?? new Set() : new Set()) };
  };
  const first: Live = { ...make(built, "", change, null, 0, true), again: async () => {} };
  let kept: Omit<Live, "again"> | null = null;
  /** Look once for each request; the whole description is only read again when it is another one. */
  async function look(db: Db): Promise<Live> {
    let newest: { name: string } | undefined;
    try { [newest] = await db.select({ name: own.changes.name }).from(own.changes).orderBy(desc(own.changes.number)).limit(1); } catch (e) { if (!/no such table/.test(`${String(e)} ${String((e as Error).cause)}`)) throw e; }
    if (kept === null || kept.name !== (newest?.name ?? "")) {
      if (newest === undefined) kept = first;
      else {
        const [[row], [old]] = await Promise.all([
          db.select({ name: own.changes.name, number: own.changes.number, after: own.changes.after, at: own.changes.at }).from(own.changes).orderBy(desc(own.changes.number)).limit(1),
          db.select({ before: own.changes.before }).from(own.changes).where(gt(own.changes.at, new Date(Date.now() - HOUR))).orderBy(own.changes.number).limit(1),
        ]);
        // A site that was built with this change, or after it, knows better: something may have been added in the project since.
        const mine = row!.number <= change;
        kept = make(mine ? built : JSON.parse(row!.after) as Kept, row!.name, Math.max(row!.number, change), old === undefined ? null : JSON.parse(old.before) as Kept, row!.at.getTime() + HOUR, mine);
      }
    }
    const now: Live = { ...kept, again: async () => { await look(db); } };
    setView(db, now);
    return now;
  }
  return { first, look };
}
