// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { desc } from "drizzle-orm";
import type { Context, Hono } from "hono";
import type { Db, Person } from "./auth.ts";
import { Refused, checkRecord } from "./data.ts";
import type { Live } from "./live.ts";
import * as own from "./tables.ts";
import { MOST, after, inWords, keepAll, keptText, misfits, readAction, safeName, some, sqlBetween, takesOf, type Action, type Line } from "../src/table-core.ts";
import { asCsv } from "../src/lists.ts";
import { columnName, columnsOf, fieldName, nameOf, type Kept, type Layer, type TableSpec } from "../src/spec.ts";

// Admins change the tables in the panel. "check" says what would happen, "change" does it: the same function, so both always agree.

/** A field that has to be filled in, while some records have nothing there. */
export interface Ask { column: string; label: string; records: number; place: { list: "fields" | "belongsTo"; at: number } }
/** Values that would not survive a change of kind. */
export interface Stop { label: string; text: string; examples: string[] }
export interface Checked { stamp: string; name: string; lines: Line[]; sql: string; asks: Ask[]; stops: Stop[]; wrongRows: { row: number; text: string }[]; wrongTotal: number }

interface Tools {
  need(c: Context, layer: Layer): Person;
  bodyOf(c: Context): Promise<Record<string, unknown>>;
  look(db: Db): Promise<Live>;
  /** the sections of the pages that show a table, in words */
  shown(db: Db, table: string): Promise<string[]>;
  busy(name: string): boolean;
  mayRead(t: TableSpec, p: Person | null): boolean;
  team: boolean;
}
type Statement = { bind(...v: unknown[]): Statement; all(): Promise<{ results: any[] }> };
type D1 = { prepare(sql: string): Statement; batch(all: Statement[]): Promise<{ results: any[] }[]> };

/** How many records each table has, in one question: the free plan allows only a few for each visit. */
export async function totals(d1: D1, names: string[]): Promise<Record<string, number>> {
  if (names.length === 0) return {};
  return (await d1.prepare(`SELECT ${names.map((n) => `(SELECT count(*) FROM ${safeName(n)}) AS ${n}`).join(", ")}`).all()).results[0] ?? {};
}
const same = (a: Kept, b: Kept): boolean => keptText(a) === keptText(b);
const LATE = "Someone else changed the lists in the meantime. This is how they look now; please make your change again.";

