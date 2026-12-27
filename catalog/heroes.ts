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
  place: "center" | "left" | "split" | "flip" | "cover" | "bottom" | "card" | "half" | "wide" | "bento" | "columns" | "frame";
  /** what is around the picture; without a picture, artwork in the colours of the site takes its place */
  media?: "plain" | "tall" | "arch" | "circle" | "leaf" | "browser" | "phone" | "tilt" | "stack" | "trio" | "strip" | "edge" | "duo" | "mosaic" | "prints" | "blob" | "diamond" | "corner" | "panes" | "offset" | "laptop";
  title?: "giant" | "line";
  extra?: "points" | "cards" | "ticker" | "form" | "tags" | "plan";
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
  duo: h("picture", "words beside two tall pictures, one a little lower", "plain", "split", { media: "duo", photo: true }),
  trail: h("picture", "two tall pictures on the left, words on the right", "soft", "flip", { media: "duo", photo: true }),
  mosaic: h("picture", "words beside a large and two small pictures, fitted together", "plain", "split", { media: "mosaic", photo: true }),
  prints: h("picture", "words beside three printed photos lying on a table", "soft", "split", { media: "prints", photo: true }),
  snapshots: h("picture", "dark, with printed photos on the left", "dark", "flip", { media: "prints", photo: true }),
  pebble: h("picture", "a picture shaped like a pebble beside the words", "plain", "split", { media: "blob" }),
  cloud: h("picture", "a pebble-shaped picture on the left, on a soft ground", "soft", "flip", { media: "blob" }),
  diamond: h("picture", "a picture that stands on its corner beside the words", "plain", "split", { media: "diamond" }),
  corner: h("picture", "a picture with one very round corner beside the words", "soft", "split", { media: "corner" }),
  panes: h("picture", "a picture seen through a window with four panes", "plain", "flip", { media: "panes" }),
  nightarch: h("picture", "dark, with a picture in a tall arch", "dark", "split", { media: "arch" }),
  nightleaf: h("picture", "dark, with a picture with two big round corners", "dark", "flip", { media: "leaf" }),
  album: h("picture", "title on the left, text on the right, a row of pictures below", "plain", "columns", { media: "strip", photo: true }),
  panorama: h("picture", "title on the left, text on the right, one very wide picture below", "soft", "columns", { media: "plain", photo: true }),
  classic: h("product", "words on the left, a picture on the right; always works", "plain", "split", { media: "plain" }),
  mirror: h("product", "a picture on the left, words on the right", "plain", "flip", { media: "plain" }),
  browser: h("product", "a picture in a browser window below the words", "soft", "wide", { media: "browser" }),
  cockpit: h("product", "dark, with a picture in a browser window below", "dark", "wide", { media: "browser" }),
  phone: h("product", "a picture in a phone beside the words", "soft", "split", { media: "phone" }),
  nightphone: h("product", "dark, with a picture in a phone", "dark", "split", { media: "phone" }),
  tilted: h("product", "a picture that leans a little, with a coloured card behind it", "plain", "split", { media: "tilt" }),
  stacked: h("product", "a picture on a stack of coloured cards", "main", "split", { media: "stack" }),
  bento: h("product", "boxes of different sizes: words, picture and three good points", "plain", "bento", { media: "plain", extra: "points" }),
  laptop: h("product", "words above, a picture on a laptop below", "plain", "wide", { media: "laptop" }),
  nightlaptop: h("product", "dark, with a picture on a laptop below the words", "dark", "wide", { media: "laptop" }),
  desk: h("product", "a picture on a laptop beside the words", "soft", "split", { media: "laptop" }),
  mainphone: h("product", "the main colour, with a picture in a phone", "main", "split", { media: "phone" }),
  offset: h("product", "a picture with a thin frame moved to the side", "plain", "split", { media: "offset" }),
  nightoffset: h("product", "dark, a framed picture on the left", "dark", "flip", { media: "offset" }),
  sidebrowser: h("product", "a picture in a browser window beside the words", "plain", "split", { media: "browser" }),
  nightbento: h("product", "dark boxes of different sizes: words, picture, good points", "dark", "bento", { media: "plain", extra: "points" }),
  center: h("words", "words in the middle; simple and clear", "plain", "center"),
  giant: h("words", "very large words on the left", "plain", "left", { title: "giant" }),
  spotlight: h("words", "large light words in the middle of a dark page top", "dark", "center", { title: "giant" }),
  banner: h("words", "words in the middle on the main colour", "main", "center"),
  billboard: h("words", "very large words on the main colour", "main", "left", { title: "giant" }),
  marquee: h("words", "large words, with a moving line of your good points below", "plain", "center", { title: "giant", extra: "ticker" }),
  nightline: h("words", "dark, with a moving line of your good points below", "dark", "left", { title: "giant", extra: "ticker" }),
  columns: h("words", "a very large title, then text and button in two columns", "plain", "columns", { title: "giant" }),
  nightcolumns: h("words", "dark, a very large title above text and button", "dark", "columns", { title: "giant" }),
  outline: h("words", "words in the middle of a thick frame", "plain", "frame"),
  nightoutline: h("words", "dark, very large words in a thick frame", "dark", "frame", { title: "giant" }),
  mainline: h("words", "the main colour, with a moving line of your good points below", "main", "left", { title: "giant", extra: "ticker" }),
  softgiant: h("words", "very large words in the middle on a soft ground", "soft", "center", { title: "giant" }),
  checks: h("action", "words, then good points with check marks", "soft", "center", { extra: "points" }),
  trio: h("action", "words, then three small cards with good points", "plain", "center", { extra: "cards" }),
  nightcards: h("action", "dark, with three small cards of good points", "dark", "left", { extra: "cards" }),
  callback: h("action", "words beside a short form: name and phone", "soft", "split", { extra: "form" }),
  nightform: h("action", "dark, with a short form beside the words", "dark", "split", { extra: "form" }),
  tags: h("action", "words, then good points as small labels", "plain", "center", { extra: "tags" }),
  nighttags: h("action", "dark, very large words, then small labels", "dark", "left", { title: "giant", extra: "tags" }),
  plan: h("action", "words, then your good points as numbered lines", "soft", "left", { extra: "plan" }),
  mainchecks: h("action", "the main colour, good points with check marks", "main", "left", { extra: "points" }),
  maincards: h("action", "the main colour, with three small cards below", "main", "center", { extra: "cards" }),
  mainform: h("action", "the main colour, with a short form beside the words", "main", "split", { extra: "form" }),
  letter: h("story", "like the first page of a magazine, with a fine line", "plain", "left", { title: "line" }),
  chapter: h("story", "a soft ground and words on the left; for pages inside the site", "soft", "left"),
  quiet: h("story", "a soft ground and words in the middle; for pages inside the site", "soft", "center"),
  note: h("story", "a soft ground, words in a thin frame; for pages inside the site", "soft", "frame"),
  margin: h("story", "a soft ground and a fine line above the words", "soft", "left", { title: "line" }),
} as const satisfies Record<string, Hero>;
export type HeroName = keyof typeof HEROES;
export const HERO_NAMES = Object.keys(HEROES) as HeroName[];
/** How many pictures a design shows. */
export const picturesIn = (h: Hero): number => (h.media === "duo" ? 2 : ["trio", "strip", "mosaic", "prints"].includes(h.media ?? "") ? 3 : 1);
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
  stripes: "wide slanted stripes; sport, workshops, sales",
  checker: "a soft chessboard that fades; food, retro, coffee",
  plus: "small plus signs in rows; clinics, science, software",
  arcs: "half circles like a rainbow; children, wellness",
  bubbles: "bubbles that rise slowly; cleaning, drinks, pools",
  stars: "small stars that twinkle; night, events, beauty",
  blocks: "large slanted blocks of colour; building, transport",
  ribbon: "one soft ribbon across the page; gifts, fashion",
  corners: "round light in two corners; calm offices, advice",
  zigzag: "rows of zigzag lines; crafts, fabrics, travel",
  halo: "one large ring of light in the middle; big words",
  none: "a plain ground, nothing behind the words",
} as const;
export type BackgroundName = keyof typeof BACKGROUNDS;
/** The ones that suit a mood, best first. */
export const BACKGROUND_FOR: Record<string, BackgroundName[]> = { trust: ["grid", "rings", "dots", "corners"], fresh: ["hills", "waves", "glow", "bubbles"], warm: ["glow", "hills", "checker", "arcs"], bold: ["rays", "mesh", "stripes", "blocks"], elegant: ["rings", "ribbon", "glow", "none"], playful: ["shapes", "dots", "arcs", "zigzag"], calm: ["waves", "aurora", "corners", "glow"], dark: ["aurora", "stars", "halo", "rays"] };
