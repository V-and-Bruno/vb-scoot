// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Designs } from "./index.ts";

// Designs for sections about people and pictures, and for single sentences.

export const MEDIA = {
  gallery: {
    grid: { says: "equal squares side by side" },
    bricks: { says: "pictures of different heights, fitted like a wall of bricks", min: 4 },
    large: { says: "rows of pictures that open large when you press them", min: 3 },
    stage: { says: "one big picture with small ones below to choose from", min: 3, move: "swipe" },
    flow: { says: "the middle picture faces you, the others turn away", min: 4, move: "swipe" },
    strip: { says: "a strip of pictures that glides past from side to side", min: 4, move: "glide" },
    pile: { says: "printed photos lying loosely on a table", min: 3, max: 8, move: "play" },
    zoom: { says: "one picture grows until it fills the screen while you scroll", min: 3, max: 7, bottom: "picture", move: "scroll" },
    steps: { says: "two columns, the right one a little lower" },
    frames: { says: "pictures in wide frames, like on a wall" },
  },
  split: {
    beside: { says: "the text next to a picture" },
    overlap: { says: "a card with the text lies over the edge of a large picture" },
    frame: { says: "a tall picture with a thin frame moved to the side" },
    half: { says: "the picture fills one half, up to the edge of the screen", photo: true, top: "picture", bottom: "picture" },
    cover: { says: "the text stands on a wide picture that is made darker", photo: true, top: "picture", bottom: "picture" },
    stay: { says: "the picture stays in place while the points pass by", min: 3, move: "scroll" },
    above: { says: "a wide picture above, the words in two columns below" },
    window: { says: "the picture in a tall arch beside the words" },
  },
  testimonials: {
    cards: { says: "quotes in cards side by side" },
    lines: { says: "names on the left, large quotes on the right, thin lines between" },
    wall: { says: "quotes of different sizes, fitted together, the first in colour", min: 3 },
    one: { says: "one large quote at a time; press a name to see the next", min: 2, move: "swipe" },
    deck: { says: "a pile of cards to flip through", min: 3, move: "swipe" },
    rows: { says: "two rows of quotes that glide in opposite ways", min: 4, move: "glide" },
    lead: { says: "the first quote very large, the others small below it" },
    talk: { says: "speech bubbles with the name below each one" },
  },
  team: {
    cards: { says: "a picture of each person with the name below" },
    round: { says: "round portraits in the middle of the page" },
    wide: { says: "wide cards with the portrait on the left" },
    names: { says: "a list of large names; the portrait appears under the pointer", min: 3, move: "play" },
    tall: { says: "tall portraits with the name written on them" },
    list: { says: "a calm list with small portraits, the title on the left" },
  },
  partners: {
    row: { says: "the names in a quiet row" },
    slider: { says: "the names glide past without an end", min: 4, top: "band", bottom: "band", move: "glide" },
    rows: { says: "two rows of names that glide in opposite ways", min: 6, move: "glide" },
    grid: { says: "each name in a box, with thin lines between", min: 4 },
    pills: { says: "each name in a small round label" },
    words: { says: "the names in large letters, one after the other" },
  },
  faq: {
    fold: { says: "questions that open when you press them" },
    columns: { says: "all answers open, in two columns" },
    side: { says: "the title stays on the left while the questions pass by", min: 3, move: "scroll" },
    talk: { says: "questions and answers as a chat with speech bubbles", max: 6 },
    cards: { says: "a card for each question, all answers open" },
  },
  contact: {
    cards: { says: "a card for each way to get in touch" },
    lines: { says: "the title on the left, large lines on the right" },
    call: { says: "the phone number in very large letters" },
    dark: { says: "a dark band with the title on one side and the details on the other", top: "band", bottom: "band" },
    center: { says: "everything in the middle in large letters" },
    tiles: { says: "large tiles to press, the first one coloured" },
  },
  banner: {
    bar: { says: "a coloured bar from side to side", top: "band", bottom: "band" },
    pill: { says: "a slim rounded label in the middle" },
    ticker: { says: "the news glides past without an end", top: "band", bottom: "band", move: "glide" },
    card: { says: "a card with the news on the left and its link on the right" },
  },
  highlight: {
    band: { says: "the sentence in the middle of a dark band", top: "band", bottom: "band" },
    marker: { says: "the last words are underlined with a thick marker" },
    giant: { says: "the sentence in giant letters across the page" },
    quote: { says: "the sentence with a large quote mark on the main colour", top: "band", bottom: "band" },
    light: { says: "the words light up one after the other while you scroll", move: "scroll" },
    frame: { says: "the sentence between two thick lines" },
    side: { says: "small words on the left, the sentence large on the right" },
  },
  text: {
    plain: { says: "a title with the text below it" },
    letter: { says: "a narrow column that starts with a big first letter" },
    side: { says: "the title on the left, the text on the right" },
    columns: { says: "the text in two columns, as in a newspaper" },
    sheet: { says: "a framed sheet of paper in the middle" },
  },
} satisfies Designs;
