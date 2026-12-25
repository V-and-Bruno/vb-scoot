// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Shape } from "../src/schema.ts";

// Every section a page can have. `facts` marks sections whose numbers and names must come from the user, never from a model.

export interface SectionKind { says: string; shape: Shape; facts?: true; web?: true }

const title = { type: "text", max: 80 } as const;
const intro = { type: "text", max: 220, optional: true } as const;
const action = { type: "link", optional: true } as const;

export const SECTIONS = {
  hero: { says: "the first thing visitors see: one promise and one button", shape: { title: { type: "text", max: 70 }, text: { type: "text", max: 200 }, action: { type: "link" }, second: action, image: { type: "image", optional: true } } },
  features: { says: "three to six good points, as cards", shape: { title, text: intro, items: { type: "list", min: 3, max: 6, of: { icon: { type: "choice", of: ["star", "heart", "shield", "clock", "map", "phone", "people", "tool", "leaf", "spark", "check", "chart"] }, title: { type: "text", max: 40 }, text: { type: "text", max: 140 } } } } },
  steps: { says: "how it works, in order", shape: { title, text: intro, items: { type: "list", min: 2, max: 5, of: { title: { type: "text", max: 40 }, text: { type: "text", max: 140 } } } } },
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
  records: { says: "a list of records from a table", web: true, shape: { title, text: intro, table: { type: "table" }, columns: { type: "columns", max: 5 }, style: { type: "choice", of: ["cards", "table"], optional: true }, empty: { type: "text", max: 120, optional: true, hint: "shown when there are none" } } },
  form: { says: "a form that adds one record to a table", web: true, shape: { title, text: intro, table: { type: "table" }, columns: { type: "columns", max: 8 }, button: { type: "text", max: 30 }, thanks: { type: "text", max: 160 } } },
} as const satisfies Record<string, SectionKind>;
export type SectionName = keyof typeof SECTIONS;
export const SECTION_NAMES = Object.keys(SECTIONS) as SectionName[];
export const kindOf = (name: SectionName): SectionKind => SECTIONS[name];

export interface Look { says: string; font: string; heading: string; radius: string; ground: string; soft: string; text: string; faint: string; line: string }
export const LOOKS = {
  clean: { says: "white, calm and modern; fits most businesses", font: "Inter", heading: "Inter", radius: "10px", ground: "#ffffff", soft: "#f5f5f7", text: "#14161a", faint: "#565b66", line: "#e3e4e8" },
  warm: { says: "cream paper and soft corners; food, care, family", font: "Inter", heading: "Fraunces", radius: "16px", ground: "#fffaf3", soft: "#f8eedf", text: "#2b2119", faint: "#6b5a4a", line: "#ecdfcb" },
  bold: { says: "strong shapes and tight corners; sport, events", font: "Inter", heading: "Space Grotesk", radius: "4px", ground: "#ffffff", soft: "#eeeef0", text: "#0b0b0d", faint: "#4d4f57", line: "#d5d6db" },
  night: { says: "dark and focused; technology, music, night life", font: "Inter", heading: "Space Grotesk", radius: "10px", ground: "#14161a", soft: "#1d2026", text: "#f1f2f4", faint: "#b3b7c0", line: "#30343d" },
  elegant: { says: "quiet and fine; law, beauty, property", font: "Inter", heading: "Fraunces", radius: "2px", ground: "#fdfdfc", soft: "#f3f2ef", text: "#1c1b19", faint: "#5d5a54", line: "#e0ded8" },
} as const satisfies Record<string, Look>;
export type LookName = keyof typeof LOOKS;

export const MOTIONS = {
  none: "nothing moves",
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
} as const;
export type MotionName = keyof typeof MOTIONS;
