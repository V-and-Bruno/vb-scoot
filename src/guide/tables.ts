// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Project } from "../project.ts";
import { label, nameColumn, singular, type Layer, type FieldType, type TableSpec } from "../spec.ts";

// Rules about tables: their names, fields and the people they hold.

export const ALIAS: Record<string, FieldType> = { str: "string", varchar: "string", char: "string", name: "string", url: "string", address: "string", longtext: "text", textarea: "text", markdown: "text", description: "text", int: "integer", number: "integer", count: "integer", float: "decimal", double: "decimal", money: "decimal", price: "decimal", currency: "decimal", bool: "boolean", checkbox: "boolean", datetime: "date", timestamp: "date", time: "string", enum: "choice", select: "choice", status: "choice", tel: "phone", telephone: "phone", mail: "email" };
export const RESERVED = new Set(["user", "users", "session", "sessions", "account", "accounts", "verification", "settings", "admin", "api", "pages", "order", "orders_by", "group", "select", "table", "index", "values", "vbs_settings", "vbs_hits", "d1_migrations"]);
export const plural = (name: string): string => (singular(name) !== name || /(?:data|staff|news|equipment)$/.test(name) ? name : /[^aeiou]y$/.test(name) ? `${name.slice(0, -1)}ies` : /(?:s|sh|ch|x)$/.test(name) ? `${name}es` : `${name}s`);

