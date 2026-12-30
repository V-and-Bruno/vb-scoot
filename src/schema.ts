// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { ScootError, closest } from "./errors.ts";

// The small language that describes what a section may contain. The same description checks a model's answer, tells the
// model what to write, and builds the form in the admin panel.

export type Field =
  | { type: "text" | "long"; max: number; optional?: boolean; hint?: string }
  | { type: "link"; optional?: boolean; hint?: string }
  | { type: "image"; optional?: boolean; hint?: string }
  | { type: "choice"; of: readonly string[]; optional?: boolean; hint?: string }
  | { type: "number"; optional?: boolean; hint?: string }
  | { type: "table"; optional?: boolean; hint?: string }
  | { type: "columns"; max: number; optional?: boolean; hint?: string }
  | { type: "list"; of: Shape; min: number; max: number; optional?: boolean; hint?: string }
  | { type: "words"; min: number; max: number; each: number; optional?: boolean; hint?: string };
export type Shape = Readonly<Record<string, Field>>;
export type Json = Record<string, unknown>;

export const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/** Read JSON the way small models write it: in a code block, with words around it, or with a comma too many. */
export function readAnswer(text: string): unknown {
  const inside = /```(?:json)?\s*([\s\S]*?)```/.exec(text)?.[1] ?? text;
  const from = inside.search(/[[{]/);
  const close = from >= 0 && inside[from] === "[" ? "]" : "}";
  const to = from < 0 ? -1 : inside.lastIndexOf(close);
  const cut = from < 0 || to < from ? inside : inside.slice(from, to + 1);
  for (const attempt of [inside, cut, cut.replace(/,\s*([}\]])/g, "$1")]) {
    try {
      return JSON.parse(attempt);
    } catch { /* the next way */ }
  }
  let why = "";
  try { JSON.parse(cut); } catch (e) { why = (e as Error).message; }
  throw new ScootError("json.invalid", "This is not valid JSON.", "Send one JSON object: names and texts in double quotes, no comments, no comma after the last item.", { why });
}

/** What small models write when they know nothing. Where a field may be left out, that is what they mean. */
const NOTHING = /^\W*(?:not (?:specified|provided|given|available|known|set)|none|n\/?a|unknown|tbd|to be (?:announced|confirmed|decided)|(?:address |phone |email |hours? |details? )?(?:to|will) follow)\W*$/i;
const LEFT_OUT = /^\W*(?:left (?:out|blank|empty)|leave (?:it )?(?:out|blank|empty)|(?:may be )?left out|omitted|skipped)\W*$/i;
const FAKE = /lorem ipsum|\byour \w+(?: \w+)? here\b|\byour (?:company|business) name\b|\binsert (?:your|a|the) |\bplaceholder\b|\bexample\.com\b|\bTODO\b|\bjohn doe\b|\bacme\b|\[[A-Z][\w ]+\]|\bwill appear here\b|\bwill be (?:added|posted|updated|listed) here\b|\bcheck back(?: soon)? for (?:more|updates?|news|details?)\b|\bstay tuned\b|\bcoming soon\b/gi;

export interface Known { images: readonly string[]; tables: Readonly<Record<string, readonly string[]>>; paths: readonly string[] | null; /** what the user said: words that stand there are real, even when they look like filler */ said?: string; /** every place a link can lead to, when that is known */ links?: readonly string[] }

/** @returns a clean copy with only the known fields. @throws ScootError for the first thing that is wrong */
export function checkShape(value: unknown, shape: Shape, where: string, known: Known): Json {
  if (!isObject(value)) throw new ScootError("content.type", `${where} must be an object.`, `Send {${Object.keys(shape).map((k) => `"${k}": …`).join(", ")}}.`, { where });
  const extra = Object.keys(value).find((k) => !(k in shape));
  if (extra !== undefined) {
    const near = closest(extra, Object.keys(shape));
    throw new ScootError("content.unknown", `There is no field "${extra}" here.`, `${near ? `Did you mean "${near}"? ` : ""}The fields are: ${Object.keys(shape).join(", ")}.`, { where });
  }
  const out: Json = {};
  for (const [name, field] of Object.entries(shape)) {
    const at = `${where}.${name}`;
    const v = value[name];
    if (v === undefined || v === null || v === "" || (field.optional && typeof v === "string" && (NOTHING.test(v) || LEFT_OUT.test(v))) || (Array.isArray(v) && v.length === 0 && field.optional)) {
      if (field.optional) continue;
      throw new ScootError("content.missing", `"${name}" is missing.`, `Add "${name}": ${says(field)}.`, { where: at });
    }
    out[name] = checkField(v, field, at, known);
  }
  if ("table" in out && Array.isArray(out["columns"])) {
    const columns = known.tables[String(out["table"])] ?? [];
    const bad = (out["columns"] as string[]).find((c) => !columns.includes(c));
    if (bad !== undefined) throw new ScootError("content.column", `The table "${out["table"]}" has no field "${bad}".`, `Use some of: ${columns.join(", ")}.`, { where: `${where}.columns` });
  }
  return out;
}

