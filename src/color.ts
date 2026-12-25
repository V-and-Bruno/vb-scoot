// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { ScootError, warning, type Problem } from "./errors.ts";

type Rgb = [number, number, number];
export function rgb(hex: string): Rgb {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (m === null) throw new ScootError("color.format", `${JSON.stringify(hex)} is not a colour.`, 'Write it like "#1f6feb": a # and six digits or letters a to f.');
  const full = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join("") : m[1]!;
  return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16)) as Rgb;
}
export const hex = (c: readonly number[]): string => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
const linear = (v: number): number => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const light = (c: string): number => { const [r, g, b] = rgb(c).map(linear) as Rgb; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

/** WCAG contrast of two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [light(a), light(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** `t` of the way from one colour to another. */
export const mix = (a: string, b: string, t: number): string => { const [x, y] = [rgb(a), rgb(b)]; return hex(x.map((v, i) => v + (y[i]! - v) * t)); };

/** Black or white text, whichever reads better on this colour. */
export const textOn = (c: string): string => (contrast(c, "#ffffff") >= contrast(c, "#14161a") ? "#ffffff" : "#14161a");

/** The colour, moved towards black or white only as far as text on `ground` needs. */
export function readable(color: string, ground: string, ratio = 4.5): string {
  const goal = light(ground) > 0.4 ? "#000000" : "#ffffff";
  for (let t = 0; t <= 1; t += 0.02) if (contrast(mix(color, goal, t), ground) >= ratio) return t === 0 ? hex(rgb(color)) : mix(color, goal, t);
  return goal;
}

/** Colours that glow: strong and light at the same time. */
export function isNeon(color: string): boolean {
  const c = rgb(color);
  const [max, min] = [Math.max(...c), Math.min(...c)];
  return max >= 235 && (max - min) / max > 0.78 && (max - min) >= 185 && light(color) > 0.28;
}

/** @returns the accent to use, and what the user should know about their choice */
export function accentFor(color: string, ground: string): { accent: string; problems: Problem[] } {
  const problems: Problem[] = [];
  let accent = hex(rgb(color));
  if (isNeon(accent)) {
    const calm = hex(rgb(accent).map((v) => v * 0.62 + 40));
    problems.push(warning("color.neon", `${accent} glows: large areas of it are hard to look at.`, `The calmer ${calm} is used instead.`, { why: "Very bright and very strong colours tire the eyes and look cheap in buttons and backgrounds." }));
    accent = calm;
  }
  const safe = readable(accent, ground);
  if (safe !== accent) {
    problems.push(warning("color.contrast", `${accent} has a contrast of ${contrast(accent, ground).toFixed(1)} on the page background; text needs 4.5.`, `Buttons keep your colour. Links and small text use ${safe}.`));
  }
  return { accent, problems };
}
