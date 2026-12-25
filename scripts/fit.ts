// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

// Draws docs/media/fit.svg and the table in docs/designs.md from the real rules in catalog/designs/fit.ts:
// node scripts/fit.ts. A test compares them, so the picture and the page can never say something else than the code.

import { readFileSync, writeFileSync } from "node:fs";
import { CLASHES, EDGES, type Edge } from "../catalog/designs/fit.ts";

const ALL = Object.keys(EDGES) as Edge[];
const START = "<!-- the table: node scripts/fit.ts -->", END = "<!-- end of the table -->";

/** The rules as a Markdown table: rows are bottom edges, columns are top edges. */
export function table(): string {
  const row = (cells: string[]): string => `| ${cells.join(" | ")} |`;
  return [
    row(["The upper section ends with ↓, the lower one starts with →", ...ALL.map((x) => `\`${x}\``)]), row(["---", ...ALL.map(() => ":---:")]),
    ...ALL.map((upper) => row([`**\`${upper}\`**`, ...ALL.map((lower) => (CLASHES[upper]?.[lower] === undefined ? "✓" : "✗"))])),
    "", "Why each ✗ does not go together:", "",
    ...ALL.flatMap((upper) => ALL.flatMap((lower) => { const why = CLASHES[upper]?.[lower]; return why === undefined ? [] : [`- \`${upper}\`, then \`${lower}\`: ${why}`]; })),
  ].join("\n");
}
/** The page with the table of today in it. */
export function withTable(page: string): string {
  const from = page.indexOf(START), to = page.indexOf(END);
  if (from < 0 || to < from) throw new Error("docs/designs.md has lost the two marks around its table.");
  return `${page.slice(0, from)}${START}\n\n${table()}\n\n${page.slice(to)}`;
}

const text = (x: number, y: number, words: string, more = 'class="t"'): string => `<text x="${x}" y="${y}" ${more}>${words.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</text>`;
/** The words in lines of at most `most` letters. */
function lines(x: number, y: number, words: string, most: number, more?: string): string {
  const out: string[] = [];
  for (const w of words.split(" ")) { const last = out.at(-1); if (last !== undefined && `${last} ${w}`.length <= most) out[out.length - 1] = `${last} ${w}`; else out.push(w); }
  return out.map((l, i) => text(x, y + i * 21, l, more)).join("");
}
/** A page part as a small drawing: a title and two lines of words. */
const words = (x: number, y: number): string => `<rect x="${x}" y="${y}" width="84" height="8" rx="4" fill="#e6e8ec"/><rect x="${x}" y="${y + 18}" width="150" height="6" rx="3" fill="#6d7380"/><rect x="${x}" y="${y + 32}" width="120" height="6" rx="3" fill="#6d7380"/>`;
const panel = (x: number, w: number, step: string, title: string): string => `<rect x="${x}" y="20" width="${w}" height="440" rx="12" fill="#101114"/>${text(x + 20, 54, step, 'class="n"')}${text(x + 42, 54, title, 'class="h"')}`;

