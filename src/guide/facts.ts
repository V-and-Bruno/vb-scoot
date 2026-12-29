// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { ScootError } from "../errors.ts";
import { CLAIMS } from "../facts.ts";
import { isObject, type Json } from "../schema.ts";

// Checks that numbers, names and claims in an answer come from what the user said.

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
const NAMED: Record<string, Record<string, "all" | "half">> = { places: { name: "all", address: "all" }, area: { names: "all" }, awards: { title: "half", from: "all" }, events: { title: "half", place: "all" }, products: { name: "half" }, promise: { points: "half" }, rooms: { name: "half" }, classes: { title: "half", who: "all" }, courses: { title: "half" }, packages: { name: "half" }, services: { name: "half" }, jobs: { title: "half", place: "all" }, cases: { name: "all" }, portfolio: { name: "half" }, press: { from: "all" }, rating: { from: "half" }, delivery: { place: "all" }, payment: { names: "half" }, seasons: { names: "half" }, spaces: { name: "half" }, fleet: { name: "all" }, properties: { name: "half", place: "all" }, materials: { name: "half", from: "all" }, lineup: { name: "all" }, agenda: { title: "half", who: "all" }, itinerary: { title: "half" } };
const letters = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
/** English words for a non-negative integer under 100 so "three" and "3" count as the same fact. */
function numberWordPattern(n: string): RegExp | null {
  if (!/^\d{1,2}$/.test(n)) return null;
  const v = Number(n);
  if (v < 20) return new RegExp(`(?<![\\p{L}])${ONES[v]!}(?![\\p{L}])`, "iu");
  const t = TENS[Math.floor(v / 10)]!, o = v % 10;
  return new RegExp(`(?<![\\p{L}])${o === 0 ? t : `${t}[\\s-]+${ONES[o]!}`}(?![\\p{L}])`, "iu");
}

