// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { statSync } from "node:fs";
import { BACKGROUNDS, BACKGROUND_FOR, FOOTERS, HEADERS, HEROES, HERO_GROUPS, HERO_NAMES, LOOKS, MOODS, MOTIONS, PALETTES, SECTIONS, SECTION_NAMES, SENDS, designsOf, heroOf, kindOf, palettesOf, sendingOf, touchesFor, type Hero, type MotionName, type Mood, type PaletteName, type SectionName, type Send } from "../catalog/index.ts";
import { KINDS, LIKELY, MOST, type KindName } from "../catalog/kinds.ts";
import { generate } from "./build.ts";
import { decideDesign, missingForForms, setHero, setting } from "./settings.ts";
import { CLAIMS, digest, join, replaceFact } from "./facts.ts";
import { ScootError, choose, closest, tell } from "./errors.ts";
import { webFiles } from "./new.ts";
import type { Project } from "./project.ts";
import { checkShape, describe, isObject, readAnswer, toJsonSchema, type Field, type Json, type Shape } from "./schema.ts";
import { FIELD_TYPES, columnsOf, label, singular, type FieldType, type Layer, type PageSpec, type TableSpec, snake } from "./spec.ts";
import { inOrder } from "./tables.ts";

// The whole conversation with a model. One small question at a time; every answer is checked before anything is written.
// There is one piece of state: which step is open, and which are done. Everything else is read from the project.

interface State { at: string | null; done: string[] }
export interface Step { id: string; title: string; ask: () => string; take: (answer: string) => string[]; /** the only shape an answer can have, for model servers that can enforce it */ schema?: () => Json }
const listSchema = (key: string, properties: Json, max: number, required = Object.keys(properties)): Json => ({ type: "object", properties: { [key]: { type: "array", minItems: 1, maxItems: max, items: { type: "object", properties, required, additionalProperties: false } } }, required: [key], additionalProperties: false });
const short = (maxLength: number, minLength = 1): Json => ({ type: "string", minLength, maxLength });
export interface Turn { ok: boolean; text: string }

const ALIAS: Record<string, FieldType> = { str: "string", varchar: "string", char: "string", name: "string", url: "string", address: "string", longtext: "text", textarea: "text", markdown: "text", description: "text", int: "integer", number: "integer", count: "integer", float: "decimal", double: "decimal", money: "decimal", price: "decimal", currency: "decimal", bool: "boolean", checkbox: "boolean", datetime: "date", timestamp: "date", time: "string", enum: "choice", select: "choice", status: "choice", tel: "phone", telephone: "phone", mail: "email" };
const RESERVED = new Set(["user", "users", "session", "sessions", "account", "accounts", "verification", "settings", "admin", "api", "pages", "order", "orders_by", "group", "select", "table", "index", "values", "vbs_settings", "vbs_hits", "d1_migrations"]);
const plural = (name: string): string => (singular(name) !== name || /(?:data|staff|news|equipment)$/.test(name) ? name : /[^aeiou]y$/.test(name) ? `${name.slice(0, -1)}ies` : /(?:s|sh|ch|x)$/.test(name) ? `${name}es` : `${name}s`);