/** The picture of the README. Words are words, there is no script, and it has a ground of its own, so it reads in light and dark. */
export function picture(): string {
  const left = 432, top = 128, w = 48, h = 50, why = CLASHES.band!.band!;
  const cells = ALL.flatMap((upper, r) => ALL.map((lower, c) => {
    const x = left + c * w, y = top + r * h, clash = CLASHES[upper]?.[lower] !== undefined, cx = x + 22, cy = y + 23;
    return `<g data-pair="${upper}-${lower}" data-fits="${clash ? "no" : "yes"}"><rect x="${x}" y="${y}" width="44" height="46" rx="8" fill="${clash ? "#43202c" : "#17251d"}"/><path d="${clash ? `M${cx - 7} ${cy - 7}l14 14M${cx + 7} ${cy - 7}l-14 14` : `M${cx - 8} ${cy}l5 6 11-12`}" fill="none" stroke="${clash ? "#ff9bb5" : "#8fd6a5"}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  })).join("\n");
  const ring = `<rect x="${left + ALL.indexOf("band") * w - 3}" y="${top + ALL.indexOf("band") * h - 3}" width="50" height="52" rx="10" fill="none" stroke="#c3b1ff" stroke-width="3"/>`;
  return `<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- Copyright 2026 V and Bruno LLC. Drawn by scripts/fit.ts from the rules in catalog/designs/fit.ts. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 480" width="1000" height="480" role="img" aria-labelledby="t d">
<title id="t">Sections that fit together</title>
<desc id="d">The bottom edge of one section meets the top edge of the next. A small table says which edges fit. VB Scoot only chooses designs that fit. When a person chooses a clash, vbs doctor says why and gives the command that solves it.</desc>
<style>text{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}.t{font-size:15px;fill:#d5d8de}.h{font-size:18px;font-weight:700;fill:#f1f2f4}.n{font-size:18px;font-weight:700;fill:#a78bfa}.e{font-size:15px;font-weight:600;fill:#f1f2f4}.s{font-size:14px;fill:#b3b7c0}.d{font-size:14px;font-weight:700;fill:#171717}.c{font:14px ui-monospace,Consolas,Menlo,monospace;fill:#c3b1ff}</style>
<defs><linearGradient id="g"><stop stop-color="#7cc8ff"/><stop offset=".5" stop-color="#a78bfa"/><stop offset="1" stop-color="#ff8ac0"/></linearGradient></defs>
<rect width="1000" height="480" rx="16" fill="#1d2026"/><rect x="20" y="4" width="960" height="4" rx="2" fill="url(#g)"/>
${panel(20, 290, "1", "Two sections meet")}
<rect x="40" y="78" width="250" height="118" rx="8" fill="#262a32"/>${text(56, 104, "Section A", 'class="e"')}${words(56, 116)}
<rect x="40" y="172" width="250" height="28" fill="#a78bfa"/>${text(56, 191, "its bottom edge: band", 'class="d"')}
<rect x="40" y="204" width="250" height="118" rx="8" fill="#262a32"/><rect x="40" y="204" width="250" height="28" fill="#a78bfa"/>${text(56, 223, "its top edge: band", 'class="d"')}
${text(56, 260, "Section B", 'class="e"')}${words(56, 272)}
${lines(40, 354, "Every design says what its two edges look like. Only the edges that touch matter.", 36)}
${panel(326, 358, "2", "One small table decides")}
${text(left - 2, 92, "B starts with", 'class="s"')}${text(346, 118, "A ends with", 'class="s"')}
${ALL.map((x, i) => text(left + i * w + 22, 116, x, 'class="s" text-anchor="middle"')).join("")}
${ALL.map((x, i) => text(346, top + i * h + 28, x, 'class="e"')).join("")}
${cells}
${ring}
${lines(346, 404, "And two neighbours never move in the same way.", 44)}
${panel(700, 280, "3", "So it looks right")}
${text(720, 92, "VB Scoot chooses", 'class="e"')}${lines(720, 114, "It only takes designs that fit.", 34)}
${text(720, 158, "You choose", 'class="e"')}${lines(720, 180, "Take any you like. If two clash, vbs doctor tells you why:", 34)}
<rect x="720" y="238" width="240" height="138" rx="8" fill="#1d2026"/>${text(734, 264, "vbs doctor", 'class="c"')}${lines(734, 290, why, 30, 'class="t" style="fill:#ffc98a"')}
${text(734, 342, "vbs set", 'class="c"')}${text(734, 362, "design:home/partners row", 'class="c"')}
${lines(720, 404, "One command, and it fits. The words stay the same.", 34)}
</svg>
`;
}

if (import.meta.main) {
  const at = (file: string): URL => new URL(`../docs/${file}`, import.meta.url);
  writeFileSync(at("media/fit.svg"), picture());
  writeFileSync(at("designs.md"), withTable(readFileSync(at("designs.md"), "utf8").replaceAll("\r\n", "\n")));
}
