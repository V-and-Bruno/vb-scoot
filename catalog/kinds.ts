// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { SectionKind } from "./index.ts";
import { LIKELY_TRADES, TRADES } from "./trades.ts";

// Newer kinds of sections. Same rules as in index.ts: `says` is what a model reads when it chooses, `facts` marks what must
// come from the user. Every one of them has an entry in LIKELY as well, so the list a model chooses from stays short.

const title = { type: "text", max: 80 } as const;
const intro = { type: "text", max: 220, optional: true } as const;
const action = { type: "link", optional: true } as const;
const points = { type: "words", min: 2, max: 5, each: 80, optional: true } as const;

export const KINDS = {
  tabs: { says: "two to five topics behind tabs, one shown at a time", shape: { title, text: intro, items: { type: "list", min: 2, max: 5, of: { name: { type: "text", max: 24, hint: "one to three words for the tab" }, text: { type: "text", max: 400 }, points, image: { type: "image", optional: true } } } } },
  beforeafter: { says: "two pictures of one thing: before and after the work", facts: true, shape: { title, text: intro, image: { type: "image", hint: "how it was before" }, image2: { type: "image", hint: "how it is now" } } },
  video: { says: "one video with a play button", facts: true, shape: { title, text: intro, video: { type: "text", max: 200, hint: "a file in the folder public, such as /tour.mp4, or an https address" }, image: { type: "image", optional: true, hint: "shown before the video plays" } } },
  countdown: { says: "the days left until one date, such as an opening", facts: true, shape: { title, text: intro, day: { type: "text", max: 20, hint: "such as 14 March 2027" }, time: { type: "text", max: 5, optional: true, hint: "such as 18:00" }, after: { type: "text", max: 80, optional: true, hint: "shown when the day has come" }, action } },
  logos: { says: "pictures of logos of partners or clients", facts: true, shape: { title: { ...title, optional: true }, items: { type: "list", min: 3, max: 12, of: { image: { type: "image" } } } } },
  products: { says: "things to buy, as cards with picture, price and button", facts: true, shape: { title, text: intro, items: { type: "list", min: 2, max: 9, of: { name: { type: "text", max: 50 }, price: { type: "text", max: 20, optional: true }, text: { type: "text", max: 100, optional: true }, image: { type: "image", optional: true }, action } } } },
  places: { says: "several branches, each with its own address and phone", facts: true, shape: { title, text: intro, items: { type: "list", min: 2, max: 8, of: { name: { type: "text", max: 40 }, address: { type: "text", max: 160 }, phone: { type: "text", max: 30, optional: true }, hours: { type: "text", max: 80, optional: true } } } } },
  posts: { says: "short news items, each with its date", facts: true, shape: { title, text: intro, items: { type: "list", min: 1, max: 6, of: { when: { type: "text", max: 24, hint: "the date" }, title: { type: "text", max: 70 }, text: { type: "text", max: 240 }, action } } } },
  events: { says: "what is coming up: dates of classes, talks or markets", facts: true, shape: { title, text: intro, items: { type: "list", min: 1, max: 8, of: { when: { type: "text", max: 32, hint: "the date or the day" }, title: { type: "text", max: 60 }, text: { type: "text", max: 140, optional: true }, place: { type: "text", max: 60, optional: true }, action } } } },
  awards: { says: "prizes and certificates, with who gave them", facts: true, shape: { title, text: intro, items: { type: "list", min: 1, max: 6, of: { title: { type: "text", max: 60 }, from: { type: "text", max: 60, optional: true, hint: "who gave it" }, year: { type: "text", max: 12, optional: true } } } } },
  promise: { says: "a guarantee the user gives, such as free repairs", facts: true, shape: { title, text: { type: "text", max: 300 }, points: { ...points, max: 4 }, action } },
  process: { says: "how something is made, each step with its own picture", shape: { title, text: intro, items: { type: "list", min: 2, max: 5, of: { title: { type: "text", max: 40 }, text: { type: "text", max: 200 }, image: { type: "image", optional: true } } } } },
  owner: { says: "a personal word from the owner, with a photo", facts: true, shape: { title: { ...title, optional: true }, quote: { type: "text", max: 400, hint: "copied exactly from what the user said" }, name: { type: "text", max: 40 }, role: { type: "text", max: 50, optional: true }, image: { type: "image", optional: true } } },
  area: { says: "the towns or districts you deliver to or work in", facts: true, shape: { title, text: intro, names: { type: "words", min: 2, max: 20, each: 40 }, action } },
  specs: { says: "a table of sizes, measures or technical details", facts: true, shape: { title, text: intro, heads: { type: "words", min: 2, max: 5, each: 24, hint: "the names of the columns" }, rows: { type: "list", min: 1, max: 12, of: { cells: { type: "words", min: 2, max: 5, each: 40, hint: "one for each column" } } } } },
  download: { says: "files to download, such as a price list as PDF", facts: true, shape: { title, text: intro, items: { type: "list", min: 1, max: 5, of: { title: { type: "text", max: 60 }, text: { type: "text", max: 120, optional: true }, file: { type: "text", max: 120, hint: "a file in the folder public, such as /prices.pdf" } } } } },
  ...TRADES,
} as const satisfies Record<string, SectionKind>;
export type KindName = keyof typeof KINDS;

