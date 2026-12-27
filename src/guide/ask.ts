// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Project } from "../project.ts";
import { PRICE, wordsIn } from "../repeats.ts";
import { label, singular, type PageSpec } from "../spec.ts";
import { takenOn } from "./tables.ts";

// What visitors want to know on each kind of page. What the user did not say yet is asked, once and all together.
// Nobody makes up an answer: a page without one says less.

export type PageKind = "home" | "form" | "contact" | "info" | "team";
export function kindOfPage(p: Project, page: PageSpec): PageKind {
  if (page.access !== "guest") return "team";
  if (page.name === "home") return "home";
  if (/^(?:contact|enquir|inquir|message|visit|find-us)/.test(page.name)) return "contact";
  return takenOn(p, page.name, page.description) !== undefined || page.sections.some((s) => s.section === "form" || s.section === "message") ? "form" : "info";
}
/** The least a page holds besides its title, its form and its buttons: sections that tell something, and words. A form page may be short, but never only a form. */
export const LEAST: Record<PageKind, { sections: number; words: number }> = { home: { sections: 1, words: 60 }, info: { sections: 1, words: 45 }, form: { sections: 1, words: 30 }, contact: { sections: 1, words: 15 }, team: { sections: 0, words: 0 } };
/** These invite or lead on, but tell nothing by themselves. */
const EMPTY = new Set(["hero", "cta", "banner", "highlight", "links", "form", "message", "countdown", "logos"]);
export const telling = (sections: string[]): number => sections.filter((s) => !EMPTY.has(s)).length;
/** @returns true when the page is finished and still says too little */
export function isThin(p: Project, page: PageSpec): boolean {
  if (page.short === true || page.sections.length === 0 || page.sections.some((s) => p.content(page.name, s.id) === null)) return false;
  const least = LEAST[kindOfPage(p, page)], words = page.sections.map((s) => wordsIn(p.content(page.name, s.id) ?? {})).join(" ").split(/\s+/).filter((w) => /\p{L}{2,}/u.test(w)).length + 40 * page.sections.filter((s) => s.section === "records").length;
  return telling(page.sections.map((s) => s.section)) < least.sections || words < least.words;
}

interface Topic { on: PageKind[]; page?: RegExp; ask: (one: string) => string; /** the user said it already */ said: RegExp }
const HAVE = /\b(?:bring|deposit|licen[cs]e|passport|need to know|please|wear|before you|at least \d+ years|allerg|minimum age)\b/i;
const TOPICS: Topic[] = [
  { on: ["home", "info"], page: /^(?:home|about)$/, ask: () => "Why do people choose you? Two or three reasons, in your own words.", said: /\b(?:because|unlike|family.run|since \d{4}|for \d+ years|guarantee|warranty|award|only one|known for|proud|handmade|by hand|speciali[sz]e)\b/i },
  { on: ["form"], ask: (one) => `What happens after somebody sends a ${one}? For example who answers, how and how fast.`, said: /\b(?:we|team|somebody|someone)\b[^.\n]{0,40}\b(?:call|reply|replies|answer|confirm|write back|get back|contact)\b|\bwithin (?:a|an|one|two|\d+)\b/i },
  { on: ["form"], page: /rent|book|hire|camp|class|course|event|visit|lesson/, ask: () => "What should people bring or know before they come? For example a deposit, an age or a document.", said: HAVE },
  { on: ["form"], page: /repair|service|order|print|clean|quote/, ask: () => "What does it cost and how long does it take? If it depends, on what?", said: PRICE },
  { on: ["info"], page: /^(?:about|team|story|us)/, ask: () => "How did it start, and who are the people behind it?", said: /\b(?:founded|started|opened|began|owner|run by|founder)\b/i },
  { on: ["info"], page: /service|class|course|treatment|menu|product|shop|camp|event/, ask: () => "Who is it for, and what do people get?", said: /\b(?:beginners?|families|children|kids|adults|anyone|everyone|for people|includes?|you get|level)\b/i },
  { on: ["contact"], ask: () => "How do people find you? For example parking, the entrance or a landmark nearby.", said: /\b(?:parking|park|entrance|floor|next to|opposite|behind|near|metro|landmark)\b/i },
];
const MOST = 6;
/** What the user answered for one page: [question, answer]. */
export const answersFor = (notes: string, page: string): [string, string][] => [...notes.matchAll(/^Page ([a-z\d-]+)\. ([^\n?]+(?:\?|\.)(?: For example[^\n.]*\.| If it depends, on what\?| Two or three reasons, in your own words\.)?) => ([^\n]+)$/gm)].filter((m) => m[1] === page).map((m) => [m[2]!, m[3]!]);
export const withoutAnswers = (notes: string): string => notes.replace(/^Page [a-z\d-]+\. [^\n]* => [^\n]+$/gm, "");
/** What the user said about one page: the paragraphs that begin with it, and the sentences that name it. */
function saidAbout(p: Project, page: PageSpec): string {
  if (page.name === "home") return p.notes;
  const stem = singular(page.name.split("-")[0]!).slice(0, 6), has = (x: string): boolean => new RegExp(`\\b${stem}`, "i").test(x);
  return withoutAnswers(p.notes).split(/\n+/).flatMap((line) => (has(line.slice(0, 60)) ? [line] : line.split(/(?<=[.!?])\s+/).filter(has))).join("\n");
}
export interface Open { page: string; ask: string }
/** The questions nobody answered yet: one for each page first, then the rest. */
export function openQuestions(p: Project): Open[] {
  const rounds: Open[][] = [];
  for (const page of p.pages) {
    if (page.short === true) continue;
    const kind = kindOfPage(p, page), said = saidAbout(p, page), have = answersFor(p.notes, page.name).map(([q]) => q), inbox = takenOn(p, page.name, page.description);
    const one = label(singular(inbox?.name ?? "message")).toLowerCase();
    TOPICS.filter((t) => t.on.includes(kind) && (t.page === undefined || t.page.test(page.name))).map((t) => ({ t, ask: t.ask(one) }))
      .filter(({ t, ask }) => !have.includes(ask) && said.search(new RegExp(t.said.source, "i")) < 0).forEach(({ ask }, i) => { (rounds[i] ??= []).push({ page: page.name, ask }); });
  }
  return rounds.flat().slice(0, MOST);
}
export const saveAnswers = (p: Project, all: (Open & { answer: string })[]): void => p.write("context/notes.md", `${p.notes.trim()}\n\n${all.map((x) => `Page ${x.page}. ${x.ask} => ${x.answer}`).join("\n")}\n`);
