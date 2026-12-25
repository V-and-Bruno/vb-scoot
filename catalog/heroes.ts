// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

// The top of a page. A design is a name; the names below are all a model sees. Behind each name is one arrangement of
// the same few parts, so every design works with every palette, with or without a picture.

export const HERO_GROUPS = { picture: "a picture does the talking", product: "shows a product, an app or a place in a frame", words: "strong words, no picture needed", action: "people can do something at once", story: "calm, for text and people" } as const;
export type HeroGroup = keyof typeof HERO_GROUPS;
export interface Hero {
  says: string; group: HeroGroup;
  /** the colours it stands on */
  tone: "plain" | "soft" | "dark" | "main";
  /** where the words are; `cover` puts them on the picture */
  place: "center" | "left" | "split" | "flip" | "cover" | "bottom" | "card" | "half" | "wide" | "bento";
  /** what is around the picture; without a picture, artwork in the colours of the site takes its place */
  media?: "plain" | "tall" | "arch" | "circle" | "leaf" | "browser" | "phone" | "tilt" | "stack" | "trio" | "strip" | "edge";
  title?: "giant" | "line";
  extra?: "points" | "cards" | "ticker" | "form";
  /** it is made for a real picture */
  photo?: true;
}
const h = (group: HeroGroup, says: string, tone: Hero["tone"], place: Hero["place"], more: Omit<Hero, "group" | "says" | "tone" | "place"> = {}): Hero => ({ group, says, tone, place, ...more });

export const HEROES = {
  cinema: h("picture", "a picture over the whole width, words in the middle", "dark", "cover", { photo: true }),
  poster: h("picture", "a picture over the whole width, words at the bottom left", "dark", "bottom", { photo: true, title: "giant" }),
  postcard: h("picture", "a wide picture with the words on a card on top of it", "plain", "card", { photo: true }),
  window: h("picture", "words above, one very wide picture below", "plain", "wide", { media: "plain", photo: true }),
  gallery: h("picture", "words above, a row of pictures below", "plain", "wide", { media: "strip", photo: true }),
  collage: h("picture", "words beside three pictures that overlap", "plain", "split", { media: "trio", photo: true }),
  halves: h("picture", "half colour with words, half picture, edge to edge", "main", "half", { media: "edge", photo: true }),
  nightview: h("picture", "dark half with words, half picture, edge to edge", "dark", "half", { media: "edge", photo: true }),
  arch: h("picture", "a picture in a tall arch beside the words", "soft", "split", { media: "arch" }),
  porthole: h("picture", "a round picture with rings beside the words", "plain", "split", { media: "circle" }),
  leaf: h("picture", "a picture with two big round corners beside the words", "soft", "flip", { media: "leaf" }),
  portrait: h("picture", "a tall picture on the left, words on the right", "plain", "flip", { media: "tall", photo: true }),
  classic: h("product", "words on the left, a picture on the right; always works", "plain", "split", { media: "plain" }),
  mirror: h("product", "a picture on the left, words on the right", "plain", "flip", { media: "plain" }),
  browser: h("product", "a picture in a browser window below the words", "soft", "wide", { media: "browser" }),
  cockpit: h("product", "dark, with a picture in a browser window below", "dark", "wide", { media: "browser" }),
  phone: h("product", "a picture in a phone beside the words", "soft", "split", { media: "phone" }),
  nightphone: h("product", "dark, with a picture in a phone", "dark", "split", { media: "phone" }),
  tilted: h("product", "a picture that leans a little, with a coloured card behind it", "plain", "split", { media: "tilt" }),
  stacked: h("product", "a picture on a stack of coloured cards", "main", "split", { media: "stack" }),
  bento: h("product", "boxes of different sizes: words, picture and three good points", "plain", "bento", { media: "plain", extra: "points" }),
  center: h("words", "words in the middle; simple and clear", "plain", "center"),
  giant: h("words", "very large words on the left", "plain", "left", { title: "giant" }),
  spotlight: h("words", "large light words in the middle of a dark page top", "dark", "center", { title: "giant" }),
  banner: h("words", "words in the middle on the main colour", "main", "center"),
  billboard: h("words", "very large words on the main colour", "main", "left", { title: "giant" }),
  marquee: h("words", "large words, with a moving line of your good points below", "plain", "center", { title: "giant", extra: "ticker" }),
  nightline: h("words", "dark, with a moving line of your good points below", "dark", "left", { title: "giant", extra: "ticker" }),
  checks: h("action", "words, then good points with check marks", "soft", "center", { extra: "points" }),
  trio: h("action", "words, then three small cards with good points", "plain", "center", { extra: "cards" }),
  nightcards: h("action", "dark, with three small cards of good points", "dark", "left", { extra: "cards" }),
  callback: h("action", "words beside a short form: name and phone", "soft", "split", { extra: "form" }),
  nightform: h("action", "dark, with a short form beside the words", "dark", "split", { extra: "form" }),
  letter: h("story", "like the first page of a magazine, with a fine line", "plain", "left", { title: "line" }),
  chapter: h("story", "a soft ground and words on the left; for pages inside the site", "soft", "left"),
  quiet: h("story", "a soft ground and words in the middle; for pages inside the site", "soft", "center"),
} as const satisfies Record<string, Hero>;
export type HeroName = keyof typeof HEROES;
export const HERO_NAMES = Object.keys(HEROES) as HeroName[];
export const heroOf = (name: string): Hero => HEROES[name as HeroName] ?? HEROES.classic;

/** What moves softly behind the top of a page. The colours always come from the palette. */
export const BACKGROUNDS = {
  glow: "two soft lights in the site's colours; fits everything",
  aurora: "slow moving veils of colour; technology, wellness, music",
  mesh: "blended colours like silk; beauty, events, creative work",
  grid: "fine lines that fade out; technology, building, finance",
  dots: "a field of small dots; schools, offices, software",
  waves: "calm waves at the bottom; water, food, travel, care",
  rays: "light from above; sport, music, big words",
  rings: "large thin circles; law, property, consulting",
  shapes: "round and square shapes that float; children, sweets, pets",
  hills: "layers like a landscape; gardens, travel, food",
  none: "a plain ground, nothing behind the words",
} as const;
export type BackgroundName = keyof typeof BACKGROUNDS;
/** The ones that suit a mood, best first. */
export const BACKGROUND_FOR: Record<string, BackgroundName[]> = { trust: ["grid", "rings", "dots"], fresh: ["hills", "waves", "glow"], warm: ["glow", "hills", "waves"], bold: ["rays", "mesh", "grid"], elegant: ["rings", "glow", "none"], playful: ["shapes", "dots", "mesh"], calm: ["waves", "aurora", "glow"], dark: ["aurora", "grid", "rays"] };
