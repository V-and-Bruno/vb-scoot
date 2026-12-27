// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { isObject } from "../schema.ts";
import type { Project } from "../project.ts";
import { PRICE, rowWords, wordsIn } from "../repeats.ts";
import { singular, type PageSpec } from "../spec.ts";
import { answersFor, withoutAnswers } from "./ask.ts";
import { datesIn } from "./facts.ts";

// Prices, dates and class times the user gave, and the page each of them belongs to.
// A model forgets them; a visitor who does not find them goes away.

const DAY = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b/i;
const EVERY = /^(?:about|after|also|before|come|every|from|have|here|more|page|pages|that|their|them|there|they|this|what|when|where|which|with|workshop|your|price|prices|form|questions|show|site|visitors?|people|team|book|open)$/;
const stems = (text: string): Set<string> => new Set((text.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter((w) => !EVERY.test(w)).map((w) => singular(w).slice(0, 6)));
const facts = (text: string): string[] => [...new Set([...(text.replace(/,(?=\d{3})/g, "").match(/\d[\d.:]*\d|\d/g) ?? []).filter((n) => n.length > 1), ...stems(text)])];
const bare = (text: string): string => text.replace(/,(?=\d{3})/g, "");

const prices = (text: string): string[] => [...text.matchAll(PRICE)].map((m) => bare((m[1] ?? m[2])!));
const isTime = (text: string): boolean => DAY.test(text) && /\d:\d\d/.test(text) && datesIn(text).length === 0;
interface Fact { text: string; page: string }
const read = new WeakMap<object, { key: string; facts: Fact[] }>();

/** Every sentence with a price, a full date, or a day with a time, and the one page that is about it. Sentences no page is about are left out. */
export function factsByPage(p: Project): Fact[] {
  const pages = p.pages.filter((x) => x.access === "guest" && x.name !== "home");
  const key = JSON.stringify([p.notes, pages.map((x) => [x.name, x.description])]), old = read.get(p);
  if (old?.key === key) return old.facts;
  const about = pages.map((x) => ({ name: x.name, own: stems(x.name.replaceAll("-", " ")), more: stems(x.description), says: x.description }));
  const out: Fact[] = [];
  for (const block of withoutAnswers(p.notes).split(/\n\s*\n/)) {
    const said: { text: string; line: string }[] = [];
    for (const line of block.split("\n")) for (const text of line.split(/(?<=[\p{L}\d)"][.!?])\s+(?=[\p{Lu}"])/u)) said.push({ text: text.trim(), line });
    said.forEach(({ text, line }, i) => {
      const price = text.match(PRICE) !== null, date = datesIn(text).length > 0, time = DAY.test(text) && /\d:\d\d|\d\s?[ap]m\b/i.test(text);
      if ((!price && !date && !time) || text.length > 300 || /\bshould\b/i.test(text) && !price && !date) return;
      const mine = stems(text), first = stems(line.slice(0, 60)), before = stems(said.slice(Math.max(0, i - 3), i).map((x) => x.text).join(" "));
      const has = (set: Set<string>, words: Set<string>): boolean => [...words].some((w) => set.has(w));
      const best = about.map((x) => ({ name: x.name, by: (has(mine, x.own) ? 3 : 0) + (has(first, x.own) ? 2 : 0) + (has(before, x.own) ? 2 : 0) + [...mine].filter((w) => x.more.has(w)).length + (prices(text).some((n) => prices(x.says).includes(n)) ? 5 : 0) })).sort((a, b) => b.by - a.by)[0];
      if (best !== undefined && best.by >= 2) out.push({ text, page: best.name });
    });
  }
  // What the user answered for a page belongs on that page.
  for (const x of pages) for (const [ask, answer] of answersFor(p.notes, x.name)) out.push({ text: `${ask} ${answer}`, page: x.name });
  read.set(p, { key, facts: out });
  return out;
}

