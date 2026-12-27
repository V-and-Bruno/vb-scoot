// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Shape } from "../src/schema.ts";
import { FORMS } from "./forms.ts";
import { designsOf } from "./designs/index.ts";
import { HERO_NAMES } from "./heroes.ts";
import { KINDS } from "./kinds.ts";

export * from "./palettes.ts";
export * from "./forms.ts";
export * from "./heroes.ts";
export * from "./designs/index.ts";
export * from "./effects.ts";
export * from "./consent.ts";
export * from "./fields.ts";
export * from "./anchors.ts";

// Every section a page can have. `facts` marks sections whose numbers and names must come from the user, never from a model.

export interface SectionKind { says: string; shape: Shape; facts?: true; web?: true }

const title = { type: "text", max: 80 } as const;
const intro = { type: "text", max: 220, optional: true } as const;
export const ICONS = ["star", "heart", "shield", "clock", "map", "phone", "people", "tool", "leaf", "spark", "check", "chart", "mail", "home", "calendar", "gift", "truck", "coffee", "food", "book", "camera", "music", "bolt", "sun", "key", "money", "chat", "globe", "award", "target", "wine", "cake", "car", "bike", "plane", "ship", "bus", "bed", "bath", "scissors", "brush", "palette", "pen", "school", "baby", "paw", "flower", "tree", "sea", "mountain", "fire", "snow", "moon", "lock", "laptop", "code", "box", "shop", "building", "health"] as const;
const icon = { type: "choice", of: ICONS } as const;
const action = { type: "link", optional: true } as const;

