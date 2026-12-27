// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Designs } from "./index.ts";

// Designs for the newer kinds of sections in catalog/kinds.ts.

export const MORE = {
  tabs: {
    top: { says: "the tabs in a row above the words" },
    side: { says: "the tabs in a column on the left, the words beside them" },
  },
  beforeafter: {
    pair: { says: "the two pictures side by side" },
    slider: { says: "one picture over the other, with a line to pull across", photo: true },
    over: { says: "the picture from before small, on the corner of the new one" },
  },
  video: {
    wide: { says: "one large video below the title" },
    beside: { says: "the video next to the words" },
  },
  countdown: {
    quiet: { says: "a card with the date and the days, hours and minutes left" },
    band: { says: "a coloured band with the number of days in very large type", top: "band", bottom: "band" },
  },
  logos: {
    row: { says: "the logos in even boxes" },
    slider: { says: "the logos glide past without an end", min: 4, move: "glide" },
    lines: { says: "a board of logos with thin lines between" },
  },
  products: {
    cards: { says: "cards side by side, each with a large picture" },
    rail: { says: "a row of cards to swipe or step through", min: 4, move: "swipe" },
    rows: { says: "a list with small pictures, the price on the right" },
    lead: { says: "the first thing large, the others in small cards below" },
  },
  places: {
    cards: { says: "a card for each branch" },
    lines: { says: "one line for each branch, like an address book" },
    tiles: { says: "a numbered tile for each branch with large names" },
  },
  posts: {
    cards: { says: "cards side by side, the date on top" },
    lines: { says: "one below the other, with the date on the left" },
    lead: { says: "the newest one large on the left, older ones beside it" },
  },
  events: {
    lines: { says: "a calm list, the date on the left and the button on the right" },
    tickets: { says: "each date as a ticket with a torn edge", min: 2 },
    cards: { says: "a card for each date with the day on a coloured head" },
  },
  awards: {
    medals: { says: "a round badge above each prize, side by side" },
    lines: { says: "a list with the year in large type" },
    frames: { says: "each prize as a framed certificate" },
  },
  promise: {
    seal: { says: "a seal beside the words, in a card" },
    band: { says: "a dark band with large words in the middle", top: "band", bottom: "band" },
  },
  process: {
    zigzag: { says: "picture and words change sides from step to step" },
    cards: { says: "a picture card for each step, side by side" },
  },
  owner: {
    side: { says: "a tall photo with the words beside it" },
    letter: { says: "like a letter, signed at the end with a small round photo" },
  },
  area: {
    tags: { says: "the names as small tags beside the title" },
    words: { says: "the names in large words, one after the other" },
  },
} satisfies Designs;
