// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Designs } from "./index.ts";

// Designs for the sections of one sort of business in catalog/trades.ts.

export const TRADE_DESIGNS = {
  amenities: {
    list: { says: "icons in rounded boxes with a word beside them" },
    signs: { says: "a board of large signs that touch each other" },
  },
  rooms: {
    cards: { says: "two wide cards in a row, the picture on top" },
    wide: { says: "large rows, the picture once on the left and once on the right" },
  },
  classes: {
    week: { says: "the day on the left, its classes on the right" },
    days: { says: "a card for each day with a coloured head" },
  },
  courses: {
    cards: { says: "a card for each course" },
    lines: { says: "numbered lines with the price at the end" },
  },
  packages: {
    cards: { says: "a card for each set with what is inside" },
    sheets: { says: "wide rows, the name on a coloured ground" },
  },
  services: {
    lines: { says: "a line for each service, the price on the right" },
    tiles: { says: "small cards side by side" },
  },
  jobs: {
    cards: { says: "wide cards with a button at the end" },
    side: { says: "the title on the left, the jobs in large type on the right" },
  },
  solutions: {
    pairs: { says: "the problem on the left, the answer on the right" },
    talk: { says: "as a chat: the customer asks, you answer" },
  },
  recipe: {
    table: { says: "picture and list on the left, the steps on the right" },
    card: { says: "a framed recipe card in the middle" },
  },
  cases: {
    rows: { says: "large rows with a picture and the result marked" },
    cards: { says: "cards with the result at the bottom" },
  },
  portfolio: {
    grid: { says: "tall pictures side by side" },
    mixed: { says: "wide and narrow pictures in turns" },
  },
  press: {
    cards: { says: "cards with the name of the paper below" },
    lines: { says: "the paper in large type, its words beside it" },
  },
  rating: {
    card: { says: "a card with the score and the stars" },
    band: { says: "a dark band with a very large score", top: "band", bottom: "band" },
  },
  notice: {
    box: { says: "a box with a strong frame and a sign" },
    line: { says: "a thick line on the left, without a box" },
  },
  rules: {
    numbers: { says: "numbered in two columns" },
    sheet: { says: "a framed sheet, like on a wall" },
  },
  bring: {
    cards: { says: "two cards side by side" },
    bags: { says: "two bags with handles, packed with the list" },
  },
  itinerary: {
    line: { says: "a line down the page with a dot for each day" },
    days: { says: "a row of cards to swipe or step through", min: 3, move: "swipe" },
  },
  directions: {
    side: { says: "the title on the left, the ways on the right" },
    cards: { says: "a card for each way to get here" },
  },
  delivery: {
    list: { says: "a list with a small truck and the charge on the right" },
    zones: { says: "a card for each place with a large price" },
  },
  payment: {
    card: { says: "a card with the ways to pay as small signs" },
    line: { says: "all ways to pay in one calm line" },
  },
  glossary: {
    columns: { says: "two columns with thin lines" },
    side: { says: "a large first letter in front of each word" },
  },
  seasons: {
    cards: { says: "a card for each season with small labels" },
    year: { says: "a line for each season in large type" },
  },
  holidays: {
    side: { says: "the title on the left, the days on the right" },
    tiles: { says: "a tile for each day with the time in large type" },
  },
  spaces: {
    cards: { says: "cards with a picture on top" },
    lines: { says: "a line for each hall with its picture in front" },
  },
  fleet: {
    cards: { says: "cards with a wide picture on top" },
    row: { says: "a row of large pictures to swipe or step through", min: 3, move: "swipe" },
  },
  properties: {
    cards: { says: "cards with the price above the name" },
    lead: { says: "the first home large, the others below it in two columns" },
  },
  experts: {
    cards: { says: "cards with a round portrait" },
    tall: { says: "tall portraits side by side" },
  },
  urgent: {
    card: { says: "a coloured card with the number in large type" },
    band: { says: "a dark band with the number as a button", top: "band", bottom: "band" },
  },
  donate: {
    cards: { says: "a card for each amount" },
    lines: { says: "a line for each amount, the title on the left" },
  },
  goals: {
    cards: { says: "a card with a bar for each goal" },
    large: { says: "the share that is reached in very large type" },
  },
  special: {
    picture: { says: "a card with the picture on the left" },
    ticket: { says: "a ticket with a dashed edge, without a picture" },
  },
  care: {
    cards: { says: "two cards, one for do and one for do not" },
    label: { says: "a sewn-in label with both lists" },
  },
  materials: {
    pictures: { says: "square pictures side by side" },
    round: { says: "round pictures with the words beside them" },
  },
  updates: {
    lines: { says: "the date on the left, the changes on the right" },
    cards: { says: "two columns of cards" },
  },
  roadmap: {
    board: { says: "columns with small cards, like on a wall" },
    path: { says: "numbered steps, one below the other" },
  },
  rewards: {
    cards: { says: "a card for each level" },
    climb: { says: "cards that get taller from level to level" },
  },
  social: {
    cards: { says: "a card for each network" },
    words: { says: "the names of the networks in large type" },
  },
  values: {
    lines: { says: "large words with a coloured line on the left" },
    blocks: { says: "tall coloured blocks side by side" },
  },
  chart: {
    bars: { says: "bars from left to right" },
    towers: { says: "towers side by side, the highest number the tallest" },
  },
  levels: {
    cards: { says: "numbered cards, one below the other" },
    ladder: { says: "cards that move to the right from level to level" },
  },
  lineup: {
    photos: { says: "square photos with the names below" },
    poster: { says: "only names, the first ones the largest, like on a poster" },
  },
  agenda: {
    side: { says: "the title on the left, the hours on the right" },
    cards: { says: "a card for each hour" },
  },
} satisfies Designs;
