// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Designs } from "./index.ts";

// Designs for sections that are lists of words.

export const LISTS = {
  features: {
    cards: { says: "cards side by side" },
    icons: { says: "icons in circles with words under them, without cards" },
    numbers: { says: "large numbers, each under a line" },
    zigzag: { says: "large rows with artwork, once on the left and once on the right", max: 4 },
    lines: { says: "one large line for each point; a coloured line runs under it when you point at it", move: "play" },
    spotlight: { says: "one frame with thin lines, and a soft light that follows the mouse", move: "play" },
    fan: { says: "cards held like a hand of playing cards; the one you point at stands up", max: 5, move: "play" },
    stack: { says: "large cards that pile up on each other while you scroll", bottom: "pile", move: "scroll" },
    rail: { says: "a row of cards to swipe or step through", min: 4, move: "swipe" },
  },
  steps: {
    row: { says: "the steps side by side with a dotted line between them" },
    stairs: { says: "cards that go down like stairs, one for each step" },
    line: { says: "one below the other, with a line that fills while you scroll", move: "scroll" },
    side: { says: "the title stays in place on the left while the steps pass by", move: "scroll" },
  },
  pricing: {
    cards: { says: "one card for each plan" },
    rows: { says: "a plain list, one wide row for each plan" },
    joined: { says: "plans that touch each other, and one stands out in the main colour", min: 2 },
    wide: { says: "one wide card: the price on the dark side, what you get on the other", max: 1 },
  },
  stats: {
    band: { says: "a dark band from side to side with a card for each number", top: "band", bottom: "band" },
    plain: { says: "large numbers beside a thin line, without cards" },
    lead: { says: "the first number very large with artwork, the others next to it" },
    rings: { says: "each number in a ring that closes once", move: "play" },
    roll: { says: "one coloured card where the digits roll to their place once", move: "play" },
  },
  bento: {
    boxes: { says: "boxes of different widths, two of them coloured" },
    tall: { says: "one tall box with artwork, the smaller ones next to it" },
    crop: { says: "two large boxes, then smaller ones, each with a large icon cut off at the corner" },
  },
  links: {
    cards: { says: "a card with an icon for each page" },
    posters: { says: "artwork on top, the words below it" },
    arrows: { says: "large lines, each with a round arrow at the end" },
    doors: { says: "tall coloured doors side by side; the one you point at opens wide", min: 3, move: "play" },
  },
  checklist: {
    card: { says: "one card with the title on the left and the list on the right" },
    columns: { says: "two columns with thin lines, without a card" },
    paper: { says: "a sheet of paper with boxes that are ticked one after the other", move: "play" },
  },
  timeline: {
    side: { says: "a line on the left with a dot for each date" },
    years: { says: "large dates on the left, the story on the right" },
    middle: { says: "a line in the middle, the story left and right of it", min: 3 },
    road: { says: "a road from left to right to swipe or step through", min: 4, move: "swipe" },
  },
  compare: {
    cards: { says: "two cards side by side, the better one coloured" },
    front: { says: "the better side is larger and lies in front of the other one" },
    sheet: { says: "two plain lists with a line between them, without cards" },
  },
  hours: {
    card: { says: "the title on the left, a card with the hours on the right" },
    today: { says: "a list in the middle of the page with today marked in colour" },
    tiles: { says: "a tile for each line with the time in large letters", max: 4 },
  },
  menu: {
    columns: { says: "two columns with dots between the name and the price" },
    rows: { says: "the name of each group on the left, its list on the right" },
    printed: { says: "a framed sheet with everything in the middle, like a menu on the table" },
    cards: { says: "a small card for each thing" },
  },
  cta: {
    card: { says: "a large coloured card with everything in the middle" },
    band: { says: "a slim coloured band from side to side, the button on the right", top: "band", bottom: "band" },
    split: { says: "a dark card with artwork on one side" },
    giant: { says: "the words as large as the page, with a line and the button below" },
    glow: { says: "a card with a coloured edge and a light that runs around it once", move: "play" },
  },
} satisfies Designs;
