// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { ScootError } from "./errors.ts";

// What the user said. Their words are the only source of facts, so nothing here ever drops one by itself: more can be
// added, a wrong fact can be put right, and a prompt that is too short for all of it shows the important ones first.

export const ROOM = 12_000;
/** Words that say nothing about a business. Without them, every sentence said another way would look new. */
const FILLER = new Set("the and for with from that this these those they them their there then than have has had are was were will would can could should may our your you who what which when where how its into also just very more most some any all each every one own not but about over under after before please like want wants need needs needed make makes made named called located based offer offers offering provide provides include includes including contact info information detail details section sections page pages website site web show shows showing user users people visitor visitors business company via per etc yet only through using used use set new".split(" "));
const wordsOf = (text: string): string[] => (text.toLowerCase().match(/\p{L}{3,}/gu) ?? []).filter((w) => !FILLER.has(w));
const numbersOf = (text: string): string[] => text.match(/\d+/g) ?? [];
const same = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}@+]+/gu, " ").trim();

interface Piece { text: string; line: number; block: number }
/** Sentences and lines, in order. A very long one is cut at its commas. */
export function pieces(notes: string): Piece[] {
  const out: Piece[] = [];
  let block = 0;
  notes.split("\n").forEach((whole, line) => {
    if (whole.trim() === "") { block += 1; return; }
    for (const sentence of whole.trim().split(/(?<=[\p{L}\d)%]{3}[.!?])\s+/u)) {
      let part = "";
      const parts = sentence.length <= 240 ? [sentence] : sentence.split(/(?<=[,;:])\s+/).flatMap((x) => x.match(/\S.{0,199}(?=\s|$)|\S{1,200}/g) ?? []);
      for (const x of parts) { if (part !== "" && part.length + x.length > 160) { out.push({ text: part, line, block }); part = ""; } part = part === "" ? x : `${part} ${x}`; }
      if (part !== "") out.push({ text: part, line, block });
    }
  });
  return out;
}

const CONTACT = /\S@\S|\+?\d[\d ()-]{6,}\d|https?:|\bwww\.|#[\da-f]{6}\b|\b(?:phone|call us|e-?mail|address|street|road|avenue|building|whats\s?app|instagram)\b/i;
const TERMS = /[$€£₹]|\b(?:AED|USD|EUR|GBP|SAR|INR|dirhams?|dollars?|euros?|pounds?|prices?|costs?|fees?|free)\b|\b\d{1,2}(?::\d\d)?\s*(?:am|pm)\b|\b\d{1,2}:\d\d\b|\bopen(?:ing)?\b|\bclosed\b|\bhours?\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b/i;
export const WHATSAPP = /whats\s?app/i;
/** The user wants to be called. */
export const CALLS = /\b(?:calls?|phone|telephone|mobile|ring)\b/i;
/** The address that opens a chat with the business, when the user gave a WhatsApp number. */
export const chatOf = (notes: string, phone: string | null): string | null => (phone?.startsWith("+") && WHATSAPP.test(notes) ? `https://wa.me/${phone.replace(/\D/g, "")}` : null);
/** The button for the whole site, when the chat is the way to reach the business. Someone who also wants calls keeps the number to call. */
export function chatButton(notes: string, phone: string | null): { label: string; to: string } | null {
  const to = chatOf(notes, phone);
  return to === null || CALLS.test(notes) ? null : { label: /\border/i.test(notes) ? "Order on WhatsApp" : "Chat on WhatsApp", to };
}
/** The money the user speaks of: "AED" or "$". A price in a list is shown with it. */
export function currencyOf(notes: string): string | null {
  const found = /[$€£₹](?=\s?\d)|\b(?:AED|USD|EUR|GBP|SAR|INR)\b(?=\.?\s?\d)|(?<=\d\s?)(?:[$€£₹]|(?:AED|USD|EUR|GBP|SAR|INR)\b)/.exec(notes)?.[0];
  return found ?? (/\b(?:Dhs?|dirhams?)\b/i.test(notes) ? "AED" : null);
}
/** The notes in at most `max` characters: how to reach the business first, then what this question wants, then prices and hours, then the rest. */
export function digest(notes: string, max: number, want?: RegExp): string {
  const text = notes.trim();
  if (text.length <= max) return text;
  const all = pieces(text), last = all.at(-1)!.block;
  // What stands in the same line as the wanted words is about the same thing, when the line is a thought of its own.
  const near = new Set(want === undefined ? [] : all.filter((x) => want.test(x.text)).map((x) => x.line).filter((line) => all.filter((x) => x.line === line).length <= 12));
  const rank = (x: Piece, i: number): number => (i === 0 || CONTACT.test(x.text) ? 0 : want?.test(x.text) ? 1 : near.has(x.line) ? 1.5 : TERMS.test(x.text) ? 2 : /\d/.test(x.text) || (x.block === last && last > 0) ? 3 : 4);
  const kept = new Set<number>();
  let room = max - 4;
  for (const { i, size } of all.map((x, i) => ({ i, size: x.text.length + 3, by: rank(x, i) })).sort((a, b) => a.by - b.by || a.i - b.i)) if (size <= room) { kept.add(i); room -= size; }
  let out = "", before = -1;
  for (const i of [...kept].sort((a, b) => a - b)) {
    if (out !== "") out += `${i === before + 1 ? "" : " …"}${all[i]!.line === all[before]!.line ? " " : "\n"}`;
    out += all[i]!.text;
    before = i;
  }
  return before === all.length - 1 ? out : `${out} …`;
}