/** What belongs on this page and does not stand there yet: its price or date is missing, or most of what the sentence says. `without` is a section that is being written again, `next` its new words. */
export function missingOn(p: Project, page: PageSpec, without?: string, next?: unknown): string[] {
  const all = factsByPage(p).filter((x) => x.page === page.name);
  if (all.length === 0) return [];
  const here = bare(page.sections.filter((s) => s.id !== without).map((s) => `${wordsIn(p.content(page.name, s.id) ?? {})} ${rowWords(p, p.content(page.name, s.id))}`).concat(wordsIn(next)).join(" "));
  const entries = [...page.sections.filter((s) => s.id !== without).map((s) => p.content(page.name, s.id)), next].flatMap((c) => (isObject(c) ? [...(Array.isArray(c["items"]) ? c["items"] : []), Object.fromEntries(Object.entries(c).filter(([k]) => k !== "items"))] : [])).map((x) => wordsIn(x).toLowerCase()).concat(page.sections.flatMap((s) => rowWords(p, p.content(page.name, s.id)).toLowerCase().split(". ")));
  const everywhere = p.pages.filter((x) => x.access === "guest").map((x) => x.sections.map((s) => wordsIn(p.content(x.name, s.id) ?? {})).join(" ")).join(" ");
  const known = new Set(facts(here)), dates = datesIn(here);
  // Another page that names the price, and what it is for, says it already.
  const others = p.pages.filter((x) => x.name !== page.name && x.access === "guest").map((x) => { const text = bare(x.sections.map((s) => wordsIn(p.content(x.name, s.id) ?? {})).join(" ")); return { prices: prices(text), stems: stems(text) }; });
  return all.map((x) => x.text).filter((text) => {
    const numbers = prices(text), mine = facts(text);
    // The opening hours stand on the site once. No other page has to repeat them.
    if (numbers.length === 0 && /\b(?:open|opening|closed|hours)\b/i.test(text)) { const at = text.match(/\d{1,2}(?::\d\d)?/g) ?? []; if (at.length > 0 && at.every((n) => everywhere.includes(n))) return false; }
    if (numbers.length > 0 && !isTime(text) && others.some((x) => numbers.every((n) => x.prices.includes(n)) && [...stems(text)].filter((w) => x.stems.has(w)).length * 2 >= stems(text).size)) return false;
    // A class is on the page when its day and its time are, in the same entry.
    if (isTime(text)) { const day = DAY.exec(text)![0].toLowerCase().replace(/s$/, ""), at = /\d{1,2}:\d\d/.exec(text)![0], names = [...stems(text.replace(/^[^:]{0,20}:\s/, "").split(/\s(?:is|are|on|starts?|runs?)\s/)[0]!)]; return !entries.some((x) => x.includes(day) && x.includes(at) && names.some((n) => x.includes(n))); }
    return numbers.some((n) => !new RegExp(`(?<![\\d.])${n.replace(/\./g, "\\.")}(?!\\d)`).test(here)) || datesIn(text).some((d) => !dates.includes(d)) || mine.filter((f) => known.has(f)).length < mine.length / 2;
  });
}

/** What a section should say: a timetable and a list of dates are only right when they are whole; the others say what the page does not say yet. */
export function toSay(p: Project, page: PageSpec, s: { id: string; section: string }): string[] {
  const all = factsByPage(p).filter((x) => x.page === page.name).map((x) => x.text);
  const whole = s.section === "classes" ? all.filter(isTime) : s.section === "events" ? all.filter((x) => datesIn(x).length === 1) : [];
  return whole.length > 0 ? whole : missingOn(p, page, s.id);
}

/** Sections whose words can say it. */
export const SAYS = new Set(["features", "steps", "split", "text", "faq", "bento", "tabs", "classes", "events", "agenda", "pricing", "packages", "highlight", "services", "products", "courses", "compare", "checklist"]);
/** The section that fits what is missing: dates in a list of dates, class times in a timetable, the rest as questions or text. */
export function placeFor(missing: string[], offered: string[], there: string[]): string | undefined {
  // "From 6 July to 17 July" is one thing that lasts, not a list of dates.
  const dates = missing.filter((x) => datesIn(x).length === 1).length, times = missing.filter((x) => isTime(x)).length;
  const fits = [...(dates > 0 ? ["events"] : []), ...(times > 1 ? ["classes"] : []), "faq", "text", "features"];
  return fits.find((s) => offered.includes(s) && !there.includes(s));
}