/**
 * What the notes must mention before a kind is offered. The kinds mentioned most often come first when there are too many.
 * null: not a matter of words but of what is there: a video, a file, a date that is still to come. See #likely in src/guide.ts.
 */
export const LIKELY: Record<KindName, RegExp | null> = {
  tabs: /\btabs?\b|\bprogram(?:me)?s\b|\bdepartments\b|\blevels\b|\bcourses\b|\bcategories\b/gi,
  beforeafter: /\bbefore[ -](?:and|&|\/)[ -]?after\b|\brenovat\w*|\brestor(?:e|es|ing|ation)\b|\bmakeovers?\b|\bdetailing\b|\blandscap\w*|\brefurbish\w*/gi,
  video: null,
  countdown: null,
  logos: /\blogos\b|\bpartners?\b|\bclients?\b|\bbrands\b|\bsponsors?\b/gi,
  products: /\bproducts?\b|\bshop\b|\bstore\b|\bsell(?:s|ing)?\b|\bfor sale\b|\bbuy\b/gi,
  places: /\bbranch(?:es)?\b|\blocations\b|\boutlets\b|\b(?:two|three|four|five|six|2|3|4|5|6) (?:\w+ )?(?:shops|stores|clinics|cafes|cafés|restaurants|offices|places|studios|gyms|salons)\b/gi,
  posts: /\bnews\b|\bblog\b|\bannounce\w*/gi,
  events: /\bevents?\b|\bworkshops?\b|\bconcerts?\b|\bfestivals?\b(?! city)|\bexhibitions?\b|\bwebinars?\b|\btalks\b/gi,
  awards: /\bawards?\b|\bawarded\b|\bprizes?\b|\bcertifi\w+|\bmedals?\b|\baccredit\w*|\bISO \d+/gi,
  promise: /\bguarant\w*|\bwarrant\w*|\bpromises?\b|\bmoney[- ]back\b|\brefunds?\b|\bfree (?:repairs?|returns?)\b/gi,
  process: /\bhow (?:we|it is|it's|they are) (?:make|made|work|build|built|bake|baked)\b|\bprocess\b|\bby hand\b|\bhand-?made\b|\bstep by step\b/gi,
  owner: /["“”]|\b(?:I|my) (?:am|started|opened|founded|believe|love|learned|want|name)\b/g,
  area: /\bdeliver(?:s|y|ies)?\b|\bdistricts?\b|\bneighbou?rhoods?\b|\bservice area\b|\bwe (?:cover|come to|serve|work in)\b/gi,
  specs: /\bsizes?\b|\bdimensions?\b|\bspecifications?\b|\bspecs\b|\bmeasure(?:s|ments?)\b|\d\s?(?:cm|mm|kg|ml|kw|watts?|litres?|liters?)\b/gi,
  download: null,
  ...LIKELY_TRADES,
};
/** So many of the newer kinds are offered at once, no more. */
export const MOST = 6;