export const SECTIONS = {
  hero: { says: "the first thing visitors see: one promise and one button", shape: { title: { type: "text", max: 70 }, text: { type: "text", max: 200 }, action: { type: "link" }, second: action, small: { type: "text", max: 40, optional: true, hint: "a few words above the title, such as the place" }, points: { type: "words", min: 3, max: 4, each: 40, optional: true, hint: "good points of two to five words" }, image: { type: "image", optional: true }, image2: { type: "image", optional: true }, image3: { type: "image", optional: true }, style: { type: "choice", of: HERO_NAMES, optional: true } } },
  features: { says: "what you offer, as three to six cards: services, classes, products or good points", shape: { title, text: intro, items: { type: "list", min: 3, max: 6, of: { icon: { type: "choice", of: ICONS }, title: { type: "text", max: 40 }, text: { type: "text", max: 140 } } } } },
  steps: { says: "how something is done, one step after the other; not for a list of offers", shape: { title, text: intro, items: { type: "list", min: 2, max: 5, of: { title: { type: "text", max: 40 }, text: { type: "text", max: 140 } } } } },
  split: { says: "a text next to a picture", shape: { title, text: { type: "long", max: 600 }, points: { type: "words", min: 2, max: 5, each: 80, optional: true }, image: { type: "image", optional: true }, side: { type: "choice", of: ["left", "right"], optional: true, hint: "where the picture goes" }, action } },
  pricing: { says: "one to three plans with prices", facts: true, shape: { title, text: intro, plans: { type: "list", min: 1, max: 3, of: { name: { type: "text", max: 30 }, price: { type: "text", max: 20 }, per: { type: "text", max: 20, optional: true, hint: "for example a month" }, points: { type: "words", min: 1, max: 6, each: 60 }, action: { type: "link" } } } } },
  stats: { says: "two to four numbers to be proud of", facts: true, shape: { title: { ...title, optional: true }, items: { type: "list", min: 2, max: 4, of: { value: { type: "text", max: 12 }, label: { type: "text", max: 40 } } } } },
  testimonials: { says: "what customers really said", facts: true, shape: { title, items: { type: "list", min: 1, max: 6, of: { quote: { type: "text", max: 280 }, name: { type: "text", max: 40 }, role: { type: "text", max: 50, optional: true } } } } },
  team: { says: "the people", facts: true, shape: { title, text: intro, items: { type: "list", min: 1, max: 9, of: { name: { type: "text", max: 40 }, role: { type: "text", max: 50 }, image: { type: "image", optional: true } } } } },
  gallery: { says: "pictures", shape: { title: { ...title, optional: true }, items: { type: "list", min: 2, max: 12, of: { image: { type: "image" } } } } },
  faq: { says: "questions and answers", shape: { title, items: { type: "list", min: 2, max: 10, of: { question: { type: "text", max: 120 }, answer: { type: "text", max: 500 } } } } },
  text: { says: "plain text, for a story or a policy", shape: { title, body: { type: "long", max: 6000 } } },
  contact: { says: "address, phone, email and hours", facts: true, shape: { title, text: intro, email: { type: "text", max: 80, optional: true }, phone: { type: "text", max: 30, optional: true }, address: { type: "text", max: 160, optional: true }, hours: { type: "text", max: 160, optional: true } } },
  cta: { says: "a last push at the end: one line and one button", shape: { title, text: intro, action: { type: "link" } } },
  banner: { says: "one short line in a coloured bar, for news", shape: { text: { type: "text", max: 110 }, action } },
  highlight: { says: "one big sentence on its own, to make people pause", shape: { text: { type: "text", max: 160 }, small: { type: "text", max: 60, optional: true, hint: "a few small words above it" } } },
  bento: { says: "four or five highlights in boxes of different sizes; looks modern", shape: { title, text: intro, items: { type: "list", min: 4, max: 5, of: { icon, title: { type: "text", max: 40 }, text: { type: "text", max: 140 } } } } },
  links: { says: "two to four large cards, only to lead people to other pages", shape: { title, text: intro, items: { type: "list", min: 2, max: 4, of: { icon, title: { type: "text", max: 40 }, text: { type: "text", max: 120 }, action: { type: "link" } } } } },
  checklist: { says: "what is included, as a list with check marks", shape: { title, text: intro, points: { type: "words", min: 4, max: 10, each: 80 }, action } },
  compare: { says: "two lists side by side, such as before and after", shape: { title, left: { type: "text", max: 40, hint: "name of the first list" }, leftPoints: { type: "words", min: 2, max: 6, each: 80 }, right: { type: "text", max: 40, hint: "name of the second list, the better one" }, rightPoints: { type: "words", min: 2, max: 6, each: 80 } } },
  timeline: { says: "a story in steps with dates", facts: true, shape: { title, text: intro, items: { type: "list", min: 2, max: 7, of: { when: { type: "text", max: 24 }, title: { type: "text", max: 50 }, text: { type: "text", max: 160 } } } } },
  hours: { says: "opening hours, day by day", facts: true, shape: { title, text: intro, items: { type: "list", min: 1, max: 7, of: { day: { type: "text", max: 24 }, time: { type: "text", max: 30, hint: "such as 9:00 to 18:00, or Closed" } } }, action } },
  menu: { says: "a long list with prices, such as dishes or treatments", facts: true, shape: { title, text: intro, groups: { type: "list", min: 1, max: 8, of: { name: { type: "text", max: 40 }, items: { type: "list", min: 1, max: 12, of: { name: { type: "text", max: 50 }, price: { type: "text", max: 20, optional: true }, text: { type: "text", max: 100, optional: true } } } } } } },
  partners: { says: "names of partners, brands or clients", facts: true, shape: { title: { ...title, optional: true }, names: { type: "words", min: 2, max: 10, each: 30 } } },
  message: { says: "a ready-made form, so visitors can write to you", shape: { title, text: intro, form: { type: "choice", of: Object.keys(FORMS), hint: Object.entries(FORMS).map(([k, f]) => `${k} (${f.says})`).join("; ") }, style: { type: "choice", of: ["side", "card", "wide", "dark"], optional: true, hint: "side shows your phone and address beside it" }, thanks: { type: "text", max: 160 } } },
  records: { says: "a list of records from a table", web: true, shape: { title, text: intro, table: { type: "table" }, columns: { type: "columns", max: 5 }, style: { type: "choice", of: ["cards", "table"], optional: true }, empty: { type: "text", max: 120, optional: true, hint: "shown when there are none" } } },
  form: { says: "a form with your own fields, that adds one record to a table", web: true, shape: { title, text: intro, table: { type: "table" }, columns: { type: "columns", max: 8 }, button: { type: "text", max: 30 }, thanks: { type: "text", max: 160 } } },
  ...KINDS,
} as const satisfies Record<string, SectionKind>;
export type SectionName = keyof typeof SECTIONS;
export const SECTION_NAMES = Object.keys(SECTIONS) as SectionName[];
/** A section with everything it can hold, the choice of its design included. */
export function kindOf(name: SectionName): SectionKind {
  const kind: SectionKind = SECTIONS[name], designs = designsOf(name);
  return designs.length === 0 ? kind : { ...kind, shape: { ...kind.shape, style: { type: "choice", of: designs, optional: true, hint: "the design" } } };
}