/** Add what is new and leave out what is there already. `exact` leaves out only sentences that are there word for word. */
export function join(notes: string, said: string, exact = false): { notes: string; added: string[] } {
  const old = notes.trim();
  const known = [...new Set(wordsOf(old))], numbers = new Set(numbersOf(old)), all = ` ${same(old)} `;
  const isKnown = (w: string): boolean => known.some((o) => o.slice(0, 5) === w.slice(0, 5) || (o.length > 3 && w.startsWith(o)) || (w.length > 3 && o.startsWith(w)));
  const added = old === "" ? [said.trim()] : [];
  if (old !== "") for (const { text } of pieces(said)) {
    if (same(text) === "" || all.includes(` ${same(text)} `) || added.some((x) => same(x) === same(text))) continue;
    if (exact || numbersOf(text).some((n) => !numbers.has(n)) || wordsOf(text).some((w) => !isKnown(w))) added.push(text);
  }
  if (added.length === 0) return { notes: old, added };
  const next = `${old}${old === "" ? "" : "\n\n"}${added.join("\n")}`;
  if (next.length > ROOM) throw new ScootError("notes.full", `This is more than fits: ${next.length} characters, and ${ROOM} is the most.`, "Send only what belongs on the site. Shorten what is saved in context/notes.md.", { where: "context/notes.md" });
  return { notes: next, added };
}