/** Numbers, addresses and names in a text must come from the user. This is what stops a model from making things up. */
export function checkFacts(notes: string, section: string, content: unknown, where: string): void {
  const plain = notes.toLowerCase().replace(/(\d)[ ,](?=\d)/g, "$1");
  // "Same day delivery" and "same-day delivery" are the same words.
  const loose = (x: string): string => x.replace(/[-‐‑–\s]+/g, " ");
  const phones = new Set((notes.match(/\+?\d[\d ()-]*\d/g) ?? []).map((x) => x.replace(/\D/g, "")));
  const walk = (v: unknown, at: string, field: string): void => {
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${at}[${i}]`, field));
    if (isObject(v)) return Object.entries(v).forEach(([k, x]) => walk(x, `${at}.${k}`, k));
    if (typeof v !== "string" || ["to", "image", "image2", "image3", "table", "columns", "icon", "side", "style", "form", "video", "file", "url"].includes(field) || (section === "countdown" && field === "day")) return;
    const invented = (what: string): never => { throw new ScootError("fact.unknown", `${JSON.stringify(what)} is not something the user told us.`, "Leave it out, or ask the user. When they answer, save it first, then send this again.", { where: at, why: "Made-up facts on a real website can hurt the business.", run: `vbs say "<what the user said>"` }); };
    for (const mail of v.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? []) if (!plain.includes(mail.toLowerCase().replace(/\.$/, ""))) invented(mail);
    for (const cut of v.match(/[\w.+-]+@[\w-]*(?![\w.-]*\.\w)/g) ?? []) invented(cut);
    if (section === "stats" && field === "value" && (/@|https?:/.test(v) || v.replace(/\D/g, "").length > 7)) throw new ScootError("stats.value", `${JSON.stringify(v)} is not a quantity.`, 'A number here counts something, such as "250 members". Phone and email belong in the contact section. With fewer than two real numbers, answer: drop', { where: at });
    // Opening hours may be written another way: 6 pm is 18:00.
    const timed = section === "hours" || (["places", "events", "countdown", "classes", "holidays", "agenda", "lineup", "urgent"].includes(section) && /\d:\d\d/.test(v));
    const hour = (n: string): boolean => timed && (Number(n) === 0 || (Number(n) > 12 && Number(n) <= 24 && new RegExp(`(?<!\\d)${Number(n) - 12}(?!\\d)`).test(plain)) || new RegExp(`(?<!\\d)0?${Number(n)}(?!\\d)`).test(plain));
    for (const [number] of v.matchAll(/\+?\d[\d ,.()-]*\d|\d/g)) {
      const bare = number.replace(/\D/g, "");
      const small = bare.length === 1 && !/[%$€£]|\b(?:aed|usd|eur|years?|stars?)\b/i.test(v) && !["price", "value", "per", "cells", "year", "score", "now", "goal", "old", "long"].includes(field);
      // A long number is one phone number; a short one can be a range such as 20-45, whose parts count one by one.
      const told = bare.length > 6 ? phones.has(bare) : (number.replace(/(\d)[ ,](?=\d{3})/g, "$1").match(/\d+/g) ?? []).every((n) => hour(n) || new RegExp(`(?<!\\d)${n}(?!\\d)`).test(plain) || numberWordPattern(n)?.test(plain) === true);
      if (!small && !told) invented(number.trim());
    }
    checkFrom(notes, v, at);
    checkPlus(notes, v, at);
    for (const [claim, told] of CLAIMS) for (const [words] of v.matchAll(claim)) if (!loose(plain).includes(loose(words.toLowerCase())) && told?.test(plain) !== true) invented(words);
    if (section === "promise") for (const [claim] of v.matchAll(/\b(?:refund|lifetime|for life|warrant|risk[- ]free|no questions|replace|repair|return|free)\w*/gi)) if (!plain.includes(claim.toLowerCase().slice(0, 6))) invented(claim);
    // A website stands for months: "Today" is no date, and a service that is always there is no event.
    if (section === "events" && field === "when" && !/\d|\b(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:days?)?\b|\b(?:jan|feb|mar|apr|may|june?|july?|aug|sep|oct|nov|dec)|\bevery\b|\bweek|\bmonth/i.test(v)) throw new ScootError("events.when", `${JSON.stringify(v)} is not a date.`, "Write the day or the date the user gave. When nothing has a date, answer: drop", { where: at });
    // The seventh of July is not told by "17 July".
    if (section === "events" && field === "when") for (const d of datesIn(v)) if (!datesIn(notes).includes(d) && !new RegExp(`(?<!\\d)(?:${d.split(" ")[0]}(?:st|nd|rd|th)?(?: of)? ${d.split(" ")[1]!.slice(0, 3)}|${d.split(" ")[1]!.slice(0, 3)}[a-z]*\\.? ${d.split(" ")[0]}(?!\\d))`, "i").test(notes)) invented(d);
    // A day or a month in a list of dates is as much a fact as a number.
    if ((["events", "posts", "press", "updates", "lineup"].includes(section) && field === "when") || (section === "classes" && field === "day")) for (const [day] of v.matchAll(/\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|march|april|may|june|july|august|september|october|november|december)\b/gi)) if (!(plain.match(/[a-z]{3,}/g) ?? []).some((w) => day.toLowerCase().replace(/days$/, "day").startsWith(w.replace(/days$/, "day"))) && !datesIn(notes).some((x) => x.toLowerCase().includes(day.toLowerCase()))) invented(day);
    const named = NAMED[section]?.[field], odd = named === undefined ? [] : strange(v, plain);
    if (odd.length > 0 && (named === "all" || odd.length * 2 > (v.match(/\p{L}{4,}/gu) ?? []).length)) invented(v);
    if (section === "owner" && field === "quote") for (const x of v.split(/(?<=[.!?])\s+/)) if (!letters(notes).includes(letters(x))) invented(x);
    if (["team", "owner", "experts"].includes(section) && field === "name") {
      const esc = v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (!new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, "iu").test(notes)) invented(v);
    }
    if (["testimonials", "team", "press", "rating"].includes(section) && ["name", "quote"].includes(field) && !plain.includes(v.toLowerCase().slice(0, 40).replace(/[."“”]+$/, ""))) invented(v);
  };
  walk(content, where, "");
}

/** A smallest order or a delivery charge is an amount, but nothing costs that. */
const NOT_A_PRICE = /\bminimum\b|\bmin\.|\bat least\b|\borders?\b[^.\n]{0,20}\b(?:start|starts|from|of|over|above)\b|\bdeliver/i;
const FROM = /\b(?:from|start(?:s|ing)? (?:at|from)|as low as)\s+(?:only\s+|just\s+)?((?:[$€£₹]|\b(?:AED|USD|EUR|GBP|SAR|INR|Dhs?)\.?)\s?(\d[\d.,]*\d|\d)|(\d[\d.,]*\d|\d)\s?(?:[$€£₹]|(?:AED|USD|EUR|GBP|SAR|INR|dirhams?|dollars?|euros?)\b))/gi;
/** "Cakes from AED 200" needs something that costs AED 200. */
function checkFrom(notes: string, v: string, at: string): void {
  if (/\borders?\b|\bminimum\b|\bdeliver/i.test(v)) return;
  for (const [, price, a, b] of v.matchAll(FROM)) {
    const number = (a ?? b)!.replace(/[.,]/g, "\\$&"), told = notes.split(/[.;\n](?!\d)/).filter((x) => new RegExp(`(?<!\\d)${number}(?!\\d)`).test(x));
    if (told.length > 0 && told.every((x) => NOT_A_PRICE.test(x))) throw new ScootError("price.from", `Nothing costs ${price!.trim()}: the user named it as the smallest order or as a delivery charge.`, `Write "Orders from ${price!.trim()}", or use the lowest price of a real thing, or leave it out.`, { where: at });
  }
}

/** "AED 180 a month, plus the AED 60 day pass": two offers the user named side by side do not add up. */
const PLUS = /(?:\bplus|\+|\badditional(?:ly)?|\bextra|\bon top)\s*(?:of\s+)?(?:the\s+|an?\s+)?((?:[$€£₹]|\b(?:AED|USD|EUR|GBP|SAR|INR|Dhs?)\.?)\s?(\d[\d.,]*\d|\d))/gi;
function checkPlus(notes: string, v: string, at: string): void {
  for (const [, price, number] of v.matchAll(PLUS)) {
    const told = notes.split(/[.;\n](?!\d)/).filter((x) => new RegExp(`(?<!\\d)${number!.replace(/[.,]/g, "\\$&")}(?!\\d)`).test(x));
    if (told.length > 0 && !told.some((x) => /\bplus\b|\+|\badd|\bextra|\bon top|\bdeposit|\bdeliver/i.test(x))) throw new ScootError("price.plus", `The user did not say that ${price!.trim()} is paid on top.`, `Write it as an offer of its own, in its own sentence, or leave it out.`, { where: at });
  }
}

/** Two places the user named side by side ("in A and B") are not one address. They are kept apart with a slash. */
export function apart(notes: string, address: string): string {
  if (address.includes(" / ") || notes.toLowerCase().includes(address.toLowerCase())) return /^\S+ .*\s(?:and|&)\s+\S+ \S/i.test(address) ? split(notes, address) : address;
  return split(notes, address);
}
function split(notes: string, address: string): string {
  const parts = address.split(/\s*[,;]\s*(?:and\s+)?|\s+(?:and|&)\s+/i).filter((x) => x !== "");
  const plain = (x: string): string => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  const two = (a: string, b: string): boolean => new RegExp(`(?<!\\w)${plain(a)}(?!\\w)[^.\\n]{0,40}(?:\\band\\b|&|\\bor\\b|;|\\n\\s*(?:[-*•]|\\d+[.)]))\\s*(?:(?:in|at|the|our)\\s+){0,2}${plain(b)}(?!\\w)`, "i").test(notes);
  return parts.reduce((out, x, i) => (i === 0 ? x : `${out}${two(parts[i - 1]!, x) || two(x, parts[i - 1]!) ? " / " : ", "}${x}`), "");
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

const DAY = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day/gi;
const TIME = /\b\d{1,2}:\d\d\b/g;
/** The day, the time and the person of a thing are the ones the user said about it, not about something else. */
export function together(notes: string, content: Json, at: string): void {
  const sentences = notes.split(/(?<=[\p{L}\d)][.!?])\s+|\n/u);
  const lists = [content["items"], ...((Array.isArray(content["groups"]) ? content["groups"] : []) as Json[]).map((g) => g["items"])].filter(Array.isArray) as Json[][];
  for (const [i, item] of lists.flat().entries()) {
    const name = String(item["title"] ?? item["name"] ?? "").trim();
    if (name.length < 5) continue;
    const said = sentences.filter((x) => x.toLowerCase().includes(name.toLowerCase())).join(" ");
    if (said === "") continue;
    const mine = ["day", "time", "when"].map((k) => item[k]).filter((x): x is string => typeof x === "string").join(" "), who = typeof item["who"] === "string" ? item["who"] : "";
    const wrong = [DAY, TIME].some((kind) => { const told = (said.match(kind) ?? []).map((x) => x.toLowerCase()); return told.length > 0 && (mine.match(kind) ?? []).some((x) => !told.includes(x.toLowerCase())); });
    const names = who.match(/\p{Lu}\p{L}{2,}/gu) ?? [], stranger = names.length > 0 && !names.some((n) => said.includes(n)) && names.some((n) => notes.includes(n)) && /\bwith \p{Lu}|\bby \p{Lu}/u.test(said);
    if (wrong || stranger) throw new ScootError("fact.mixed", `${JSON.stringify([mine, stranger ? who : ""].filter(Boolean).join(", "))} does not belong to "${name}".`, `The user said: ${said.slice(0, 300)}`, { where: `${at}.items[${i}]` });
  }
}

const LETTERS = [["Han", /chinese|japanese|mandarin/i], ["Hiragana", /japanese/i], ["Katakana", /japanese/i], ["Hangul", /korean/i], ["Cyrillic", /russian|ukrainian|bulgarian|serbian|kazakh/i], ["Arabic", /arabic|urdu|persian|farsi/i], ["Hebrew", /hebrew/i], ["Thai", /thai/i], ["Devanagari", /hindi|nepali|marathi/i]] as const;
/** Some models slip into another alphabet in the middle of a sentence. Nobody asked for it, so it is not taken. */
const foreign = (notes: string): RegExp[] => LETTERS.map(([script, language]) => ({ letters: new RegExp(`\\p{Script=${script}}+`, "u"), language })).filter(({ letters, language }) => !letters.test(notes) && !language.test(notes)).map((x) => x.letters);
/** The same for notes that only the project sees: the strange word is simply taken out. */
export const plainLetters = (notes: string, answer: string): string => foreign(notes).reduce((text, letters) => text.replace(new RegExp(`\\s*${letters.source}`, "gu"), ""), answer);
export function oneAlphabet(notes: string, answer: string): void {
  for (const letters of foreign(notes)) {
    const found = letters.exec(answer)?.[0];
    if (found !== undefined) throw new ScootError("text.alphabet", `${JSON.stringify(found)} is in another alphabet.`, "Write everything in the language of the user.");
  }
}
