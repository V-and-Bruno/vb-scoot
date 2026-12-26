// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Part } from "./index.ts";

// Movements any design can use. Put data-move="<name>" on an element that holds:
//   glide    [data-track] with items: a row that glides past without an end. data-back turns the direction round.
//   swipe    [data-track] with items: a row to swipe, with arrows.
//   cover    [data-track] with items of one width: like swipe, the middle one in front and the others turned away.
//   pile     the cards themselves: each stays in place while the next one comes over it.
//   tabs     parts with data-tab="Name": one is shown, the names become tabs. Give each part a heading for pages without a script.
//   fade     [data-track] with items: one at a time. data-self: they change by themselves, with a button to stop.
//   flip     [data-front] and [data-back]: a card that turns over with a button in its lower right corner. Leave room for it.
//   wipe     two pictures in boxes of one shape: drag the line between them, such as before and after.
// Without a script all of them show everything. The CSS is in template/effects/parts.css.

const ICONS = { back: "M15 18l-6-6 6-6", on: "M9 6l6 6-6 6", up: "M6 15l6-6 6 6", down: "M6 9l6 6 6-6", pause: "M8 5v14M16 5v14", play: "M7 5l12 7-12 7z", turn: "M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5", close: "M6 6l12 12M18 6L6 18" };
type IconName = keyof typeof ICONS;
/** Give a button another meaning. */
export function change(b: HTMLButtonElement, says: string, icon: IconName): void {
  set(b, { "aria-label": says });
  b.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[icon]}"/></svg>`;
}
/** A small round button for a part, in the colours of the site. */
export function control(says: string, icon: IconName, press: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "inline-flex size-11 items-center justify-center rounded-full border bg-card text-foreground disabled:opacity-40 aria-disabled:opacity-40";
  change(b, says, icon);
  b.addEventListener("click", press);
  return b;
}
/** The buttons below a part. */
export const row = (...buttons: HTMLElement[]): HTMLElement => { const box = document.createElement("div"); box.className = "mt-4 flex justify-center gap-2"; box.append(...buttons); return box; };
const set = (el: Element, names: Record<string, string>): void => { for (const [k, v] of Object.entries(names)) el.setAttribute(k, v); };
const trackOf = (el: HTMLElement): [HTMLElement, HTMLElement[]] | null => { const track = el.querySelector<HTMLElement>("[data-track]"); return track === null || track.children.length === 0 ? null : [track, [...track.children] as HTMLElement[]]; };
/** A button at the end of a row stays reachable, or the keyboard would lose its place. */
const off = (b: HTMLElement, is: boolean): void => { if (is) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled"); };
const nameOf = (el: HTMLElement): string => el.closest("[data-section]")?.querySelector("h1, h2")?.textContent ?? "Items";
let made = 0;

const swipe: Part = (el, calm) => {
  const found = trackOf(el);
  if (found === null) return;
  const [track, items] = found;
  const far = (): number => track.scrollWidth - track.clientWidth;
  const step = (way: number): void => track.scrollBy({ left: way * (items.length > 1 ? items[1]!.offsetLeft - items[0]!.offsetLeft : track.clientWidth), behavior: calm ? "auto" : "smooth" });
  const back = control("Back", "back", () => step(-1)), on = control("Next", "on", () => step(1)), box = row(back, on);
  const look = (): void => {
    const at = Math.abs(track.scrollLeft), fits = far() <= 8;
    off(back, at < 8); off(on, at > far() - 8);
    box.hidden = fits;
    // Only a row that can move is a stop for the keyboard.
    if (fits) { track.removeAttribute("tabindex"); track.removeAttribute("aria-label"); } else { track.tabIndex = 0; track.setAttribute("aria-label", nameOf(el)); }
  };
  track.addEventListener("scroll", look, { passive: true });
  track.addEventListener("keydown", (e) => {
    if (e.target !== track || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") step(e.key === "ArrowRight" ? 1 : -1);
    else if (e.key === "Home" || e.key === "End") track.scrollTo({ left: e.key === "Home" ? 0 : far(), behavior: calm ? "auto" : "smooth" });
    else return;
    e.preventDefault();
  });
  new ResizeObserver(look).observe(track);
  el.append(box);
  look();
};

/** Movements any design can use. */
export const PARTS: Record<string, Part> = {
  swipe,
  glide(el, calm) {
    const found = trackOf(el);
    if (found === null || calm) return;
    const [track, once] = found;
    const add = (): void => { for (const x of once) { const copy = x.cloneNode(true) as HTMLElement; copy.setAttribute("aria-hidden", "true"); copy.inert = true; for (const c of [copy, ...copy.querySelectorAll("[data-reveal], [id]")]) { c.removeAttribute("data-reveal"); c.removeAttribute("id"); } track.append(copy); } };
    el.dataset["on"] = "";
    let rounds = 1;
    // Enough copies to fill twice the width, and an even number of rounds, so the end meets the start. Again when the window grows.
    const fill = (): void => {
      while ((track.scrollWidth < el.clientWidth * 2 || rounds % 2 === 1) && rounds < 24) { add(); rounds += 1; }
      el.style.setProperty("--gap", `${parseFloat(getComputedStyle(track).columnGap) || 0}px`);
      el.style.setProperty("--for", `${Math.max(12, Math.round(track.scrollWidth / 2 / 50))}s`);
    };
    let wide = 0;
    new ResizeObserver(() => { if (el.clientWidth > wide) { wide = el.clientWidth; fill(); } }).observe(el);
    // The browser moves the row to show what the keyboard is on; afterwards it goes back.
    el.addEventListener("focusout", () => { el.scrollLeft = 0; });
    // What moves by itself for longer than five seconds can be stopped by everyone.
    const b = control("Stop the movement", "pause", () => { const still = el.toggleAttribute("data-paused"); change(b, still ? "Start the movement" : "Stop the movement", still ? "play" : "pause"); });
    b.classList.add("opacity-60");
    el.after(row(b));
  },
  cover(el, calm) {
    const found = trackOf(el);
    if (found === null) return;
    swipe(el, calm);
    if (calm) return;
    const [track, items] = found;
    let asked = 0;
    const look = (): void => {
      asked = 0;
      const middle = track.scrollLeft + track.clientWidth / 2, wide = items[0]!.offsetWidth;
      for (const x of items) x.style.setProperty("--d", Math.max(-1, Math.min(1, (x.offsetLeft + x.offsetWidth / 2 - middle) / wide)).toFixed(3));
    };
    const ask = (): void => { asked ||= requestAnimationFrame(look); };
    el.dataset["on"] = "";
    track.addEventListener("scroll", ask, { passive: true });
    // Room at both ends, so the first and the last can stand in the middle.
    new ResizeObserver(() => { track.style.paddingInline = `${Math.max(0, (track.clientWidth - items[0]!.offsetWidth) / 2)}px`; ask(); }).observe(track);
  },
  pile(el, calm) {
    const cards = [...el.children] as HTMLElement[];
    // A card higher than the window stays only once its end was seen. CSS does that with this height.
    const size = new ResizeObserver(() => { for (const c of cards) c.style.setProperty("--h", `${c.offsetHeight}px`); });
    cards.forEach((c, i) => { if (c.style.getPropertyValue("--n") === "") c.style.setProperty("--n", String(i)); size.observe(c); });
    // The keyboard can reach a card that lies under others: then the page goes back to it.
    el.addEventListener("focusin", (e) => {
      const i = cards.findIndex((c) => c.contains(e.target as Node)), next = cards[i + 1];
      if (next === undefined || !(e.target as Element).matches(":focus-visible") || next.getBoundingClientRect().top >= (e.target as Element).getBoundingClientRect().bottom) return;
      const gap = parseFloat(getComputedStyle(el).rowGap) || 0, before = cards.slice(0, i).reduce((sum, c) => sum + c.offsetHeight + gap, 0);
      scrollTo({ top: el.getBoundingClientRect().top + scrollY + before - parseFloat(getComputedStyle(cards[i]!).top || "0"), behavior: calm ? "auto" : "smooth" });
    });
  },
  tabs(el) {
    const parts = [...el.querySelectorAll<HTMLElement>(":scope > [data-tab]")];
    if (parts.length < 2) return;
    const list = document.createElement("div"), id = `tabs-${(made += 1)}`;
    set(list, { role: "tablist", "aria-label": nameOf(el) });
    const show = (n: number, focus = false): void => tabs.forEach((t, i) => {
      const on = i === n;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      parts[i]!.inert = !on;
      parts[i]!.toggleAttribute("data-shown", on);
      if (on && focus) t.focus();
    });
    const tabs = parts.map((p, i) => {
      const t = document.createElement("button");
      t.type = "button"; t.id = `${id}-${i}`; t.textContent = p.dataset["tab"]!;
      p.id ||= `${id}-${i}-part`;
      set(t, { role: "tab", "aria-controls": p.id });
      set(p, { role: "tabpanel", "aria-labelledby": t.id, tabindex: "0" });
      t.addEventListener("click", () => show(i));
      return t;
    });
    list.append(...tabs);
    list.addEventListener("keydown", (e) => {
      const now = tabs.indexOf(document.activeElement as HTMLButtonElement), to = ({ ArrowRight: now + 1, ArrowLeft: now - 1, Home: 0, End: tabs.length - 1 } as Record<string, number>)[e.key];
      if (now < 0 || to === undefined) return;
      e.preventDefault();
      show((to + tabs.length) % tabs.length, true);
    });
    el.prepend(list);
    el.dataset["on"] = "";
    show(0);
  },
  fade(el, calm) {
    const found = trackOf(el);
    if (found === null || found[1].length < 2) return;
    const [track, items] = found;
    let at = 0, self = !calm && "self" in el.dataset, busy = false, seen = false;
    const show = (n: number): void => { at = (n + items.length) % items.length; items.forEach((x, i) => { x.inert = i !== at; x.toggleAttribute("data-shown", i === at); }); };
    const say = (): void => { track.setAttribute("aria-live", self ? "off" : "polite"); if (self) change(stop, "Stop the movement", "pause"); else change(stop, "Start the movement", "play"); };
    const go = (way: number) => (): void => { self = false; say(); show(at + way); };
    const stop = control("Stop the movement", "pause", () => { self = !self; say(); });
    say();
    for (const [name, is] of [["pointerenter", true], ["pointerleave", false], ["focusin", true], ["focusout", false]] as const) track.addEventListener(name, () => { busy = is; });
    if (self) {
      new IntersectionObserver((x) => { seen = x.at(-1)!.isIntersecting; }).observe(el);
      setInterval(() => { if (self && seen && !busy && !document.hidden) show(at + 1); }, 6000);
    }
    el.dataset["on"] = "";
    el.append(row(control("Back", "back", go(-1)), ...(self ? [stop] : []), control("Next", "on", go(1))));
    show(0);
  },
  flip(el) {
    const front = el.querySelector<HTMLElement>("[data-front]"), back = el.querySelector<HTMLElement>("[data-back]");
    if (front === null || back === null) return;
    const show = (): void => { const over = "over" in el.dataset; front.inert = over; back.inert = !over; b.setAttribute("aria-pressed", String(over)); };
    const b = control("Turn over", "turn", () => { el.toggleAttribute("data-over"); show(); });
    b.classList.add("absolute", "right-4", "bottom-4");
    el.append(b);
    el.dataset["on"] = "";
    show();
  },
  wipe(el) {
    if (el.children.length !== 2) return;
    const line = document.createElement("input"), move = (): void => el.style.setProperty("--at", `${line.value}%`);
    set(line, { type: "range", "aria-label": "Move the line between the two pictures" });
    line.addEventListener("input", move);
    el.append(line);
    el.dataset["on"] = "";
    move();
  },
};