function checkField(v: unknown, f: Field, at: string, known: Known): unknown {
  const wrong = (): never => { throw new ScootError("content.type", `This must be ${says(f)}.`, `Change it to ${says(f)}.`, { where: at }); };
  if (f.type === "list") {
    if (!Array.isArray(v)) return wrong();
    if (v.length < f.min || v.length > f.max) throw new ScootError("content.count", `There are ${v.length} items; it takes ${f.min} to ${f.max}.`, v.length < f.min ? `Add ${f.min - v.length} more.` : `Remove ${v.length - f.max}.`, { where: at });
    return v.map((item, i) => checkShape(item, f.of, `${at}[${i}]`, known));
  }
  if (f.type === "words" || f.type === "columns") {
    const list = Array.isArray(v) ? v.map(String) : wrong();
    const max = f.max, min = f.type === "words" ? f.min : 1;
    if (list.length < min || list.length > max) throw new ScootError("content.count", `There are ${list.length} items; it takes ${min} to ${max}.`, "Change the number of items.", { where: at });
    if (f.type === "words") list.forEach((w, i) => checkField(w, { type: "text", max: f.each }, `${at}[${i}]`, known));
    return list;
  }
  if (f.type === "number") return typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : wrong();
  if (f.type === "link") {
    if (!isObject(v)) return wrong();
    const label = checkField(v["label"], { type: "text", max: 32 }, `${at}.label`, known);
    const to = String(v["to"] ?? "").trim();
    if (!/^(?:\/[\w\-/]*(?:#[\w-]+)?|#[\w-]+|https:\/\/[^\s"<>]+|mailto:[^\s"<>]+|tel:\+?[\d-]+)$/.test(to)) throw new ScootError("content.link", `${JSON.stringify(to)} is not an address this link can have.`, 'Use a page like "/contact", or "https://…", "mailto:…" or "tel:+…".', { where: `${at}.to` });
    const path = to.split("#")[0]!;
    if (path.startsWith("/") && known.paths !== null && !known.paths.includes(path === "/" ? "/" : path.replace(/\/$/, ""))) {
      throw new ScootError("content.link", `There is no page "${path}".`, `Use one of the pages: ${known.paths.join(", ")}.`, { where: `${at}.to` });
    }
    return { label, to };
  }
  if (typeof v !== "string") return wrong();
  const text = v.trim();
  if (f.type === "choice") {
    if (!f.of.includes(text)) throw new ScootError("choice.unknown", `${JSON.stringify(text)} is not a choice.`, `Use one of: ${f.of.join(", ")}.`, { where: at });
    return text;
  }
  if (f.type === "table") {
    if (!(text in known.tables)) throw new ScootError("content.table", `There is no table "${text}".`, `Use one of: ${Object.keys(known.tables).join(", ") || "none yet, describe the tables first"}.`, { where: at });
    return text;
  }
  if (f.type === "image") {
    if (!known.images.includes(text)) throw new ScootError("content.image", `There is no image "${text}".`, known.images.length === 0 ? "Leave this field out. The user can add pictures later." : `Use one of: ${known.images.join(", ")}. Or leave this field out.`, { where: at, run: "vbs image <file> --alt \"what it shows\"" });
    return text;
  }
  if (text.length > f.max) throw new ScootError("content.long", `This text has ${text.length} characters; ${f.max} fit.`, "Say it shorter.", { where: at, why: "Every section is laid out for these lengths, on phones too." });
  if ((text.match(FAKE) ?? []).some((x) => !(known.said ?? "").toLowerCase().includes(x.toLowerCase())) || NOTHING.test(text)) throw new ScootError("content.fake", `${JSON.stringify(text.slice(0, 60))} is filler text.`, "Write the real text, or ask the user for it.", { where: at });
  if (/<[a-z/!]/i.test(text)) throw new ScootError("content.html", "HTML does not belong in the text.", "Write plain words. The framework does the layout.", { where: at });
  return text;
}

/** A model that may write 140 characters is stopped at the 140th, also in the middle of a word. Such a text ends with its last whole sentence, or is written again. */
export function wholeTexts(shape: Record<string, Field>, content: Json, at: string): Json {
  const whole = (v: unknown, f: Field, where: string): unknown => {
    if (f.type === "list" && Array.isArray(v)) return v.map((x, i) => (isObject(x) ? wholeTexts(f.of, x, `${where}.${i + 1}`) : x));
    if ((f.type !== "text" && f.type !== "long") || typeof v !== "string" || f.max < 80 || v.length < f.max - 1 || /[.!?…)"”]$/.test(v)) return v;
    const end = Math.max(...[...v.matchAll(/[.!?](?=\s)/g)].map((m) => m.index + 1), 0);
    // One long sentence with commas can end at a comma.
    const comma = v.lastIndexOf(", ");
    if (end < f.max / 3 && comma >= f.max / 2) return `${v.slice(0, comma)}.`;
    if (end < f.max / 3) throw new ScootError("content.cut", `This text stops in the middle: ${JSON.stringify(v.slice(-40))}.`, `Write one or two short sentences, at most ${Math.round(f.max * 0.8)} characters.`, { where });
    return v.slice(0, end);
  };
  return Object.fromEntries(Object.entries(content).map(([k, v]) => [k, shape[k] === undefined ? v : whole(v, shape[k], `${at}.${k}`)]));
}

/** @returns a field in words */
export function says(f: Field): string {
  const what = ((): string => {
    switch (f.type) {
      case "text": return `text, at most ${f.max} characters`;
      case "long": return `text, at most ${f.max} characters; an empty line starts a new paragraph`;
      case "link": return '{"label": what the button says, "to": where it leads}';
      case "image": return "the name of an image";
      case "number": return "a number";
      case "table": return "the name of a table";
      case "columns": return `1 to ${f.max} field names of that table`;
      case "choice": return `one of ${f.of.map((x) => `"${x}"`).join(", ")}`;
      case "words": return `a list of ${f.min} to ${f.max} short texts, each at most ${f.each} characters`;
      case "list": return `a list of ${f.min} to ${f.max} objects, each {${Object.entries(f.of).map(([k, x]) => `"${k}": ${says(x)}`).join("; ")}}`;
    }
  })();
  return `${what}${f.hint ? ` (${f.hint})` : ""}`;
}

/** What to write, one line for each field. */
export const describe = (shape: Shape): string => Object.entries(shape).map(([k, f]) => `- "${k}"${f.optional ? " (may be left out)" : ""}: ${says(f)}`).join("\n");

/** The same description as a JSON Schema. A model server that is given one cannot write anything else. */
export function toJsonSchema(shape: Shape, known: Known): Json {
  const one = (f: Field): Json => {
    switch (f.type) {
      case "text": case "long": return { type: "string", minLength: 1, maxLength: f.max };
      case "number": return { type: "number" };
      case "link": return { type: "object", properties: { label: { type: "string", minLength: 1, maxLength: 32 }, to: known.links === undefined || known.links.length === 0 ? { type: "string", minLength: 1, maxLength: 80 } : { type: "string", enum: known.links } }, required: ["label", "to"], additionalProperties: false };
      case "choice": return { type: "string", enum: f.of };
      case "image": return { type: "string", enum: known.images };
      case "table": return { type: "string", enum: Object.keys(known.tables) };
      case "columns": return { type: "array", items: { type: "string", enum: [...new Set(Object.values(known.tables).flat())] }, minItems: 1, maxItems: f.max };
      case "words": return { type: "array", items: { type: "string", minLength: 1, maxLength: f.each }, minItems: f.min, maxItems: f.max };
      case "list": return { type: "array", items: toJsonSchema(f.of, known), minItems: f.min, maxItems: f.max };
    }
  };
  const fields = Object.entries(shape).filter(([, f]) => !(f.type === "image" && known.images.length === 0 && f.optional));
  return { type: "object", properties: Object.fromEntries(fields.map(([k, f]) => [k, one(f)])), required: fields.filter(([, f]) => !f.optional).map(([k]) => k), additionalProperties: false };
}
