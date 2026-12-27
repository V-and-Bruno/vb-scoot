// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { lettersBeside, type HeroName, BACKGROUNDS, BACKGROUND_FOR, FOOTERS, HEADERS, HEROES, HERO_GROUPS, HERO_NAMES, LOOKS, MOODS, MOTIONS, PALETTES, SECTIONS, SECTION_NAMES, SENDS, designsOf, heroOf, kindOf, picturesIn, paletteFromNotes, palettesOf, sendingOf, touchesFor, type Hero, type MotionName, type Mood, type PaletteName, type SectionName, type Send } from "../catalog/index.ts";
import { KINDS, LIKELY, MOST, type KindName } from "../catalog/kinds.ts";
import { generate } from "./build.ts";
import { PICTURED, SHOWS, roomFor } from "./pictures.ts";
import { decideDesign, missingForForms, setHero, setLegal, setting, LEGAL_CHOICES } from "./settings.ts";
import { CALLS, WHATSAPP, chatOf, digest, join, replaceFact } from "./facts.ts";
import { ScootError, choose, closest, tell } from "./errors.ts";
import { webFiles } from "./new.ts";
import type { Project } from "./project.ts";
import { checkShape, wholeTexts, describe, isObject, readAnswer, toJsonSchema, type Field, type Json, type Shape } from "./schema.ts";
import { FIELD_TYPES, columnsOf, label, nameColumn, singular, type FieldType, type Layer, type PageSpec, type TableSpec, snake } from "./spec.ts";
import { inOrder } from "./tables.ts";
import { apart, checkFacts, counts, datesIn, ownPrices, oneAlphabet, plainLetters, together } from "./guide/facts.ts";
import { repeats, unsaid } from "./repeats.ts";
import { an, listOf, listSchema, menu, pick, short } from "./guide/schema.ts";
import { ALIAS, FIRST_CONTACT, HAPPENS, PEOPLE, RESERVED, forTeam, fromVisitors, inboxes, isPrivate, personOf, plural, spokenOf, takenOn, takes } from "./guide/tables.ts";
import { SAYS, missingOn, placeFor, toSay } from "./guide/missing.ts";
import { LEAST, answersFor, kindOfPage, openQuestions, saveAnswers, telling } from "./guide/ask.ts";
import { MOST_ROWS, WEEK, isPlaced, mayStart, readRows, rowsOf, saveRows, weekly } from "./guide/rows.ts";
import { NO_FORM, anchors, checkTitle, fits, opens, wantsOnePage } from "./guide/content.ts";

export { checkFacts, counts, datesIn, ownPrices } from "./guide/facts.ts";

// The whole conversation with a model. One small question at a time; every answer is checked before anything is written.
// There is one piece of state: which step is open, and which are done. Everything else is read from the project.

interface State { at: string | null; done: string[]; /** what the user said last, after the first description */ last?: string; /** sections that were added for a missing fact, once each */ placed?: string[]; /** the road behind the scooter, from 0 to 1 */ far?: number }
/** What stands behind "vbs answer": the form of the answer, never a real value that could be copied. */
const shapeOf = (step: Step, ask: string): string => step.id === "about" ? "'<everything they said>'" : /Answer with one number/.test(ask) ? "<number>" : step.id.startsWith("page:") ? "'<number>, <number>, …'" : step.schema !== undefined ? "'{ … }'" : "'<your answer>'";
export interface Step { id: string; title: string; ask: () => string; take: (answer: string) => string[]; /** the only shape an answer can have, for model servers that can enforce it */ schema?: () => Json }
export interface Turn { ok: boolean; text: string }

/** Sections a page can have twice: another list of offers, another text with a picture. */
const REPEAT = new Set(["split", "features", "records"]);
/** Room for what the user said where words are written, so that the whole question fits a small memory. A price list gets more: it has to be whole. */
const ENOUGH = 2800, PLENTY = 5000;
/** What matters for one section: the words of its page and of its kind come before the rest. */
const about = (page: string, section: string): RegExp | undefined => { const words = [...page.split("-"), section].filter((w) => w !== "home" && !/^(?:hero|text|split|features|cta|banner|highlight)$/.test(w)).map((w) => singular(w).replace(/(?:ing|y)$/, "").slice(0, 6)); return words.length === 0 ? undefined : new RegExp(`\\b(?:${words.join("|")})`, "i"); };
/** A button that is about ordering. */
const ORDER = /\b(?:order|buy|chat|whats\s?app)\b/i;
const pricesIn = (notes: string): number => notes.match(/[$€£₹]\s?\d|\d\s?(?:[$€£₹]|(?:AED|USD|EUR|GBP|SAR|INR|dirhams?|dollars?|euros?|pounds?)\b)/gi)?.length ?? 0;
const EMAIL_IN = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/, PHONE_IN = /\+?\d[\d ()-]{6,}\d/g, DATE_OR_YEAR = /\b(?:\d{4}-\d{2}-\d{2}|(?:19|20)\d{2}\s*-\s*(?:19|20)\d{2})\b/g;
function phoneIn(text: string): string | null {
  for (const m of text.replace(DATE_OR_YEAR, "; ").matchAll(PHONE_IN)) {
    if (m[0].replace(/\D/g, "").length >= 7) return m[0].trim();
  }
  return null;
}
const CORRECT = 'vbs correct "<old words>" "<right words>"';

