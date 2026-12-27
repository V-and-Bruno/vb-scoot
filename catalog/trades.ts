// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { SectionKind } from "./index.ts";

// Sections for one sort of business: rooms of a hotel, a timetable, open jobs, a line-up. Same rules as in kinds.ts, and each
// one has its entry in LIKELY_TRADES, so it is only offered to people who spoke of it.

const t = <const N extends number>(max: N) => ({ type: "text", max }) as const;
const maybe = <const N extends number>(max: N) => ({ type: "text", max, optional: true }) as const;
const list = <const A extends number, const B extends number, const T>(min: A, max: B, of: T) => ({ type: "list", min, max, of }) as const;
const words = <const A extends number, const B extends number, const E extends number>(min: A, max: B, each: E) => ({ type: "words", min, max, each }) as const;
const title = t(80), text = maybe(220);
const image = { type: "image", optional: true } as const, action = { type: "link", optional: true } as const;
const points = { ...words(2, 5, 60), optional: true } as const;
const price = maybe(20), per = { ...maybe(20), hint: "for example a night" } as const;
const icon = { type: "choice", of: ["star", "clock", "map", "phone", "people", "tool", "leaf", "check", "home", "calendar", "truck", "coffee", "food", "book", "camera", "music", "bolt", "sun", "key", "globe"] } as const;