/** Put a wrong fact right. The old words must be there exactly once, so nothing else changes by accident. */
export function replaceFact(notes: string, wrong: string, right: string): string {
  const old = wrong.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  const near = (all: Piece[]): string => all.slice(0, 4).map((x) => `"${x.text}"`).join(", ");
  if (wrong.trim().length < 2) throw new ScootError("correct.empty", "The wrong words are missing.", "Write the old words first, then the right ones.", { run: 'vbs correct "<old words>" "<right words>"' });
  const found = [...notes.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${old}(?![\\p{L}\\p{N}])`, "giu"))];
  if (found.length === 0) {
    const some = [...wordsOf(wrong), ...numbersOf(wrong)], close = pieces(notes).filter((x) => some.some((w) => x.text.toLowerCase().includes(w)));
    throw new ScootError("correct.none", `The notes do not say ${JSON.stringify(wrong.trim())}.`, close.length === 0 ? "Nothing like it is saved. Add the new fact instead." : `Copy the old words from what is saved: ${near(close)}.`, { where: "context/notes.md", ...(close.length === 0 ? { run: `vbs say "<what the user said>"` } : {}) });
  }
  if (found.length > 1) throw new ScootError("correct.many", `The notes say ${JSON.stringify(wrong.trim())} ${found.length} times.`, `Add the words around it, so it is clear which one is wrong: ${near(pieces(notes).filter((x) => new RegExp(old, "iu").test(x.text)))}.`, { where: "context/notes.md" });
  const at = found[0]!.index;
  return `${notes.slice(0, at)}${right.trim()}${notes.slice(at + found[0]![0].length)}`;
}

/** Promises small models like to add. Each is fine as soon as the user's words hold what is on the right; without that, the same words. */
export const CLAIMS: readonly (readonly [RegExp, RegExp?])[] = [
  [/\b(?:dozens|hundreds|thousands|millions) of\b|\baward[- ]winning\b|\bguaranteed?\b|\bcertified\b|\bunlimited\b|\bno (?:commitment|contract|hidden fees)\b|\bcancel any ?time\b|\bfree (?:trial|delivery|shipping|parking|consultation|wi-?fi)\b|\bmoney[- ]back\b|\b24\/7\b|\bno\. ?1\b/gi],
  [/\ball (?:skill )?levels(?: are)? welcome\b|\b(?:for|suits?|open to) (?:all|every|any) (?:skill )?levels?\b/gi, /\b(?:all|every|any) (?:skill )?levels?\b/],
  [/\bno (?:prior |previous )?experience (?:is )?(?:needed|required|necessary)\b/gi, /\b(?:no|without|never)\b[^.\n]{0,30}\bexperience|\bbeginners?\b/],
  // What people get to keep.
  [/\b(?:leave|go home|walk away|head home) with\b|\byours to (?:keep|take home)\b/gi, /\b(?:leave|go home|walk away) with\b|\bkeep\b|\btake\b[^.\n]{0,30}\bhome\b/],
  [/\b(?:materials?|tools?|equipment|clay|drinks?|snacks?|refreshments|lunch|breakfast|everything)(?: and \w+)? (?:is |are )?(?:all )?(?:included|provided|supplied)\b|\ball (?:materials|tools|equipment)\b/gi, /\bincluded?\b|\bincludes\b|\bprovided?\b|\bsupplied\b|\ball (?:materials|tools|equipment)\b/],
  [/\b(?:small|intimate) (?:groups?|class(?:es)?(?: sizes?)?)\b/gi, /\bsmall (?:groups?|class)/],
  [/\b(?:experienced|qualified|licensed|accredited|expert|professional) (?:\w+ )?(?:teachers?|instructors?|tutors?|trainers?|coach(?:es)?|staff|team|guides?|makers?|potters?|technicians?|stylists?|chefs?|doctors?|therapists?)\b|\byears of experience\b/gi, /\bexperience|\bqualified|\blicensed|\baccredited|\bexpert|\bprofessional/],
  [/\bfamily[- ](?:owned|run)\b/gi, /\bfamily\b/],
  [/\b(?:locally|ethically|sustainably|responsibly)[- ](?:sourced|made|grown)\b|\beco[- ]friendly\b/gi, /\blocal|\bethical|\bsustainabl|\beco\b|\beco-|\benvironment/],
  [/\b(?:food|dishwasher|microwave|oven)[- ]safe\b/gi],
  [/\b(?:same|next)[- ]day (?:delivery|service|shipping|repairs?|appointments?|dispatch)\b|\bworldwide (?:delivery|shipping)\b/gi],
  [/\b(?:walk[- ]ins?|drop[- ]ins?) (?:are )?(?:always )?welcome\b|\bno (?:booking|appointment|reservation) (?:is )?(?:needed|required|necessary)\b/gi, /\bwalk[- ]in|\bdrop[- ]in|\bno (?:booking|appointment|reservation)|\bwithout (?:a |an )?(?:booking|appointment|reservation)/],
  [/\b(?:book|order|buy|pay|shop) online\b|\bonline (?:booking|ordering|shop|store)\b/gi, /\bonline\b/],
  [/\bgift (?:cards?|vouchers?|certificates?)\b/gi, /\bgift|\bvoucher/],
  [/\b(?:open (?:daily|every day|all week)|(?:seven|7) days a week)\b/gi, /\bdaily\b|\bevery day\b|\ball week\b|\bdays a week\b|\bmonday (?:to|-|–) sunday\b/],
  [/\blimited (?:places|spots|spaces|seats|availability)\b|\b(?:places|spots|seats) (?:are limited|fill (?:up )?(?:fast|quickly))\b/gi, /\blimited\b|\bonly \d+\b|\bup to \d+\b|\bat most\b/],
  [/\b(?:top|highly)[- ]rated\b|\bfive[- ]star\b|\btrusted by\b|\bloved by\b|\bthe best \w+ in\b|\bindustry[- ]leading\b|\bworld[- ]class\b/gi],
];
