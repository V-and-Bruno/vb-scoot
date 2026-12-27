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
    side: { says: "the title on the left, a list with icons on the right" },
    board: { says: "one board, its fields divided by thin lines" },
    lead: { says: "the first point large and coloured, the others in a list beside it" },
  },
  steps: {
    row: { says: "the steps side by side with a dotted line between them" },
    stairs: { says: "cards that go down like stairs, one for each step" },
    line: { says: "one below the other, with a line that fills while you scroll", move: "scroll" },
    side: { says: "the title stays in place on the left while the steps pass by", move: "scroll" },
    cards: { says: "cards with a very large number in the corner" },
    walk: { says: "a row of steps to swipe or step through", min: 4, move: "swipe" },
    arrows: { says: "coloured boxes that lead from one to the next" },
  },
  pricing: {
    cards: { says: "one card for each plan" },
    rows: { says: "a plain list, one wide row for each plan" },
    joined: { says: "plans that touch each other, and one stands out in the main colour", min: 2 },
    wide: { says: "one wide card: the price on the dark side, what you get on the other", max: 1 },
    columns: { says: "plans side by side with only a line between them" },
    night: { says: "plans in cards on a dark band", top: "band", bottom: "band" },
  },
  stats: {
    band: { says: "a dark band from side to side with a card for each number", top: "band", bottom: "band" },
    plain: { says: "large numbers beside a thin line, without cards" },
    lead: { says: "the first number very large with artwork, the others next to it" },
    rings: { says: "each number in a ring that closes once", move: "play" },
    roll: { says: "one coloured card where the digits roll to their place once", move: "play" },
    tiles: { says: "coloured tiles in turns" },
    side: { says: "the title on the left, a line for each number on the right" },
  },
  bento: {
    boxes: { says: "boxes of different widths, two of them coloured" },
    tall: { says: "one tall box with artwork, the smaller ones next to it" },
    crop: { says: "two large boxes, then smaller ones, each with a large icon cut off at the corner" },
    wide: { says: "one wide coloured box on top, the others below it" },
  },
  links: {
    cards: { says: "a card with an icon for each page" },
    posters: { says: "artwork on top, the words below it" },
    arrows: { says: "large lines, each with a round arrow at the end" },
    doors: { says: "tall coloured doors side by side; the one you point at opens wide", min: 3, move: "play" },
    tiles: { says: "tall tiles with a large icon, the words at the bottom" },
    side: { says: "the title on the left, a list of links on the right" },
  },
  checklist: {
    card: { says: "one card with the title on the left and the list on the right" },
    columns: { says: "two columns with thin lines, without a card" },
    paper: { says: "a sheet of paper with boxes that are ticked one after the other", move: "play" },
    night: { says: "a dark band with the list in two columns", top: "band", bottom: "band" },
    labels: { says: "each point as a label with a check mark" },
  },
  timeline: {
    side: { says: "a line on the left with a dot for each date" },
    years: { says: "large dates on the left, the story on the right" },
    middle: { says: "a line in the middle, the story left and right of it", min: 3 },
    road: { says: "a road from left to right to swipe or step through", min: 4, move: "swipe" },
    cards: { says: "a card for each date, side by side" },
  },
  compare: {
    cards: { says: "two cards side by side, the better one coloured" },
    front: { says: "the better side is larger and lies in front of the other one" },
    sheet: { says: "two plain lists with a line between them, without cards" },
    stack: { says: "one below the other, with an arrow to the better one" },
  },
  hours: {
    card: { says: "the title on the left, a card with the hours on the right" },
    today: { says: "a list in the middle of the page with today marked in colour" },
    tiles: { says: "a tile for each line with the time in large letters", max: 4 },
    night: { says: "a dark band with the hours in large type", top: "band", bottom: "band" },
  },
  menu: {
    columns: { says: "two columns with dots between the name and the price" },
    rows: { says: "the name of each group on the left, its list on the right" },
    printed: { says: "a framed sheet with everything in the middle, like a menu on the table" },
    cards: { says: "a small card for each thing" },
    boards: { says: "a dark board for each group, like on a kitchen wall" },
    side: { says: "the title on the left, everything in one list on the right" },
  },
  cta: {
    card: { says: "a large coloured card with everything in the middle" },
    band: { says: "a slim coloured band from side to side, the button on the right", top: "band", bottom: "band" },
    split: { says: "a dark card with artwork on one side" },
    giant: { says: "the words as large as the page, with a line and the button below" },
    glow: { says: "a card with a coloured edge and a light that runs around it once", move: "play" },
    plain: { says: "large words in the middle, without a card" },
    frame: { says: "a thick frame around the words, the button on the right" },
    night: { says: "a dark band from side to side, everything in the middle", top: "band", bottom: "band" },
  },
} satisfies Designs;
