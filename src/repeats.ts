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
const MAY = new Set(["hero", "cta", "banner", "contact", "message", "form", "records", "menu", "gallery", "video", "logos", "highlight"]);
export interface Repeat { id: string; of: string }
/** Sections whose words nearly all stand in one other section of the page. The later and shorter one is named. */
export function repeats(p: Project, page: PageSpec): Repeat[] {
  const all = page.sections.map((s) => ({ id: s.id, may: MAY.has(s.section), facts: facts(wordsIn(p.content(page.name, s.id) ?? {})) }));
  const out: Repeat[] = [];
  all.forEach((s, i) => {
    if (s.may || s.facts.size < 6) return;
    const of = all.find((x, n) => n !== i && x.facts.size >= s.facts.size && (n < i || x.facts.size > s.facts.size) && !out.some((o) => o.id === x.id) && [...s.facts].filter((f) => x.facts.has(f)).length >= s.facts.size * 0.75);
    if (of !== undefined) out.push({ id: s.id, of: of.id });
  });
  return out;
}

const PRICE = /(?:[$€£₹]|\b(?:AED|USD|EUR|GBP|SAR|INR|Dhs?)\.?)\s?(\d[\d.,]*\d|\d)|(?<![\d.])(\d[\d.,]*\d|\d)\s?(?:[$€£₹]|(?:AED|USD|EUR|GBP|SAR|INR|dirhams?|dollars?|euros?)\b)/gi;
/** Sentences of the user with a price that stands nowhere on the site. */
export function lostPrices(p: Project): string[] {
  const bare = (x: string): string => x.replace(/,(?=\d{3})/g, "");
  const site = bare(p.pages.flatMap((page) => page.sections.map((s) => wordsIn(p.content(page.name, s.id) ?? {}))).join(" "));
  return p.notes.split(/(?<=[.!?])\s+(?=\p{Lu})|\n/u).filter((text) => [...text.matchAll(PRICE)].some(([, a, b]) => !new RegExp(`(?<![\\d.])${bare((a ?? b)!).replace(/\./g, "\\.")}(?!\\d)`).test(site))).map((x) => x.trim());
}
