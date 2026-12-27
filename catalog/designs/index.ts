// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { clash, type Edge, type Fit, type Move, type Stands } from "./fit.ts";
import { heroOf } from "../heroes.ts";
import { LISTS } from "./lists.ts";
import { MEDIA } from "./media.ts";
import { MORE } from "./more.ts";
import { TRADE_DESIGNS } from "./trades.ts";

// One section, many designs. A design changes how a section looks and moves, never its words, so any of them can be
// swapped at any time. Each one is a file: template/designs/<section>/<name>.scoot. The first one is the section as it is
// in src/views/sections, and has no file of its own.

export interface Design {
  says: string;
  /** made for real pictures; not chosen by itself while there are none */
  photo?: true;
  /** how many items it can show well */
  min?: number; max?: number;
  /** its edges and its movement, see fit.ts. Left out: open, open, still */
  top?: Edge; bottom?: Edge; move?: Move;
}
export type Designs = Record<string, Record<string, Design>>;
export const DESIGNS: Designs = { ...LISTS, ...MEDIA, ...MORE, ...TRADE_DESIGNS };
export const designsOf = (section: string): string[] => (Object.hasOwn(DESIGNS, section) ? Object.keys(DESIGNS[section]!) : []);

const count = (content: Record<string, unknown>): number => ([content["items"], content["plans"], content["groups"], content["names"], content["points"]].find(Array.isArray) as unknown[] | undefined)?.length ?? 1;
/** Whether a design can show these words well. */
export function suits(design: Design, content: Record<string, unknown>, pictures: boolean): boolean {
  const n = count(content);
  return n >= (design.min ?? 0) && n <= (design.max ?? Infinity) && (pictures || design.photo !== true);
}
const CALM: Fit = { top: "open", bottom: "open", move: "still" };
/** How a section stands on the page: its edges and its movement. */
export function fitOf(section: string, style: unknown): Fit {
  if (section === "hero") { const h = heroOf(String(style ?? "")); return { top: "open", bottom: h.media === "edge" || h.place === "cover" || h.place === "bottom" ? "picture" : h.tone === "dark" || h.tone === "main" ? "band" : "open", move: h.extra === "ticker" ? "glide" : "still" }; }
  const d = DESIGNS[section]?.[String(style ?? "")] ?? DESIGNS[section]?.[designsOf(section)[0] ?? ""] ?? PLAIN[section];
  return d === undefined ? CALM : { top: d.top ?? "open", bottom: d.bottom ?? "open", move: d.move ?? "still" };
}
/** Sections with one design only that do not end in calm space. */
const PLAIN: Record<string, Pick<Design, "top" | "bottom" | "move">> = { banner: { top: "band", bottom: "band" } };

/**
 * The design for a section nobody chose one for: one that suits the words, does not clash with its neighbours, and is not on
 * the page yet. The same answers always lead to the same one.
 */
export function designFor(section: string, content: Record<string, unknown>, seed: string, around: { above?: Fit | undefined; below?: Fit | undefined; page: readonly Stands[]; pictures: boolean; still: boolean }): string | null {
  const names = designsOf(section);
  if (names.length === 0) return null;
  const pinned = around.page.filter((s) => s.fit.move === "scroll").length;
  const fit = names.filter((n) => {
    const own = fitOf(section, n);
    // A phone number is not step two of anything.
    if (section === "split" && n === "stay" && /@|\+?\d[\d ()-]{6,}\d/.test(JSON.stringify(content["points"] ?? ""))) return false;
    // Numbers say "first this, then that". What a business offers has no such order; a person can still choose it.
    if (section === "features" && n === "numbers" && names.length > 1) return false;
    return suits(DESIGNS[section]![n]!, content, around.pictures) && !(around.still && own.move !== "still" && own.move !== "swipe") && !(own.move === "scroll" && pinned >= 1)
      && (around.above === undefined || clash(around.above, own) === null) && (around.below === undefined || clash(own, around.below) === null);
  });
  const fresh = fit.filter((n) => !around.page.some((s) => s.design === `${section}/${n}`));
  const from = fresh.length > 0 ? fresh : fit;
  if (from.length === 0) return names[0]!;
  let sum = 7;
  for (const c of `${seed}/${section}`) sum = (sum * 31 + c.codePointAt(0)!) >>> 0;
  return from[sum % from.length]!;
}
export * from "./fit.ts";