export const TRADES = {
  amenities: { says: "what a place has, such as parking or a pool", facts: true, shape: { title, text, items: list(3, 12, { icon, title: t(40), text: maybe(60) }) } },
  rooms: { says: "rooms to stay in, with picture and price", facts: true, shape: { title, text, items: list(1, 6, { name: t(50), price, per, text: t(140), points, image, action }) } },
  classes: { says: "a weekly timetable: day, time and class", facts: true, shape: { title, text, items: list(2, 14, { day: t(24), time: t(24), title: t(50), who: maybe(40), place: maybe(40) }) } },
  courses: { says: "courses to take, with length, level and price", facts: true, shape: { title, text, items: list(2, 8, { title: t(50), text: t(160), long: { ...maybe(24), hint: "how long it takes" }, level: maybe(24), price, action }) } },
  packages: { says: "sets that hold several things for one price", facts: true, shape: { title, text, items: list(1, 6, { name: t(40), price, text: maybe(120), points: { ...words(2, 8, 60), hint: "what is inside" }, action }) } },
  services: { says: "services with how long they take and their price", facts: true, shape: { title, text, items: list(2, 12, { name: t(50), text: maybe(140), long: { ...maybe(24), hint: "how long it takes" }, price, action }) } },
  jobs: { says: "open jobs, for people who want to work here", facts: true, shape: { title, text, items: list(1, 8, { title: t(60), kind: { ...maybe(30), hint: "such as full time" }, place: maybe(60), text: maybe(240), action }) } },
  solutions: { says: "problems customers have, each with your answer", shape: { title, text, items: list(2, 5, { problem: t(100), answer: t(180) }) } },
  recipe: { says: "one recipe: what you need and the steps", facts: true, shape: { title, text, image, serves: maybe(24), long: { ...maybe(24), hint: "how long it takes" }, needs: words(2, 14, 60), steps: words(2, 8, 200) } },
  cases: { says: "work for customers: how it was, and the result", facts: true, shape: { title, text, items: list(1, 4, { name: { ...maybe(40), hint: "the customer" }, title: t(70), before: t(200), after: t(200), image }) } },
  portfolio: { says: "finished projects as large pictures", facts: true, shape: { title, text, items: list(2, 9, { name: t(60), kind: maybe(30), year: maybe(12), image, action }) } },
  press: { says: "what newspapers and magazines wrote", facts: true, shape: { title, text, items: list(1, 6, { quote: { ...t(200), hint: "copied exactly from what the user said" }, from: t(60), when: maybe(24) }) } },
  rating: { says: "one score out of five, and where it is from", facts: true, shape: { title, text, score: { ...t(8), hint: "such as 4.8" }, from: { ...t(60), hint: "where people gave it" }, count: { ...maybe(30), hint: "such as 120 reviews" }, quote: maybe(200), name: maybe(40) } },
  notice: { says: "one important thing people must know first", facts: true, shape: { title, text: t(400), points, action } },
  rules: { says: "rules or conditions, one after the other", facts: true, shape: { title, text, items: list(2, 10, { title: t(60), text: maybe(160) }) } },
  bring: { says: "what guests bring, and what is there already", facts: true, shape: { title, text, left: { ...t(40), hint: "a heading such as Please bring" }, leftPoints: words(1, 8, 60), right: { ...t(40), hint: "a heading such as We have" }, rightPoints: words(1, 8, 60) } },
  itinerary: { says: "a trip or tour, day by day", facts: true, shape: { title, text, items: list(2, 10, { when: { ...t(24), hint: "such as Day 1" }, title: t(60), text: t(240), image }) } },
  directions: { says: "how to get here by car, bus or on foot", facts: true, shape: { title, text, address: maybe(160), items: list(1, 5, { icon, title: t(30), text: t(200) }) } },
  delivery: { says: "where you deliver, with the charge and the time", facts: true, shape: { title, text, items: list(1, 12, { place: t(60), price, time: maybe(40), least: { ...maybe(40), hint: "the smallest order" } }) } },
  payment: { says: "the ways people can pay", facts: true, shape: { title, text, names: words(2, 10, 30), small: maybe(160) } },
  glossary: { says: "difficult words, explained simply", shape: { title, text, items: list(3, 14, { word: t(40), text: t(240) }) } },
  seasons: { says: "what there is in which month or season", facts: true, shape: { title, text, items: list(2, 12, { when: t(24), names: words(1, 10, 30) }) } },
  holidays: { says: "other opening hours on special days", facts: true, shape: { title, text, items: list(1, 10, { day: t(40), time: { ...t(30), hint: "such as 10:00 to 14:00, or Closed" } }) } },
  spaces: { says: "halls or rooms to rent, with number of guests", facts: true, shape: { title, text, items: list(1, 6, { name: t(50), guests: maybe(24), size: maybe(24), text: maybe(160), image, action }) } },
  fleet: { says: "cars, boats or bikes to rent", facts: true, shape: { title, text, items: list(1, 9, { name: t(50), seats: maybe(24), price, per, points, image, action }) } },
  properties: { says: "homes for sale or for rent", facts: true, shape: { title, text, items: list(1, 9, { name: t(60), price: maybe(24), place: maybe(60), rooms: maybe(24), size: maybe(24), image, action }) } },
  experts: { says: "doctors, lawyers or other experts and their field", facts: true, shape: { title, text, items: list(1, 9, { name: t(40), role: { ...t(50), hint: "the field" }, text: maybe(200), image, action }) } },
  urgent: { says: "the number to call when it cannot wait", facts: true, shape: { title, text, phone: t(30), when: { ...maybe(60), hint: "when somebody answers" }, points } },
  donate: { says: "what a gift of each size makes possible", facts: true, shape: { title, text, items: list(2, 6, { price: t(20), text: t(120) }), action: { type: "link" } } },
  goals: { says: "how far you are on the way to a goal", facts: true, shape: { title, text, items: list(1, 4, { title: t(60), now: { ...t(20), hint: "the number reached" }, goal: { ...t(20), hint: "the number wanted" }, text: maybe(160) }) } },
  special: { says: "one offer with its price, for a short time", facts: true, shape: { title, text, price, old: { ...maybe(20), hint: "the price before" }, until: { ...maybe(40), hint: "how long it lasts" }, points, image, action } },
  care: { says: "how to care for something: do and do not", facts: true, shape: { title, text, yes: { ...words(2, 7, 80), hint: "what to do" }, no: { ...words(1, 7, 80), hint: "what to avoid" } } },
  materials: { says: "what it is made of, and where that is from", facts: true, shape: { title, text, items: list(2, 6, { name: t(40), text: t(160), from: { ...maybe(60), hint: "where it comes from" }, image }) } },
  updates: { says: "what changed in each version of a product", facts: true, shape: { title, text, items: list(1, 8, { version: maybe(20), when: t(24), title: t(70), points: words(1, 6, 100) }) } },
  roadmap: { says: "what comes now, next and later", facts: true, shape: { title, text, groups: list(2, 4, { name: { ...t(24), hint: "such as Now" }, items: words(1, 6, 80) }) } },
  rewards: { says: "a loyalty programme and what members get", facts: true, shape: { title, text, items: list(2, 4, { name: t(30), need: { ...t(60), hint: "how to get there" }, points: words(1, 5, 80) }) } },
  social: { says: "links to your pages on social networks", facts: true, shape: { title, text, items: list(1, 6, { name: { ...t(30), hint: "the network" }, text: maybe(60), url: { ...t(200), hint: "the https address" } }) } },
  values: { says: "what you believe in", shape: { title, text, items: list(2, 6, { title: t(40), text: t(200) }) } },
  chart: { says: "numbers compared with bars", facts: true, shape: { title, text, items: list(2, 8, { label: t(40), value: t(14) }), small: { ...maybe(120), hint: "where the numbers are from" } } },
  levels: { says: "steps from beginner to advanced", facts: true, shape: { title, text, items: list(2, 6, { name: t(30), for: { ...maybe(60), hint: "who it is for" }, text: t(160) }) } },
  lineup: { says: "speakers, artists or players, with names in large type", facts: true, shape: { title, text, items: list(2, 16, { name: t(40), role: maybe(50), when: maybe(30), image }) } },
  agenda: { says: "the plan of one day, hour by hour", facts: true, shape: { title, text, items: list(2, 14, { time: t(20), title: t(60), text: maybe(160), who: maybe(40) }) } },
} as const satisfies Record<string, SectionKind>;

