// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Part } from "./index.ts";

const ARROW = { back: "M15 18l-6-6 6-6", on: "M9 6l6 6-6 6", pause: "M8 5v14M16 5v14", play: "M7 5l12 7-12 7z", close: "M6 6l12 12M18 6L6 18" };
/** A small round button for a part, in the colours of the site. */
export function control(says: string, icon: keyof typeof ARROW, press: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.setAttribute("aria-label", says);
  b.className = "inline-flex size-11 items-center justify-center rounded-full border bg-card text-foreground disabled:opacity-40";
  b.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ARROW[icon]}"/></svg>`;
  b.addEventListener("click", press);
  return b;
}
const row = (...buttons: HTMLElement[]): HTMLElement => { const box = document.createElement("div"); box.className = "mt-4 flex justify-center gap-2"; box.append(...buttons); return box; };

/** Movements any design can use. */
export const PARTS: Record<string, Part> = {
  glide(el, calm) {
    const track = el.querySelector<HTMLElement>("[data-track]");
    if (track === null || calm) return;
    const once = [...track.children];
    if (once.length === 0) return;
    const add = (): void => { for (const x of once) { const copy = x.cloneNode(true) as HTMLElement; copy.setAttribute("aria-hidden", "true"); copy.inert = true; track.append(copy); } };
    el.dataset["on"] = "";
    // Enough copies to fill twice the width, and an even number of rounds, so the end meets the start.
    let rounds = 1;
    while ((track.scrollWidth < el.clientWidth * 2 || rounds % 2 === 1) && rounds < 12) { add(); rounds += 1; }
    if (rounds % 2 === 1) { add(); rounds += 1; }
    el.style.setProperty("--for", `${Math.max(12, Math.round(track.scrollWidth / 2 / 50))}s`);
    // What moves by itself for longer than five seconds can be stopped by everyone.
    const b = control("Stop the movement", "pause", () => { const off = el.toggleAttribute("data-paused"); b.setAttribute("aria-pressed", String(off)); b.setAttribute("aria-label", off ? "Start the movement" : "Stop the movement"); });
    b.classList.add("opacity-60");
    el.after(row(b));
  },
  swipe(el, calm) {
    const track = el.querySelector<HTMLElement>("[data-track]");
    if (track === null) return;
    const step = (way: 1 | -1): void => track.scrollBy({ left: way * ((track.children[1] as HTMLElement | undefined)?.offsetLeft ?? track.clientWidth) - way * ((track.children[0] as HTMLElement | undefined)?.offsetLeft ?? 0), behavior: calm ? "auto" : "smooth" });
    const back = control("Back", "back", () => step(-1)), on = control("Next", "on", () => step(1));
    const box = row(back, on);
    const look = (): void => { back.disabled = track.scrollLeft < 8; on.disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 8; box.hidden = track.scrollWidth <= track.clientWidth + 8; track.tabIndex = box.hidden ? -1 : 0; };
    track.addEventListener("scroll", look, { passive: true });
    new ResizeObserver(look).observe(track);
    el.append(box);
    look();
  },
};