export function tableRoutes(api: Hono<any>, { need, bodyOf, look, shown, busy, mayRead, team }: Tools): void {
  const dbOf = (c: Context): { db: Db; d1: D1 } => ({ db: c.get("db"), d1: (c.env as any).DB });
  api.get("/tables", async (c) => {
    need(c, "admin");
    const { db, d1 } = dbOf(c), now = await look(db);
    const [counts, rows] = await Promise.all([totals(d1, [...now.specs, ...now.away].map((t) => t.name)), db.select({ number: own.changes.number, what: own.changes.what, who: own.changes.who, at: own.changes.at }).from(own.changes).orderBy(desc(own.changes.number)).limit(30)]);
    const [newest] = rows.length === 0 ? [] : await db.select({ after: own.changes.after }).from(own.changes).orderBy(desc(own.changes.number)).limit(1);
    return c.json({ stamp: now.stamp, team, tables: now.specs.map((t) => ({ ...t, total: counts[t.name] ?? 0 })), away: now.away.map((t) => ({ name: t.name, label: nameOf(t), total: counts[t.name] ?? 0 })),
      // Undo goes back to the picture before the newest change, so nothing else may have changed since.
      changes: rows.map((r, i) => ({ ...r, at: r.at.getTime(), undo: i === 0 && same(JSON.parse(newest!.after), now.kept) })) });
  });

  async function prepare(c: Context, action: Action, seen: unknown): Promise<{ checked: Checked; now: Live; next: Kept; work: Statement[]; sql: string[] }> {
    const { db, d1 } = dbOf(c), now = await look(db);
    if (seen !== now.stamp) throw new Refused(409, LATE);
    let next: Kept, name: string, fills: ReturnType<typeof after>["fills"] = [];
    if (action.do === "undo") {
      const [last] = await db.select().from(own.changes).orderBy(desc(own.changes.number)).limit(1);
      if (last === undefined || !same(JSON.parse(last.after), now.kept)) throw new Refused(409, "There is nothing that can be undone.");
      next = keepAll(now.kept, JSON.parse(last.before));
      name = "";
    } else ({ next, name, fills } = after(now.kept, action, busy));
    const stored = new Set([...now.specs, ...now.away].map((t) => t.name));
    const counts = await totals(d1, [...now.specs, ...now.away].filter((t) => JSON.stringify(t) !== JSON.stringify([...next.tables, ...next.away].find((x) => x.name === t.name)) || next.tables.includes(t) !== now.specs.includes(t)).map((t) => t.name));
    const lines = inWords(now.kept, next, counts, team);
    const checked: Checked = { stamp: now.stamp, name, lines, sql: "", asks: [], stops: [], wrongRows: [], wrongTotal: 0 };

    // Values of a changed kind: every one has to fit. The guard is kept even when the list has no records yet, because one may be saved before the change.
    const takes = takesOf(now.kept, next).filter((x) => x.from.type !== x.to.type);
    const sql = sqlBetween(now.kept, next);
    const work = sql.map((s) => d1.prepare(s.replace(/;$/, "")));
    for (const x of takes) {
      const { from, choices } = misfits(x), ask = (s: string): Statement => (choices === null ? d1.prepare(s) : d1.prepare(s).bind(choices));
      const [many, few] = await d1.batch([ask(`SELECT count(*) AS n ${from}`), ask(`SELECT DISTINCT substr(CAST(${x.from.name} AS TEXT), 1, 60) AS v ${from} LIMIT 5`)]);
      const n = many!.results[0].n as number;
      if (n > 0) checked.stops.push({ label: fieldName(x.to), text: `${n} of ${some(counts[x.table]!, "record")} ${n === 1 ? "says" : "say"} something that does not fit. Correct ${n === 1 ? "it" : "them"} first, or choose another kind.`, examples: few!.results.map((r) => String(r.v)) });
      // Asked once more while the change is made: a record may have been saved in between. NULL is not allowed there, so everything stops.
      work.push(ask(`INSERT INTO vbs_changes (number, name, what, sql, before, after, who, at) SELECT NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL ${from}`));
    }

    // Fields that must be filled in from now on, while old records have nothing there.
    const [names] = action.do === "save" ? [name] : [""];
    const t = next.tables.find((x) => x.name === names), old = now.specs.find((x) => x.name === names);
    if (action.do === "save" && t !== undefined && stored.has(name) && (counts[name] ?? 0) > 0) {
      const must = [...t.fields.map((f, at) => ({ column: f.name, on: f.required, was: [...(old?.fields ?? []), ...(old?.away?.fields ?? [])].find((x) => x.name === f.name || f.was?.includes(x.name)), label: fieldName(f), place: { list: "fields" as const, at } })).map((x) => ({ ...x, already: x.was?.required === true, from: x.was?.name })), ...t.belongsTo.map((b, at) => { const was = [...(old?.belongsTo ?? []), ...(old?.away?.belongsTo ?? [])].find((x) => x.field === b.field); return { column: b.field, on: b.optional !== true, label: columnName(t, b.field, next.tables), place: { list: "belongsTo" as const, at }, already: was !== undefined && was.optional !== true, from: was?.field }; })].filter((x) => x.on && !x.already);
      const hidden = [...(old?.away?.fields ?? []).map((f) => f.name), ...(old?.away?.belongsTo ?? []).map((b) => b.field)];
      for (const m of must) {
        const column = m.from ?? (hidden.includes(m.column) ? m.column : null);
        const empty = column === null ? counts[name]! : (await d1.prepare(`SELECT count(*) AS n FROM ${safeName(name)} WHERE ${safeName(column)} IS NULL`).all()).results[0].n as number;
        const fill = fills.find((f) => f.column === m.column)?.fill;
        if (empty === 0) continue;
        if (fill === undefined) { checked.asks.push({ column: m.column, label: m.label, records: empty, place: m.place }); continue; }
        if ("empty" in fill) { lines.push({ text: `${empty === 1 ? "1 record has" : `${some(empty, "record")} have`} no "${m.label}" yet. It is asked for the next time someone changes ${empty === 1 ? "it" : "one of them"}.` }); continue; }
        const value = checkRecord({ ...t, belongsTo: t.belongsTo.map(({ optional: _, ...b }) => b) }, { [m.column]: fill.value }, true)[m.column];
        if (m.place.list === "belongsTo") { const parent = t.belongsTo[m.place.at]!.table; if ((await d1.prepare(`SELECT id FROM ${safeName(parent)} WHERE id = ?`).bind(value).all()).results.length === 0) throw new Refused(400, "Choose one from the list."); }
        lines.push({ text: `${empty === 1 ? "1 record gets" : `${some(empty, "record")} get`} what you chose for "${m.label}".` });
        work.push(d1.prepare(`UPDATE ${safeName(name)} SET ${safeName(m.column)} = ? WHERE ${m.column} IS NULL`).bind(typeof value === "boolean" ? Number(value) : value));
      }
    }

    // Records from a list. One JSON text for many rows: D1 takes at most 100 values for each statement.
    if (action.do === "save" && action.rows !== undefined && t !== undefined) {
      if (stored.has(name)) throw new Refused(400, "Records can only be brought in together with a new list.");
      const columns = columnsOf(t), good: unknown[][] = [];
      action.rows.forEach((row, i) => {
        try {
          // Everywhere else a missing tick means "no". In a list, a word that is neither yes nor no is a mistake.
          const odd = t.fields.find((f, j) => f.type === "boolean" && ![true, false, null, undefined].includes(row[j] as any));
          if (odd !== undefined) throw new Refused(400, "Write yes or no.", { [odd.name]: "Write yes or no." });
          const values = checkRecord({ ...t, belongsTo: [] }, Object.fromEntries(t.fields.map((f, j) => [f.name, row[j] ?? null])));
          good.push(columns.map((x) => values[x] ?? null));
        } catch (e) {
          if (!(e instanceof Refused)) throw e;
          checked.wrongTotal += 1;
          if (checked.wrongRows.length < 20) for (const [column, why] of Object.entries(e.fields).slice(0, 2)) { const at = t.fields.findIndex((f) => f.name === column); checked.wrongRows.push({ row: i, text: `${fieldName(t.fields[at]!)}: ${String(row[at] ?? "").slice(0, 60) === "" ? "" : `"${String(row[at]).slice(0, 60)}" does not fit. `}${why}` }); }
        }
      });
      const parts: string[] = [];
      let part: string[] = [], size = 0;
      for (const row of good) { const json = JSON.stringify(row); if (size + json.length > 250_000) { parts.push(`[${part.join(",")}]`); part = []; size = 0; } part.push(json); size += json.length + 1; }
      if (part.length > 0) parts.push(`[${part.join(",")}]`);
      for (const json of parts) work.push(d1.prepare(`INSERT INTO ${safeName(name)} (${columns.map(safeName).join(", ")}) SELECT ${columns.map((_, i) => `json_extract(value, '$[${i}]')`).join(", ")} FROM json_each(?)`).bind(json));
      lines.push({ text: `${some(good.length, "record")} ${good.length === 1 ? "is" : "are"} brought in.` });
      if (t.belongsTo.length > 0) lines.push({ text: "They do not belong to anything yet. You can choose that in each record." });
    }

    for (const x of now.specs) {
      const later = next.tables.find((y) => y.name === x.name);
      const less = later !== undefined && x.public === "read" && later.public !== "read", closed = later !== undefined && x.public === "add" && later.public !== "add";
      if (later === undefined || less || closed) for (const where of await shown(db, x.name)) lines.push({ text: later === undefined ? `${where} is hidden from its page while "${nameOf(x)}" is put away.` : `${where} no longer works for visitors.`, care: true });
    }
    checked.sql = sql.join("\n");
    return { checked, now, next, work, sql };
  }

  const start = async (c: Context): Promise<[Action, unknown]> => {
    need(c, "admin");
    if (Number(c.req.header("content-length") ?? 0) > MOST.bytes * 2) throw new Refused(400, "This list is too large. At most 2 MB can be brought in at once.");
    const body = await bodyOf(c);
    return [readAction(body["action"]), body["stamp"]];
  };
  api.post("/tables/check", async (c) => c.json((await prepare(c, ...(await start(c)))).checked));
  api.post("/tables/change", async (c) => {
    const [action, seen] = await start(c);
    const { checked, now, next, work, sql } = await prepare(c, action, seen);
    if (checked.stops.length > 0) throw new Refused(400, `"${checked.stops[0]!.label}": ${checked.stops[0]!.text}`);
    if (checked.asks.length > 0) throw new Refused(400, `What should the records that already exist have for "${checked.asks[0]!.label}"?`);
    if (checked.wrongTotal > 0) throw new Refused(400, `${some(checked.wrongTotal, "row")} cannot be brought in yet. Nothing was changed.`);
    if (checked.lines.length === 0) throw new Refused(400, "Nothing is different.");
    const { db, d1 } = dbOf(c);
    const me = need(c, "admin");
    const number = now.number + 1;
    const applied = await d1.prepare("SELECT name FROM d1_migrations").all().catch(() => ({ results: [] }));
    const next4 = Math.max(0, ...applied.results.map((r) => Number.parseInt(String(r.name), 10) || 0)) + 1;
    // The same name the project will get, so wrangler knows it is done. The letters at the end keep apart what was made on two computers.
    const name = `${String(next4).padStart(4, "0")}_panel_${number}_${[...crypto.getRandomValues(new Uint8Array(6))].map((n) => (n % 36).toString(36)).join("")}.sql`;
    const what = `${action.do === "undo" ? "Undone: " : ""}${checked.lines.map((l) => l.text).join(" ")}`.slice(0, 1000);
    try {
      // All or nothing. The number comes first: when two admins press at once, the second one stops right here.
      await d1.batch([
        d1.prepare("INSERT INTO vbs_changes (number, name, what, sql, before, after, who, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(number, name, what, sql.join("\n"), JSON.stringify(now.kept), JSON.stringify(next), me.name, Date.now()),
        ...work,
        d1.prepare("CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)"),
        d1.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(name),
      ]);
    } catch (e) {
      if (/UNIQUE constraint failed: vbs_changes/.test(String(e))) throw new Refused(409, LATE);
      if (/NOT NULL constraint failed: vbs_changes/.test(String(e))) throw new Refused(409, "A record was changed in this moment. Nothing was done; please check once more.");
      throw e;
    }
    await look(db);
    return c.json({ ok: true, name: checked.name, number });
  });
  /** The records as a file for Excel. */
  api.get("/tables/:name/csv", async (c) => {
    const me = need(c, "employee");
    const { db, d1 } = dbOf(c), now = await look(db), t = now.specs.find((x) => x.name === c.req.param("name"));
    if (t === undefined || !mayRead(t, me)) throw new Refused(404, "This list does not exist.");
    const rows = (await d1.prepare(`SELECT ${["id", ...columnsOf(t)].map((x) => (x === "id" ? x : safeName(x))).join(", ")} FROM ${safeName(t.name)} ORDER BY id LIMIT 10000`).all()).results;
    c.header("content-type", "text/csv; charset=utf-8");
    c.header("content-disposition", `attachment; filename="${t.name}.csv"`);
    return c.body(asCsv([["Number", ...columnsOf(t).map((x) => columnName(t, x, now.specs))], ...rows.map((r) => ["id", ...columnsOf(t)].map((x) => { const v = r[x]; return t.fields.find((f) => f.name === x)?.type === "boolean" && v !== null ? (v ? "Yes" : "No") : v; }))]));
  });
}
