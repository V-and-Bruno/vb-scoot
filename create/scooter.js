// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

// The scooter that drives while VB Scoot is downloaded. A terminal that cannot show it gets plain lines instead.

const SCOOTER = [
  "               ▄▄▄▄▄▄▄▄▄▖",
  "    ▗▄▄▄▄▄▄▄▄▄▄▞▀▀▀▀█████▌",
  "    ▀▀▀▀▀▀▀▀▀▀▀▀▘   ▝▜██▀",
  "                     ▟██▖",
  "                    ▗████▖",
  "                   ▗█████▙",
  "                   ███████▙",
  "                  ▟████████████▄▖",
  "   ▗▄▄▄▄▖▝██████████████▘▗▄▄▄▄▖▀█▖",
  "  ▟██████▙▝████████████▘▟██████▙",
  "  ███@@███              ███@@███",
  "  ▜██████▛              ▜██████▛",
  "   ▝▀▀▀▀▘                ▝▀▀▀▀▘",
];
const NAME = ["█ █ █▄▄   █▀ █▀▀ █▀█ █▀█ ▀█▀", "▀▄▀ █▄█   ▄█ █▄▄ █▄█ █▄█  █"];
const HUBS = ["▘▗", "▝▖", "▗▘", "▖▝"];
/** Speed lines: row, length, and how far each one starts. */
const WIND = [[2, 3, 0], [5, 6, 4], [7, 4, 9], [9, 2, 2]];
const LEFT = 6, BIKE = 34, GAP = 4;
export const WIDE = LEFT + BIKE + GAP + 28, NARROW = 62; // the line below the road has to fit
const TIPS = [
  "Next, VB Scoot asks one small question at a time.",
  "Answer them yourself, or let a model on this computer do it.",
  "You never write code. You can change every answer later.",
  "Your words stay on this computer until you put the site online.",
];

// Sky blue, violet and pink: the blend of the logo.
const BLEND = [[98, 214, 255], [165, 139, 255], [255, 138, 196]];
/** @param {number} at from 0 to 1 @param {number} depth the bits of colour the terminal has */
function paint(at, depth) {
  const x = Math.min(1, Math.max(0, at)) * 2, [a, b] = x < 1 ? [BLEND[0], BLEND[1]] : [BLEND[1], BLEND[2]];
  const rgb = a.map((v, i) => Math.round(v + (b[i] - v) * (x < 1 ? x : x - 1)));
  if (depth >= 24) return `\x1b[38;2;${rgb.join(";")}m`;
  const [r, g, u] = rgb.map((v) => Math.round((v / 255) * 5));
  return `\x1b[38;5;${16 + 36 * r + 6 * g + u}m`;
}
const time = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/**
 * One picture of the ride, as lines.
 * @param {number} turn which picture; the wheels, the wind and the road follow it
 * @param {{ columns: number, depth: number, says: string, seconds: number, driving: boolean }} o
 */
export function picture(turn, { columns, depth, says, seconds, driving }) {
  const color = depth >= 8, wide = columns > WIDE, out = [""];
  const dim = (text) => (color ? `\x1b[2m${text}\x1b[22m` : text), bold = (text) => (color ? `\x1b[1m${text}\x1b[22m` : text);
  SCOOTER.forEach((row, y) => {
    const line = [...(" ".repeat(LEFT) + row.replaceAll("@@", HUBS[driving ? turn % HUBS.length : 0])).padEnd(LEFT + BIKE)];
    for (const [at, long, start] of driving ? WIND : []) if (at === y) for (let i = 0; i < long; i += 1) { const x = LEFT + 2 - ((turn + start) % 12) + i; if (x >= 0 && line[x] === " " && x < LEFT + 2) line[x] = "─"; }
    const side = !wide ? "" : y === 4 || y === 5 ? bold(NAME[y - 4]) : y === 7 ? "Scoot forward or scoot away." : "";
    while (side === "" && line.at(-1) === " ") line.pop();
    let text = "", last = "";
    line.forEach((c, x) => { const code = c === " " || !color ? last : paint((x - LEFT) / BIKE, depth); text += (code === last ? "" : code) + c; last = code; });
    if (last !== "") text += "\x1b[39m";
    out.push(side === "" ? text : `${text}${" ".repeat(GAP)}${side}`);
  });
  const road = Math.min(columns - 1, WIDE);
  out.push(dim(Array.from({ length: road }, (_, x) => ((x + (driving ? turn : 0)) % 8 < 5 ? "━" : " ")).join("").trimEnd()), "");
  out.push(`  ${bold(says)}  ${dim(time(seconds))}`);
  if (driving) { const tip = TIPS[Math.floor(seconds / 10) % TIPS.length]; if (tip.length + 3 < columns) out.push(`  ${dim(tip)}`); }
  return out;
}

/** Whether this terminal can show it: a real one, large enough, with letters that hold the blocks. */
export function canDrive(out = process.stdout, env = process.env, platform = process.platform) {
  if (out.isTTY !== true || env.CI || env.TERM === "dumb" || env.TERM === "linux") return false;
  if (platform === "win32" && !env.WT_SESSION && !env.TERM_PROGRAM) return false; // the old console has no such letters
  return (out.columns ?? 0) > NARROW && (out.rows ?? 0) > SCOOTER.length + 7;
}
const depthOf = (out, env) => (env.NO_COLOR ? 1 : env.WT_SESSION ? 24 : out.getColorDepth?.(env) ?? 1);

/** Drives until arrive() is called. It draws over itself and leaves the last picture standing. */
export function drive(says, out = process.stdout, env = process.env) {
  const from = Date.now();
  let turn = 0, high = 0;
  const draw = (words, driving) => {
    const lines = picture(turn, { columns: out.columns ?? 80, depth: depthOf(out, env), says: words, seconds: (Date.now() - from) / 1000, driving });
    out.write(`${high > 0 ? `\x1b[${high}A\r` : ""}\x1b[0J${lines.join("\n")}\n`);
    high = lines.length; turn += 1;
  };
  const show = () => out.write("\x1b[?25h");
  out.write("\x1b[?25l");
  process.once("exit", show);
  draw(says, true);
  const timer = setInterval(() => draw(says, true), 160);
  return { arrive(words) { clearInterval(timer); draw(words, false); show(); process.off("exit", show); } };
}