/** Details of people and money are never shown to everyone by answering a question. Only a person can open them. */
export const isPrivate = (t: TableSpec): boolean => t.fields.some((f) => f.type === "email" || f.type === "phone" || /address|birth|salary|password|passport/.test(f.name)) || /payment|invoice|salar|loan|order|enquir|inquir|message|member|customer|client|patient|student|person|people|user|lead|request|application/.test(t.name);
/** Things that happen, and the people they happen to. A payment is of a member; a member is never of a payment. */
export const HAPPENS = /payment|invoice|order|enquir|inquir|message|visit|booking|loan|request|application|review|note|attendance|purchase|sale|ticket|lead|question|comment|report|donation|subscription|registration|sign_?up|reservation|appointment/;
export const PEOPLE = /member|customer|client|patient|student|person|people|user|reader|coach|teacher|trainer|staff|guest|employee|visitor/;
export const FIRST_CONTACT = /enquir|inquir|lead|application/;
/** What only the team knows: never asked of a stranger. */
export const forTeam = (t: TableSpec, field: string): boolean => (field === "state" && t.fields.find((f) => f.name === "state")?.values?.some((v) => /^(?:new|open|asked|pending|paid|done|closed|active|accepted|confirmed|cancell?ed|fixed|out|back|late|due|returned|waiting|approved|declined)$/i.test(v)) === true) || /status|(?:^|_)paid|payment|total|cost|price|discount|(?:^|_)ready(?:_|$)|(?:^|_)(?:finished|done)(?:_|$)|_since$|^notes?$|^is_member|assigned/.test(field) || field === `${singular(t.name)}_date`;
export const inboxes = (p: Project): TableSpec[] => (p.config.mode === "web" ? p.tables.filter((t) => FIRST_CONTACT.test(t.name) || /message|question|request/.test(t.name)) : []);
/** Everything visitors send: enquiries, and also bookings, signups or repair requests when the user speaks of sending or booking them. */
const SENT = /booking|reservation|appointment|sign_?up|registration|repair|membership|report|subscription|donation|volunteer|order|quote|rsvp|loan|rental/;
export const takes = (p: Project): TableSpec[] => {
  const first = inboxes(p).map((t) => t.name), said = /\b(?:forms?|send|sends|book|books|request|requests|sign up|register|apply|report)\b/i.test(p.notes);
  return p.config.mode !== "web" ? [] : p.tables.filter((t) => first.includes(t.name) || (said && SENT.test(t.name) && t.public !== "read"));
};
/** "A class signup with a name and which class": people choose the class in the form, by its name. Lists of people, of things that happen and other private lists are never offered. */
export function offered(t: TableSpec, parent: TableSpec): boolean {
  if (parent.public === "read") return true;
  const one = singular(parent.name).split("_").at(-1)!;
  return !isPrivate(parent) && !HAPPENS.test(parent.name) && !PEOPLE.test(parent.name) && new RegExp(`\\b${one}`, "i").test(t.says.replace(new RegExp(`^\\W*(?:an?|one|the)?\\s*${one}\\s+(?=\\w)`, "i"), "")) && !t.fields.some((f) => f.name.includes(one));
}
/** Who may read a list: everyone, or the people who sign in and work with it. */
export const mayRead = (t: TableSpec, role: Layer | undefined): boolean => t.public === "read" || role === "admin" || (role === "employee" && t.employees !== "nothing");
/** The lists a page speaks of, in the order it names them: "open repairs and parts". */
export const spokenOf = (p: Project, says: string): string[] => p.tables.map((t) => ({ name: t.name, at: says.search(new RegExp(`\\b${singular(t.name).replaceAll("_", " ").slice(0, -1)}`, "i")) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).map((x) => x.name);
/** The person a row belongs to: the customer of a repair. */
export const personOf = (t: TableSpec): TableSpec["belongsTo"][number] | undefined => t.belongsTo.find((b) => PEOPLE.test(b.table));
/** A visitor cannot say which customer they are, so their request holds a name and an email of its own. The team need not fill them in: it links the customer. */
export const askerOf = (t: TableSpec): string[] => (personOf(t) === undefined || !t.fields.some((f) => f.name === "email" && f.type === "email" && !f.required) ? [] : ["name", "email"].filter((n) => t.fields.some((f) => f.name === n)));
/** Do visitors send these themselves? "Rentals with a form to ask for a bike" says so; "members borrow books" does not. */
export const fromVisitors = (p: Project, t: TableSpec): boolean => { const one = singular(t.name).split("_").at(-1)!.slice(0, 6); return inboxes(p).some((x) => x.name === t.name) || (takes(p).some((x) => x.name === t.name) && p.notes.split(/(?<=[.!?:])\s+|\n/).some((x) => new RegExp(`\\b${one}`, "i").test(x) && /\bforms?\b|\bsend|\brequests?\b|\bsign up|\bask for|\b(?:people|visitors|guests|customers|clients) (?:can |may )?(?:book|reserve|order|ask|report)/i.test(x))); };
/** What a row is called where another row points to it. "city" says little about a repair; "Lina, city" does. @param names the names of the rows it belongs to */
export function titleOf(t: TableSpec, row: Record<string, unknown>, names: Record<string, Record<number, string>> = {}): string {
  const column = nameColumn(t), own = String(row[column] ?? ""), person = personOf(t), named = /^(?:full_)?name$/.test(column);
  if (own !== "" && (column === "title" || (named && askerOf(t).length === 0) || person === undefined)) return own;
  const who = (person === undefined ? undefined : names[person.field]?.[row[person.field] as number]) ?? (named ? own : "");
  const about = named ? String(row[t.fields.find((f) => f.type === "string" && f.name !== column)?.name ?? ""] ?? "") : own;
  return [who, about].filter((x) => x !== "").join(", ") || `${label(singular(t.name))} ${String(row["id"])}`;
}
const stem = (word: string): string => singular(word).replace(/(?:ing|s)$/, "").slice(0, 8);
/** What people came to a page to send: "book" is for bookings, "classes" for class signups, "courses" for what belongs to a course. */
export function takenOn(p: Project, page: string, says = ""): TableSpec | undefined {
  const all = takes(p), words = page.replaceAll("-", "_").split("_").map(stem).filter((w) => w.length > 2);
  return all.find((t) => [t.name, singular(t.name)].includes(page.replaceAll("-", "_"))) ?? all.find((t) => words.some((w) => t.name.startsWith(w))) ?? (page === "home" ? undefined : all.find((t) => t.belongsTo.some((b) => b.table === page.replaceAll("-", "_") && !PEOPLE.test(b.table)))) ?? (page !== "home" && /\bform\b/i.test(says) ? all.find((t) => new RegExp(`\\b${singular(t.name).split("_").at(-1)!.slice(0, 6)}`, "i").test(says)) : undefined) ?? (page === "contact" ? inboxes(p)[0] : undefined);
}
