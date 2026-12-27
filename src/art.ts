// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

/** The moped for a normal terminal: ASCII only, at most 60 columns and 12 lines. */
const LARGE = String.raw`
                                      _____
         __________________          (____ )
        (__________________)             \ \
 -----   _    ______                      \ \
        | |  / / __ )                      \ \
-----   | | / / __  |                       \ \___
        | |/ / /_/ /    S C O O T            \    '-.
  ----  |___/_____/___________________________\______\
          .--. \_____________________________/ .--.
         ( () )                                ( () )
          '--'                                  '--'
`;

/** The moped for a narrow terminal: at most 28 columns. */
const SMALL = String.raw`
                 ___
      _________  (__ )
 --- (_________)    \\
--    VB SCOOT       \\__
 ---  ________________\__\
      (o)\___________/ (o)
`;

const lines = (art: string): string[] => art.split("\n").slice(1, -1);

// Sky blue, violet and pink: the blend of the logo.
const BLEND = [[98, 214, 255], [165, 139, 255], [255, 138, 196]] as const;

/** Colour only where somebody can see it: a terminal, and no NO_COLOR. */
const colorful = (color: boolean | undefined): boolean => color ?? (process.stdout.isTTY === true && !process.env["NO_COLOR"]);

/** Colours a line with the blend, by column, so that several lines line up. */
function blend(line: string, width: number): string {
  let out = "";
  let last = "";
  [...line].forEach((char, column) => {
    if (char === " ") { out += char; return; }
    const at = Math.min(1, column / Math.max(1, width - 1)) * 2;
    const [from, to] = at < 1 ? [BLEND[0], BLEND[1]] : [BLEND[1], BLEND[2]];
    const code = `\x1b[38;2;${from.map((v, i) => Math.round(v + (to[i]! - v) * (at < 1 ? at : at - 1))).join(";")}m`;
    out += code === last ? char : code + char;
    last = code;
  });
  return last === "" ? out : `${out}\x1b[0m`;
}

/**
 * The moped at speed, with VB SCOOT as its body.
 * @param options.color true or false decides; left out, the terminal and NO_COLOR decide
 * @param options.width the columns there are; left out, the terminal's width
 */
export function scooter(options: { color?: boolean; width?: number } = {}): string {
  const large = lines(LARGE);
  const full = Math.max(...large.map((line) => line.length));
  const art = (options.width ?? process.stdout.columns ?? 80) >= full ? large : lines(SMALL);
  const width = Math.max(...art.map((line) => line.length));
  return (colorful(options.color) ? art.map((line) => blend(line, width)) : art).join("\n");
}

const RIDER = String.raw`o_\o`;
const ROAD = 24;

/**
 * One line of progress: a tiny scooter on its road. It arrives when step reaches of.
 * @param options.far the part of the road behind it, when that is not simply step / of
 */
export function ride(step: number, of: number, options: { color?: boolean; far?: number } = {}): string {
  const total = Number.isFinite(of) ? Math.max(1, Math.floor(of)) : 1;
  const done = Number.isFinite(step) ? Math.min(total, Math.max(0, Math.floor(step))) : 0;
  const behind = done === total ? ROAD : Math.min(ROAD - 1, Math.floor((options.far ?? done / total) * ROAD));
  const ridden = "=".repeat(behind) + RIDER;
  const count = `${String(done).padStart(String(total).length)}/${total}`;
  return `|${colorful(options.color) ? blend(ridden, ROAD + RIDER.length) : ridden}${".".repeat(ROAD - behind)}| ${count}`;
}

const DONE = ["Scooted. Smooth ride.", "Parked, and not a scratch.", "Done. That was a clean lane.", "Kickstand down. All done.", "There already. Nice push.", "Wheels still spinning, work is done."];
const STOP = ["Scooting away. Nothing left on the road.", "Brakes on. See you next ride.", "Stopped. The helmet stays by the door.", "Parked for now. Hop on any time.", "Off the road. Safe walk home."];

/** A short line for the end of a job. The same index always gives the same line. */
export function cheer(index = 0, kind: "done" | "stop" = "done"): string {
  const from = kind === "done" ? DONE : STOP;
  const at = Number.isFinite(index) ? Math.trunc(index) % from.length : 0;
  return from[at < 0 ? at + from.length : at]!;
}