/** "2", "2.", "warm", "I choose warm" and {"choice": 2} all mean the same. */
function pick(answer: string, all: readonly string[], what: string): string {
  let text = answer.trim();
  if (/^\s*[{["]/.test(text)) { const v = readJson(text); text = String(isObject(v) ? Object.values(v)[0] : Array.isArray(v) ? v[0] : v); }
  const number = /^\D{0,12}?(\d+)\b/.exec(text)?.[1];
  if (number !== undefined && all[Number(number) - 1] !== undefined) return all[Number(number) - 1]!;
  const named = all.filter((x) => new RegExp(`\\b${x}\\b`, "i").test(text));
  return named.length === 1 ? named[0]! : choose(text.slice(0, 40), all, what);
}
const readJson = (text: string): unknown => { try { return JSON.parse(text); } catch { return readAnswer(text); } };
const menu = (items: Record<string, string>): string => Object.entries(items).map(([k, says], i) => `${i + 1}. ${k}: ${says}`).join("\n");
const an = (word: string): string => `${/^[aeio]|^u(?!s|ni)/i.test(word) ? "an" : "a"} ${word}`;
/** Details of people and money are never shown to everyone by answering a question. Only a person can open them. */
const isPrivate = (t: TableSpec): boolean => t.fields.some((f) => f.type === "email" || f.type === "phone" || /address|birth|salary|password|passport/.test(f.name)) || /payment|invoice|salar|loan|order|enquir|inquir|message|member|customer|client|patient|student|person|people|user|lead|request|application/.test(t.name);
/** Things that happen, and the people they happen to. A payment is of a member; a member is never of a payment. */
const HAPPENS = /payment|invoice|order|enquir|inquir|message|visit|booking|loan|request|application|review|note|attendance|purchase|sale|ticket|lead|question|comment|report|donation|subscription/;
const PEOPLE = /member|customer|client|patient|student|person|people|user|reader|coach|teacher|trainer|staff|guest|employee|visitor/;
const FIRST_CONTACT = /enquir|inquir|lead|application/;
/** Sections a page can have twice: another list of offers, another text with a picture. */
const REPEAT = new Set(["split", "features"]);
/** What only the team knows: never asked of a stranger. */
const forTeam = (t: TableSpec, field: string): boolean => /status|(?:^|_)paid|payment|total|cost|_since$|^notes?$|^is_member|assigned/.test(field) || field === `${singular(t.name)}_date`;
const inboxes = (p: Project): TableSpec[] => (p.config.mode === "web" ? p.tables.filter((t) => FIRST_CONTACT.test(t.name) || /message|question|request/.test(t.name)) : []);
const listOf = (answer: string, key: string): unknown[] => { const v = readAnswer(answer); const list = Array.isArray(v) ? v : isObject(v) ? v[key] : undefined; if (!Array.isArray(list)) throw new ScootError("answer.shape", `The answer has no list "${key}".`, `Send {"${key}": [ … ]}.`); return list; };

/** How many numbers in the notes count something. Phones, prices, ages, times and dates do not. */
export function counts(notes: string): number {
  const rest = notes.replace(/\S+@\S+|https?:\S+|#[0-9a-f]{3,6}\b/gi, " ").replace(/\+?\d[\d ()-]{6,}\d/g, " ")
    .replace(/(?:[$€£₹]|\b[A-Z]{3}\b|\bDhs?\.?)\s?\d[\d.,]*|\d[\d.,]*\s?(?:[$€£₹]|(?:AED|USD|EUR|GBP|SAR|INR|dirhams?|dollars?|euros?)\b)/g, " ")
    .replace(/\bage[sd]?\b[^.]*?\d+(?:\s*(?:to|-|–|and)\s*\d+)?/gi, " ").replace(/\d{1,2}(?::\d\d)?\s*(?:am|pm)\b|\d{1,2}:\d\d/gi, " ").replace(/\b(?:19|20)\d\d\b/g, " ");
  return new Set(rest.match(/(?<![\w-])\d[\d,.]*\+?%?(?=\s*[a-z%])/gi) ?? []).size;
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Every full date in the notes, as "14 March 2027". One that can be read in two ways, such as 3/4/2027, is not taken. */
export function datesIn(notes: string): string[] {
  const out = new Set<string>(), month = `(${MONTHS.map((m) => `${m.slice(0, 3)}(?:${m.slice(3)})?`).join("|")})`;
  const add = (d: unknown, m: number, y: unknown): void => { const at = new Date(Date.UTC(Number(y), m, Number(d))); if (at.getUTCMonth() === m && at.getUTCDate() === Number(d)) out.add(`${Number(d)} ${MONTHS[m]} ${String(y)}`); };
  const named = (word: string): number => MONTHS.findIndex((m) => m.slice(0, 3).toLowerCase() === word.slice(0, 3).toLowerCase());
  for (const [, d, m, y] of notes.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${month}\\.?,? (\\d{4})\\b`, "gi"))) add(d, named(m!), y);
  for (const [, m, d, y] of notes.matchAll(new RegExp(`\\b${month}\\.? (\\d{1,2})(?:st|nd|rd|th)?,? (\\d{4})\\b`, "gi"))) add(d, named(m!), y);
  for (const [, y, m, d] of notes.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g)) add(d, Number(m) - 1, y);
  for (const [, a, b, y] of notes.matchAll(/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/g)) { const [d, m] = [Number(a), Number(b)]; if (d === m || d > 12) add(d, m - 1, y); else if (m > 12) add(m, d - 1, y); }
  return [...out];
}
/** Words that say what a thing is, not which one. They need not come from the user. */
const COMMON = /^(?:branch|shop|store|main|city|centre|center|street|road|near|next|award|prize|winner|best|certif|medal|first|second|third|place|with|from|your|this|that|every|class|event|worksh)/;
/** The words of a name that the user never used. */
const strange = (text: string, plain: string): string[] => (text.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter((w) => !COMMON.test(w) && !plain.includes(w.slice(0, 5)));
/** Names in the newer sections. "all": every word must come from the user; "half": the model may word it, but it must be about what the user named. */
const NAMED: Record<string, Record<string, "all" | "half">> = { places: { name: "all", address: "all" }, area: { names: "all" }, awards: { title: "half", from: "all" }, events: { title: "half", place: "all" }, products: { name: "half" }, promise: { points: "half" } };
const letters = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Numbers, addresses and names in a text must come from the user. This is what stops a model from making things up. */
export function checkFacts(notes: string, section: string, content: unknown, where: string): void {
  const plain = notes.toLowerCase().replace(/(\d)[ ,](?=\d)/g, "$1");
  const phones = new Set((notes.match(/\+?\d[\d ()-]*\d/g) ?? []).map((x) => x.replace(/\D/g, "")));
  const walk = (v: unknown, at: string, field: string): void => {
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${at}[${i}]`, field));
    if (isObject(v)) return Object.entries(v).forEach(([k, x]) => walk(x, `${at}.${k}`, k));
    if (typeof v !== "string" || ["to", "image", "image2", "image3", "table", "columns", "icon", "side", "style", "form", "video", "file"].includes(field) || (section === "countdown" && field === "day")) return;
    const invented = (what: string): never => { throw new ScootError("fact.unknown", `${JSON.stringify(what)} is not something the user told us.`, "Leave it out, or ask the user. When they answer, save it first, then send this again.", { where: at, why: "Made-up facts on a real website can hurt the business.", run: `vbs say "<what the user said>"` }); };
    for (const mail of v.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? []) if (!plain.includes(mail.toLowerCase().replace(/\.$/, ""))) invented(mail);
    for (const cut of v.match(/[\w.+-]+@[\w-]*(?![\w.-]*\.\w)/g) ?? []) invented(cut);
    if (section === "stats" && field === "value" && (/@|https?:/.test(v) || v.replace(/\D/g, "").length > 7)) throw new ScootError("stats.value", `${JSON.stringify(v)} is not a quantity.`, 'A number here counts something, such as "250 members". Phone and email belong in the contact section. With fewer than two real numbers, answer: drop', { where: at });
    // Opening hours may be written another way: 6 pm is 18:00.
    const timed = section === "hours" || (["places", "events", "countdown"].includes(section) && /\d:\d\d/.test(v));
    const hour = (n: string): boolean => timed && (Number(n) === 0 || (Number(n) > 12 && Number(n) <= 24 && new RegExp(`(?<!\\d)${Number(n) - 12}(?!\\d)`).test(plain)) || new RegExp(`(?<!\\d)0?${Number(n)}(?!\\d)`).test(plain));
    for (const [number] of v.matchAll(/\+?\d[\d ,.()-]*\d|\d/g)) {
      const bare = number.replace(/\D/g, "");
      const small = bare.length === 1 && !/[%$€£]|\b(?:aed|usd|eur|years?|stars?)\b/i.test(v) && !["price", "value", "per", "cells", "year"].includes(field);
      // A long number is one phone number; a short one can be a range such as 20-45, whose parts count one by one.
      const told = bare.length > 6 ? phones.has(bare) : (number.replace(/(\d)[ ,](?=\d{3})/g, "$1").match(/\d+/g) ?? []).every((n) => hour(n) || new RegExp(`(?<!\\d)${n}(?!\\d)`).test(plain));
      if (!small && !told) invented(number.trim());
    }
    for (const [claim, told] of CLAIMS) for (const [words] of v.matchAll(claim)) if (!plain.includes(words.toLowerCase()) && told?.test(plain) !== true) invented(words);
    if (section === "promise") for (const [claim] of v.matchAll(/\b(?:refund|lifetime|for life|warrant|risk[- ]free|no questions|replace|repair|return|free)\w*/gi)) if (!plain.includes(claim.toLowerCase().slice(0, 6))) invented(claim);
    // A day or a month in a list of dates is as much a fact as a number.
    if (["events", "posts"].includes(section) && field === "when") for (const [day] of v.matchAll(/\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|march|april|may|june|july|august|september|october|november|december)\b/gi)) if (!(plain.match(/[a-z]{3,}/g) ?? []).some((w) => day.toLowerCase().replace(/days$/, "day").startsWith(w.replace(/days$/, "day"))) && !datesIn(notes).some((x) => x.toLowerCase().includes(day.toLowerCase()))) invented(day);
    const named = NAMED[section]?.[field], odd = named === undefined ? [] : strange(v, plain);
    if (odd.length > 0 && (named === "all" || odd.length * 2 > (v.match(/\p{L}{4,}/gu) ?? []).length)) invented(v);
    if (section === "owner" && field === "quote") for (const x of v.split(/(?<=[.!?])\s+/)) if (!letters(notes).includes(letters(x))) invented(x);
    if (["team", "owner"].includes(section) && field === "name" && !new RegExp(`(?<!\\w)${v.replace(/[^\w\s]/g, "\\$&")}(?!\\w)`).test(notes)) invented(v);
    if (["testimonials", "team"].includes(section) && ["name", "quote"].includes(field) && !plain.includes(v.toLowerCase().slice(0, 40).replace(/[."“”]+$/, ""))) invented(v);
  };
  walk(content, where, "");
}

/** A price belongs to the thing the user named with it. A price put on something else is taken off. */
export function ownPrices(notes: string, content: Json): string[] {
  const sentences = notes.toLowerCase().split(/[.;\n](?!\d)/), off: string[] = [];
  for (const group of (content["groups"] ?? [content]) as Json[]) for (const item of (group["items"] ?? []) as Json[]) {
    const number = /\d[\d.,]*/.exec(String(item["price"] ?? ""))?.[0];
    if (number === undefined) continue;
    const words = (String(item["name"]).toLowerCase().match(/[\p{L}]{3,}/gu) ?? []).map((w) => w.slice(0, 5));
    if (!sentences.some((x) => new RegExp(`(?<!\\d)${number.replace(/[.,]/g, "\\$&")}(?!\\d)`).test(x) && words.some((w) => x.includes(w)))) { delete item["price"]; off.push(String(item["name"])); }
  }
  return off.length === 0 ? [] : [`The user gave no price for ${off.join(", ")}, so none is shown. Ask them, then change it.`];
}

const CORRECT = 'vbs correct "<old words>" "<right words>"';
/** The user does not want a form. */
const NO_FORM = /\b(?:no|not|without|don'?t|doesn'?t|never)\b[^.;\n]{0,24}\bforms?\b(?! of)/i;

export class Guide {
  readonly p: Project;
  constructor(p: Project) { this.p = p; }
  get state(): State { return this.p.json("context/guide.json", { at: null, done: [] }); }
  #keep(state: State): void { this.p.save("context/guide.json", state); }

  /** Every step of this project, in order. New tables and pages bring new steps. */
  get steps(): Step[] {
    const p = this.p;
    const web = p.config.mode === "web";
    const out: Step[] = [this.#notes(), ...(p.config.mode === "blank" ? [this.#mode()] : []), this.#brand(), this.#mood(), this.#palette(), this.#look(), this.#header(), this.#footer(), this.#background(), this.#motion(), ...(p.config.mode === "static" && (this.#ways().length > 1 || this.#ways().some((x) => x === "web3forms" || x === "other")) ? [this.#forms()] : [])];
    if (web) {
      out.push(this.#layers(), this.#auth(), this.#tables());
      // Parents first, so a child can point to them.
      let tables = p.tables;
      try { tables = inOrder(tables); } catch { /* the doctor reports it */ }
      out.push(...p.tables.flatMap((t) => (this.#parents(t).length === 0 ? [] : [this.#link(t)])));
      out.push(...tables.flatMap((t) => [this.#table(t), ...(t.fields.length === 0 || isPrivate(t) ? [] : [this.#see(t)])]));
    }
    if (p.config.mode !== "blank") {
      out.push(this.#pictures(), this.#pages());
      for (const page of p.pages) out.push(this.#page(page), ...(page.sections.some((s) => s.section === "hero") ? [this.#hero(page)] : []), ...page.sections.map((s) => this.#section(page, s)));
      out.push(this.#logo());
    }
    return out;
  }
  /** the open step, or null when everything is answered */
  get current(): Step | null {
    const { at, done } = this.state;
    const steps = this.steps;
    return steps.find((s) => s.id === at) ?? steps.find((s) => !done.includes(s.id)) ?? null;
  }

  next(): string {
    const step = this.current;
    if (step === null) return this.#finished();
    const steps = this.steps;
    const redo = this.state.done.includes(step.id);
    return `STEP ${steps.findIndex((s) => s.id === step.id) + 1} of ${steps.length}: ${step.title}${redo ? " (answered before; a new answer replaces it)" : ""}\n\n${step.ask()}\n\nSend it with: vbs answer '<your answer>'   Other ways: vbs back, vbs where, vbs docs ${step.id.split(":")[0]}`;
  }
  #finished(): string {
    return `EVERY QUESTION IS ANSWERED.\n\nNow run: vbs build\nThen tell the user to look at the site with: vbs dev\nWhen they like it, put it online step by step: vbs docs publish\n\nTo change something, go to its step. Examples:\n${this.steps.filter((s) => /^(?:page|section|table|look|palette|hero|pages)/.test(s.id)).slice(0, 8).map((s) => `- vbs go ${s.id}`).join("\n")}\nAll steps: vbs where`;
  }
  /** Take an answer. A wrong one changes nothing and says what to fix. */
  answer(text: string): Turn {
    const step = this.current;
    if (step === null) return { ok: true, text: this.#finished() };
    try {
      if (text.trim() === "") throw new ScootError("answer.empty", "The answer is empty.", "Read the question again and answer it.", { run: "vbs next" });
      const notes = step.take(text);
      if (this.p.config.mode !== "blank") generate(this.p);
      const done = [...new Set([...this.state.done, step.id])];
      const ids = new Set(this.steps.map((s) => s.id));
      this.#keep({ at: null, done: done.filter((id) => ids.has(id)) });
      return { ok: true, text: [`OK: ${step.title}.`, ...notes.map((n) => `Note: ${n}`), "", this.next()].join("\n") };
    } catch (e) {
      if (!(e instanceof ScootError)) throw e;
      return { ok: false, text: `${tell({ ...e.problem, run: e.problem.run ?? "vbs answer '<the whole corrected answer>'" })}\n\nNothing was changed. This is still the step "${step.title}".` };
    }
  }
  /** Mark a step as answered by another command, such as vbs logo. */
  finish(id: string): void { const { at, done } = this.state; this.#keep({ at: at === id ? null : at, done: [...new Set([...done, id])] }); }
  go(to: string): string {
    const steps = this.steps;
    const here = this.current;
    const at = here === null ? steps.length : steps.findIndex((s) => s.id === here.id);
    if (to === "back" || to === "forward") {
      const next = steps[at + (to === "back" ? -1 : 1)];
      if (next === undefined) return to === "back" ? `This is the first step.\n\n${this.next()}` : this.#finished();
      if (to === "forward" && here !== null && !this.state.done.includes(here.id)) throw new ScootError("step.open", `The step "${here.title}" has no answer yet.`, "Answer it first.", { run: "vbs next" });
      this.#keep({ ...this.state, at: next.id });
      return this.next();
    }
    const id = /^\d+$/.test(to) ? steps[Number(to) - 1]?.id : steps.find((s) => s.id === to)?.id;
    if (id === undefined) { const near = closest(to, steps.map((s) => s.id)); throw new ScootError("step.none", `There is no step "${to}".`, near === null ? "Look at the list of steps." : `Did you mean "${near}"?`, { run: near === null ? "vbs where" : `vbs go ${near}` }); }
    this.#keep({ ...this.state, at: id });
    return this.next();
  }
  where(): string {
    const { done } = this.state;
    const now = this.current?.id;
    return `${this.steps.map((s, i) => `${s.id === now ? ">" : done.includes(s.id) ? "x" : " "} ${i + 1}. ${s.title}  [${s.id}]`).join("\n")}\n\nx answered, > open now. Go to one with: vbs go <number>`;
  }
  say(text: string): string {
    const fact = text.trim();
    if (fact.length < 3) throw new ScootError("say.empty", "There is nothing to save.", "Write what the user said, in their words.");
    const { notes, added } = join(this.p.notes, fact, true);
    if (added.length === 0) return "This was saved before. You may use it.";
    this.p.write("context/notes.md", `${notes}\n`);
    return `Saved. You may use these facts now.\nDoes this replace something said before? Then take the old one out: ${CORRECT}`;
  }
  /** Put a wrong fact right, and name every place on the site that still says it. */
  correct(wrong: string, right: string): string {
    if (right.trim() === "") throw new ScootError("correct.right", "The right words are missing.", 'Write them after the old ones. To take a fact out, write "none".', { run: CORRECT });
    const before = this.p.notes, now = replaceFact(before, wrong, /^none$/i.test(right.trim()) ? "" : right);
    const holds = (notes: string, section: string, content: unknown): boolean => { try { checkFacts(notes, section, content, ""); return true; } catch (e) { if (e instanceof ScootError) return false; throw e; } };
    const stale = (section: string, content: unknown): boolean => JSON.stringify(content).toLowerCase().includes(wrong.trim().toLowerCase()) || (holds(before, section, content) && !holds(now, section, content));
    this.p.write("context/notes.md", `${now.trim()}\n`);
    const steps = [...(this.p.has("src/data/brand.json") && stale("brand", this.p.brand) ? ["brand"] : []), ...(this.p.pages.some((x) => stale("page", { title: x.title, description: x.description })) ? ["pages"] : []), ...this.p.pages.flatMap((x) => x.sections.filter((s) => { const c = this.p.content(x.name, s.id); return c !== null && stale(s.section, c); }).map((s) => `section:${x.name}/${s.id}`))];
    return `Saved: ${JSON.stringify(wrong.trim())} is now ${JSON.stringify(right.trim())} in what the user said.${steps.length === 0 ? "" : `\n\nThe site still says it the old way here. Answer these again:\n${steps.map((x) => `- vbs go ${x}`).join("\n")}`}`;
  }

  #facts(max = 1600, want?: RegExp): string { return `What the user said:\n"""\n${digest(this.p.notes, max, want)}\n"""`; }
  #choice(id: string, title: string, why: string, items: Record<string, string>, save: (name: string) => string[] | void): Step {
    return { id, title, ask: () => `${id === "mode" || id === "layers" || id === "auth" ? `${this.#facts(700)}\n\n` : ""}${why}\n\n${menu(items)}\n\nAnswer with one number.`, take: (a) => save(pick(a, Object.keys(items), "choice")) ?? [] };
  }

  #notes(): Step {
    return { id: "about", title: "What the user wants", ask: () => `${this.p.notes.trim() === "" ? "" : `${this.#facts(900)}\nThis is saved and stays. Send only what is new, or answer: done\nIs something in it wrong? Put it right with: ${CORRECT}\n\n`}Ask the user these questions and wait for the answers:\n1. What is the business or project called, and what does it do?\n2. Who will use the site? Describe those people.\n3. What should they be able to do on it?\n4. Which email, phone, address, opening hours and prices may be shown?\n\nThen send everything they said, in their own words. Add nothing.`, take: (a) => {
      const old = this.p.notes.trim();
      if (old !== "" && /^\W*(?:done|none|no|nothing(?: new)?)\W*$/i.test(a)) return [];
      if (old === "" && a.trim().length < 40) throw new ScootError("about.short", "This is too short to build a site from.", "Ask the user the questions above and send all of their answers.");
      // The first words are the user's own. A second answer, often a model saying the same again in fewer words, only adds to them.
      const { notes, added } = join(old, a);
      this.p.write("context/notes.md", `${notes}\n`);
      return old === "" ? [] : [`What the user said before is kept. ${added.length === 0 ? "There was nothing new." : `New: ${added.join(" ").slice(0, 300)}`}`, `To put a wrong fact right: ${CORRECT}`];
    } };
  }
  #mode = (): Step => this.#choice("mode", "The kind of site", "Does the site need to save things or let people sign in?", { static: "no; pages that people read, such as a company site or a portfolio", web: "yes; it keeps records such as members or enquiries, and people sign in to work with them" }, (mode) => { this.p.setConfig({ mode: mode as "static" }); if (mode === "web") webFiles(this.p); });
  #brand(): Step {
    const shape = { name: { type: "text", max: 40, hint: "the name of the business" }, tagline: { type: "text", max: 70, hint: "a few words, no full stop" }, description: { type: "text", max: 200, hint: "what it is, for whom and where, in one or two sentences" }, email: { type: "text", max: 80, optional: true }, phone: { type: "text", max: 30, optional: true }, address: { type: "text", max: 160, optional: true } } as const;
    return { id: "brand", title: "The name and the basics", schema: () => toJsonSchema(shape, this.p.known), ask: () => `${this.#facts()}\n\nAnswer with JSON:\n${describe(shape)}\n\nLeave out email, phone and address when the user did not give them.\nExample: {"name": "Blue Door Bakery", "tagline": "Bread worth waking up for", "description": "A small bakery in Ajman that bakes sourdough every morning."}`, take: (a) => {
      const brand = checkShape(readAnswer(a), shape, "brand", this.p.known);
      if (!this.p.notes.toLowerCase().includes(String(brand["name"]).toLowerCase())) throw new ScootError("fact.unknown", `The user never mentioned the name ${JSON.stringify(brand["name"])}.`, "Use the name exactly as the user wrote it, or ask them.", { where: "brand.name" });
      checkFacts(this.p.notes, "brand", brand, "brand");
      this.p.save("src/data/brand.json", { ...brand, email: brand["email"] ?? /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(this.p.notes)?.[0] ?? null, phone: brand["phone"] ?? /\+?\d[\d ()-]{6,}\d/.exec(this.p.notes)?.[0] ?? null, address: brand["address"] ?? null });
      return [];
    } };
  }
  #look = (): Step => this.#choice("look", "The look", "Choose the look that fits the people who will use the site. It sets the fonts and corners.", Object.fromEntries(Object.entries(LOOKS).map(([k, v]) => [k, v.says])), (look) => this.p.setConfig({ look }));
  #motion = (): Step => this.#choice("motion", "The movement", "Choose how things appear on the page.", MOTIONS, (motion) => this.p.setConfig({ motion, ...touchesFor(motion as MotionName, this.p.config) }));
  #header = (): Step => this.#choice("header", "The bar at the top", "Choose the header. On phones all of them have a menu button.", HEADERS, (header) => this.p.setConfig({ header }));
  #footer = (): Step => this.#choice("footer", "The end of every page", "Choose the footer.", FOOTERS, (footer) => this.p.setConfig({ footer }));
  /** Two small choices in place of a list of sixty-four: first the mood, then a palette in it. */
  #mood = (): Step => this.#choice("mood", "The mood", `${this.#facts(700)}\n\nWhich mood fits this business? It decides which colours you can choose next.`, MOODS, (mood) => {
    if (PALETTES[this.p.config.palette as PaletteName]?.mood !== mood) this.p.setConfig({ palette: palettesOf(mood as Mood)[0]!, background: BACKGROUND_FOR[mood]![0]! });
  });
  #palette(): Step {
    const mood = PALETTES[this.p.config.palette as PaletteName]?.mood ?? "trust";
    const said = /#[0-9a-f]{6}\b/i.exec(this.p.notes)?.[0];
    return this.#choice("palette", "The colours", `${said === undefined ? "" : `The user named the colour ${said}. It stays the main colour; choose what goes with it.\n\n`}Choose the colours. If the user named a colour, take the closest.`, Object.fromEntries(palettesOf(mood).map((n) => [n, PALETTES[n].says])), (palette) => {
      this.p.setConfig({ palette, accent: null });
      if (said === undefined) return [];
      const told = setting(this.p, "accent", said);
      return [`The main colour is ${said}, as the user said.`, ...(told === "Saved." ? [] : [told])];
    });
  }
  #background(): Step {
    const best = BACKGROUND_FOR[PALETTES[this.p.config.palette as PaletteName]?.mood ?? "trust"]!;
    const all = [...best, ...Object.keys(BACKGROUNDS).filter((x) => !(best as string[]).includes(x))];
    return this.#choice("background", "Behind the big words", "What moves softly behind the top of the pages? The first three suit these colours best.", Object.fromEntries(all.map((x) => [x, BACKGROUNDS[x as keyof typeof BACKGROUNDS]])), (background) => this.p.setConfig({ background }));
  }
  /** Where forms can go on a site without a database: only what works now or what the user named. With one way there is nothing to ask. */
  #ways(): Send[] {
    const { notes, brand } = this.p, whatsapp = /whats\s?app/i.test(notes);
    if (NO_FORM.test(notes) || (whatsapp && brand.phone !== null)) return [];
    const services = [...(/web3forms/i.test(notes) ? ["web3forms" as const] : []), ...(/formspree|getform|\bbasin\b|form service/i.test(notes) ? ["other" as const] : [])];
    const own = [...(brand.email === null ? [] : ["email" as const]), ...(brand.phone === null ? [] : ["whatsapp" as const])];
    return [...own, ...services];
  }
  /** A form is offered only when what people send would arrive somewhere. */
  get #canSend(): boolean { return !NO_FORM.test(this.p.notes) && sendingOf(this.p.config, this.p.brand).ready; }
  #forms(): Step {
    const items = Object.fromEntries(this.#ways().map((x) => [x, SENDS[x]]));
    return this.#choice("forms", "Where messages go", `${this.#facts(700)}\n\nWhen a visitor fills in a form, where does it go? Take what the user said. When they said nothing, take the first.`, items, (to) => {
      this.p.setConfig({ forms: { to: to as Send, value: this.p.config.forms?.to === to ? this.p.config.forms.value : null } });
      return sendingOf(this.p.config, this.p.brand).ready ? [] : [`Forms cannot be sent yet. Tell the user: ${missingForForms(to as Send)}`];
    });
  }
  #pictures(): Step {
    const count = Object.keys(this.p.images).length;
    return { id: "pictures", title: "Real pictures", ask: () => `${count > 0 ? `There are ${count} pictures: ${Object.values(this.p.images).map((x) => x.alt).join("; ")}.\nAsk the user if they have more.` : "Pictures make a site far better than words do. Ask the user:"}\n"Do you have 3 to 8 good photos: the place, the people, what you make? Photos from your phone are fine. Put them in one folder and name each file after what it shows, such as fresh-bread-on-a-table.jpg."\n\nIf yes, run: vbs image <folder>\nWhen that is done, or if they have none, answer: done`, take: () => (Object.keys(this.p.images).length === 0 ? ["There are no pictures yet, so the framework draws artwork in the colours of the site. Pictures can be added at any time: vbs image <folder>"] : []) };
  }
  /** The design of the top of a page. Only designs that work with what is there are offered. */
  #hero(page: PageSpec): Step {
    const pictures = Object.keys(this.p.images).length > 0, home = page.path === "/";
    const taken = new Set(this.p.pages.filter((x) => x.name !== page.name).flatMap((x) => x.sections.map((s) => s.design)));
    const quiet = (h: Hero): boolean => h.group === "story" || h.media === "plain" || h.media === "arch" || h.media === "leaf" || h.place === "center";
    const names = HERO_NAMES.filter((n) => { const h = heroOf(n); return !taken.has(n) && (pictures || h.photo === undefined) && (h.extra !== "form" || this.#canSend) && (home ? h.group !== "story" : quiet(h) && h.extra === undefined); });
    return { id: `hero:${page.name}`, title: `The design of the top of "${page.name}"`, ask: () => {
      let n = 0;
      return `${this.#facts(500)}\n\nThis is what people see first on "${page.name}". Choose the design that fits. ${home ? "Be bold: a strong picture or a strong form is remembered." : "This is a page inside the site, so it is calmer than the first one."}\n${Object.entries(HERO_GROUPS).map(([g, says]) => { const here = names.filter((x) => heroOf(x).group === g); return here.length === 0 ? "" : `\n${says}:\n${here.map((x) => `${(n += 1)}. ${x}: ${heroOf(x).says}`).join("\n")}\n`; }).join("")}\nAnswer with one number.`;
    }, take: (a) => { const order = Object.keys(HERO_GROUPS).flatMap((g) => names.filter((x) => heroOf(x).group === g)); setHero(this.p, page.name, pick(a, order, "design")); return []; } };
  }
  #layers = (): Step => this.#choice("layers", "Who can sign in", "Visitors never sign in. Who does?", { owner: "only the owner; one kind of sign-in that can do everything", team: "the owner and employees; employees work with records, only the owner changes the site" }, (who) => this.p.setConfig({ layers: who === "team" ? 3 : 2 }));
  #auth = (): Step => this.#choice("auth", "How signing in works", "When in doubt, take the first.", { "better-auth": "sessions kept in the database by Better Auth; signing someone out works at once", "jwt": "a signed token in a cookie; fewer database reads" }, (auth) => this.p.setConfig({ auth: auth as "jwt" }));

  #tables(): Step {
    return { id: "tables", title: "What the site keeps", schema: () => listSchema("tables", { name: short(30, 3), says: short(120, 5) }, 6), ask: () => `${this.#facts()}\n\nWhich lists of things must the site keep? Take 1 to 6. Only what the user needs. People who sign in are already taken care of.\n${this.p.tables.length > 0 ? `Already there: ${this.p.tables.map((t) => t.name).join(", ")}. Send the ones to add.\n` : ""}\nAnswer with one JSON object that has one list called "tables". Each item has "name" (one word, plural) and "says" (one sentence: what one of them is). Prices and opening hours are text on a page, not a list.\nExample for a library:\n{"tables": [{"name": "books", "says": "A book that can be borrowed."}, {"name": "loans", "says": "One time a reader borrowed a book."}]}`, take: (a) => {
      const notes: string[] = [];
      const list = listOf(a, "tables").map((x) => (isObject(x) ? x : { name: x, says: "" }));
      if (list.length === 0 && this.p.tables.length === 0) throw new ScootError("table.none", "A web app keeps at least one list.", "Name one, such as enquiries.");
      const now = this.p.tables;
      const fresh = list.map((x) => {
        const name = plural(snake(x["name"]));
        if (name === "s" || name === "") throw new ScootError("table.name", "A table has no name.", 'Give each one a "name", such as "members".');
        if (RESERVED.has(name)) throw new ScootError("table.reserved", `"${name}" is already used by the framework.`, name.startsWith("user") || name.startsWith("account") ? "People who sign in are taken care of. For customers or members, use \"customers\" or \"members\"." : `Choose another name, such as "my_${name}".`);
        if (name !== String(x["name"])) notes.push(`"${String(x["name"])}" is called "${name}" here.`);
        const says = String(x["says"] ?? x["description"] ?? "").trim().slice(0, 160) || `One of the ${label(name).toLowerCase()}.`;
        return { name, says };
      }).filter((x, i, all) => all.findIndex((y) => y.name === x.name) === i && !now.some((t) => t.name === x.name));
      if (now.length + fresh.length > 12) throw new ScootError("table.many", "That is more than 12 tables.", "Keep the ones the user really needs.", { why: "VB Scoot is for small and simple apps." });
      for (const t of fresh) this.p.save(`context/db/${t.name}.json`, { ...t, fields: [{ name: "name", type: "string", required: true }], belongsTo: [], public: "nothing", employees: "edit" } satisfies TableSpec);
      return notes;
    } };
  }
  /** The tables this one can belong to. One that already belongs to this one, directly or not, cannot be its parent. */
  #parents(t: TableSpec): string[] {
    const below = new Set([t.name]);
    for (let size = 0; size !== below.size;) { size = below.size; for (const x of this.p.tables) if (x.belongsTo.some((b) => below.has(b.table))) below.add(x.name); }
    return this.p.tables.map((x) => x.name).filter((x) => !below.has(x) && !(HAPPENS.test(x) && !HAPPENS.test(t.name)) && !(FIRST_CONTACT.test(t.name) && PEOPLE.test(x)));
  }
  /** Relations are a plain choice: small models get the direction wrong when they write it themselves. */
  #link(t: TableSpec): Step {
    const one = label(singular(t.name)).toLowerCase();
    const items: Record<string, string> = { nothing: `${an(one)} stands on its own` };
    for (const parent of this.#parents(t)) { const p1 = label(singular(parent)).toLowerCase(); items[parent] = `each ${one} is of exactly one ${p1}, and one ${p1} can have many ${label(t.name).toLowerCase()}`; }
    return { id: `link:${t.name}`, title: `What ${an(one)} belongs to`, ask: () => `${this.#facts(700)}\n\n${this.p.tables.map((x) => `${label(x.name)}: ${x.says}`).join("\n")}\n\nWhat does one ${one} belong to?\n\n${menu(items)}\n\nAnswer with one number. When it belongs to two of them, both numbers: 2, 3`, take: (a) => {
      const all = Object.keys(items);
      const numbers = a.match(/\d+/g);
      const chosen = numbers === null ? [pick(a, all, "choice")] : [...new Set(numbers.map((n) => pick(n, all, "choice")))];
      const parents = chosen.filter((x) => x !== "nothing").slice(0, 3);
      const next: TableSpec = { ...t, belongsTo: parents.map((table) => ({ table, field: `${singular(table)}_id` })) };
      inOrder([...this.p.tables.filter((x) => x.name !== t.name), next]);
      this.p.save(`context/db/${t.name}.json`, next);
      return [];
    } };
  }
  #see(t: TableSpec): Step {
    const all = label(t.name).toLowerCase();
    return this.#choice(`see:${t.name}`, `Who can see the ${all}`, `May everyone on the internet see ALL ${all}? When in doubt, take the first.`, { no: "only people who sign in", yes: `everyone, for example as a list on a page` }, (x) => {
      const now = this.p.table(t.name)!;
      this.p.save(`context/db/${t.name}.json`, { ...now, public: x === "yes" ? "read" : now.public === "add" ? "add" : "nothing" });
    });
  }
  #table(t: TableSpec): Step {
    const p = this.p;
    const three = p.config.layers === 3;
    const one = label(singular(t.name)).toLowerCase();
    const mine = t.belongsTo.map((b) => b.table);
    return { id: `table:${t.name}`, title: `What ${an(one)} has`, schema: () => ({ type: "object", properties: { fields: { type: "array", minItems: 1, maxItems: FIRST_CONTACT.test(t.name) ? 5 : 10, items: { type: "object", properties: { name: short(30, 2), type: { type: "string", enum: FIELD_TYPES }, required: { type: "boolean" }, values: { type: "array", items: short(24), minItems: 2, maxItems: 8 } }, required: ["name", "type", "required"], additionalProperties: false } }, ...(three ? { employees: { type: "string", enum: ["nothing", "read", "edit"] } } : {}) }, required: ["fields", ...(three ? ["employees"] : [])], additionalProperties: false }), ask: () => `${this.#facts(1000)}\n\nTable "${t.name}": ${t.says}${mine.length === 0 ? "" : `\nEach ${one} already knows its ${mine.map((x) => label(singular(x)).toLowerCase()).join(" and ")}. Do not list that again, nor its email or phone.`}${FIRST_CONTACT.test(t.name) ? `\nA visitor types this into a form. Keep to 3 to 5 things a stranger can answer, such as name, phone and message.` : ""}\n\nAnswer with JSON:\n- "fields": 1 to 12 objects {"name", "type", "required": true or false, "values": only for type "choice", one or two words each}\n  types: ${FIELD_TYPES.join(", ")} (string is one short line, text is long)${three ? `\n- "employees": "nothing", "read" or "edit"` : ""}\n\nDo not list id or dates of creation: they are automatic.\nExample for loans in a library:\n{"fields": [{"name": "due_on", "type": "date", "required": true}, {"name": "state", "type": "choice", "values": ["open", "returned"], "required": true}]${three ? ', "employees": "edit"' : ""}}`, take: (a) => {
      const v = readAnswer(a);
      if (!isObject(v)) throw new ScootError("answer.shape", "The answer must be one JSON object.", 'Send {"fields": […]}.');
      const notes: string[] = [];
      const tables = p.tables.map((x) => x.name);
      const open = this.#parents(t);
      const parents = new Set<string>(mine);
      const parentOf = (x: unknown): string | undefined => { const n = snake(isObject(x) ? (x["table"] ?? x["name"]) : x).replace(/_id$/, ""); return tables.find((y) => y === n || y === plural(n) || singular(y) === n); };
      const fields: TableSpec["fields"] = [];
      if (!Array.isArray(v["fields"]) || v["fields"].length === 0) throw new ScootError("table.fields", 'The list "fields" is missing.', `Name what ${an(one)} has, such as {"name": "name", "type": "string", "required": true}.`);
      for (const [i, x] of v["fields"].entries()) {
        const f: Json = isObject(x) ? x : { name: x };
        const name = snake(f["name"]);
        const at = `fields[${i}]`;
        if (name === "") throw new ScootError("field.name", "A field has no name.", 'Give it a "name", such as "due_on".', { where: at });
        if (["id", "created_at", "updated_at", "created", "updated"].includes(name)) { notes.push(`"${name}" was left out: it is automatic.`); continue; }
        // "member" or "member_id" is a row of another table, not a word to type.
        const parent = parentOf(name);
        if (parent !== undefined && (parent !== t.name || /_ids?$/.test(name))) {
          if (parents.has(parent) || !open.includes(parent)) notes.push(`"${name}" was left out: ${parents.has(parent) ? "that relation is already there" : "it belongs to the other table"}.`);
          else { parents.add(parent); notes.push(`"${name}" became "belongs to ${parent}".`); }
          continue;
        }
        const twice = mine.find((m) => name.startsWith(`${singular(m)}_`) && (["name", "email", "phone"].includes(name.slice(singular(m).length + 1)) || p.table(m)?.fields.some((y) => y.name === name.slice(singular(m).length + 1))));
        if (twice !== undefined) { notes.push(`"${name}" was left out: the ${singular(twice)} already has it.`); continue; }
        if (["email", "phone"].includes(name) && mine.some((m) => p.table(m)?.fields.some((y) => y.name === name))) { notes.push(`"${name}" was left out: the ${singular(mine[0]!)} already has it.`); continue; }
        if (fields.some((y) => y.name === name)) continue;
        const said = snake(f["type"] ?? "string");
        let type = ALIAS[said] ?? (FIELD_TYPES.includes(said as FieldType) ? (said as FieldType) : choose(f["type"], FIELD_TYPES, "field type", at));
        const values = Array.isArray(f["values"]) ? [...new Set(f["values"].map((y) => String(y).trim()).filter(Boolean))].slice(0, 20) : [];
        if (type === "choice" && values.length < 2) { if (values.length === 0 && ALIAS[said] === "choice" && said === "status") type = "string"; else throw new ScootError("field.values", `The choice "${name}" needs at least two values.`, 'Add them: "values": ["open", "closed"].', { where: at }); }
        const long = values.find((y) => y.length > 24 || y.split(/\s+/).length > 3);
        if (type === "choice" && long !== undefined) throw new ScootError("field.values", `${JSON.stringify(long)} is too long for a choice.`, 'Use one to three words for each value, such as ["open", "closed"]. If people type it themselves, use the type "string".', { where: at });
        fields.push({ name, type, required: f["required"] === true || f["required"] === "true", ...(type === "choice" ? { values } : {}) });
      }
      if (fields.length === 0) throw new ScootError("table.fields", "No field is left.", "Name at least one real field.");
      if (fields.length > 12) throw new ScootError("table.wide", `There are ${fields.length} fields; 12 is the most.`, "Keep the ones the user really needs.");
      if (FIRST_CONTACT.test(t.name)) for (const f of fields) if (f.required && forTeam(t, f.name)) { f.required = false; notes.push(`"${f.name}" is not required: a visitor cannot know it. Your team fills it in.`); }
      if (!fields.some((f) => f.required)) { fields[0]!.required = true; notes.push(`"${fields[0]!.name}" is now required: a row must hold something.`); }
      const next: TableSpec = { name: t.name, says: t.says, fields, belongsTo: [...parents].map((table) => ({ table, field: `${singular(table)}_id` })), public: t.public, employees: three ? choose(v["employees"] ?? "edit", ["nothing", "read", "edit"] as const, "choice", "employees") : "edit" };
      const clash = next.belongsTo.find((b) => fields.some((f) => f.name === b.field));
      if (clash !== undefined) next.fields = fields.filter((f) => f.name !== clash.field);
      inOrder([...p.tables.filter((x) => x.name !== t.name), next]);
      p.save(`context/db/${t.name}.json`, next);
      if (next.public === "read" && isPrivate(next)) { p.save(`context/db/${t.name}.json`, { ...next, public: "nothing" }); notes.push(`Visitors can no longer see the ${label(t.name).toLowerCase()}: they hold details of people.`); }
      else if (next.public === "read") notes.push(`Everyone on the internet can read all ${label(t.name).toLowerCase()}. Tell the user.`);
      return notes;
    } };
  }

  #pages(): Step {
    const web = this.p.config.mode === "web";
    const layers = this.p.config.layers === 3 ? ["guest", "employee", "admin"] : ["guest", "admin"];
    return { id: "pages", title: "The pages", schema: () => listSchema("pages", { name: short(20, 3), title: short(60, 5), description: short(165, 50), ...(web ? { access: { type: "string", enum: layers } } : {}) }, 6), ask: () => `${this.#facts()}\n\nWhich pages does the site need? Take 1 to 6. The first must be "home".${web ? " The panel for signing in and working with records already exists: do not list it." : ""}\n${this.p.pages.length > 0 ? `Already there: ${this.p.pages.map((x) => x.name).join(", ")}. A page with the same name is replaced; the others stay.\n` : ""}\nAnswer with one JSON object that has one list called "pages". Each item has:\n- "name": one word\n- "title": at most 60 characters, for search engines\n- "description": 50 to 160 characters, for search engines${web ? `\n- "access": who can open it: ${layers.map((l) => `"${l}"`).join(", ")} ("guest" is everyone)` : ""}\n\nExample: {"pages": [{"name": "home", "title": "Blue Door Bakery in Ajman", "description": "Fresh sourdough every morning from a small family bakery in Ajman. Come by or order for tomorrow."${web ? ', "access": "guest"' : ""}}]}`, take: (a) => {
      const notes: string[] = [];
      const made = listOf(a, "pages").map((x, i): PageSpec => {
        if (!isObject(x)) throw new ScootError("answer.shape", "Each page must be an object.", 'Send {"name": …, "title": …, "description": …}.', { where: `pages[${i}]` });
        let name = snake(x["name"]).replaceAll("_", "-");
        if (["index", "homepage", "home-page", "main", "landing"].includes(name)) name = "home";
        if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new ScootError("page.name", "A page has no name.", 'Give it a "name", such as "about".', { where: `pages[${i}]` });
        if (["admin", "api", "assets", "images", "login"].includes(name)) throw new ScootError("page.reserved", `A page cannot be called "${name}".`, web ? "The panel already exists at /admin. Leave this page out." : "Choose another name.", { where: `pages[${i}]` });
        const words = checkShape({ title: x["title"], description: x["description"] }, { title: { type: "text", max: 70 }, description: { type: "text", max: 170 } }, `pages[${i}]`, this.p.known);
        checkFacts(this.p.notes, "page", words, `pages[${i}]`);
        const access = web ? choose(x["access"] ?? "guest", layers, "choice", `pages[${i}].access`) as Layer : "guest";
        const old = this.p.page(name);
        return { name, path: name === "home" ? "/" : `/${name}`, title: String(words["title"]), description: String(words["description"]), access, menu: label(name.replaceAll("-", "_")), brandOnly: old?.brandOnly ?? false, sections: old?.sections ?? [] };
      });
      const names = new Set([...this.p.pages.map((x) => x.name), ...made.map((x) => x.name)]);
      if (!names.has("home")) throw new ScootError("page.home", 'There is no page "home".', 'The first page must have the name "home".');
      if (names.size > 12) throw new ScootError("page.many", "That is more than 12 pages.", "Keep the ones the user really needs.");
      if (new Set(made.map((x) => x.name)).size < made.length) throw new ScootError("page.same", "Two pages have the same name.", "Give each its own name.");
      for (const page of made) this.p.savePage(page);
      return notes;
    } };
  }
  /** Sections that say the same thing twice belong on one page only: a page with that name gets it first. */
  #elsewhere(page: PageSpec): Map<string, string> {
    const out = new Map<string, string>();
    for (const s of ["pricing", "team", "testimonials", "stats", "gallery", "faq", "contact", "message", "hours", "menu", "timeline", "partners", ...Object.keys(KINDS).filter((k) => k !== "tabs" && k !== "countdown")]) {
      if (page.name === s) continue;
      const home = this.p.pages.find((x) => x.name === s) ?? this.p.pages.find((x) => x.name !== page.name && x.sections.some((y) => y.section === s));
      if (home !== undefined) out.set(s, home.path);
    }
    return out;
  }
  /** What is there for a kind that needs more than words: files in public/, addresses and dates in the notes. */
  #there(kind: string): string[] {
    const files = (ends: RegExp): string[] => this.p.files("public").map((f) => f.slice("public".length)).filter((f) => ends.test(f) && /^[\w\-./]+$/.test(f)).slice(0, 12);
    if (kind === "video") return [...files(/\.(?:mp4|webm)$/i), ...new Set(this.p.notes.match(/https:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be|vimeo\.com)\/[\w\-/?=&%]+/g) ?? [])];
    if (kind === "download") return files(/\.(?:pdf|docx?|xlsx?|pptx?|csv|zip|epub|ics)$/i);
    if (kind === "countdown") return datesIn(this.p.notes).filter((d) => Date.parse(`${d} UTC`) > Date.now());
    return [];
  }
  /** Pictures of logos say so in their description. */
  #pictureNames(kind: string): string[] { return Object.entries(this.p.images).filter(([name, x]) => kind !== "logos" || /logo/i.test(`${name} ${x.alt}`)).map(([name]) => name); }
  /** The newer kinds that fit what the user said: never more than a few, so the list stays short for a small model. */
  #likely(page: PageSpec): Set<string> {
    const pictures = Object.keys(this.p.images).length;
    const can = (k: KindName): boolean => (LIKELY[k] === null ? this.#there(k).length > 0 : k === "logos" ? this.#pictureNames(k).length >= 3 : k === "beforeafter" || k === "process" ? pictures >= 2 : true);
    const all = (Object.keys(KINDS) as KindName[]).filter(can).map((k) => {
      const wanted = page.sections.some((s) => s.section === k) || [k, singular(k)].includes(page.name) || LIKELY[k] === null;
      return { k, times: wanted ? Infinity : this.p.notes.match(LIKELY[k]!)?.length ?? 0 };
    }).filter((x) => x.times > 0);
    return new Set(all.sort((a, b) => (a.times === b.times ? 0 : b.times - a.times)).slice(0, MOST).map((x) => x.k));
  }
  #offered(page: PageSpec): Record<string, string> {
    const elsewhere = this.#elsewhere(page);
    const tables = this.p.tables.length > 0 && this.p.config.mode === "web", likely = this.#likely(page);
    return Object.fromEntries(SECTION_NAMES.filter((s) => (!Object.hasOwn(KINDS, s) || likely.has(s)) && (s !== "stats" || counts(this.p.notes) >= 2) && (s !== "team" || /\b(?:team|founder|founded|owner|owned|run by|my name|our (?:chef|coach|doctor|trainer))\b/i.test(this.p.notes)) && (s !== "testimonials" || /["“”]|review|testimonial|quote|\bsa(?:id|ys)\b/i.test(this.p.notes)) && !elsewhere.has(s) && (s !== "message" || (inboxes(this.p).length === 0 && this.#canSend)) && (s !== "hours" || /\bopen|\bhours?\b|\bclosed\b/i.test(this.p.notes)) && (s !== "partners" || /partner|client|brand|supplier/i.test(this.p.notes)) && (kindOf(s).web ? tables : true) && (s !== "gallery" || Object.keys(this.p.images).length > 1)).map((s) => [s, `${kindOf(s).says}${kindOf(s).facts ? " (only when the user gave the facts)" : ""}`]));
  }
  #page(page: PageSpec): Step {
    return { id: `page:${page.name}`, title: `The sections of "${page.name}"`, ask: () => `${this.#facts(900, /\bpages?\b|\bshow\b|\bsections?\b|top to bottom|\bwant\b/i)}\n\nPage "${page.name}": ${page.description}\n${page.sections.length > 0 ? `Now: ${page.sections.map((s) => s.section).join(", ")}.\n` : ""}Choose 2 to 7 sections, from top to bottom.\n\n${menu(this.#offered(page))}${this.#elsewhere(page).size === 0 ? "" : `\n\nOn a page of their own, so not here: ${[...this.#elsewhere(page)].map(([s, path]) => `${s} (${path})`).join(", ")}. Links can lead there.`}\n\nAnswer with the numbers in order. Example: 1, 2, 3`, take: (a) => {
      const all = Object.keys(this.#offered(page));
      const parts = /[a-z]/i.test(a.replace(/\band\b|sections?|"/gi, "")) ? all.filter((s) => new RegExp(`\\b${s}\\b`, "i").test(a)).sort((x, y) => a.toLowerCase().search(new RegExp(`\\b${x}\\b`)) - a.toLowerCase().search(new RegExp(`\\b${y}\\b`))) : (a.match(/\d+/g) ?? []).map((n) => { const s = all[Number(n) - 1]; if (s === undefined) throw new ScootError("choice.unknown", `There is no number ${n} in the list.`, `Use numbers from 1 to ${all.length}.`); return s; });
      if (parts.length === 0) throw new ScootError("choice.unknown", "No section was chosen.", `Answer with numbers from 1 to ${all.length}, such as: 1, 2, 3`);
      if (parts.length > 9) throw new ScootError("page.long", "That is a very long page.", "Choose at most 7 sections.");
      const notes: string[] = [];
      for (const s of SECTION_NAMES) if (/[a-z]/i.test(a) && !all.includes(s) && new RegExp(`\\b${s}\\b`, "i").test(a)) notes.push(`"${s}" was left out: ${this.#elsewhere(page).has(s) ? `it has its place on ${this.#elsewhere(page).get(s)}` : s === "message" && !this.#canSend ? (NO_FORM.test(this.p.notes) ? "the user wants no form" : `what people send would go nowhere yet. ${missingForForms(sendingOf(this.p.config, this.p.brand).to)}`) : "the user has not said enough for it yet"}.`);
      if (parts.indexOf("hero") > 0) { parts.splice(parts.indexOf("hero"), 1); parts.unshift("hero"); notes.push("The hero always comes first."); }
      // People came to this page to send something. Without a form they could not.
      const inbox = inboxes(this.p).find((t) => [t.name, singular(t.name), "contact"].includes(snake(page.name)));
      if (inbox !== undefined && page.access === "guest" && !parts.includes("form") && !this.p.pages.some((x) => x.name !== page.name && x.sections.some((y) => y.section === "form"))) { parts.splice(parts[0] === "hero" ? 1 : 0, 0, "form"); notes.push(`A form was added, so visitors can send their ${label(singular(inbox.name)).toLowerCase()}.`); }
      const contactPage = /^(?:contact|enquir|inquir|message|quote|visit)/.test(page.name);
      if (inbox === undefined && inboxes(this.p).length === 0 && contactPage && page.access === "guest" && this.#canSend && !parts.includes("message") && !parts.includes("form")) { parts.splice(parts[0] === "hero" ? 1 : 0, 0, "message"); notes.push("A ready-made form was added, so visitors can write to you."); }
      const used = new Set<string>();
      const sections = parts.filter((s, i) => (REPEAT.has(s) ? s !== parts[i - 1] : parts.indexOf(s) === i)).map((section) => { let id = section; for (let n = 2; used.has(id); n += 1) id = `${section}-${n}`; used.add(id); const design = page.sections.find((x) => x.id === id)?.design; return { id, section, ...(section === "hero" && design !== undefined ? { design } : {}) }; });
      // The words of a section that is left out stay in its file, so choosing it again brings them back.
      const words = (id: string): boolean => this.p.content(page.name, id) !== null;
      const out = page.sections.filter((s) => !used.has(s.id) && words(s.id)).map((s) => s.id), back = sections.filter((s) => !page.sections.some((x) => x.id === s.id) && words(s.id)).map((s) => s.id);
      if (out.length > 0) notes.push(`No longer on the page: ${out.join(", ")}. The words are kept: choose ${out.length === 1 ? "it" : "them"} again (vbs go page:${page.name}), or take this back with: vbs undo`);
      if (back.length > 0) notes.push(`Back with the words from before: ${back.join(", ")}.`);
      this.p.savePage({ ...page, sections });
      const state = this.state;
      this.#keep({ ...state, done: [...state.done, ...back.map((id) => `section:${page.name}/${id}`)].filter((id) => !id.startsWith(`section:${page.name}/`) || this.p.content(page.name, id.split("/")[1]!) !== null) });
      return notes;
    } };
  }
  /** Every place a link on this page can lead to. */
  #links(page: PageSpec, id: string): string[] {
    const { email, phone } = this.p.brand;
    const other = this.p.pages.filter((x) => x.name !== page.name && x.access === "guest").map((x) => x.path);
    const parts = page.sections.filter((x) => x.id !== id && x.section !== "hero").map((x) => `${page.path}#${x.id}`);
    const forms = this.p.pages.filter((x) => x.name !== page.name).flatMap((x) => x.sections.filter((y) => y.section === "form" || y.section === "message").map((y) => `${x.path}#${y.id}`));
    // The way to order one thing: a chat that is already open at the right number.
    const chat = page.sections.find((x) => x.id === id)?.section === "products" && phone?.startsWith("+") && /whats\s?app/i.test(this.p.notes) ? [`https://wa.me/${phone.replace(/\D/g, "")}`] : [];
    return [...chat, ...parts.filter((x) => /#(?:form|message|contact)/.test(x)), ...forms, ...other, ...parts.filter((x) => !/#(?:form|message|contact)/.test(x)), ...(email === null ? [] : [`mailto:${email}`]), ...(phone === null ? [] : [`tel:${phone.replace(/[^+\d]/g, "")}`])];
  }
  /** What to ask for a section. A hero is only asked for what its design shows. */
  #shape(s: { section: string; design?: string }): Shape {
    const full = kindOf(s.section as SectionName).shape;
    if (s.section !== "hero") {
      const { style: _, ...words } = full, there = this.#there(s.section);
      if (there.length === 0) return designsOf(s.section).length === 0 ? full : words;
      // A file, an address or a date is chosen from what is there, so it cannot be made up or misspelled.
      const one: Field = { type: "choice", of: there };
      if (s.section === "video") return { ...words, video: one };
      if (s.section === "countdown") return { ...words, day: one };
      return { ...words, items: { ...(words["items"] as Field & { type: "list" }), of: { ...(words["items"] as Field & { type: "list" }).of, file: one } } };
    }
    const h = heroOf(s.design ?? "classic"), out: Record<string, Field> = { ...full };
    delete out["style"];
    const pictures = Object.keys(this.p.images).length > 0 && (h.media !== undefined || h.photo === true);
    if (pictures) out["image"] = { type: "image" }; else delete out["image"];
    if (!pictures || (h.media !== "trio" && h.media !== "strip") || Object.keys(this.p.images).length < 3) { delete out["image2"]; delete out["image3"]; }
    if (h.extra === undefined || h.extra === "form") delete out["points"]; else out["points"] = { type: "words", min: 3, max: 4, each: 40, hint: "good points of two to five words" };
    return out;
  }
  #section(page: PageSpec, s: { id: string; section: string; design?: string }): Step {
    const p = this.p;
    const kind = Object.hasOwn(SECTIONS, s.section) ? { ...kindOf(s.section as SectionName), shape: this.#shape(s) } : null;
    return { id: `section:${page.name}/${s.id}`, title: `The words of "${s.id}" on "${page.name}"`, ...(kind === null ? {} : { schema: () => toJsonSchema(kind.shape, { ...p.known, images: this.#pictureNames(s.section), links: this.#links(page, s.id) }) }), ask: () => {
      if (kind === null) return `This section is not known. Choose the sections again: vbs go page:${page.name}`;
      const mine = this.#pictureNames(s.section), pictures = Object.entries(p.images).filter(([n]) => mine.includes(n));
      const uses = JSON.stringify(kind.shape);
      const now = p.content(page.name, s.id);
      return `${this.#facts(1300)}\n\nPage "${page.name}": ${page.description}\nSection "${s.section}": ${kind.says}.\n\nAnswer with JSON:\n${describe(kind.shape)}\n${uses.includes('"link"') ? `\nLinks can lead to: ${this.#links(page, s.id).join(", ") || page.path}` : ""}${uses.includes('"image"') ? `\nImages: ${pictures.length === 0 ? "none yet, leave image out." : pictures.map(([n, i]) => `${n} (${i.alt})`).join("; ")}` : ""}${uses.includes('"table"') ? `\nTables: ${p.tables.map((t) => `${t.name} (${columnsOf(t).join(", ")})`).join("; ")}` : ""}${now === null ? "" : `\nNow it says: ${JSON.stringify(now)}`}\n\nWrite simply and warmly, for the people who use the site. Use only facts from above: no invented numbers, names or prices.\nIf this section does not fit after all, answer: drop`;
    }, take: (a) => {
      if (/^\W*drop\W*$/i.test(a)) {
        if (page.sections.length < 2) throw new ScootError("page.empty", "This is the only section of the page.", "Write its words, or choose other sections first.", { run: `vbs go page:${page.name}` });
        p.remove(`src/data/${page.name}/${s.id}.json`);
        p.savePage({ ...page, sections: page.sections.filter((x) => x.id !== s.id) });
        return [`The section "${s.id}" was removed.`];
      }
      const content = checkShape(readAnswer(a), kind!.shape, s.id, p.known);
      checkFacts(p.notes, s.section, content, s.id);
      const plain = (x: unknown): string => String(x ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      const twin = page.sections.find((x) => x.id !== s.id && plain(content["title"]) !== "" && plain(p.content(page.name, x.id)?.["title"]) === plain(content["title"]));
      if (twin !== undefined) throw new ScootError("title.same", `The section "${twin.id}" on this page already has the title ${JSON.stringify(content["title"])}.`, `Write another title, about what is in "${s.id}": ${kind!.says}.`, { where: `${s.id}.title` });
      const notes = this.#anchors(page, content);
      if (s.section === "menu" || s.section === "products") notes.push(...ownPrices(p.notes, content));
      this.#fits(s.section, content, s.id);
      if (s.section === "form" || s.section === "records") notes.push(...this.#opens(page, s.section, content));
      const before = p.content(page.name, s.id)?.["style"];
      const style = s.design ?? (designsOf(s.section).length === 0 ? undefined : typeof before === "string" ? before : decideDesign(p, page, s.id, content));
      p.save(`src/data/${page.name}/${s.id}.json`, style === undefined || style === null ? content : { ...content, style });
      return notes;
    } };
  }
  /** What a shape alone cannot say about the newer kinds. */
  #fits(section: string, content: Json, id: string): void {
    const items = (content["items"] ?? []) as Json[];
    if (section === "specs") {
      const heads = (content["heads"] as string[]).length, row = (content["rows"] as Json[]).findIndex((r) => (r["cells"] as string[]).length !== heads);
      if (row >= 0) throw new ScootError("specs.cells", `There are ${heads} columns, but this row has ${((content["rows"] as Json[])[row]!["cells"] as string[]).length} cells.`, "Give every row one cell for each column.", { where: `${id}.rows[${row}]` });
    }
    if (section === "countdown" && content["time"] !== undefined && !/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(String(content["time"]))) throw new ScootError("countdown.time", `${JSON.stringify(content["time"])} is not a time.`, 'Write it as hours and minutes, such as "18:00", or leave it out.', { where: `${id}.time` });
    // Cloudflare takes files of up to 25 MB.
    for (const file of [content["video"], ...items.map((x) => x["file"])]) if (typeof file === "string" && file.startsWith("/") && this.p.has(`public${file}`) && statSync(this.p.path(`public${file}`)).size > 25 * 1024 * 1024) throw new ScootError("file.heavy", `${file} is larger than 25 MB, and Cloudflare does not take such files.`, section === "video" ? "Ask the user for a shorter one, or to put it on YouTube and send the address." : "Ask the user for a smaller file.", { where: id });
    // The chat opens with a first sentence, so the shop knows what it is about.
    if (section === "products") for (const x of items) { const link = x["action"]; if (isObject(link) && /^https:\/\/wa\.me\/\d+$/.test(String(link["to"]))) link["to"] = `${String(link["to"])}?text=${encodeURIComponent(`Hello, I would like to ask about: ${String(x["name"])}`)}`; }
  }
  /** Links to a part of a page must lead somewhere. */
  #anchors(page: PageSpec, content: Json): string[] {
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) return v.forEach(walk);
      if (!isObject(v)) return;
      const to = v["to"];
      if (typeof to === "string" && /^[/#]/.test(to) && to.includes("#")) {
        const [path, id] = to.split("#");
        const goal = path === "" ? page : this.p.pages.find((x) => x.path === path);
        if (goal !== undefined && !goal.sections.some((s) => s.id === id)) throw new ScootError("content.link", `The page "${goal.name}" has no section "${id}".`, `Use one of: ${goal.sections.map((s) => `${goal.path}#${s.id}`).join(", ") || this.p.pages.map((x) => x.path).join(", ")}.`, { where: to });
      }
      Object.values(v).forEach(walk);
    };
    walk(content);
    return [];
  }
  /** A form or a list must be allowed to do its work. */
  #opens(page: PageSpec, section: string, content: Json): string[] {
    const t = this.p.table(String(content["table"]))!;
    if (section === "form") {
      const columns = content["columns"] as string[];
      const notes: string[] = [];
      // A visitor cannot know which member or order a record belongs to. The team fills that in later.
      const hidden = page.access === "guest" ? t.belongsTo.filter((b) => this.p.table(b.table)?.public !== "read").map((b) => b.field).concat(t.fields.filter((f) => !f.required && forTeam(t, f.name)).map((f) => f.name)) : [];
      const missing = [...t.fields.filter((f) => f.required).map((f) => f.name), ...(page.access === "guest" ? [] : t.belongsTo.map((b) => b.field))].filter((f) => !columns.includes(f));
      const fixed = [...columns.filter((c) => !hidden.includes(c)), ...missing];
      if (missing.length > 0) notes.push(`Added to the form, because every ${label(singular(t.name)).toLowerCase()} needs it: ${missing.join(", ")}.`);
      if (columns.some((c) => hidden.includes(c))) notes.push(`Not on the form, because visitors cannot know it: ${hidden.join(", ")}. Your team can fill it in.`);
      if (fixed.length === 0) throw new ScootError("form.empty", "This form would ask for nothing.", `Add a field to "${t.name}" first.`, { where: "columns", run: `vbs go table:${t.name}` });
      if (fixed.length > 8) throw new ScootError("form.long", `This form would ask ${fixed.length} questions; 8 is the most.`, missing.length > 0 ? `Ask only for what is needed: ${t.fields.filter((f) => f.required).map((f) => f.name).slice(0, 8).join(", ")}.` : "Leave some out.", { where: "columns" });
      content["columns"] = fixed;
      if (page.access === "guest" && t.public === "nothing") { this.p.save(`context/db/${t.name}.json`, { ...t, public: "add" }); notes.push(`Visitors may now add to "${t.name}" with this form. They cannot read it.`); }
      if (page.access === "guest" && t.public === "read") throw new ScootError("form.closed", `Everyone can read "${t.name}", so visitors should not send their details into it.`, "Use another table for this form, or answer: drop", { where: "table" });
      return notes;
    } else if (page.access === "guest" && t.public !== "read") throw new ScootError("records.closed", `Visitors may not read "${t.name}", so this list would stay empty for them.`, `Ask the user: may EVERYONE on the internet see all ${label(t.name).toLowerCase()}? If yes, allow it. If no, choose another table or answer: drop`, { where: "table", run: `vbs set public:${t.name} read` });
    return [];
  }
  #logo(): Step {
    return { id: "logo", title: "The logo", ask: () => `Ask the user: "Do you have a logo? Any picture file works: PNG, JPG, SVG or WebP. A square one is best for the small icon."\n\nIf yes, run: vbs logo <file>\nIf they have none, answer: none`, take: () => (this.p.has("src/assets/brand/logo.png") ? [] : ["The first letter of the name is the icon for now."]) };
  }
}