export class Guide {
  readonly p: Project;
  constructor(p: Project) { this.p = p; }
  get state(): State { return this.p.json("context/guide.json", { at: null, done: [] }); }
  #keep(state: State): void {
    const now = this.state, last = state.last ?? now.last, placed = state.placed ?? now.placed, before = this.far;
    const save = (far: number): void => this.p.save("context/guide.json", { ...state, ...(last === undefined ? {} : { last }), ...(placed === undefined ? {} : { placed }), far });
    save(before);
    // An answer can bring new questions. So each one covers its share of the road that is left, and the scooter never rolls back.
    const more = state.done.filter((id) => !now.done.includes(id)).length, left = this.steps.filter((s) => !state.done.includes(s.id)).length;
    if (more > 0) save(Math.round((before + (1 - before) * (more / (more + left))) * 1e4) / 1e4);
  }
  /** How much of the road lies behind, from 0 to 1. */
  get far(): number { const { far, done } = this.state; if (far !== undefined) return far; const all = this.steps; return all.filter((s) => done.includes(s.id)).length / Math.max(1, all.length); }
  /** A wish that came later stands alone: at the end of a long description, a small model overlooks it. */
  #wish(kind: string, there: string[]): string {
    const { last } = this.state;
    return last === undefined || there.length === 0 ? this.#facts(kind === "pages" ? PLENTY : 1600) : `What the user said last:\n"""\n${last}\n"""\n\nThese ${kind} are there already and stay as they are: ${there.join(", ")}.\nName ONLY the new ${kind} that the last words ask for. If they ask for none, send an empty list: {"${kind}": []}`;
  }
  /** Leaves out what is there already, unless the user speaks of it now. */
  #newOnes<T extends { name: string }>(kind: string, made: T[], there: string[], notes: string[]): T[] {
    const { last } = this.state;
    if (last === undefined || there.length === 0) return made;
    const out = made.filter((x) => there.includes(x.name) && !new RegExp(`\\b${x.name.slice(0, 6)}`, "i").test(last));
    if (made.length > 0 && out.length === made.length) throw new ScootError(`${kind}.there`, `All of these ${kind} are there already.`, `The user said last: ${last.slice(0, 500)} Name only what is new, or send an empty list: {"${kind}": []}`);
    if (out.length > 0) notes.push(`There already, and not changed: ${out.map((x) => x.name).join(", ")}.`);
    return made.filter((x) => !out.includes(x));
  }

  /** Every step of this project, in order. New tables and pages bring new steps. */
  get steps(): Step[] {
    const p = this.p;
    const web = p.config.mode === "web";
    const namedColours = paletteFromNotes(p.notes) !== null;
    const out: Step[] = [this.#notes(), ...(p.config.mode === "blank" || this.state.done.includes("mode") ? [this.#mode()] : []), this.#brand(), ...(this.#unreachable ? [this.#contact()] : []), ...(namedColours ? [] : [this.#mood(), this.#palette()]), this.#look(), this.#header(), this.#footer(), this.#background(), this.#motion(), ...(p.config.mode === "static" && (this.#ways().length > 1 || this.#ways().some((x) => x === "web3forms" || x === "other")) ? [this.#forms()] : [])];
    if (web) {
      out.push(this.#layers(), this.#auth(), this.#tables());
      // Parents first, so a child can point to them.
      let tables = p.tables;
      try { tables = inOrder(tables); } catch { /* the doctor reports it */ }
      out.push(...p.tables.flatMap((t) => (this.#parents(t).length === 0 ? [] : [this.#link(t)])));
      out.push(...tables.flatMap((t) => [this.#table(t), ...(t.fields.length === 0 || isPrivate(t) ? [] : [this.#see(t)]), ...(mayStart(p, t) ? [this.#rows(t)] : [])]));
    }
    if (p.config.mode !== "blank") {
      const onePage = wantsOnePage(p.notes) && p.pages.length <= 1;
      out.push(this.#pictures(), ...(onePage ? [] : [this.#pages()]), ...(!onePage && (p.pages.length >= 5 || this.state.done.includes("menu")) ? [this.#menu()] : []), ...(p.pages.length > 0 && (this.state.done.includes("details") || openQuestions(p).length > 0) ? [this.#details()] : []));
      for (const page of p.pages) out.push(this.#page(page), ...(page.sections.some((s) => s.section === "hero") ? [this.#hero(page)] : []), ...page.sections.map((s) => this.#section(page, s)));
      out.push(this.#legal(), this.#logo());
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
    const ask = step.ask();
    return `STEP ${steps.findIndex((s) => s.id === step.id) + 1} of ${steps.length}: ${step.title}${redo ? " (answered before; a new answer replaces it)" : ""}\n\n${ask}\n\nSend it with: vbs answer ${shapeOf(step, ask)}   Other ways: vbs back, vbs where, vbs docs ${step.id.split(":")[0]}${step.id === "about" || step.schema !== undefined ? "\nIs there an ' in it? Save it in a file first: vbs answer --file answer.txt" : ""}`;
  }
  #finished(): string {
    return `EVERY QUESTION IS ANSWERED.\n\nNow run: vbs build\nThen tell the user to look at the site with: vbs dev\nWhen they like it, the user presses "Put it online" in the preview menu (only a person can publish, never a model).\n\nTo change something, go to its step. Examples:\n${this.steps.filter((s) => /^(?:page|section|table|look|palette|hero|pages)/.test(s.id)).slice(0, 8).map((s) => `- vbs go ${s.id}`).join("\n")}\nAll steps: vbs where`;
  }
  /** Take an answer. A wrong one changes nothing and says what to fix. */
  answer(text: string): Turn {
    const step = this.current;
    if (step === null) return { ok: true, text: this.#finished() };
    try {
      if (/^(?:brand|pages|section:)/.test(step.id)) oneAlphabet(this.p.notes, text);
      else if (step.id !== "about") text = plainLetters(this.p.notes, text);
      if (text.trim() === "") throw new ScootError("answer.empty", "The answer is empty.", "Read the question again and answer it.", { run: "vbs next" });
      const notes = step.take(text);
      if (this.p.config.mode !== "blank") generate(this.p);
      const done = [...new Set([...this.state.done, step.id])];
      const ids = new Set(this.steps.map((s) => s.id));
      this.#keep({ at: null, done: done.filter((id) => ids.has(id) || id === "mode") });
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
    this.#keep({ ...this.state, last: fact.slice(0, 2000) });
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
    return { id: "about", title: "What the user wants", ask: () => `${this.p.notes.trim() === "" ? "" : `${this.#facts(900)}\nThis is saved and stays. Send only what is new, or answer: done\nIs something in it wrong? Put it right with: ${CORRECT}\n\n`}Ask the user these questions and wait for the answers:\n1. What is the business or project called, and what does it do?\n2. Who will use the site? Describe those people.\n3. What should they be able to do on it?\n4. Which email, phone, address, opening hours and prices may be shown?\n\nThen send all of it together in ONE answer: plain text, in their own words. No numbers in front, no JSON. Add nothing.`, take: (a) => {
      const old = this.p.notes.trim();
      if (old !== "" && /^\W*(?:done|none|no|nothing(?: new)?)\W*$/i.test(a)) return [];
      if (old === "" && a.trim().length < 40) throw new ScootError("about.short", "This is too short to build a site from.", "Ask the user the questions above and send all of their answers.");
      // The first words are the user's own. A second answer, often a model saying the same again in fewer words, only adds to them.
      const { notes, added } = join(old, a);
      this.p.write("context/notes.md", `${notes}\n`);
      const out = old === "" ? [] : [`What the user said before is kept. ${added.length === 0 ? "There was nothing new." : `New: ${added.join(" ").slice(0, 300)}`}`, `To put a wrong fact right: ${CORRECT}`];
      const palette = paletteFromNotes(notes);
      if (palette !== null) {
        const mood = PALETTES[palette].mood;
        const said = /#[0-9a-f]{6}\b/i.exec(notes)?.[0];
        this.p.setConfig({ palette, background: BACKGROUND_FOR[mood]![0]!, accent: null });
        if (said !== undefined) setting(this.p, "accent", said);
        out.push(`Colours set to ${palette}${said === undefined ? "" : ` with ${said}`}, matching what the user asked for.`);
      }
      return out;
    } };
  }
  #mode = (): Step => this.#choice("mode", "The kind of site", "Does the site need to save things or let people sign in?", { static: "no; pages that people read, such as a company site or a portfolio", web: "yes; it keeps records such as members or enquiries, and people sign in to work with them" }, (mode) => { this.p.setConfig({ mode: mode as "static" }); if (mode === "web") webFiles(this.p); });
  #brand(): Step {
    const shape = { name: { type: "text", max: 40, hint: "the name of the business" }, tagline: { type: "text", max: 70, hint: "a few words, no full stop" }, description: { type: "text", max: 200, hint: "what it is, for whom and where, in one or two sentences" }, email: { type: "text", max: 80, optional: true }, phone: { type: "text", max: 30, optional: true }, address: { type: "text", max: 160, optional: true } } as const;
    return { id: "brand", title: "The name and the basics", schema: () => toJsonSchema(shape, this.p.known), ask: () => `${this.#facts()}\n\nAnswer with JSON:\n${describe(shape)}\n\nLeave out email, phone and address when the user did not give them.\nExample: {"name": "Blue Door Bakery", "tagline": "Bread worth waking up for", "description": "A small bakery in Ajman that bakes sourdough every morning."}`, take: (a) => {
      const brand = checkShape(readAnswer(a), shape, "brand", this.p.known);
      if (!this.p.notes.toLowerCase().includes(String(brand["name"]).toLowerCase())) throw new ScootError("fact.unknown", `The user never mentioned the name ${JSON.stringify(brand["name"])}.`, "Use the name exactly as the user wrote it, or ask them.", { where: "brand.name" });
      checkFacts(this.p.notes, "brand", brand, "brand");
      this.p.save("src/data/brand.json", { ...brand, email: brand["email"] ?? EMAIL_IN.exec(this.p.notes)?.[0] ?? null, phone: brand["phone"] ?? phoneIn(this.p.notes), address: typeof brand["address"] === "string" ? apart(this.p.notes, brand["address"]) : null });
      if (wantsOnePage(this.p.notes) && this.p.pages.length === 0) {
        const name = String(brand["name"]), tagline = String(brand["tagline"]), desc = String(brand["description"]);
        const title = `${name} — ${tagline}`.length <= 60 ? `${name} — ${tagline}` : name;
        const description = desc.length >= 50 ? desc.slice(0, 160) : `${tagline}. ${desc}`.slice(0, 160);
        this.p.savePage({ name: "home", path: "/", title, description, access: "guest", menu: "Home", brandOnly: false, sections: [] });
        return ["One page (home) was set up, as the user asked."];
      }
      return [];
    } };
  }
  /** A site of pages with no way to write or call. An app has its own forms. */
  get #unreachable(): boolean { const { p } = this; return p.config.mode === "static" && p.has("src/data/brand.json") && p.brand.email === null && p.brand.phone === null; }
  /** Asked only when nothing was said about it. Without an answer the doctor keeps reminding. */
  #contact(): Step {
    return { id: "contact", title: "How visitors reach you", ask: () => `Nobody can order or ask a question yet: there is no phone, WhatsApp or email.\nAsk the user and wait for the answer:\n"How should visitors reach you or order? Give me your WhatsApp number with its country code, your phone number or your email."\n\nThen send their answer. Never write a number or an address that they did not give.\nIf they want none, or do not have it yet, answer: none`, take: (a) => {
      if (/^\W*(?:none|no|later|skip|done)\W*$/i.test(a)) return ["Visitors cannot reach the business yet. Tell the user. They can add it at any time: vbs go contact"];
      const email = EMAIL_IN.exec(a)?.[0] ?? null, phone = phoneIn(a);
      if (email === null && phone === null) throw new ScootError("contact.none", "There is no phone number and no email address in this answer.", "Send the number or address the user gave. If they gave none, answer: none");
      const { notes } = join(this.p.notes, a, true);
      if (phone !== null && !phone.startsWith("+") && WHATSAPP.test(notes)) throw new ScootError("contact.code", `WhatsApp needs the country code, and ${phone} has none.`, "Ask the user for the whole number. It starts with + and the code of the country.");
      this.p.write("context/notes.md", `${notes}\n`);
      this.p.save("src/data/brand.json", { ...this.p.brand, email, phone });
      return [`Visitors will see ${[phone, email].filter((x) => x !== null).join(" and ")}. Ask the user if this is right.`];
    } };
  }
  #look = (): Step => this.#choice("look", "The look", "Choose the look that fits the people who will use the site. It sets the fonts and corners.", Object.fromEntries(Object.entries(LOOKS).map(([k, v]) => [k, v.says])), (look) => this.p.setConfig({ look }));
  #motion = (): Step => this.#choice("motion", "The movement", "Choose how things appear on the page.", MOTIONS, (motion) => this.p.setConfig({ motion, ...touchesFor(motion as MotionName, this.p.config) }));
  #header(): Step {
    const wantsMenuOnly = /\b(?:hamburger|menu button only|collapsed menu)\b/i.test(this.p.notes);
    const choices = wantsMenuOnly ? HEADERS : Object.fromEntries(Object.entries(HEADERS).filter(([k]) => k !== "simple"));
    return this.#choice("header", "The bar at the top", "Choose the header. On phones all of them have a menu button.", choices, (header) => this.p.setConfig({ header }));
  }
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
    const { notes, brand } = this.p, whatsapp = WHATSAPP.test(notes);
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
  /** What visitors want to know and the user did not say. Asked once, for all pages together. */
  #details(): Step {
    const plainly = (x: string): boolean => /^\W*(?:none|no|n\/?a|unknown|not sure|later|skip|\?+|-+)\W*$/i.test(x);
    return { id: "details", title: "What the pages still need from the user", ask: () => {
      const open = openQuestions(this.p);
      if (open.length === 0) return "The user has answered everything the pages need. Answer: none";
      return `${this.#facts(700)}\n\nVisitors will want to know more than this. Ask the user these ${open.length === 1 ? "one question" : `${open.length} questions`} in one message, and wait for the answers:\n${open.map((x, i) => `${i + 1}. (${x.page === "home" ? "Home" : label(x.page.replaceAll("-", "_"))}) ${x.ask}`).join("\n")}\n\nThen send the answers in the user's own words, one line for each number, such as:\n1: …\n2: …\nWhat the user told you earlier counts: write it down here and do not ask again. Never make up an answer. Leave out what they do not know. If there are no answers at all: none`;
    }, take: (a) => {
      const open = openQuestions(this.p);
      if (plainly(a) || open.length === 0) return open.length === 0 ? [] : ["Nothing is made up instead, so these pages say less. Ask later with: vbs go details"];
      // An answer meant for the next question is not something the user said.
      if (a.split(/[\s,;]+/).filter((x) => x !== "").every((x) => /^\d+$/.test(x) || (SECTION_NAMES as string[]).includes(x.toLowerCase()))) throw new ScootError("details.other", "These are sections, not answers of the user.", "First this question: send what the user said, or: none");
      const got = [...a.matchAll(/^\s*["{]*\s*(\d+)["\s]*[:.)–-]\s*(.+?)\s*$/gm)].map((m) => ({ n: Number(m[1]), answer: m[2]!.replace(/^"|"?[,}]*$/g, "").replace(/\s+/g, " ").trim() }));
      const all = got.length === 0 && open.length === 1 ? [{ n: 1, answer: a.replace(/\s+/g, " ").trim() }] : got;
      if (all.length === 0) throw new ScootError("details.shape", "The answers have no numbers.", "Write one line for each answer, such as 1: We call you the same day. If the user has no answers: none");
      const wrong = all.find((x) => open[x.n - 1] === undefined);
      if (wrong !== undefined) throw new ScootError("details.number", `There is no question ${wrong.n}.`, `Use numbers from 1 to ${open.length}.`);
      const real = all.filter((x) => !plainly(x.answer) && x.answer.length > 1).map((x) => ({ ...open[x.n - 1]!, answer: x.answer.slice(0, 500) }));
      if (real.length > 0) saveAnswers(this.p, real);
      return [`${real.length} of ${open.length} answered. They are used on: ${[...new Set(real.map((x) => x.page))].join(", ") || "no page yet"}.`];
    } };
  }
  /** The lists visitors may see on this page. A page about courses never shows the bikes. */
  #fitting(page: PageSpec): TableSpec[] {
    const open = this.p.tables.filter((t) => t.public === "read"), said = spokenOf(this.p, `${page.name} ${page.title} ${page.description}`), inbox = takenOn(this.p, page.name, page.description);
    // A page with a list of its own name is about that one, even when it mentions a bike.
    const own = this.p.tables.find((t) => t.name === page.name.replaceAll("-", "_"));
    return page.name === "home" ? open : open.filter((t) => (own === undefined ? said.includes(t.name) : t.name === own.name) || inbox?.belongsTo.some((b) => b.table === t.name));
  }
  /** Sections that make a good page of this kind, from what the user really said. A model may take them as they are. */
  #plan(page: PageSpec, can: string[]): string[] {
    const p = this.p, kind = kindOfPage(p, page);
    if (kind === "team") return Array.from({ length: Math.max(1, Math.min(3, spokenOf(p, page.description).length)) }, () => "records");
    const missing = missingOn(p, page), fits = missing.length === 0 ? undefined : placeFor(missing, can, []), told = answersFor(p.notes, page.name), inbox = takenOn(p, page.name, page.description);
    // Bikes help who asks for a rental; who brings one for repair does not need the list of bikes to rent.
    const list = this.#fitting(page).some((t) => inbox === undefined || page.name.startsWith(singular(t.name).slice(0, 6)) || inbox.belongsTo.some((b) => b.table === t.name)) ? ["records"] : [];
    const steps = told.some(([q]) => q.startsWith("What happens after")) ? ["steps"] : [];
    const want = kind === "home" ? ["hero", "features", ...(Object.keys(p.images).length > 1 ? ["split"] : []), "pricing", "products", "testimonials", "hours", ...(wantsOnePage(p.notes) ? ["message", "contact"] : ["cta"])]
      : kind === "contact" ? [can.includes("message") ? "message" : "form", "contact", "hours"]
      : kind === "form" ? [...list, "form", ...steps, ...(fits === undefined ? [] : [fits]), ...(told.length > 1 ? ["faq"] : []), "split", "features"].slice(0, 4 + list.length)
      : ["hero", ...list, ...(fits === undefined ? [] : [fits]), "split", "features", "cta"];
    return [...new Set(want)].filter((s) => can.includes(s));
  }
  /** The design of the top of a page. Only designs that work with what is there are offered. */
  #hero(page: PageSpec): Step {
    const pictures = Object.keys(this.p.images).length > 0, home = page.path === "/";
    const taken = new Set(this.p.pages.filter((x) => x.name !== page.name).flatMap((x) => x.sections.map((s) => s.design)));
    const quiet = (h: Hero): boolean => h.group === "story" || h.media === "plain" || h.media === "arch" || h.media === "leaf" || h.place === "center";
    const names = HERO_NAMES.filter((n) => { const h = heroOf(n); return !taken.has(n) && (pictures || h.photo === undefined) && (h.extra !== "form" || this.#canSend) && (home ? h.group !== "story" : quiet(h) && h.extra === undefined); });
    return { id: `hero:${page.name}`, title: `The design of the top of "${page.name}"`, ask: () => {
      let n = 0;
      return `${this.#facts(500)}\n\nThis is what people see first on "${page.name}". Choose the design that fits. ${home ? "Be bold: a strong picture or a strong form is remembered." : "This is a page inside the site, so it is calmer than the first one."}\n${Object.entries(HERO_GROUPS).map(([g, says]) => { const here = this.#few(names, page.name, g); return here.length === 0 ? "" : `\n${says}:\n${here.map((x) => `${(n += 1)}. ${x}: ${heroOf(x).says}`).join("\n")}\n`; }).join("")}\nAnswer with one number.`;
    }, take: (a) => { const order = Object.keys(HERO_GROUPS).flatMap((g) => this.#few(names, page.name, g)); setHero(this.p, page.name, names.find((x) => x === a.trim().toLowerCase()) ?? pick(a, order, "design")); return []; } };
  }
  #layers = (): Step => this.#choice("layers", "Who can sign in", "Visitors never sign in. Who does?", { owner: "only the owner; one kind of sign-in that can do everything", team: "the owner and employees; employees work with records, only the owner changes the site" }, (who) => this.p.setConfig({ layers: who === "team" ? 3 : 2 }));
  #auth = (): Step => this.#choice("auth", "How signing in works", "When in doubt, take the first.", { "better-auth": "sessions kept in the database by Better Auth; signing someone out works at once", "jwt": "a signed token in a cookie; fewer database reads" }, (auth) => this.p.setConfig({ auth: auth as "jwt" }));

  #later(there: readonly unknown[]): boolean { return this.state.last !== undefined && there.length > 0; }
  #tables(): Step {
    return { id: "tables", title: "What the site keeps", schema: () => listSchema("tables", { name: short(30, 3), says: short(120, 5) }, 10, this.#later(this.p.tables)), ask: () => `${this.#wish("tables", this.p.tables.map((t) => t.name))}\n\nWhich lists of things must the site keep? Take 1 to 10. Only what the user needs, and all the user named. People who sign in are already taken care of.\n${this.p.tables.length > 0 && !this.#later(this.p.tables) ? `Already there: ${this.p.tables.map((t) => t.name).join(", ")}. Send the ones to add.\n` : ""}\nAnswer with one JSON object that has one list called "tables". Each item has "name" (one word, plural) and "says" (one sentence: what one of them is). Prices and opening hours are text on a page, not a list.\nExample for a library:\n{"tables": [{"name": "books", "says": "A book that can be borrowed."}, {"name": "loans", "says": "One time a reader borrowed a book."}]}`, take: (a) => {
      const notes: string[] = [];
      const list = listOf(a, "tables").map((x) => (isObject(x) ? x : { name: x, says: "" }));
      if (list.length === 0 && this.p.tables.length === 0) throw new ScootError("table.none", "A web app keeps at least one list.", "Name one, such as enquiries.");
      const now = this.p.tables;
      const fresh = this.#newOnes("tables", list.map((x) => {
        const name = plural(snake(x["name"]));
        if (name === "s" || name === "") throw new ScootError("table.name", "A table has no name.", 'Give each one a "name", such as "members".');
        if (RESERVED.has(name)) throw new ScootError("table.reserved", `"${name}" is already used by the framework.`, name.startsWith("user") || name.startsWith("account") ? "People who sign in are taken care of. For customers or members, use \"customers\" or \"members\"." : `Choose another name, such as "my_${name}".`);
        if (name !== String(x["name"])) notes.push(`"${String(x["name"])}" is called "${name}" here.`);
        if (/booking|rental|reservation|appointment/.test(name) && !notes.some((n) => n.startsWith("Visitors can ask"))) notes.push(`Visitors can ask for a ${label(singular(name)).toLowerCase()} and your team confirms it. The site does not check by itself whether something is still free. Tell the user.`);
        const says = String(x["says"] ?? x["description"] ?? "").trim().slice(0, 160) || `One of the ${label(name).toLowerCase()}.`;
        return { name, says };
      }), now.map((t) => t.name), notes).filter((x, i, all) => all.findIndex((y) => y.name === x.name) === i && !now.some((t) => t.name === x.name)).filter((x) => {
        const words = /^(?:opening_)?hours$/.test(x.name);
        if (words) notes.push(`"${x.name}" was left out: opening hours are words on a page.`);
        return !words;
      });
      if (now.length + fresh.length > 16) throw new ScootError("table.many", "That is more than 16 tables.", "Keep the ones the user really needs.", { why: "VB Scoot is for small and simple apps." });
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
      const parents = chosen.filter((x) => x !== "nothing");
      if (parents.length > 3) throw new ScootError("link.many", `${an(one)[0]!.toUpperCase()}${an(one).slice(1)} cannot belong to ${parents.length} lists; 3 is the most.`, "Name the ones that matter most.");
      const next: TableSpec = { ...t, belongsTo: parents.map((table) => t.belongsTo.find((b) => b.table === table) ?? ({ table, field: `${singular(table)}_id` })) };
      inOrder([...this.p.tables.filter((x) => x.name !== t.name), next]);
      this.p.save(`context/db/${t.name}.json`, next);
      return [];
    } };
  }
  /** What the user named already belongs in the list. Nobody wants to type it a second time. */
  #rows(t: TableSpec): Step {
    const all = label(t.name).toLowerCase(), one = label(singular(t.name)).toLowerCase(), stem = singular(t.name).split("_").at(-1)!.slice(0, 6);
    const kind = (f: TableSpec["fields"][number]): Json => (f.type === "integer" ? { type: "integer" } : f.type === "decimal" ? { type: "number" } : f.type === "boolean" ? { type: "boolean" } : f.type === "choice" ? { type: "string", enum: [...f.values!, ""] } : { type: "string", maxLength: f.type === "text" ? 300 : 120 });
    const now = rowsOf(this.p, t.name);
    return { id: `rows:${t.name}`, title: `The first ${all}`, schema: () => ({ type: "object", properties: { rows: { type: "array", minItems: 0, maxItems: MOST_ROWS, items: { type: "object", properties: Object.fromEntries(t.fields.map((f) => [f.name, kind(f)])), required: [nameColumn(t)], additionalProperties: false } } }, required: ["rows"], additionalProperties: false }), ask: () => `${this.#facts(ENOUGH, new RegExp(`\\b${stem}`, "i"))}\n\nThe list "${t.name}": ${t.says}\nWhich ${all} did the user name? They go into the list, so nobody has to type them again.\n\nEach ${one} has:\n${t.fields.map((f) => `- "${f.name}": ${f.type === "choice" ? `one of ${f.values!.join(", ")}` : f.type}`).join("\n")}\n${now.length > 0 ? `\nThere now: ${now.map((r) => String(r[nameColumn(t)])).join(", ")}.\n` : ""}\nAnswer with JSON: {"rows": [{ … }]}, one object for each ${one}. Take every fact from the sentence about that ${one}. Leave a field out when the user did not say it.\nIf the user named none, answer: none`, take: (a) => {
      if (isPlaced(this.p, t.name)) return [`The first ${all} are in the database already. Change them in the panel, under Records. Right after the answer you can also take it back with: vbs undo`];
      const { rows, notes } = /^\W*none\W*$/i.test(a) ? { rows: [], notes: [] } : readRows(this.p, t, listOf(a, "rows"));
      saveRows(this.p, t.name, rows);
      return [...notes, rows.length === 0 ? `The list of ${all} starts empty.` : `${rows.length} ${rows.length === 1 ? one : all} will be in the list: ${rows.map((r) => String(r[nameColumn(t)])).join(", ")}.`];
    } };
  }
  #see(t: TableSpec): Step {
    const all = label(t.name).toLowerCase(), wanted = !HAPPENS.test(t.name) && !PEOPLE.test(t.name) && this.p.notes.split(/(?<=[.!?])\s+|\n/).some((x) => /\bpublic pages?\b|\bvisitors (?:can |may )?see\b/i.test(x) && !/\bnever\b|\bnot\b/i.test(x) && new RegExp(`\\b${singular(t.name).replaceAll("_", " ").slice(0, -1)}`, "i").test(x));
    return this.#choice(`see:${t.name}`, `Who can see the ${all}`, `May everyone on the internet see ALL ${all}? ${wanted ? `The user wants a public page about them, so yes (2) fits.` : "When in doubt, take the first."}`, { no: "only people who sign in", yes: `everyone, for example as a list on a page` }, (x) => {
      const now = this.p.table(t.name)!;
      this.p.save(`context/db/${t.name}.json`, { ...now, public: x === "yes" ? "read" : now.public === "add" ? "add" : "nothing" });
    });
  }
  #table(t: TableSpec): Step {
    const p = this.p;
    const three = p.config.layers === 3;
    const one = label(singular(t.name)).toLowerCase();
    const mine = t.belongsTo.map((b) => b.table);
    const asks = personOf(t) !== undefined && fromVisitors(p, t);
    return { id: `table:${t.name}`, title: `What ${an(one)} has`, schema: () => ({ type: "object", properties: { fields: { type: "array", minItems: 1, maxItems: FIRST_CONTACT.test(t.name) ? 5 : 10, items: { type: "object", properties: { name: short(30, 2), type: { type: "string", enum: FIELD_TYPES }, required: { type: "boolean" }, values: { type: "array", items: short(24), minItems: 2, maxItems: 8 } }, required: ["name", "type", "required"], additionalProperties: false } }, ...(three ? { employees: { type: "string", enum: ["nothing", "read", "edit"] } } : {}) }, required: ["fields", ...(three ? ["employees"] : [])], additionalProperties: false }), ask: () => `${this.#facts(1000)}\n\nTable "${t.name}": ${t.says}${mine.length === 0 ? "" : `\nEach ${one} already knows its ${mine.map((x) => label(singular(x)).toLowerCase()).join(" and ")}. Do not list that again, nor its email or phone.${asks ? " A name and an email for visitors are added by themselves." : ""}`}${FIRST_CONTACT.test(t.name) ? `\nA visitor types this into a form. Keep to 3 to 5 things a stranger can answer, such as name, phone and message.` : ""}\n\nAnswer with JSON:\n- "fields": 1 to 12 objects {"name", "type", "required": true or false, "values": only for type "choice", one to three words each}\n  types: ${FIELD_TYPES.join(", ")} (string is one short line, text is long)${three ? `\n- "employees": "nothing", "read" or "edit"` : ""}\n\nDo not list id or dates of creation: they are automatic.\nExample for loans in a library:\n{"fields": [{"name": "due_on", "type": "date", "required": true}, {"name": "state", "type": "choice", "values": ["open", "returned"], "required": true}]${three ? ', "employees": "edit"' : ""}}`, take: (a) => {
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
        // A long text is never a link: the "notes" of a customer stay, also when there is a list of notes.
        // Models also call such a text "longtext" or "string".
        const words = (ALIAS[snake(f["type"] ?? "string")] ?? f["type"] ?? "string") === "text" || (/^(?:notes?|comments?|remarks?|description|details)$/.test(name) && !/^(?:integer|number|int)$/.test(snake(f["type"] ?? "")));
        const parent = words ? undefined : parentOf(name);
        if (parent !== undefined && (parent !== t.name || /_ids?$/.test(name))) {
          if (parents.has(parent) || !open.includes(parent)) notes.push(`"${name}" was left out: ${parents.has(parent) ? "that relation is already there" : "it belongs to the other table"}.`);
          else { parents.add(parent); notes.push(`"${name}" became "belongs to ${parent}".`); }
          continue;
        }
        const twice = mine.find((m) => name.startsWith(`${singular(m)}_`) && (["name", "email", "phone"].includes(name.slice(singular(m).length + 1)) || p.table(m)?.fields.some((y) => y.name === name.slice(singular(m).length + 1))));
        if (twice !== undefined) { notes.push(`"${name}" was left out: the ${singular(twice)} already has it.`); continue; }
        if (["email", "phone"].includes(name) && mine.some((m) => p.table(m)?.fields.some((y) => y.name === name))) { notes.push(`"${name}" was left out: the ${singular(mine[0]!)} already has it.`); continue; }
        if (fields.some((y) => y.name === name)) { notes.push(`"${name}" was there twice. The first one counts.`); continue; }
        const said = snake(f["type"] ?? "string");
        let type = ALIAS[said] ?? (FIELD_TYPES.includes(said as FieldType) ? (said as FieldType) : choose(f["type"], FIELD_TYPES, "field type", at));
        const values = Array.isArray(f["values"]) ? [...new Set(f["values"].map((y) => String(y).trim()).filter(Boolean))] : [];
        if (values.length > 20) throw new ScootError("field.values", `The choice "${name}" has ${values.length} values; 20 is the most.`, "Make a list of its own for them, or join some.", { where: at });
        if (type === "choice" && values.length < 2) { if (values.length === 0 && ALIAS[said] === "choice" && said === "status") { type = "string"; notes.push(`"${name}" is a short text, because it came without values. For fixed choices send "type": "choice" with "values".`); } else throw new ScootError("field.values", `The choice "${name}" needs at least two values.`, 'Add them: "values": ["open", "closed"].', { where: at }); }
        const long = values.find((y) => y.length > 24 || y.split(/\s+/).length > 3);
        if (type === "choice" && long !== undefined) throw new ScootError("field.values", `${JSON.stringify(long)} is too long for a choice.`, 'Use one to three words for each value, such as ["open", "closed"]. If people type it themselves, use the type "string".', { where: at });
        // "Every Saturday" is not a date.
        if (type === "date" && /^(?:week_?)?day$/.test(name) && weekly(p.notes, t.name)) { type = "choice"; values.splice(0, values.length, ...WEEK); notes.push(`"${name}" is a day of the week, because these come back every week.`); }
        fields.push({ name, type, required: f["required"] === true || f["required"] === "true", ...(type === "choice" ? { values } : {}) });
      }
      if (fields.length === 0) throw new ScootError("table.fields", "No field is left.", "Name at least one real field.");
      if (fields.length > 12) throw new ScootError("table.wide", `There are ${fields.length} fields; 12 is the most.`, "Keep the ones the user really needs.");
      if (takes(p).some((x) => x.name === t.name) || FIRST_CONTACT.test(t.name)) for (const f of fields) if (f.required && forTeam({ ...t, fields }, f.name)) { f.required = false; notes.push(`"${f.name}" is not required: a visitor cannot know it. Your team fills it in.`); }
      // Short names stand side by side in the form. Nothing breaks when they are longer, but the model should know.
      if (takes(p).some((x) => x.name === t.name)) for (const f of fields) {
        const values = f.values ?? [], longest = [...values].sort((a, b) => b.length - a.length)[0] ?? "", room = lettersBeside(values.length);
        if (values.length >= 2 && values.length <= 5 && longest.length > room && !forTeam({ ...t, fields }, f.name)) notes.push(`"${longest}" has ${longest.length} letters. With ${values.length} choices, up to ${room} letters fit side by side in the form, so now each choice gets a row of its own. Shorter words look calmer, if the user agrees.`);
      }
      // A list of machines without their names helps nobody.
      if (!HAPPENS.test(t.name) && !takes(p).some((x) => x.name === t.name) && fields.length < 12 && !fields.some((f) => /name|title|subject|label|heading|question|number|code/.test(f.name))) { fields.unshift({ name: "name", type: "string", required: true }); notes.push(`"name" was added, so people can tell one ${label(singular(t.name)).toLowerCase()} from another.`); }
      // A request nobody can answer helps nobody either.
      if (takes(p).some((x) => x.name === t.name) && fields.length < 11 && !fields.some((f) => f.type === "email" || f.type === "phone") && ![...parents, ...fields.map((f) => f.name)].some((m) => PEOPLE.test(m))) {
        fields.unshift(...(fields.some((f) => /name|who/.test(f.name)) ? [] : [{ name: "name", type: "string" as const, required: true }]), { name: "email", type: "email", required: true });
        notes.push("A name and an email address were added, so your team can answer.");
      }
      // A visitor cannot say which customer they are. Their request says who they are, and the team links the customer later.
      const person = [...parents].find((m) => PEOPLE.test(m));
      if (person !== undefined && fields.length < 10 && !fields.some((f) => f.type === "email") && fromVisitors(p, t)) {
        const phone = p.table(person)?.fields.some((f) => f.type === "phone") === true && !fields.some((f) => f.type === "phone");
        fields.unshift(...(fields.some((f) => f.name === "name") ? [] : [{ name: "name", type: "string" as const, required: false }]), { name: "email", type: "email", required: false }, ...(phone ? [{ name: "phone", type: "phone" as const, required: false }] : []));
        for (const f of fields) if (f.name === "name") f.required = false;
        notes.push(`A name${phone ? ", an email address and a phone number" : " and an email address"} were added for what visitors send, so your team knows who is asking. The team can link the ${label(singular(person)).toLowerCase()} later.`);
      }
      if (!fields.some((f) => f.required)) { fields[0]!.required = true; notes.push(`"${fields[0]!.name}" is now required: a row must hold something.`); }
      // What only the panel can set, such as another name for people to read, stays.
      const next: TableSpec = { ...t, fields: fields.map((f) => { const old = t.fields.find((x) => x.name === f.name); return { ...(old?.label === undefined ? {} : { label: old.label }), ...(old?.was === undefined ? {} : { was: old.was }), ...f }; }), belongsTo: [...parents].map((table) => t.belongsTo.find((b) => b.table === table) ?? ({ table, field: `${singular(table)}_id` })), public: t.public, employees: three ? choose(v["employees"] ?? "edit", ["nothing", "read", "edit"] as const, "choice", "employees") : "edit" };
      const clash = next.belongsTo.find((b) => fields.some((f) => f.name === b.field));
      if (clash !== undefined) { next.fields = fields.filter((f) => f.name !== clash.field); notes.push(`"${clash.field}" was left out as a field: it is the link to ${clash.table}.`); }
      // Whatever the rules above do: what was asked for and is not kept is said.
      const kept = columnsOf(next), told = (name: string): boolean => notes.some((n) => n.includes(`"${name}"`));
      for (const x of v["fields"]) { const name = snake(isObject(x) ? x["name"] : x); if (!kept.includes(name) && !told(name)) notes.push(`"${name}" was left out.`); }
      for (const f of t.fields) if (this.state.done.includes(`table:${t.name}`) && !kept.includes(f.name) && !told(f.name)) notes.push(`"${f.name}" was there before and is no longer shown. What is in the database stays there: add the field again to see it.`);
      inOrder([...p.tables.filter((x) => x.name !== t.name), next]);
      p.save(`context/db/${t.name}.json`, next);
      if (next.public === "read" && isPrivate(next)) { p.save(`context/db/${t.name}.json`, { ...next, public: "nothing" }); notes.push(`Visitors can no longer see the ${label(t.name).toLowerCase()}: they hold details of people.`); }
      else if (next.public === "read") notes.push(`Everyone on the internet can read all ${label(t.name).toLowerCase()}. Tell the user.`);
      // The page for it may be older than this list, and then it has no form yet.
      const page = p.pages.find((x) => x.access === "guest" && x.sections.length > 0 && takenOn(p, x.name, x.description)?.name === t.name);
      if (page !== undefined && !p.pages.some((x) => x.access === "guest" && x.sections.some((s) => s.section === "form" && (x === page || p.content(x.name, s.id)?.["table"] === t.name)))) {
        p.savePage({ ...page, sections: [...page.sections, { id: "form", section: "form" }] });
        notes.push(`A form was added to "${page.name}", so visitors can send their ${label(singular(t.name)).toLowerCase()}.`);
      }
      return notes;
    } };
  }

  #pages(): Step {
    const web = this.p.config.mode === "web";
    const layers = this.p.config.layers === 3 ? ["guest", "employee", "admin"] : ["guest", "admin"];
    return { id: "pages", title: "The pages", schema: () => listSchema("pages", { name: short(20, 3), title: short(60, 5), description: short(165, 50), ...(web ? { access: { type: "string", enum: layers } } : {}) }, 8, this.#later(this.p.pages)), ask: () => `${this.#wish("pages", this.p.pages.map((x) => x.name))}\n\nWhich pages does the site need? Take 1 to 8, and all the user named. The first must be "home".${web ? " The panel for signing in and working with records already exists: do not list it." : ""}\n${this.p.pages.length > 0 && !this.#later(this.p.pages) ? `Already there: ${this.p.pages.map((x) => x.name).join(", ")}. A page with the same name is replaced; the others stay.\n` : ""}\nAnswer with one JSON object that has one list called "pages". Each item has:\n- "name": one word\n- "title": at most 60 characters, for search engines\n- "description": 50 to 160 characters, for search engines${web ? `\n- "access": who can open it: ${layers.map((l) => `"${l}"`).join(", ")} ("guest" is everyone)` : ""}\n\nExample: {"pages": [{"name": "home", "title": "Blue Door Bakery in Ajman", "description": "Fresh sourdough every morning from a small family bakery in Ajman. Come by or order for tomorrow."${web ? ', "access": "guest"' : ""}}]}`, take: (a) => {
      const later: string[] = [];
      const notes: string[] = [];
      const made = this.#newOnes("pages", listOf(a, "pages").map((x, i): PageSpec | null => {
        if (!isObject(x)) throw new ScootError("answer.shape", "Each page must be an object.", 'Send {"name": …, "title": …, "description": …}.', { where: `pages[${i}]` });
        let name = snake(x["name"]).replaceAll("_", "-");
        if (["index", "homepage", "home-page", "main", "landing"].includes(name)) name = "home";
        if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new ScootError("page.name", "A page has no name.", 'Give it a "name", such as "about".', { where: `pages[${i}]` });
        // These two are written from what the site does, in a question of their own.
        if (/^(?:privacy|terms|cookies?|legal|imprint)(?:-|$)/.test(name) && this.p.page(name) === undefined) { later.push(name); return null; }
        if (["admin", "api", "assets", "images", "login"].includes(name)) throw new ScootError("page.reserved", `A page cannot be called "${name}".`, web ? "The panel already exists at /admin. Leave this page out." : "Choose another name.", { where: `pages[${i}]` });
        const words = checkShape({ title: x["title"], description: x["description"] }, { title: { type: "text", max: 70 }, description: { type: "text", max: 170 } }, `pages[${i}]`, this.p.known);
        checkFacts(this.p.notes, "page", words, `pages[${i}]`);
        const access = web ? choose(x["access"] ?? "guest", layers, "choice", `pages[${i}].access`) as Layer : "guest";
        const old = this.p.page(name);
        return { ...(old?.group === undefined ? {} : { group: old.group }), name, path: name === "home" ? "/" : `/${name}`, title: String(words["title"]), description: String(words["description"]), access, menu: label(name.replaceAll("-", "_")), order: old?.order ?? (/^(?:contact|find-us)$/.test(name) ? 90 : Math.max(-1, ...this.p.pages.map((y) => y.order ?? 0).filter((n) => n < 90)) + 1 + i), ...(old?.short === true ? { short: true } : {}), brandOnly: old?.brandOnly ?? false, sections: old?.sections ?? [] };
      }).filter((x) => x !== null), this.p.pages.map((x) => x.name), notes);
      if (later.length > 0) notes.push(`Left out: ${later.join(", ")}. The privacy page and the terms come later, in their own question.`);
      const names = new Set([...this.p.pages.map((x) => x.name), ...made.map((x) => x.name)]);
      if (!names.has("home")) throw new ScootError("page.home", 'There is no page "home".', 'The first page must have the name "home".');
      if (names.size > 12) throw new ScootError("page.many", "That is more than 12 pages.", "Keep the ones the user really needs.");
      if (new Set(made.map((x) => x.name)).size < made.length) throw new ScootError("page.same", "Two pages have the same name.", "Give each its own name.");
      for (const page of made) this.p.savePage(page);
      return notes;
    } };
  }
  /** Many pages make a crowded bar, so some can sit together under one name. */
  #menu(): Step {
    const shown = (): PageSpec[] => this.p.pages.filter((x) => x.menu !== null && x.name !== "home");
    return { id: "nav", title: "The menu", schema: () => ({ type: "object", properties: { groups: { type: "array", maxItems: 4, items: { type: "object", properties: { name: { type: "string", maxLength: 20 }, pages: { type: "array", minItems: 2, items: { type: "string", enum: shown().map((x) => x.name) } } }, required: ["name", "pages"] } } }, required: ["groups"] }), ask: () => `The menu has ${shown().length + 1} pages in a row. Some can sit together under one name that opens a list, such as "Services" with the pages for each service.\n\nPages: ${shown().map((x) => x.name).join(", ")}\n\nAsk the user if they want this. Answer with JSON:\n{"groups": [{"name": "Services", "pages": ["booking", "faq"]}]}\nOr keep every page in the row with: none`, take: (a) => {
      const all = /^\W*(?:none|no|keep)\W*$/i.test(a) ? [] : listOf(a, "groups");
      const under = new Map<string, string>();
      for (const [i, g] of all.entries()) {
        const name = isObject(g) ? String(g["name"] ?? "").trim() : "", pages = isObject(g) && Array.isArray(g["pages"]) ? g["pages"].map(String) : [];
        if (name === "" || name.length > 20 || pages.length < 2) throw new ScootError("menu.group", "A group needs a short name and at least two pages.", 'Send {"groups": [{"name": …, "pages": [ …, … ]}]}, or: none', { where: `groups[${i}]` });
        for (const page of pages) {
          if (!shown().some((x) => x.name === page) || under.has(page)) throw new ScootError("menu.page", `"${page}" is not a page that can go here.`, `Use each of these once at most: ${shown().map((x) => x.name).join(", ")}`, { where: `groups[${i}]` });
          under.set(page, name);
        }
      }
      for (const { group: _, ...page } of this.p.pages) this.p.savePage(under.has(page.name) ? { ...page, group: under.get(page.name)! } : page);
      return [];
    } };
  }
  /** Sections that say the same thing twice belong on one page only: a page with that name gets it first. */
  #elsewhere(page: PageSpec): Map<string, string> {
    const out = new Map<string, string>(), pages = this.p.pages;
    for (const s of ["pricing", "team", "testimonials", "stats", "gallery", "faq", "contact", "message", "hours", "menu", "timeline", "partners", ...Object.keys(KINDS).filter((k) => k !== "tabs" && k !== "countdown")]) {
      if (page.name === s) continue;
      const home = pages.find((x) => x.name === s) ?? pages.find((x) => x.name !== page.name && x.sections.some((y) => y.section === s));
      if (home !== undefined) out.set(s, home.path);
    }
    return out;
  }
  /** What is there for a kind that needs more than words: files in public/, addresses and dates in the notes. */
  #there(kind: string): string[] {
    const files = (ends: RegExp): string[] => this.p.files("public").map((f) => f.slice("public".length)).filter((f) => ends.test(f) && /^[\w\-./]+$/.test(f)).slice(0, 12);
    if (kind === "video") return [...files(/\.(?:mp4|webm)$/i), ...new Set(this.p.notes.match(/https:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be|vimeo\.com)\/[\w\-/?=&%]+/g) ?? [])];
    if (kind === "download") return files(/\.(?:pdf|docx?|xlsx?|pptx?|csv|zip|epub|ics)$/i);
    if (kind === "social") return [...new Set(this.p.notes.match(/https:\/\/(?:www\.)?(?:instagram|facebook|tiktok|linkedin|pinterest|threads|snapchat|x)\.(?:com|net)\/[\w\-./@?=&%]*[\w/]/g) ?? [])];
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
    const elsewhere = this.#elsewhere(page), notes = this.p.notes;
    const tables = this.p.tables.length > 0 && this.p.config.mode === "web", likely = this.#likely(page);
    return Object.fromEntries(SECTION_NAMES.filter((s) => (s !== "records" || page.access !== "guest" || page.sections.some((x) => x.section === "records") || this.#fitting(page).length > 0) && (!Object.hasOwn(KINDS, s) || likely.has(s)) && (s !== "stats" || counts(notes) >= 2) && (s !== "team" || /\b(?:team|founder|founded|owner|owned|run by|my name|our (?:chef|coach|doctor|trainer))\b/i.test(notes)) && (s !== "testimonials" || /["“”]|review|testimonial|quote|\bsa(?:id|ys)\b/i.test(notes)) && !elsewhere.has(s) && (s !== "message" || (inboxes(this.p).length === 0 && this.#canSend)) && (s !== "hours" || /\bopen|\bhours?\b|\bclosed\b/i.test(notes)) && (s !== "partners" || /partner|client|brand|supplier/i.test(notes)) && (kindOf(s).web ? tables : true) && (s !== "gallery" || Object.keys(this.p.images).length > 1)).map((s) => [s, `${kindOf(s).says}${kindOf(s).facts ? " (only when the user gave the facts)" : ""}`]));
  }
  #page(page: PageSpec): Step {
    return { id: `page:${page.name}`, title: `The sections of "${page.name}"`, ask: () => { const offered = this.#offered(page), elsewhere = this.#elsewhere(page), names = Object.keys(offered), plan = this.#plan(page, names); return `${this.#facts(1500, /\bpages?\b|\bshow\b|\bsections?\b|top to bottom|\bwant\b/i)}\n\nPage "${page.name}": ${page.description}\n${page.sections.length > 0 ? `Now: ${page.sections.map((s) => { const title = this.p.content(page.name, s.id)?.["title"]; return typeof title === "string" ? `${s.section} (${JSON.stringify(title.slice(0, 40))})` : s.section; }).join(", ")}.\n` : ""}Choose ${page.access === "guest" ? 2 : 1} to 7 sections, from top to bottom.\n\n${menu(offered)}${elsewhere.size === 0 ? "" : `\n\nOn a page of their own, so not here: ${[...elsewhere].map(([s, path]) => `${s} (${path})`).join(", ")}. Links can lead there.`}\n\n${plan.length === 0 ? "" : `A good plan for this page: ${plan.map((s) => names.indexOf(s) + 1).join(", ")} (${plan.join(", ")}). Take it when in doubt.\n`}Answer with the numbers in order.`; }, take: (a) => {
      // The user may want a page that says almost nothing. Then they, or their agent, say so.
      const brief = /^\W*short\b\W*/i.test(a);
      a = a.replace(/^\W*short\b\W*/i, "");
      const all = Object.keys(this.#offered(page));
      const parts = /[a-z]/i.test(a.replace(/\band\b|sections?|"/gi, "")) ? all.filter((s) => new RegExp(`\\b${s}\\b`, "i").test(a)).flatMap((s) => (s === "records" ? Array.from({ length: a.match(/\brecords\b/gi)!.length }, () => s) : [s])).sort((x, y) => a.toLowerCase().search(new RegExp(`\\b${x}\\b`)) - a.toLowerCase().search(new RegExp(`\\b${y}\\b`))) : (a.match(/\d+/g) ?? []).map((n) => { const s = all[Number(n) - 1]; if (s === undefined) throw new ScootError("choice.unknown", `There is no number ${n} in the list.`, `Use numbers from 1 to ${all.length}.`); return s; });
      if (parts.length === 0) throw new ScootError("choice.unknown", "No section was chosen.", `Answer with numbers from 1 to ${all.length}, such as: 1, 2, 3`);
      if (parts.length > 9) throw new ScootError("page.long", "That is a very long page.", "Choose at most 7 sections.");
      const notes: string[] = [];
      for (const s of SECTION_NAMES) if (/[a-z]/i.test(a) && !all.includes(s) && new RegExp(`\\b${s}\\b`, "i").test(a)) notes.push(`"${s}" was left out: ${this.#elsewhere(page).has(s) ? `it has its place on ${this.#elsewhere(page).get(s)}` : s === "message" && !this.#canSend ? (NO_FORM.test(this.p.notes) ? "the user wants no form" : `what people send would go nowhere yet. ${missingForForms(sendingOf(this.p.config, this.p.brand).to)}`) : "the user has not said enough for it yet"}.`);
      if (parts.indexOf("hero") > 0) { parts.splice(parts.indexOf("hero"), 1); parts.unshift("hero"); notes.push("The hero always comes first."); }
      // People came to this page to send something. Without a form they could not.
      const inbox = takenOn(this.p, page.name, page.description);
      if (inbox !== undefined && page.access === "guest" && !parts.includes("form") && !this.p.pages.some((x) => x.name !== page.name && x.sections.some((y) => y.section === "form" && (page.name === "contact" || this.p.content(x.name, y.id)?.["table"] === inbox.name)))) { parts.splice(parts[0] === "hero" ? 1 : 0, 0, "form"); notes.push(`A form was added, so visitors can send their ${label(singular(inbox.name)).toLowerCase()}.`); }
      const contactPage = /^(?:contact|enquir|inquir|message|quote|visit)/.test(page.name);
      if (inbox === undefined && inboxes(this.p).length === 0 && contactPage && page.access === "guest" && this.#canSend && !parts.includes("message") && !parts.includes("form")) { parts.splice(parts[0] === "hero" ? 1 : 0, 0, "message"); notes.push("A ready-made form was added, so visitors can write to you."); }
      // Cards show a few things. When the user gave a long price list, all of it belongs on the site.
      const listed = page.name === "home" ? wantsOnePage(this.p.notes) : /^(?:menu|products?|shop|prices?|pricing)$/.test(page.name);
      if (listed && !parts.includes("menu") && all.includes("menu") && pricesIn(this.p.notes) > 10 && !this.p.pages.some((x) => x.name !== page.name && x.sections.some((y) => y.section === "menu"))) {
        const after = parts.lastIndexOf("products");
        parts.splice(after >= 0 ? after + 1 : parts[0] === "hero" ? 1 : 0, 0, "menu");
        notes.push("The full price list was added, because the user gave many prices.");
      }
      // "The open repairs and the parts" are two lists. Only on the first answer, so a list that was taken off stays off.
      const lists = page.access === "guest" || page.sections.length > 0 || !parts.includes("records") ? [] : spokenOf(this.p, page.description).slice(0, 3);
      for (let n = parts.filter((s) => s === "records").length; n < lists.length; n += 1) { parts.splice(parts.lastIndexOf("records") + 1, 0, "records"); if (n === lists.length - 1) notes.push(`This page gets ${lists.length} lists: ${lists.join(", ")}.`); }
      const extra = parts.filter((s, i) => !REPEAT.has(s) && parts.indexOf(s) !== i);
      if (extra.length > 0) notes.push(`Only one ${[...new Set(extra)].join(" and one ")} fits on a page, so it is there once.`);
      // Two forms on one page leave people wondering which one is theirs.
      if (page.access === "guest" && parts.includes("form") && parts.includes("message")) { const out = inbox === undefined ? "form" : "message"; parts.splice(parts.indexOf(out), 1); notes.push(`One form is enough on a page, so "${out}" was left out.`); }
      const least = LEAST[kindOfPage(this.p, { ...page, sections: parts.map((s) => ({ id: s, section: s })) })];
      if (!brief && page.short !== true && (telling(parts) < least.sections || (page.name === "home" && parts.length < 3))) {
        const more = this.#plan(page, all).filter((s) => telling([s]) === 1 && !parts.includes(s)), rest = more.length > 0 ? more : all.filter((s) => telling([s]) === 1 && !parts.includes(s)).slice(0, 4);
        throw new ScootError("page.thin", `This page would say almost nothing: ${parts.join(", ")}.`, `Add a section that tells visitors something, such as ${rest.map((s) => `${all.indexOf(s) + 1} (${s})`).join(" or ")}. Only if the user wants the page this short, answer: short ${parts.map((s) => all.indexOf(s) + 1).join(", ")}`);
      }
      const used = new Set<string>();
      const sections = parts.filter((s, i) => (REPEAT.has(s) ? s === "records" || s !== parts[i - 1] : parts.indexOf(s) === i)).map((section) => { let id = section; for (let n = 2; used.has(id); n += 1) id = `${section}-${n}`; used.add(id); const design = page.sections.find((x) => x.id === id)?.design; return { id, section, ...(section === "hero" && design !== undefined ? { design } : {}) }; });
      // The words of a section that is left out stay in its file, so choosing it again brings them back.
      const words = (id: string): boolean => this.p.content(page.name, id) !== null;
      const out = page.sections.filter((s) => !used.has(s.id) && words(s.id)).map((s) => s.id), back = sections.filter((s) => !page.sections.some((x) => x.id === s.id) && words(s.id)).map((s) => s.id);
      if (out.length > 0) notes.push(`No longer on the page: ${out.join(", ")}. The words are kept: choose ${out.length === 1 ? "it" : "them"} again (vbs go page:${page.name}), or take this back with: vbs undo`);
      if (back.length > 0) notes.push(`Back with the words from before: ${back.join(", ")}.`);
      const room = roomFor(this.p, { ...page, ...(brief ? { short: true } : {}) }, parts);
      if (room > 0 && all.includes("split") && !parts.some((s) => s === "hero" || s === "split" || SHOWS.has(s) || PICTURED.has(s))) notes.push(`This page is only words, and it has room for ${room === 1 ? "a picture" : `${room} pictures`}. ${all.indexOf("split") + 1} (split) puts one next to a text: answer again with it (vbs go page:${page.name}), or go on.`);
      this.p.savePage({ ...page, sections, ...(brief ? { short: true } : {}) });
      const state = this.state;
      this.#keep({ ...state, done: [...state.done, ...back.map((id) => `section:${page.name}/${id}`)].filter((id) => !id.startsWith(`section:${page.name}/`) || this.p.content(page.name, id.split("/")[1]!) !== null) });
      return notes;
    } };
  }
  /** At most eight designs of a group, so the question stays short. Another business sees another eight; vbs set hero shows all. */
  #few(names: readonly HeroName[], page: string, group: string): HeroName[] {
    const all = names.filter((x) => heroOf(x).group === group), turn = [...`${this.p.brand.name}/${page}`].reduce((n, c) => (n * 31 + c.codePointAt(0)!) % 9973, 7) % Math.max(1, all.length);
    return all.length <= 8 ? all : [...all.slice(turn), ...all.slice(0, turn)].slice(0, 8);
  }
  get #chat(): string | null { return chatOf(this.p.notes, this.p.brand.phone); }
  /** Nobody should have to look for the way to order: a button that says so opens the chat, not a section with a number in it. */
  #orders(content: Json): string[] {
    const chat = this.#chat;
    let changed = false;
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) return v.forEach(walk);
      if (!isObject(v)) return;
      const { label: says, to } = v;
      if (typeof says === "string" && typeof to === "string" && ORDER.test(says) && (/(?:#|^\/)contact$/.test(to) || (to.startsWith("tel:") && !CALLS.test(this.p.notes)))) { v["to"] = chat; changed = true; }
      Object.values(v).forEach(walk);
    };
    if (chat !== null) walk(content);
    return changed ? ["The order buttons open the WhatsApp chat."] : [];
  }
  /** Every place a link on this page can lead to. */
  #links(page: PageSpec, id: string): string[] {
    const { email, phone } = this.p.brand;
    const other = this.p.pages.filter((x) => x.name !== page.name && x.access === "guest").map((x) => x.path);
    const parts = page.sections.filter((x) => x.id !== id && x.section !== "hero").map((x) => `${page.path}#${x.id}`);
    const forms = this.p.pages.filter((x) => x.name !== page.name).flatMap((x) => x.sections.filter((y) => y.section === "form" || y.section === "message").map((y) => `${x.path}#${y.id}`));
    // The way to order: a chat that is already open at the right number. It comes first where people decide to buy.
    const section = page.sections.find((x) => x.id === id)?.section ?? "";
    const buying = ["products", "menu", "pricing", "cta"].includes(section) || (section === "hero" && /\border/i.test(this.p.notes));
    const chat = this.#chat === null ? [] : [this.#chat];
    return [...(buying ? chat : []), ...parts.filter((x) => /#(?:form|message|contact)/.test(x)), ...forms, ...other, ...parts.filter((x) => !/#(?:form|message|contact)/.test(x)), ...(buying ? [] : chat), ...(email === null ? [] : [`mailto:${email}`]), ...(phone === null || (chat.length > 0 && !CALLS.test(this.p.notes)) ? [] : [`tel:${phone.replace(/[^+\d]/g, "")}`])];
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
      return { ...words, items: { ...(words["items"] as Field & { type: "list" }), of: { ...(words["items"] as Field & { type: "list" }).of, [s.section === "social" ? "url" : "file"]: one } } };
    }
    const h = heroOf(s.design ?? "classic"), out: Record<string, Field> = { ...full };
    delete out["style"];
    const pictures = Object.keys(this.p.images).length > 0 && (h.media !== undefined || h.photo === true);
    if (pictures) out["image"] = { type: "image" }; else delete out["image"];
    const many = pictures && Object.keys(this.p.images).length >= picturesIn(h) ? picturesIn(h) : 1;
    if (many < 2) delete out["image2"];
    if (many < 3) delete out["image3"];
    if (h.extra === undefined || h.extra === "form") delete out["points"]; else out["points"] = { type: "words", min: 3, max: 4, each: 40, hint: "good points of two to five words" };
    return out;
  }
  /** The tables a form on this page can fill. A stranger never writes into the list of machines, and a page for memberships takes memberships. */
  #open(page: PageSpec, section: string, id = ""): TableSpec[] {
    if (section === "records") {
      // Two lists on one page show two different things. What the page speaks of comes first.
      const shown = page.sections.filter((x) => x.section === "records" && x.id !== id).map((x) => this.p.content(page.name, x.id)?.["table"]);
      const fit = page.access === "guest" ? this.#fitting(page) : [], free = (page.access !== "guest" ? this.p.tables : fit.length > 0 ? fit : this.p.tables.filter((t) => t.public === "read")).filter((t) => !shown.includes(t.name)), first = spokenOf(this.p, `${page.name} ${page.title} ${page.description}`);
      return free.length === 0 ? this.p.tables : [...first.flatMap((n) => free.filter((t) => t.name === n)), ...free.filter((t) => !first.includes(t.name))];
    }
    if (section !== "form" || page.access !== "guest") return this.p.tables;
    const own = takenOn(this.p, page.name, page.description), all = takes(this.p);
    if (own !== undefined && !page.sections.some((x) => x.section === "form" && this.p.content(page.name, x.id)?.["table"] === own.name)) return [own];
    return all.length > 0 ? all : this.p.tables;
  }
  #section(page: PageSpec, s: { id: string; section: string; design?: string }): Step {
    const p = this.p;
    const kind = Object.hasOwn(SECTIONS, s.section) ? { ...kindOf(s.section as SectionName), shape: this.#shape(s) } : null;
    return { id: `section:${page.name}/${s.id}`, title: `The words of "${s.id}" on "${page.name}"`, ...(kind === null ? {} : { schema: () => toJsonSchema(kind.shape, { ...p.known, images: this.#pictureNames(s.section), links: this.#links(page, s.id), ...(s.section === "form" || s.section === "records" ? { tables: Object.fromEntries(this.#open(page, s.section).map((x) => [x.name, columnsOf(x)])) } : {}) }) }), ask: () => {
      if (kind === null) return `This section is not known. Choose the sections again: vbs go page:${page.name}`;
      const mine = this.#pictureNames(s.section), pictures = Object.entries(p.images).filter(([n]) => mine.includes(n));
      const uses = JSON.stringify(kind.shape);
      const now = p.content(page.name, s.id);
      let left = "";
      if ((SAYS.has(s.section) || s.section === "form") && page.access === "guest") for (const x of toSay(p, page, s)) if (left.length + x.length < 700) left += `\n- ${x}`;
      const others = page.access !== "guest" || page.name === "home" || kindOfPage(p, page) === "contact" ? [] : p.pages.filter((x) => x.access === "guest" && x.name !== "home" && x.name !== page.name && kindOfPage(p, x) !== "contact").map((x) => label(x.name.replaceAll("-", "_")));
      // Small models like to take the big title once more.
      const titles = page.sections.filter((x) => x.id !== s.id).map((x) => p.content(page.name, x.id)?.["title"]).filter((x) => typeof x === "string" && x !== "");
      return `${this.#facts((s.section === "menu" ? PLENTY : ENOUGH) - left.length, about(page.name, s.section))}\n\nPage "${page.name}": ${page.description}\nSection "${s.section}": ${kind.says}.${left === "" ? "" : `\n${s.section === "classes" || s.section === "events" ? "All of these belong into this list, each with its price, day and time" : "This page does not say these yet. Put what fits into this section, with its price, day and date"}:${left}`}\n\nAnswer with JSON:\n${describe(kind.shape)}\n${uses.includes('"link"') ? `\nLinks can lead to: ${this.#links(page, s.id).join(", ") || page.path}` : ""}${uses.includes('"image"') ? `\nImages: ${pictures.length === 0 ? "none yet, leave image out." : pictures.map(([n, i]) => `${n} (${i.alt})`).join("; ")}` : ""}${s.section === "form" && takenOn(p, page.name) !== undefined ? `\nThis form is for: ${takenOn(p, page.name)!.name}.` : ""}${uses.includes('"table"') ? `\nTables: ${this.#open(page, s.section, s.id).map((t) => `${t.name} (${columnsOf(t).join(", ")})`).join("; ")}` : ""}${now === null ? "" : `\nNow it says: ${JSON.stringify(now)}`}\n\n${titles.length === 0 ? "" : `Titles that are taken: ${titles.map((x) => JSON.stringify(x)).join(", ")}. Write a new one that says what THIS section is about.\n`}${others.length === 0 ? "" : `This page is only about ${label(page.name.replaceAll("-", "_")).toLowerCase()}. ${others.join(", ")} ${others.length === 1 ? "has a page of its own" : "have pages of their own"}: do not write about ${others.length === 1 ? "it" : "them"} here.\n`}Write simply and warmly, for the people who use the site.${page.access === "guest" && p.tables.length > 0 ? " Say nothing about how the team works inside, such as its lists, its stock or the state of a request." : ""} Use only facts from above: no invented numbers, names or prices.\nIf this section does not fit after all, answer: drop`;
    }, take: (a) => {
      if (/^\W*drop\W*$/i.test(a)) {
        if (page.sections.length < 2) throw new ScootError("page.empty", "This is the only section of the page.", "Write its words, or choose other sections first.", { run: `vbs go page:${page.name}` });
        p.remove(`src/data/${page.name}/${s.id}.json`);
        p.savePage({ ...page, sections: page.sections.filter((x) => x.id !== s.id) });
        const said = [`The section "${s.id}" was removed. Take it back with: vbs undo`];
        this.#place(page.name, s, said);
        return said;
      }
      const notes0: string[] = [];
      const content = wholeTexts(kind!.shape, checkShape(readAnswer(a), kind!.shape, s.id, p.known), s.id);
      // The page numbers the steps already.
      if (s.section === "steps") for (const x of content["items"] as Json[]) x["title"] = String(x["title"]).replace(/^(?:step\s*)?\d+\s*[.:)–-]\s*(?=\S)/i, "");
      checkFacts(p.notes, s.section, content, s.id);
      together(p.notes, content, s.id);
      // "Rent a bike - Oak Yard Ajman": the name of the business stands at the top of every page already.
      if (typeof content["title"] === "string") { const cut = content["title"].replace(new RegExp(`\\s+[-–—|]\\s+${p.brand.name.replace(/[^\p{L}\p{N} ]/gu, ".")}(?:\\W+\\p{L}+)?\\s*$`, "iu"), ""); if (cut.trim().split(/\s+/).length >= 2) content["title"] = cut.trim(); }
      checkTitle(content["title"], p.brand.name, page, s, kind!.says);
      // The same class or dish twice is one too many.
      if (Array.isArray(content["items"]) && (content["items"] as unknown[]).every(isObject)) {
        const seen = new Set<string>(), key = (x: Json): string => JSON.stringify(["title", "name", "day", "time", "when"].map((k) => x[k] ?? "")).toLowerCase();
        const items = (content["items"] as Json[]).filter((x) => { const k = key(x), fresh = !/[a-z]/.test(k) || !seen.has(k); seen.add(k); return fresh; });
        if (items.length < (content["items"] as Json[]).length) { content["items"] = items; checkShape(content, kind!.shape, s.id, p.known); notes0.push("What stood there twice was taken out."); }
      }
      // What only the team works with is nothing visitors should read about: "Parts: we keep track of the stock".
      if (page.access === "guest" && s.section !== "form" && Array.isArray(content["items"]) && (content["items"] as unknown[]).every(isObject)) {
        const inside = p.tables.filter((t) => t.public === "nothing" && !takes(p).some((x) => x.name === t.name) && !p.pages.some((x) => x.access === "guest" && singular(x.name) === singular(t.name))).map((t) => singular(label(t.name).toLowerCase()));
        const items = content["items"] as Json[], out = items.filter((x) => inside.some((n) => singular(String(x["title"] ?? "").toLowerCase().trim()) === n) || /\blowest number\b|\bwe want to have\b|\bwe keep track\b|\bstock levels?\b/i.test(JSON.stringify(x)));
        if (out.length > 0 && items.length - out.length >= 2) { content["items"] = items.filter((x) => !out.includes(x)); notes0.push(`Left out, because only your team works with it: ${out.map((x) => String(x["title"] ?? x["question"])).join(", ")}.`); }
      }
      const plain = (x: unknown): string => String(x ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      const twin = page.sections.find((x) => x.id !== s.id && plain(content["title"]) !== "" && plain(p.content(page.name, x.id)?.["title"]) === plain(content["title"]));
      if (twin !== undefined) throw new ScootError("title.same", `The section "${twin.id}" on this page already has the title ${JSON.stringify(content["title"])}.`, `Keep the rest of your answer and change only "title": say what THIS section is about, in words for visitors.`, { where: `${s.id}.title` });
      const notes = [...notes0, ...anchors(p, page, content), ...this.#orders(content)];
      // A contact section without the number or the address the user gave helps nobody.
      if (s.section === "contact") for (const way of ["phone", "email"] as const) if (content[way] === undefined && p.brand[way] !== null) { content[way] = p.brand[way]; notes.push(`The ${way} was added: ${p.brand[way]}.`); }
      if (typeof content["address"] === "string") content["address"] = apart(p.notes, content["address"]);
      if (s.section === "menu" || s.section === "products") notes.push(...ownPrices(p.notes, content));
      // The same sentence under every dish says nothing about any of them.
      if (s.section === "menu" || s.section === "products") {
        const items = ((content["groups"] ?? [content]) as Json[]).flatMap((x) => (x["items"] ?? []) as Json[]);
        const same = new Set(items.map((x) => x["text"]).filter((x) => x !== undefined && items.filter((y) => y["text"] === x).length > 2));
        for (const x of items) if (same.has(x["text"])) delete x["text"];
        if (same.size > 0) notes.push("A sentence that stood under many items was taken off.");
      }
      fits(p, s.section, content, s.id);
      const open = this.#open(page, s.section, s.id).map((t) => t.name);
      const twinList = s.section !== "records" ? undefined : page.sections.find((x) => x.section === "records" && x.id !== s.id && p.content(page.name, x.id)?.["table"] === content["table"]);
      if (twinList !== undefined && !open.includes(String(content["table"]))) throw new ScootError("records.twice", `The list "${twinList.id}" on this page shows "${String(content["table"])}" already.`, `Use another table: ${open.join(", ")}. If one list is enough, answer: drop`, { where: `${s.id}.table` });
      if (s.section === "form" && !open.includes(String(content["table"])) && String(content["table"]) !== p.content(page.name, s.id)?.["table"]) throw new ScootError("form.table", `This form cannot fill "${String(content["table"])}".`, `Use ${open.map((x) => `"${x}" (${columnsOf(p.table(x)!).join(", ")})`).join(" or ")}. If none of them fits, answer: drop`, { where: `${s.id}.table` });
      if (s.section === "form" || s.section === "records") notes.push(...opens(p, page, s.section, content));
      let again = repeats(p, page, { id: s.id, content }).find((x) => x.id === s.id || x.of === s.id);
      // A section with a price or a date that stands nowhere else is worth having, whatever else it repeats.
      if (again !== undefined && missingOn(p, page, s.id, content).length < missingOn(p, page, s.id).length) again = undefined;
      if (again !== undefined) { const left = unsaid(p, page, content); throw new ScootError("section.repeat", `This says the same as "${again.id === s.id ? again.of : again.id}" on this page.`, left.length === 0 ? "There is nothing new to say here. Answer: drop" : `Write about something this page does not say yet, or answer: drop. For example: ${left.join(" ")}`, { where: s.id }); }
      const before = p.content(page.name, s.id)?.["style"];
      const style = s.design ?? (designsOf(s.section).length === 0 ? undefined : typeof before === "string" ? before : decideDesign(p, page, s.id, content));
      p.save(`src/data/${page.name}/${s.id}.json`, style === undefined || style === null ? content : { ...content, style });
      this.#place(page.name, s, notes);
      return notes;
    } };
  }
  /** When the words of a page are written and a price or a date is still missing, the page gets one more section for it. */
  #place(name: string, s: { id: string; section: string }, notes: string[]): void {
    const p = this.p, page = p.page(name)!;
    if (page.access !== "guest" || name === "home" || !SAYS.has(s.section) || page.sections.length > 8 || page.sections.some((x) => SAYS.has(x.section) && p.content(name, x.id) === null)) return;
    const missing = missingOn(p, page), section = missing.length === 0 ? undefined : placeFor(missing, Object.keys(this.#offered(page)), [...page.sections.map((x) => x.section), ...(this.state.placed ?? []).filter((x) => x.startsWith(`${name}/`)).map((x) => x.split("/")[1]!), s.section]);
    if (section === undefined) return;
    this.#keep({ ...this.state, placed: [...(this.state.placed ?? []), `${name}/${section}`] });
    const own = page.sections.findIndex((x) => x.id === s.id), at = own < 0 ? Math.min(2, page.sections.length) : own + 1;
    p.savePage({ ...page, sections: [...page.sections.slice(0, at), { id: section, section }, ...page.sections.slice(at)] });
    notes.push(`The section "${section}" was added to "${name}", because the page does not say yet: ${missing[0]!}`);
  }
  /** One question for the privacy page, the terms and the cookie banner. */
  #legal(): Step {
    const notes = this.p.notes, counts = this.p.config.gtm !== null || /\b(?:cookie|analytics|tag manager|google ads|track(?:ing)? (?:visit|people)|count(?:ing)? visit|retarget|pixel)/i.test(notes);
    const europe = /\b(?:EU|GDPR|DSGVO|Europe(?:an)?|UK|United Kingdom|England|Scotland|Ireland|Germany|France|Spain|Italy|Netherlands|Belgium|Austria|Poland|Portugal|Sweden|Denmark|Finland|Norway|Greece|Switzerland|Czech|Hungary|Romania|Bulgaria|Croatia|Slovenia|Slovakia|Estonia|Latvia|Lithuania|Luxembourg|Malta|Cyprus)\b/.test(notes);
    const first = counts ? (europe ? "eu" : "global") : "pages", all = [first, ...Object.keys(LEGAL_CHOICES).filter((k) => k !== first)];
    return { id: "legal", title: "Privacy, terms and cookies", ask: () => `The framework writes a privacy page and terms from what this site does. Which fits?\n\n${all.map((k, i) => `${i + 1}. ${k}: ${LEGAL_CHOICES[k]}${i === 0 ? " (fits what the user said)" : ""}`).join("\n")}\n\nAnswer with one number or name.\nTell the user: they are responsible for the words on these pages, and must read and confirm them. You cannot do that for them.`, take: (a) => [setLegal(this.p, pick(a, all, "choice"))] };
  }
  #logo(): Step {
    return { id: "logo", title: "The logo", ask: () => `Ask the user: "Do you have a logo? Any picture file works: PNG, JPG, SVG or WebP. A square one is best for the small icon."\n\nIf yes, run: vbs logo <file>\nIf they have none, answer: none`, take: () => (this.p.has("src/assets/brand/logo.png") ? [] : ["The first letter of the name is the icon for now."]) };
  }
}
