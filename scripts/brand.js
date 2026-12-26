// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
// Draws the PNGs of the brand mark from its SVGs. Run it after a change to an SVG: node scripts/brand.js
import { readFileSync, writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

const root = new URL("../", import.meta.url);
const pictures = [
  ["docs/media/logo.svg", "docs/media/logo.png", 1200],
  // For small sizes: the scooter alone, without the word and the wind.
  // At 16 pixels the letters would be a smudge: a plain white box takes their place.
  ["docs/media/favicon-16.svg", "docs/media/favicon-16.png", 16],
  ["docs/media/favicon.svg", "docs/media/favicon-32.png", 32],
  ["brand/icon.svg", "brand/icon-180.png", 180],
  ["brand/icon.svg", "brand/icon-512.png", 512],
];

for (const [from, to, width] of pictures) {
  const picture = new Resvg(readFileSync(new URL(from, root), "utf8"), { fitTo: { mode: "width", value: width }, font: { loadSystemFonts: false } }).render();
  writeFileSync(new URL(to, root), picture.asPng());
  console.log(`${to} ${picture.width}x${picture.height}`);
}
