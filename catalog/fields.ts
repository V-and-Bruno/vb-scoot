// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { LookName } from "./index.ts";

// How the fields of a form look: drop-downs, choices (pick one of a few) and checkboxes (yes or no).
// One setting each for the whole site: vbs set dropdowns pill · vbs set choices cards · vbs set checks switch
// They are the browser's own fields in the colours and corners of the site, so the keyboard, screen readers and pages
// without JavaScript all work. How it works: <html data-dropdowns="pill"> and so on. CSS: template/effects/fields.css.

export const FIELDS = {
  dropdowns: { says: "how a drop-down in a form looks", all: {
    box: "a calm box with a fine border",
    line: "only a line below, like on paper",
    soft: "filled with a soft colour, without a border",
    pill: "fully round",
    split: "the arrow sits in a coloured block at the end",
    badge: "the arrow sits in a small coloured circle",
    block: "a strong border with a solid shadow",
    tint: "a breath of the main colour",
    raised: "it floats on a soft shadow",
    double: "two fine lines around it",
    inset: "pressed into the page",
    edge: "a coloured bar at the start",
    corners: "two round corners and two sharp ones",
  } },
  choices: { says: "how people pick one of a few things in a form", all: {
    dots: "small circles with a dot",
    rings: "circles that turn into a thick ring",
    cards: "every choice is a card with a circle",
    tiles: "tiles that fill with the main colour",
    pills: "round labels in a row",
    segments: "one bar with a part for every choice",
    ticks: "cards that get a tick in the corner",
    tabs: "words with a line below the chosen one",
  } },
  checks: { says: "how a yes or no looks in a form", all: {
    tick: "a square box with a tick",
    round: "a circle with a tick",
    switch: "a switch that slides over",
    slim: "a thin switch with a large knob",
    square: "a small square that fills the box",
    outline: "a tick drawn in the main colour, the box stays empty",
    card: "the whole row is a card",
  } },
} as const satisfies Record<string, { says: string; all: Record<string, string> }>;
export type FieldKind = keyof typeof FIELDS;
export const FIELD_KINDS = Object.keys(FIELDS) as FieldKind[];
export type FieldStyle = { [K in FieldKind]: keyof (typeof FIELDS)[K]["all"] };
/** What goes with each look, as long as nobody chose something else. */
export const FIELDS_FOR: Record<LookName, FieldStyle> = {
  clean: { dropdowns: "box", choices: "cards", checks: "tick" },
  warm: { dropdowns: "soft", choices: "tiles", checks: "round" },
  bold: { dropdowns: "block", choices: "segments", checks: "square" },
  tech: { dropdowns: "split", choices: "ticks", checks: "switch" },
  elegant: { dropdowns: "line", choices: "tabs", checks: "outline" },
  round: { dropdowns: "pill", choices: "pills", checks: "switch" },
  studio: { dropdowns: "badge", choices: "rings", checks: "slim" },
  paper: { dropdowns: "double", choices: "dots", checks: "card" },
};
/** The fields of a site: what was chosen by hand, else what goes with its look. */
export function fieldsOf(c: { look: string } & Record<FieldKind, string | null>): Record<FieldKind, string> {
  const fit = FIELDS_FOR[c.look as LookName] ?? FIELDS_FOR.clean;
  return Object.fromEntries(FIELD_KINDS.map((k) => [k, c[k] ?? fit[k]])) as Record<FieldKind, string>;
}

// Choices that stand side by side must fit on one line, or words break and boxes grow uneven. So the room is worked out:
// a form is about 478 px wide inside, a card needs 66 px besides its words, and a letter is about 8.2 px.
const INSIDE = 478, AROUND = 66, LETTER = 8.2, GAP = 8;
/** The longest word that still stands on one line when this many choices share a row. Four share two rows of two. */
export const lettersBeside = (count: number): number => { const row = count === 4 ? 2 : count === 6 ? 3 : count; return Math.max(0, Math.floor(((INSIDE - GAP * (row - 1)) / row - AROUND) / LETTER)); };
/** The steps of width in fields.css: up to 6, 10, 14 and 20 letters. Anything longer, or with more to say, gets a row of its own. */
export function sizeOfChoices(options: readonly { label: string; detail?: string | undefined }[]): 1 | 2 | 3 | 4 | 5 {
  const longest = Math.max(0, ...options.map((o) => o.label.length));
  return options.some((o) => o.detail) || longest > 20 ? 5 : longest > 14 ? 4 : longest > 10 ? 3 : longest > 6 ? 2 : 1;
}
