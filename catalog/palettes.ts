// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { contrast, mix, readable, textOn } from "../src/color.ts";

// Sixty-four palettes in eight moods. Each is five colours that were chosen together; every other colour follows from
// them, and is moved until text on it can be read. Nobody has to match colours by hand.

export const MOODS = {
  trust: "serious and safe; offices, health, finance, repairs",
  fresh: "clean and natural; food, gardens, sport, cleaning",
  warm: "friendly and homely; cafés, bakeries, family, crafts",
  bold: "loud and full of energy; gyms, events, cars, sales",
  elegant: "quiet and fine; law, beauty, hotels, property",
  playful: "bright and young; children, toys, sweets, pets",
  calm: "soft and slow; care, wellness, yoga, therapy",
  dark: "a dark page; technology, music, games, night life",
} as const;
export type Mood = keyof typeof MOODS;
interface Seed { mood: Mood; says: string; main: string; second: string; ground: string; ink: string }
const s = (mood: Mood, says: string, main: string, second: string, ground: string, ink: string): Seed => ({ mood, says, main, second, ground, ink });

export const PALETTES = {
  ocean: s("trust", "clear blue with sea green", "#1f5fd6", "#0f9d94", "#ffffff", "#10192b"),
  navy: s("trust", "deep navy with gold", "#1d3a6e", "#c8973a", "#fcfcfd", "#0f1a2e"),
  steel: s("trust", "cool grey-blue with orange", "#3d5a80", "#e07a3f", "#fafbfc", "#17202b"),
  harbor: s("trust", "teal with sand", "#0f6e79", "#d9a75c", "#fbfdfd", "#0d2327"),
  clinic: s("trust", "light medical blue with mint", "#1477b8", "#43b59a", "#ffffff", "#102532"),
  bank: s("trust", "dark green with brass", "#17594a", "#b98f3e", "#fcfdfc", "#10211c"),
  slate: s("trust", "graphite with sky blue", "#39424e", "#3a8fd6", "#ffffff", "#15181d"),
  royal: s("trust", "royal blue with coral", "#2a3fb8", "#f0705a", "#fdfdff", "#131735"),
  leaf: s("fresh", "leaf green with lemon", "#2f8544", "#e3b92f", "#fcfefb", "#12241a"),
  mint: s("fresh", "mint with deep teal", "#12866f", "#0b4f55", "#f8fdfb", "#0f2622"),
  olive: s("fresh", "olive with tomato red", "#5f6f2a", "#d1503a", "#fcfcf6", "#23260f"),
  lime: s("fresh", "young green with ink", "#4b8b1d", "#1d3557", "#fdfefa", "#17210f"),
  garden: s("fresh", "garden green with rose", "#3c7a57", "#d9688a", "#fcfdfb", "#17261e"),
  aqua: s("fresh", "pool blue with sunny yellow", "#0b84a5", "#f2b632", "#fafeff", "#0c2530"),
  market: s("fresh", "basil with carrot", "#2c6e49", "#ec7a2c", "#fffefa", "#18241c"),
  dew: s("fresh", "pale jade with plum", "#3a8d86", "#7b4b94", "#f9fdfc", "#16282a"),
  bakery: s("warm", "crust brown with butter", "#9a5a23", "#e2ab46", "#fffaf2", "#2f2015"),
  terracotta: s("warm", "terracotta with sage", "#b5532e", "#7d9471", "#fffaf5", "#33201a"),
  honey: s("warm", "honey with dark wood", "#b06a08", "#5a3a22", "#fffbf1", "#2d2113"),
  brick: s("warm", "brick red with cream", "#a63f2f", "#e0a458", "#fffaf6", "#2e1a16"),
  spice: s("warm", "paprika with saffron", "#c0452a", "#eba32a", "#fffbf5", "#301b14"),
  cocoa: s("warm", "chocolate with caramel", "#6b4332", "#cf8b4c", "#fdf8f3", "#2a1b15"),
  autumn: s("warm", "burnt orange with forest", "#c25a17", "#3f6b4c", "#fffbf6", "#2c1d12"),
  clay: s("warm", "clay with deep blue", "#a85c44", "#2f5572", "#fdf9f6", "#2b1e1a"),
  flame: s("bold", "strong red with black", "#cf2424", "#17181c", "#ffffff", "#111114"),
  volt: s("bold", "black with sharp yellow", "#17181c", "#f4c20d", "#ffffff", "#0e0e10"),
  sprint: s("bold", "bright orange with navy", "#d9480f", "#16345c", "#ffffff", "#131820"),
  arena: s("bold", "electric blue with red", "#1749d8", "#e5383b", "#ffffff", "#0c1226"),
  track: s("bold", "race green with orange", "#0b7a43", "#f77f1b", "#ffffff", "#0d1a13"),
  punch: s("bold", "hot pink with ink", "#cf1f68", "#1c1b3a", "#ffffff", "#17121c"),
  cobalt: s("bold", "cobalt with lime", "#1f3fd1", "#8cb81f", "#ffffff", "#0e1330"),
  rust: s("bold", "rust with steel", "#b23a12", "#44505f", "#ffffff", "#191412"),
  ivory: s("elegant", "ivory with black and gold", "#1f1d1a", "#b08a4a", "#fdfbf6", "#1f1d1a"),
  wine: s("elegant", "wine red with rose", "#6d1f35", "#c98b8b", "#fdfaf9", "#24141a"),
  emerald: s("elegant", "emerald with champagne", "#0f5c4b", "#c9a86a", "#fcfcf9", "#13211d"),
  pearl: s("elegant", "pearl grey with midnight", "#2b3350", "#a58d6f", "#fafafa", "#191c28"),
  rosewood: s("elegant", "rosewood with blush", "#7a3b3b", "#d8a7a0", "#fdf9f8", "#281818"),
  marble: s("elegant", "stone grey with copper", "#4a4a4d", "#b0714a", "#fbfbfa", "#1d1d1f"),
  velvet: s("elegant", "aubergine with gold", "#4b2350", "#c09a4e", "#fcfafc", "#22142a"),
  sapphire: s("elegant", "dark sapphire with silver", "#143a5e", "#8d9bad", "#fbfcfd", "#101c28"),
  candy: s("playful", "candy pink with sky", "#c9327f", "#2f9fe0", "#fffafd", "#2a1524"),
  crayon: s("playful", "crayon blue with yellow", "#2f63d9", "#f7b81b", "#fffefa", "#16203a"),
  jungle: s("playful", "jungle green with orange", "#23834b", "#f98a2e", "#fdfffa", "#14251a"),
  bubble: s("playful", "violet with bubble pink", "#7340c9", "#ef6fae", "#fdfbff", "#221638"),
  circus: s("playful", "circus red with turquoise", "#d0342c", "#19a7a1", "#fffdf9", "#2a1616"),
  melon: s("playful", "melon with fresh green", "#d1495b", "#3c9d5d", "#fffaf9", "#2c171b"),
  robot: s("playful", "turquoise with purple", "#0e8388", "#8b5cf6", "#f9fefe", "#10262a"),
  sunny: s("playful", "tangerine with berry", "#c85a00", "#a72a6d", "#fffcf5", "#2d1c0e"),
  lavender: s("calm", "lavender with soft green", "#6b5b95", "#88b04b", "#fcfbfe", "#231f30"),
  sage: s("calm", "sage with clay", "#5c7a64", "#c08a6b", "#fafbf8", "#1f2822"),
  sand: s("calm", "sand with sea blue", "#8a6d4b", "#5a8ca5", "#fcfaf6", "#2a241c"),
  mist: s("calm", "misty blue with peach", "#4f7690", "#e3a587", "#f9fbfc", "#1b262d"),
  lotus: s("calm", "dusty rose with moss", "#9c5a70", "#7c8f5a", "#fdfafb", "#2b1d22"),
  dawn: s("calm", "soft coral with dusk blue", "#b4614f", "#5f6f9a", "#fffbf9", "#2c1f1d"),
  linen: s("calm", "linen with eucalyptus", "#4e7d74", "#cfae84", "#fbfaf6", "#1e2725"),
  cloud: s("calm", "cloud grey with lilac", "#5d6b85", "#a78bc0", "#fafafc", "#1f232c"),
  midnight: s("dark", "midnight blue with aqua", "#5b9dff", "#3fd0c0", "#0e1420", "#eef2f8"),
  carbon: s("dark", "carbon with orange", "#ff8a3d", "#f5c451", "#131416", "#f2f2f3"),
  aurora: s("dark", "night violet with green", "#a58bff", "#5fd6a4", "#14131c", "#f2f1f8"),
  ember: s("dark", "black with ember red", "#ff6b57", "#ffb259", "#161213", "#f6f0ef"),
  forest: s("dark", "dark forest with moss", "#7cc489", "#e0c068", "#101713", "#eef4ef"),
  studio: s("dark", "studio black with white", "#f2f2f2", "#9aa4b5", "#111113", "#f4f4f5"),
  orchid: s("dark", "deep plum with rose", "#f08bb8", "#8fb4ff", "#18121a", "#f7f0f6"),
  copper: s("dark", "dark brown with copper", "#e39a63", "#8fc1b5", "#17130f", "#f6f1eb"),
} as const satisfies Record<string, Seed>;
export type PaletteName = keyof typeof PALETTES;
export const PALETTE_NAMES = Object.keys(PALETTES) as PaletteName[];
export const palettesOf = (mood: Mood): PaletteName[] => PALETTE_NAMES.filter((n) => PALETTES[n].mood === mood);

