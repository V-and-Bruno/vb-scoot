// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { FieldType } from "./spec.ts";

// Read a list the way people have it: copied from Excel or Google Sheets, or a CSV file. Fixed rules, no guessing by a model.
// Runs in the browser.

/** Split text into rows and cells. Quotes, line breaks inside quotes, and tab, semicolon or comma between the cells. */
export function readCells(source: string): string[][] {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  let quoted = false;
  const seen = { "\t": 0, ";": 0, ",": 0 };
  for (const c of text) { if (c === '"') quoted = !quoted; else if (!quoted) { if (c === "\n" && Object.values(seen).some((n) => n > 0)) break; if (c in seen) seen[c as ","] += 1; } }
  const between = seen["\t"] > 0 ? "\t" : seen[";"] > seen[","] ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", inside = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]!;
    if (inside) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i += 1; } else inside = false; }
    else if (c === '"' && cell.trim() === "") { inside = true; cell = ""; }
    else if (c === between || c === "\n") { row.push(cell); cell = ""; if (c === "\n") { rows.push(row); row = []; } }
    else cell += c;
  }
  if (cell !== "" || row.length > 0) rows.push([...row, cell]);
  // A mark that our own download puts before a formula is taken off again.
  const clean = rows.map((r) => r.map((x) => x.trim().replace(/^'(?=[=+\-@\t])/, ""))).filter((r) => r.some((x) => x !== ""));
  const width = Math.max(0, ...clean.map((r) => r.length));
  const used = Array.from({ length: width }, (_, i) => clean.some((r) => (r[i] ?? "") !== ""));
  return clean.map((r) => used.flatMap((on, i) => (on ? [r[i] ?? ""] : [])));
}
/** The text of a file. Excel does not always save UTF-8. */
export function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); }
}

