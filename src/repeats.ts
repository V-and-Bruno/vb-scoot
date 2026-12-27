// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Project } from "./project.ts";
import { isObject } from "./schema.ts";
import type { PageSpec } from "./spec.ts";

// Two looks at the finished words: does a section say anything new, and did a price the user gave get lost?

/** All words visitors read in some content, without links, names of pictures and choices. */
export function wordsIn(v: unknown, field = ""): string {
  if (Array.isArray(v)) return v.map((x) => wordsIn(x, field)).join(". ");
  if (isObject(v)) return Object.entries(v).map(([k, x]) => wordsIn(x, k)).join(". ");
  return typeof v === "string" && !/^(?:to|image\d?|icon|side|style|form|table|columns|video|file|url)$/.test(field) ? v : "";
}
const facts = (text: string): Set<string> => new Set([...(text.match(/\d[\d.,]*\d|\d{2,}/g) ?? []), ...(text.toLowerCase().match(/\p{L}{5,}/gu) ?? []).map((w) => w.slice(0, 6))]);
/** Sections that exist to say it again, or to do something. */
const MAY = new Set(["hero", "cta", "banner", "contact", "message", "form", "records", "menu", "gallery", "video", "logos", "highlight", "classes", "events", "agenda"]);
export interface Repeat { id: string; of: string }
/** Sections whose words nearly all stand in one other section of the page. The later and shorter one is named. */
/** `next` is an answer that is not saved yet. */
export function repeats(p: Project, page: PageSpec, next?: { id: string; content: unknown }): Repeat[] {
  const all = page.sections.map((s) => ({ id: s.id, may: MAY.has(s.section), facts: facts(wordsIn(next?.id === s.id ? next.content : p.content(page.name, s.id) ?? {})) }));
  const out: Repeat[] = [];
  all.forEach((s, i) => {
    if (s.may || s.facts.size < 6) return;
    const of = all.find((x, n) => n !== i && x.facts.size >= s.facts.size && (n < i || x.facts.size > s.facts.size) && !out.some((o) => o.id === x.id) && [...s.facts].filter((f) => x.facts.has(f)).length >= s.facts.size * 0.75);
    if (of !== undefined) out.push({ id: s.id, of: of.id });
  });
  return out;
}

/** What a list on a page shows from the first day: the rows the user named. */
export function rowWords(p: Project, content: unknown): string {
  if (!isObject(content) || typeof content["table"] !== "string" || !Array.isArray(content["columns"]) || content["button"] !== undefined) return "";
  const columns = content["columns"] as string[];
  return p.json<Record<string, unknown>[]>(`context/rows/${content["table"]}.json`, []).map((row) => columns.map((c) => row[c]).filter((x) => x !== null && x !== undefined).map((x) => String(x)).join(" ")).join(". ");
}

/** Up to three things the user said that this page does not say yet; what fits the page comes first. */
export function unsaid(p: Project, page: PageSpec, next: unknown): string[] {
  const here = facts([...page.sections.map((s) => wordsIn(p.content(page.name, s.id) ?? {})), wordsIn(next)].join(" ")), about = page.name.slice(0, 5);
  return p.notes.split(/(?<=[\p{L}\d)][.!?])\s+(?=\p{Lu})|\n/u).map((x) => x.trim()).filter((x) => { const mine = [...facts(x)]; return x.length >= 30 && x.length <= 300 && mine.length >= 3 && mine.filter((f) => here.has(f)).length < mine.length / 2; })
    .map((x, i) => ({ x, by: x.toLowerCase().includes(about) ? i : i + 1000 })).sort((a, b) => a.by - b.by).slice(0, 3).map(({ x }) => x);
}

export const PRICE = /(?:[$€£₹]|\b(?:AED|USD|EUR|GBP|SAR|INR|Dhs?)\.?)\s?(\d[\d.,]*\d|\d)|(?<![\d.])(\d[\d.,]*\d|\d)\s?(?:[$€£₹]|(?:AED|USD|EUR|GBP|SAR|INR|dirhams?|dollars?|euros?)\b)/gi;
/** Sentences of the user with a price that stands nowhere on the site. */
export function lostPrices(p: Project): string[] {
  const bare = (x: string): string => x.replace(/,(?=\d{3})/g, "");
  const site = bare(p.pages.flatMap((page) => page.sections.map((s) => `${wordsIn(p.content(page.name, s.id) ?? {})} ${rowWords(p, p.content(page.name, s.id))}`)).join(" "));
  return p.notes.split(/(?<=[.!?])\s+(?=\p{Lu})|\n/u).filter((text) => [...text.matchAll(PRICE)].some(([, a, b]) => !new RegExp(`(?<![\\d.])${bare((a ?? b)!).replace(/\./g, "\\.")}(?!\\d)`).test(site))).map((x) => x.trim());
}