/** Fonts and corners. The colours come from the palette. */
export interface Look { says: string; font: string; heading: string; radius: string; weight: number }
export const LOOKS = {
  clean: { says: "calm and modern; fits most businesses", font: "Inter", heading: "Inter", radius: "12px", weight: 700 },
  warm: { says: "soft corners and a friendly book font; food, care, family", font: "DM Sans", heading: "Fraunces", radius: "18px", weight: 600 },
  bold: { says: "strong shapes and tight corners; sport, events", font: "Inter", heading: "Space Grotesk", radius: "4px", weight: 700 },
  tech: { says: "exact and focused; software, engineering", font: "Manrope", heading: "Manrope", radius: "8px", weight: 800 },
  elegant: { says: "fine lines and a classic font; law, beauty, property", font: "DM Sans", heading: "Playfair Display", radius: "2px", weight: 600 },
  round: { says: "round and cheerful; children, sweets, pets", font: "Outfit", heading: "Outfit", radius: "24px", weight: 700 },
  studio: { says: "characterful and creative; design, photos, music", font: "DM Sans", heading: "Bricolage Grotesque", radius: "14px", weight: 700 },
  paper: { says: "like a good magazine; stories, schools, culture", font: "Manrope", heading: "Fraunces", radius: "6px", weight: 600 },
} as const satisfies Record<string, Look>;
export type LookName = keyof typeof LOOKS;

export const MOTIONS = {
  light: "things fade in softly; hardly noticed, always safe",
  quick: "short and snappy; feels fast",
  premium: "slow and smooth, rising a little; feels expensive",
  sharp: "slides in with a clean stop; feels exact",
  playful: "small bounce; friendly and young",
  calm: "very slow fade; for care and wellness",
  reveal: "uncovered from the bottom up; good for pictures",
  zoom: "grows from slightly smaller; draws attention",
  drift: "comes in from the side; good for steps and stories",
  focus: "goes from blurred to clear; for photography and products",
  none: "nothing moves",
} as const;
export type MotionName = keyof typeof MOTIONS;

/** Every header has a menu button on phones. */
export const HEADERS = {
  classic: "logo on the left, menu on the right",
  button: "logo, menu, and a coloured button to get in touch",
  center: "logo in the middle, menu below it",
  floating: "a rounded bar that floats over the page",
  dark: "a dark bar with light words",
  main: "a bar in the main colour",
  pill: "logo on the left, the menu in a rounded label in the middle",
  strip: "a thin line with phone and address above logo and menu",
  tall: "a large logo above, the menu in its own line below",
  split: "the menu on the left, the logo in the middle, a button on the right",
  edge: "a thick line in the main colour above logo and menu",
  simple: "only the logo and a menu button, also on large screens",
} as const;
export type HeaderName = keyof typeof HEADERS;
export const FOOTERS = {
  columns: "name, pages and contact details in columns",
  dark: "the same columns on a dark ground",
  big: "a last invitation and the name in very large letters",
  center: "everything in the middle, quiet",
  main: "the same columns on the main colour",
  cards: "pages and contact details in cards side by side",
  split: "contact details large on the left, pages on the right",
  tower: "the name in very large letters on top, everything else below",
  bar: "a row with the logo, the pages and a button",
  line: "one thin line, for very small sites",
} as const;
export type FooterName = keyof typeof FOOTERS;