/** Dates such as 03/04/2026 mean the third of April to some, and the fourth of March to others. */
export type DateStyle = "day" | "month";
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
export function dateOf(said: string, style: DateStyle): string | null {
  const t = said.trim().replace(/[ T]\d{1,2}:\d\d(?::\d\d(?:\.\d+)?)?Z?$/, "");
  const made = (y: string, m: number, d: number): string | null => { const full = y.length === 2 ? +y + (+y < 70 ? 2000 : 1900) : +y; const x = new Date(Date.UTC(full, m - 1, d)); return x.getUTCFullYear() === full && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null; };
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t);
  if (m) return made(m[1]!, +m[2]!, +m[3]!);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d\d)$/.exec(t);
  // Only slashes are written with the month first; 03.04.2026 always starts with the day.
  if (m) return style === "month" && t.includes("/") ? made(m[3]!, +m[1]!, +m[2]!) : made(m[3]!, +m[2]!, +m[1]!);
  const month = (w: string): number => MONTHS.indexOf(w.slice(0, 3).toLowerCase()) + 1;
  m = /^(\d{1,2})[ -]([A-Za-z]{3,9})\.?,?[ -](\d{4}|\d\d)$/.exec(t);
  if (m && month(m[2]!) > 0) return made(m[3]!, month(m[2]!), +m[1]!);
  m = /^([A-Za-z]{3,9})\.? (\d{1,2}),? (\d{4})$/.exec(t);
  return m && month(m[1]!) > 0 ? made(m[3]!, month(m[1]!), +m[2]!) : null;
}
/** @returns the way dates are written here; "both" when nobody can tell from the list alone */
export function dateStyle(values: string[]): DateStyle | "both" {
  const parts = values.map((v) => /^(\d{1,2})\/(\d{1,2})\/\d{2,4}\b/.exec(v.trim())).filter((x) => x !== null);
  return parts.some((x) => +x[1]! > 12) ? "day" : parts.some((x) => +x[2]! > 12) ? "month" : parts.length > 0 ? "both" : "day";
}
const YES = new Set(["yes", "true", "ja", "oui", "si", "sí", "نعم"]), NO = new Set(["no", "false", "nein", "non", "لا"]);
export function numberOf(said: string): number | null {
  let t = said.trim().replace(/^(?:[A-Z]{3}|[$€£¥₹]|Rs\.?|د\.إ)\s*(?=[-\d])/, "").replace(/(?<=\d)\s*(?:[A-Z]{3}|[$€£¥₹]|د\.إ)$/, "").replace(/(?<=\d)[ \u00a0\u202f'](?=\d{3}(?!\d))/g, "");
  if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(t)) t = t.replaceAll(",", "");
  else if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)$/.test(t) || /^-?\d{1,3}(?:\.\d{3}){2,}$/.test(t)) t = t.replaceAll(".", "").replace(",", ".");
  else if (/^-?\d+,\d+$/.test(t)) t = t.replace(",", ".");
  return /^-?\d{1,15}(?:\.\d+)?$/.test(t) ? Number(t) : null;
}
/** One cell as the kind that was chosen. What does not fit stays as it was written, so the check can show it. */
export function cellAs(said: string, type: FieldType, style: DateStyle, values: readonly string[] = []): unknown {
  const t = said.trim();
  if (t === "") return null;
  switch (type) {
    case "boolean": return YES.has(t.toLowerCase()) || t === "1" ? true : NO.has(t.toLowerCase()) || t === "0" ? false : t;
    case "date": return dateOf(t, style) ?? t;
    case "integer": case "decimal": return numberOf(t) ?? t;
    case "choice": return values.find((v) => v === t) ?? values.find((v) => v.toLowerCase() === t.toLowerCase()) ?? t;
    default: return t;
  }
}
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/, PHONE = /^\+?[\d ()-]{5,24}$/;
/** The kind of a column, from its name and what is in it. */
export function kindOf(title: string, cells: string[], first: boolean): { type: FieldType; values?: string[] } {
  const all = cells.map((x) => x.trim()).filter((x) => x !== "");
  if (all.length === 0) return { type: "string" };
  const every = (test: (x: string) => boolean): boolean => all.every(test);
  if (every((x) => EMAIL.test(x))) return { type: "email" };
  const digits = (x: string): number => x.replace(/\D/g, "").length;
  if (every((x) => PHONE.test(x)) && (/phone|mobile|\btel|handy|whats|هاتف|جوال/i.test(title) || every((x) => digits(x) >= 7 && (/^(?:\+|0)/.test(x)) && dateOf(x, "day") === null))) return { type: "phone" };
  if (every((x) => YES.has(x.toLowerCase()) || NO.has(x.toLowerCase()))) return { type: "boolean" };
  const style = dateStyle(all);
  if (every((x) => dateOf(x, style === "both" ? "day" : style) !== null)) return { type: "date" };
  // 007 is a code, not a number: its zeros matter.
  if (every((x) => numberOf(x) !== null && !/^0\d/.test(x))) return { type: every((x) => /^-?[\d ,.']+$/.test(x) && Number.isSafeInteger(numberOf(x))) && !/price|cost|amount|total|fee|preis|betrag/i.test(title) ? "integer" : "decimal" };
  if (all.some((x) => x.length > 120 || x.includes("\n"))) return { type: "text" };
  const values = [...new Set(all)];
  if (!first && values.length >= 2 && values.length <= 8 && all.length >= values.length * 3 && values.every((x) => x.length <= 30)) return { type: "choice", values };
  return { type: "string" };
}
export interface Column { label: string; type: FieldType; values?: string[]; required: boolean }
export interface Listed { named: boolean; columns: Column[]; rows: string[][]; style: DateStyle | "both" }
/** Work out names and kinds. `named` says whether the first row holds the names; leave it out to let the list decide. */
export function understand(cells: string[][], named?: boolean): Listed {
  const [top = [], ...below] = cells;
  const looks = top.every((x) => x !== "" && x.length <= 60 && !EMAIL.test(x) && numberOf(x) === null && dateOf(x, "day") === null) && new Set(top.map((x) => x.toLowerCase())).size === top.length;
  const has = named ?? (below.length > 0 && looks);
  const rows = has ? below : cells;
  const used = new Set<string>();
  const columns = top.map((x, i): Column => {
    const said = has ? x.replace(/\s+/g, " ").trim().slice(0, 60) : "";
    let name = said === "" ? `Field ${i + 1}` : said;
    for (let n = 2; used.has(name.toLowerCase()); n += 1) name = `${said || `Field ${i + 1}`} ${n}`;
    used.add(name.toLowerCase());
    const cellsHere = rows.map((r) => r[i] ?? "");
    return { label: name, ...kindOf(name, cellsHere, i === 0), required: i === 0 && rows.length > 0 && cellsHere.every((c) => c !== "") };
  });
  const styles = columns.flatMap((c, i) => (c.type === "date" ? [dateStyle(rows.map((r) => r[i] ?? ""))] : []));
  return { named: has, columns, rows, style: styles.find((s) => s === "month") ?? styles.find((s) => s === "both") ?? "day" };
}
/** A file that Excel opens. A cell that starts like a formula gets a mark, so that it stays text. */
export const asCsv = (rows: unknown[][]): string => `\uFEFF${rows.map((r) => r.map((v) => { const text = v === null || v === undefined ? "" : String(v); const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text; return /[",;\n\r\t]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe; }).join(",")).join("\r\n")}\r\n`;