export interface Colors { dark: boolean; ground: string; soft: string; card: string; ink: string; faint: string; line: string; field: string; main: string; onMain: string; link: string; second: string; onSecond: string; deep: string; onDeep: string; deepFaint: string; deepLine: string; deepCard: string; deepLink: string; ring: string; danger: string }
/** A few colours are too dark for black words and too light for white ones. They get a touch darker. */
const steady = (c: string): string => (contrast(c, textOn(c)) >= 4.5 ? c : readable(c, "#ffffff"));
/** Every colour of a site. `own` is the exact colour of the brand, when there is one. */
export function colorsOf(name: string, own: string | null = null): Colors {
  const p: Seed = PALETTES[name as PaletteName] ?? PALETTES.ocean;
  const dark = contrast(p.ground, "#000000") < 5;
  const main = steady(own ?? p.main), second = steady(p.second);
  const soft = mix(p.ground, main, dark ? 0.08 : 0.06), card = dark ? mix(p.ground, "#ffffff", 0.06) : "#ffffff";
  // The dark band at the end of a page. On a dark page it is a shade of its own.
  const deep = dark ? mix(p.ground, main, 0.16) : mix(main, "#0c0d12", contrast(main, "#ffffff") > 9 ? 0.35 : 0.68);
  const onDeep = "#ffffff", deepCard = mix(deep, "#ffffff", 0.08);
  const both = (c: string): string => readable(readable(c, soft), card);
  return {
    dark, ground: p.ground, soft, card, ink: p.ink, faint: both(mix(p.ink, p.ground, 0.32)), line: mix(p.ground, p.ink, dark ? 0.17 : 0.13), field: readable(mix(p.ground, p.ink, 0.4), p.ground, 3),
    main, onMain: textOn(main), link: both(main), second, onSecond: textOn(second),
    deep, onDeep, deepFaint: readable(mix("#ffffff", deep, 0.28), deepCard), deepLine: mix(deep, "#ffffff", 0.18), deepCard, deepLink: readable(second, deepCard), ring: readable(main, p.ground, 3), danger: dark ? "#ff8a80" : "#b42318",
  };
}