export const LIKELY_TRADES: Record<keyof typeof TRADES, RegExp | null> = {
  amenities: /\bamenit\w+|\bfacilit(?:y|ies)\b|\bwi-?fi\b|\bswimming pool\b|\bair[- ]condition\w*/gi,
  rooms: /\b(?:hotel|guest ?house|hostel|chalet|holiday home|bed and breakfast)s?\b|\b(?:double|single|twin|family) rooms?\b|\bsuites?\b/gi,
  classes: /\btimetable\b|\bclass schedule\b|\bweekly (?:classes|schedule)\b|\byoga\b|\bpilates\b/gi,
  courses: /\bcurriculum\b|\bdiploma\b|\btraining programme?s?\b|\blessons?\b|\bcourses\b[^.\n]{0,60}(?:weeks?|months?|hours?)\b/gi,
  packages: /\bpackages?\b|\bbundles?\b|\bset menus?\b|\bparty (?:box|set)\w*|\bhampers?\b|\bcombos?\b/gi,
  services: /\btreatments?\b|\bhaircuts?\b|\bmassages?\b|\bper (?:session|visit)\b|\b\d+ minutes?\b/gi,
  jobs: /\bhiring\b|\bvacanc\w+|\bjob openings?\b|\bopen positions?\b|\bcareers?\b|\bjoin our team\b/gi,
  solutions: /\bpain points?\b|\bfrustrat\w+|\bstruggl\w+|\bcustomers? (?:often )?(?:complain|worry)\w*/gi,
  recipe: /\brecipes?\b/gi,
  cases: /\bcase stud\w+|\bsuccess stor\w+/gi,
  portfolio: /\bportfolio\b|\b(?:past|finished|completed) projects\b|\bprojects we (?:did|built|made)\b/gi,
  press: /\bin the press\b|\bmagazines? wrote\b|\bnewspapers?\b|\bfeatured in\b/gi,
  rating: /\b\d(?:\.\d)? (?:out of (?:5|five)|stars?)\b|\b\d\.\d ?\/ ?5\b/gi,
  notice: /\bimportant (?:note|notice)\b|\bplease note\b|\ballerg\w+/gi,
  rules: /\b(?:house )?rules\b|\bdress code\b|\bcancellation\b|\bnot allowed\b/gi,
  bring: /\bwhat to bring\b|\bplease bring\b|\bbring (?:your own|comfortable|sports)\b/gi,
  itinerary: /\bitinerar\w+|\bday (?:1|one)\b|\btreks?\b|\bguided tours?\b/gi,
  directions: /\bhow to (?:get|find)\b|\bmetro\b|\bbus stop\b|\bby (?:car|bus|train|taxi)\b/gi,
  delivery: /\bdelivery (?:fees?|charges?|costs?|zones?|times?)\b|\bdeliver\w*[^.\n]{0,40}(?:AED|USD|EUR|GBP|[$€£])/gi,
  payment: /\bpay(?:ments?)? (?:by|with|methods?|options)\b|\bcredit cards?\b|\bcash on delivery\b|\bapple pay\b|\binstal+ments?\b/gi,
  glossary: /\bglossary\b|\bterms explained\b|\bjargon\b/gi,
  seasons: /\bin season\b|\bseasonal\b|\bharvest\w*/gi,
  holidays: /\bholiday hours\b|\b(?:ramadan|eid|christmas|public holidays?)\b[^.\n]{0,40}(?:\bopen\b|\bclosed\b|\bhours\b|\d)/gi,
  spaces: /\bvenue\b|\bmeeting rooms?\b|\bballroom\b|\bup to \d+ (?:guests|people)\b/gi,
  fleet: /\bfleet\b|\b(?:car|van|boat|bike|yacht) (?:rental|hire)s?\b|\brent(?:ing)? (?:out )?(?:a )?(?:cars?|boats?|bikes?|vans?)\b/gi,
  properties: /\bapartments?\b|\bvillas?\b|\breal estate\b|\bpropert(?:y|ies)\b|\bbedrooms?\b/gi,
  experts: /\bdoctors?\b|\bdentists?\b|\blawyers?\b|\btherapists?\b|\bspecialists?\b/gi,
  urgent: /\bemergenc\w+|\burgent\w*|\b24\/7\b|\baround the clock\b/gi,
  donate: /\bdonat\w+|\bcharit\w+|\bfundrais\w+/gi,
  goals: /\b(?:goal|target) of\b|\braised \w* ?\d/gi,
  special: /\bspecial offers?\b|\bdiscounts?\b|\b\d+ ?% off\b|\bon sale\b/gi,
  care: /\bcare instructions?\b|\baftercare\b|\bhow to (?:care|clean|wash|store)\b/gi,
  materials: /\bmaterials\b|\bingredients\b|\bfabrics?\b/gi,
  updates: /\bchangelog\b|\brelease notes\b|\bversion \d/gi,
  roadmap: /\broadmap\b|\bplanned features?\b/gi,
  rewards: /\bloyalty\b|\brewards?\b|\bstamp cards?\b/gi,
  social: null,
  values: /\bour values\b|\bwe (?:believe|value|care about)\b/gi,
  chart: /\bsurvey\b|\bstatistics\b|\d ?% of\b/gi,
  levels: /\bintermediate\b|\bbeginners?\b[^.\n]{0,60}\badvanced\b/gi,
  lineup: /\bline-?up\b|\bspeakers\b|\bperformers?\b|\bDJs?\b/gi,
  agenda: /\bagenda\b|\bprogram(?:me)? of the day\b|\bschedule of the day\b/gi,
};
