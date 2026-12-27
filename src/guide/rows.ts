// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { ScootError } from "../errors.ts";
import type { Project } from "../project.ts";
import { PRICE } from "../repeats.ts";
import { isObject, type Json } from "../schema.ts";
import { label, nameColumn, singular, strangers, type TableField, type TableSpec } from "../spec.ts";
import { datesIn } from "./facts.ts";
import { HAPPENS, PEOPLE, isPrivate, takes } from "./tables.ts";

// The first rows of a list: the classes, machines or events the user named. A list that starts empty helps nobody.
// A model reads them out of the notes. Each value has to stand in a sentence about that thing; what does not is left empty for the team.

export type Row = Record<string, string | number | boolean | null>;
export const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const MOST_ROWS = 20;
const TIME = /\b\d{1,2}:\d\d\b/g, DAY = /\b(mon|tues|wednes|thurs|fri|satur|sun)days?\b/gi;
const stems = (text: string): string[] => [...new Set((text.toLowerCase().match(/\p{L}{3,}/gu) ?? []).filter((w) => !/^(?:the|and|for|with|our|from|your)$/.test(w)).map((w) => singular(w).slice(0, 6)))];
const has = (text: string, stem: string): boolean => new RegExp(`(?<!\\p{L})${stem}`, "iu").test(text);
/** The words that name a thing. "Ox" is a name too, but only as a whole word. */
const naming = (name: string): string[] => { const all = stems(name); return all.length > 0 || name === "" ? all : [`${name.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ".")}(?!\\p{L})`]; };
const sentences = (text: string): string[] => text.split(/(?<=[\p{L}\d)"][.!?])\s+(?=[\p{Lu}"])|\n/u).map((x) => x.trim()).filter(Boolean);
const tells = (text: string): boolean => text.match(PRICE) !== null || datesIn(text).length > 0 || (text.match(DAY) !== null && text.match(TIME) !== null);

/** The paragraphs that speak of this list and give several facts. */
const blocksFor = (notes: string, t: TableSpec): string[] => { const one = singular(t.name).split("_").at(-1)!.slice(0, 6); return notes.split(/\n\s*\n/).filter((b) => has(b, one) && sentences(b).filter(tells).length > 1); };
/** Only lists of things, never what visitors send or who they are, and only when the user named some. */
export const mayStart = (p: Project, t: TableSpec): boolean => t.fields.length > 0 && !isPrivate(t) && !HAPPENS.test(t.name) && !PEOPLE.test(t.name) && !takes(p).some((x) => x.name === t.name) && blocksFor(p.notes, t).length > 0;
/** "Saturday" is a day of every week. A field for it is a choice, not a date. */
export const weekly = (notes: string, table: string): boolean => { const one = singular(table).split("_").at(-1)!.slice(0, 6); return notes.split("\n").some((line) => has(line, one) && sentences(line).filter((x) => x.match(DAY) !== null && x.match(TIME) !== null && datesIn(x).length === 0).length > 1); };

const file = (table: string): string => `context/rows/${table}.json`;
const PLACED = "context/rows/_placed.json";
export const rowsOf = (p: Project, table: string): Row[] => p.json<Row[]>(file(table), []);
export const isPlaced = (p: Project, table: string): boolean => p.json<string[]>(PLACED, []).includes(table);
export const saveRows = (p: Project, table: string, rows: Row[]): void => { if (rows.length > 0) p.save(file(table), rows); else if (p.has(file(table))) p.remove(file(table)); };

const iso = (text: string): string => { const d = new Date(`${text} UTC`); return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10); };
const number = (text: string): number => Number(text.replace(/,(?=\d{3})/g, ""));
const UNITS: Record<string, string> = { duration: "hour|minute|day|week", length: "hour|minute|day|week|metre|meter", seats: "seat|place", capacity: "place|person|people|seat|guest", left: "left" };

/** @returns the value when the user said it about this thing, else null */
function told(f: TableField, raw: unknown, name: string, about: string[]): string | number | boolean | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const all = about.join(" "), text = String(raw).replace(/\s+/g, " ").trim(), first = naming(name)[0] ?? "";
  if (f.type === "boolean") return raw === true && f.name.split("_").filter((w) => w.length > 3).some((w) => has(all, w.slice(0, 6))) ? true : null;
  if (f.type === "date") { const day = datesIn(text)[0]; return day !== undefined && datesIn(all).includes(day) ? iso(day) : null; }
  if (f.type === "integer" || f.type === "decimal") {
    if (/price|cost|fee|amount|rate/.test(f.name)) {
      // "The saw is AED 40, the lathe AED 35": the price of the lathe is the one after its name.
      for (const x of about) { const at = x.toLowerCase().search(new RegExp(`(?<!\\p{L})${first}`, "u")), price = [...x.slice(Math.max(0, at)).matchAll(PRICE)][0]; if (price !== undefined) return number((price[1] ?? price[2])!); }
      return null;
    }
    for (const w of f.name.split("_")) { const unit = UNITS[w] ?? (w.length > 3 && w !== "number" ? singular(w) : ""), found = unit === "" ? null : new RegExp(`(\\d[\\d.,]*)\\s+(?:${unit})`, "i").exec(all); if (found !== null) return number(found[1]!); }
    const n = Number(raw);
    return Number.isFinite(n) && (f.type === "decimal" || Number.isSafeInteger(n)) && new RegExp(`(?<![\\d:.])${String(n).replace(".", "\\.")}(?![\\d:])`).test(all.replace(/,(?=\d{3})/g, "")) ? n : null;
  }
  if (f.type === "choice") {
    const value = f.values!.find((v) => v.toLowerCase() === text.toLowerCase() || (WEEK.includes(v) && text.toLowerCase().startsWith(v.toLowerCase())));
    return value !== undefined && stems(value).every((w) => has(all, w)) ? value : null;
  }
  const numbers = text.match(/\d[\d:.,]*\d|\d/g) ?? [];
  if (!numbers.every((n) => new RegExp(`(?<![\\d:.])${n.replace(/\./g, "\\.")}(?!\\d)`).test(all))) return null;
  const words = stems(text), known = words.filter((w) => has(all, w)).length;
  // A short value is a fact and has to stand there; a longer text may be worded freely.
  return known === words.length || (words.length > 4 && known * 2 >= words.length) ? text.slice(0, f.type === "text" ? 600 : 160) : null;
}

