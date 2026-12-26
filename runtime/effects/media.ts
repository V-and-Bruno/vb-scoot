// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Part } from "./index.ts";
import { control } from "./parts.ts";

const inside = (el: HTMLElement): HTMLElement[] => [...(el.querySelector("[data-track]")?.children ?? [])] as HTMLElement[];
const make = (tag: string, look: string, ...children: (Node | string)[]): HTMLElement => { const x = document.createElement(tag); x.className = look; x.append(...children); return x; };

/** Movements only the picture and people designs use. */
export const MEDIA_PARTS: Record<string, Part> = {
  /** Pictures are links to the large file. With the script they open on top of the page instead. */
  large(el) {
    const links = [...el.querySelectorAll<HTMLAnchorElement>("a[data-large]")];
    if (links.length === 0 || !("showModal" in HTMLDialogElement.prototype)) return;
    const box = document.createElement("dialog"), picture = document.createElement("img"), says = make("p", "");
    let at = 0;
    const show = (n: number): void => {
      at = (n + links.length) % links.length;
      const from = links[at]!.querySelector("img")!;
      picture.sizes = "100vw";
      picture.srcset = from.srcset;
      picture.src = links[at]!.href;
      picture.alt = from.alt;
      says.textContent = `${at + 1} / ${links.length}`;
    };
    const close = control("Close", "close", () => box.close());
    box.className = "on-deep";
    box.dataset["viewer"] = "";
    box.setAttribute("aria-label", "Pictures");
    says.setAttribute("role", "status");
    box.append(picture, make("div", "flex items-center justify-center gap-4 p-4", control("Back", "back", () => show(at - 1)), says, control("Next", "on", () => show(at + 1)), close));
    box.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") show(at - 1); if (e.key === "ArrowRight") show(at + 1); });
    box.addEventListener("click", (e) => { if (e.target === box) box.close(); });
    // The focus goes to the last picture that was seen, not only to the first one that was pressed.
    box.addEventListener("close", () => links[at]!.focus());
    links.forEach((a, i) => a.addEventListener("click", (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); show(i); box.showModal(); }));
    el.append(box);
  },
  /** One big picture in a row to swipe, small ones to choose from. The small ones are links to the big ones, so this only makes it smooth. */
  stage(el, calm) {
    const track = el.querySelector<HTMLElement>("[data-track]"), links = [...el.querySelectorAll<HTMLAnchorElement>("[data-pick]")], all = inside(el);
    if (track === null) return;
    const look = (): void => { const now = Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); links.forEach((a, i) => (i === now ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"))); };
    links.forEach((a, i) => a.addEventListener("click", (e) => { e.preventDefault(); track.scrollTo({ left: all[i]!.offsetLeft - all[0]!.offsetLeft, behavior: calm ? "auto" : "smooth" }); }));
    track.tabIndex = 0;
    track.addEventListener("scroll", look, { passive: true });
    look();
  },
  /** One at a time, with a button for each. Without the script all stand below each other. */
  one(el) {
    const all = inside(el);
    if (all.length < 2) return;
    const buttons = all.map((x, i) => {
      const b = make("button", "min-h-11 rounded-full border px-4 text-small font-semibold text-muted-foreground", x.dataset["name"] ?? String(i + 1)) as HTMLButtonElement;
      b.type = "button";
      b.addEventListener("click", () => show(i));
      return b;
    });
    const show = (n: number): void => all.forEach((x, i) => { x.toggleAttribute("data-now", i === n); x.inert = i !== n; buttons[i]!.setAttribute("aria-pressed", String(i === n)); });
    el.dataset["on"] = "";
    el.querySelector("[data-track]")!.setAttribute("aria-live", "polite");
    show(0);
    el.append(make("div", "mt-8 flex flex-wrap justify-center gap-2", ...buttons));
  },
  /** A pile of cards. The top one goes to the side and then under the others. */
  deck(el, calm) {
    const all = inside(el), track = el.querySelector<HTMLElement>("[data-track]");
    if (track === null || all.length < 2) return;
    const says = make("p", "min-w-16 text-center text-small text-muted-foreground");
    let top = 0, busy = false;
    const lay = (): void => { all.forEach((x, i) => { const n = (i - top + all.length) % all.length; x.style.setProperty("--n", String(n)); x.toggleAttribute("data-deep", n > 2); x.inert = n !== 0; }); says.textContent = `${top + 1} / ${all.length}`; };
    const step = (way: 1 | -1): void => {
      if (busy) return;
      const next = (top + way + all.length) % all.length, card = all[way === 1 ? top : next]!;
      const done = (): void => { top = next; lay(); };
      if (calm) return done();
      busy = true;
      card.toggleAttribute("data-out", true);
      setTimeout(() => { done(); card.toggleAttribute("data-out", false); busy = false; }, 260);
    };
    let from = 0;
    track.addEventListener("pointerdown", (e) => { from = e.clientX; });
    track.addEventListener("pointerup", (e) => { const far = e.clientX - from; if (e.pointerType !== "mouse" && Math.abs(far) > 40) step(far < 0 ? 1 : -1); });
    says.setAttribute("role", "status");
    el.dataset["on"] = "";
    lay();
    el.append(make("div", "mt-16 flex items-center justify-center gap-2", control("Back", "back", () => step(-1)), says, control("Next", "on", () => step(1))));
  },
  /** The portrait of the row under the pointer goes along with it. */
  names(el, calm) {
    if (calm) return;
    // On the right half it stands to the left of the pointer, so it never leaves the screen.
    el.addEventListener("pointermove", (e) => { const box = el.getBoundingClientRect(), x = e.clientX - box.left; el.style.setProperty("--x", `${Math.round(x > box.width / 2 ? x - 288 : x)}px`); el.style.setProperty("--y", `${Math.round(e.clientY - box.top)}px`); }, { passive: true });
  },
};
