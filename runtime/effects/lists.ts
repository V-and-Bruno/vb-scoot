// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Part } from "./index.ts";

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WORD = "(sun(?:day)?s?|mon(?:day)?s?|tue(?:s(?:day)?)?s?|wed(?:nesday)?s?|thu(?:r?s?(?:day)?)?s?|fri(?:day)?s?|sat(?:urday)?s?)";
const ONE = new RegExp(`^${WORD}$`), RANGE = new RegExp(`^${WORD} ?(?:to|until|till|through|[-–—]) ?${WORD}$`);
const number = (word: string): number => DAYS.indexOf(word.slice(0, 3));
/** The days a row speaks of, 0 is Sunday. Null when it is not completely clear. */
export function daysOf(text: string): number[] | null {
  const said = text.trim().toLowerCase().replaceAll(".", "").replace(/\s+/g, " ");
  if (/^(every ?day|daily|all week|7 days a week)$/.test(said)) return [0, 1, 2, 3, 4, 5, 6];
  const range = RANGE.exec(said);
  if (range !== null) { const from = number(range[1]!); return Array.from({ length: ((number(range[2]!) - from + 7) % 7) + 1 }, (_, i) => (from + i) % 7); }
  const each = said.split(/ ?(?:,|&|\+|\/|\band\b) ?/).filter((x) => x !== "");
  return each.length > 0 && each.every((x) => ONE.test(x)) ? each.map(number) : null;
}
/** The rows that are about this day. A weekend is not the same everywhere: it counts only when exactly two days are left for it. */
export function rowsOf(rows: string[], day: number): number[] {
  const days = rows.map(daysOf), open = days.flatMap((d, i) => (d === null ? [i] : []));
  const left = [0, 1, 2, 3, 4, 5, 6].filter((d) => !days.some((x) => x?.includes(d)));
  if (open.length === 1 && left.length === 2 && /^(the )?weekends?$/i.test(rows[open[0]!]!.trim())) days[open[0]!] = left;
  return days.flatMap((d, i) => (d?.includes(day) ? [i] : []));
}

/** Movements only the list designs use. */
export const LIST_PARTS: Record<string, Part> = {
  "list-light"(el) {
    el.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      el.dataset["on"] = "";
      for (const field of el.children as HTMLCollectionOf<HTMLElement>) { const box = field.getBoundingClientRect(); field.style.setProperty("--x", `${Math.round(e.clientX - box.left)}px`); field.style.setProperty("--y", `${Math.round(e.clientY - box.top)}px`); }
    }, { passive: true });
  },
  "list-today"(el) {
    const rows = [...el.querySelectorAll<HTMLElement>("[data-day]")];
    for (const i of rowsOf(rows.map((r) => r.querySelector("dt > span")?.textContent ?? ""), new Date().getDay())) {
      rows[i]!.dataset["now"] = "";
      rows[i]!.querySelector<HTMLElement>("[data-today]")!.hidden = false;
    }
  },
};
