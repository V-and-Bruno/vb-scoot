// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

// Which designs can stand next to each other. Nobody rates pairs of designs: each design says what its top edge and its
// bottom edge are and how it moves, and the small table below decides. A new design is covered as soon as it says that.

export const EDGES = {
  open: "ends in calm space, on the ground of the page",
  band: "a coloured band from side to side",
  picture: "a picture from side to side",
  pile: "cards that stay in place while the page moves on",
  over: "a part that hangs over the edge",
} as const;
export type Edge = keyof typeof EDGES;

/** How a design moves. Two of the same kind in a row look like a mistake. */
export const MOVES = {
  still: "nothing moves by itself",
  glide: "it glides past without an end",
  swipe: "a row to swipe or step through",
  scroll: "it moves with the page while you scroll",
  play: "it changes by itself or when you point at it",
} as const;
export type Move = keyof typeof MOVES;

/** The bottom of the upper section (rows) meets the top of the lower one. What is not here fits. */
export const CLASHES: Partial<Record<Edge, Partial<Record<Edge, string>>>> = {
  band: { band: "two coloured bands touch and look like one" },
  picture: { picture: "two pictures touch, with nothing to rest on between them", over: "the hanging part covers the picture" },
  pile: { over: "the hanging part slides under the cards that stay in place", pile: "one pile runs into the next", picture: "the picture slides over the cards that are still in place" },
  over: { band: "the hanging part cuts into the coloured band", picture: "the hanging part covers the picture", over: "two hanging parts meet", pile: "the hanging part covers the first card" },
};

export interface Fit { top: Edge; bottom: Edge; move: Move }
export interface Stands { id: string; design: string; fit: Fit }
export interface Clash { upper: string; lower: string; why: string }
/** Why two neighbours do not go together, or null. */
export function clash(upper: Fit, lower: Fit): string | null {
  const edge = CLASHES[upper.bottom]?.[lower.top];
  if (edge !== undefined) return edge;
  return upper.move !== "still" && upper.move === lower.move ? `both do the same: ${MOVES[upper.move]}` : null;
}
/** Everything on a page that does not go together, from top to bottom. */
export function clashes(page: readonly Stands[]): Clash[] {
  const out: Clash[] = [];
  page.forEach((s, i) => {
    const above = page[i - 1];
    if (above === undefined) return;
    const why = clash(above.fit, s.fit);
    if (why !== null) out.push({ upper: above.id, lower: s.id, why });
  });
  // Scrolling is taken over once, or the page feels stuck.
  const piles = page.filter((s) => s.fit.move === "scroll");
  for (const s of piles.slice(2)) if (!out.some((c) => c.lower === s.id)) out.push({ upper: piles[1]!.id, lower: s.id, why: "a third section on this page moves with the scrolling, which makes the page feel stuck" });
  return out;
}