/** Turn an answer into rows. Things the user never named are left out, and what the user did not say about them stays empty. */
export function readRows(p: Project, t: TableSpec, list: unknown[]): { rows: Row[]; notes: string[] } {
  const named = nameColumn(t), said = sentences(p.notes), rows: Row[] = [], strange: string[] = [], empty = new Set<string>();
  const twice: string[] = [], unknown = new Set<string>(), links = new Set<string>(), short: string[] = [];
  if (list.length > MOST_ROWS) throw new ScootError("rows.many", `These are ${list.length} rows; ${MOST_ROWS} is the most in one answer.`, `Send the first ${MOST_ROWS}. The rest can be added in the panel at /admin, or as in: vbs docs api`);
  for (const [i, x] of list.entries()) {
    if (!isObject(x) || String(x[named] ?? "").trim() === "") throw new ScootError("rows.name", `Row ${i + 1} has no "${named}".`, `Write each row as an object, such as {"${named}": "…"}.`, { where: `rows[${i}]` });
    for (const k of strangers(t, x)) unknown.add(k);
    for (const b of t.belongsTo) if (b.field in x) links.add(b.table);
    const name = String((x as Json)[named] ?? "").replace(/\s+/g, " ").trim().slice(0, 160), words = naming(name);
    const about = said.filter((s) => words.length > 0 && words.every((w) => has(s, w)));
    if (about.length === 0 || (!about.some(tells) && t.fields.length > 2)) { if (name !== "") strange.push(name); continue; }
    if (rows.some((r) => String(r[named]).toLowerCase() === name.toLowerCase())) { twice.push(name); continue; }
    // Sentences with facts count first; an instruction such as "a page for classes" says nothing about one of them.
    const facts = about.filter(tells), row: Row = {};
    for (const f of t.fields) { row[f.name] = f.name === named ? name : told(f, (x as Json)[f.name], name, facts.length > 0 ? facts : about); if (row[f.name] === null) empty.add(f.name); const sent = (x as Json)[f.name]; if (typeof sent === "string" && typeof row[f.name] === "string" && f.name !== named && ["string", "text"].includes(f.type) && sent.replace(/\s+/g, " ").trim().length > String(row[f.name]).length) short.push(`"${f.name}" of ${name}`); }
    rows.push(row);
  }
  return { rows, notes: [...(strange.length > 0 ? [`Left out, because the user did not name it: ${strange.join(", ")}.`] : []), ...(rows.length > 0 && empty.size > 0 ? [`Some rows have no ${[...empty].map((x) => label(x).toLowerCase()).join(", ")}, because the user did not say it. It can be filled in in the panel.`] : []), ...(twice.length > 0 ? [`Named twice, kept once: ${twice.join(", ")}.`] : []), ...(unknown.size > 0 ? [`Not kept, because the list has no such field: ${[...unknown].join(", ")}. To keep it, add the field: vbs go table:${t.name}`] : []), ...(links.size > 0 ? [`Which of the ${[...links].map((x) => label(x).toLowerCase()).join(" and ")} a row belongs to is chosen in the panel.`] : []), ...(short.length > 0 ? [`Too long, so the end was cut off: ${short.join(", ")}.`] : [])] };
}

const quote = (v: Row[string] | undefined): string => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : typeof v === "boolean" ? (v ? "1" : "0") : `'${v.replace(/'/g, "''")}'`);
/** The rows that are not in a migration yet. They only go into a list that is still empty, so nothing the team wrote is ever doubled. */
export function placeRows(p: Project, tables: TableSpec[]): string[] {
  const placed = p.json<string[]>(PLACED, []), fresh = tables.filter((t) => !placed.includes(t.name) && rowsOf(p, t.name).length > 0);
  if (fresh.length === 0) return [];
  p.save(PLACED, [...placed, ...fresh.map((t) => t.name)]);
  return fresh.map((t) => {
    const columns = t.fields.map((f) => f.name);
    return `INSERT INTO ${t.name} (${columns.join(", ")})\nSELECT * FROM (VALUES\n${rowsOf(p, t.name).map((r) => `  (${columns.map((c) => quote(r[c])).join(", ")})`).join(",\n")}\n) WHERE NOT EXISTS (SELECT 1 FROM ${t.name});`;
  });
}
