// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Touches } from "./index.ts";

type All = HTMLElement[];
/** Do something once, when an element comes into view. */
export function whenSeen(all: Iterable<Element>, go: (el: HTMLElement) => void, part = 0): void {
  const watch = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) { watch.unobserve(e.target); go(e.target as HTMLElement); } }, { rootMargin: "0px 0px -8% 0px", threshold: part });
  for (const el of all) watch.observe(el);
}

// Titles. The words are always real text: they are taken apart for about a second, and put back as they were.
/** The parts of a title, or none when taking it apart would change its lines. */
function apart(el: HTMLElement, by: "word" | "letter" | "inline"): All {
  el.normalize();
  const node = el.firstChild, text = el.textContent ?? "";
  // Letters that join (Arabic, Hindi and others) and titles with parts of their own stay whole.
  if (!(node instanceof Text) || el.childNodes.length > 1 || /[\u0590-\u10ff]/.test(text)) return [];
  const range = document.createRange(), box = document.createDocumentFragment(), parts: All = [], words: [HTMLElement, DOMRect][] = [];
  const span = (inside: string): HTMLElement => { const s = document.createElement("span"); s.textContent = inside; return s; };
  let at = 0;
  for (const m of text.matchAll(/\S+/g)) {
    range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
    if (range.getClientRects().length > 1) return [];
    const word = span(by === "word" ? m[0] : ""), place = range.getBoundingClientRect();
    if (by === "word") parts.push(word);
    else for (const { segment } of new Intl.Segmenter().segment(m[0])) { const s = span(segment); s.dataset["part"] = ""; word.append(s); parts.push(s); }
    if (by === "word") word.dataset["part"] = "";
    if (by !== "inline") word.style.cssText = `display:inline-block;white-space:nowrap;width:${place.width}px`;
    words.push([word, place]);
    box.append(text.slice(at, m.index), word);
    at = m.index + m[0].length;
  }
  const step = Math.min(by === "word" ? 80 : 32, 600 / parts.length);
  parts.forEach((p, i) => p.style.setProperty("--at", `${Math.round(i * step)}ms`));
  el.style.setProperty("--each", `${step}ms`);
  el.replaceChildren(box);
  if (words.some(([w, place]) => Math.abs(w.getBoundingClientRect().bottom - place.bottom) > 6)) { el.textContent = text; return []; }
  el.setAttribute("aria-label", text);
  setTimeout(() => { el.textContent = text; el.removeAttribute("aria-label"); }, 1250);
  return parts;
}
/** Wait out of sight, then move once. */
const enter = (all: All, calm: boolean, start: (el: HTMLElement) => void = () => undefined): void => {
  if (calm) return;
  for (const el of all) el.dataset["wait"] = "";
  // The fonts first, because the words are measured. A slow font holds nobody up.
  void Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 600))]).then(() => whenSeen(all, (el) => { start(el); delete el.dataset["wait"]; el.dataset["go"] = ""; setTimeout(() => { delete el.dataset["go"]; }, 1250); }));
};
const pieces = (by: "word" | "letter" | "inline", more?: (parts: All) => void) => (all: All, calm: boolean): void => enter(all, calm, (el) => { const parts = apart(el, by); more?.(parts); });
/** Mark the last word, or the last two when they are short. */
const last = (all: All, calm: boolean): void => {
  for (const el of all) {
    el.normalize();
    const found = /(?:^|\s)(\S{1,6} \S{1,6}|\S+)\s*$/.exec(el.textContent ?? "");
    if (found === null || el.childNodes.length > 1 || !(el.firstChild instanceof Text)) continue;
    const word = document.createElement("span");
    word.dataset["last"] = "";
    word.append(el.firstChild.splitText(el.textContent!.trimEnd().length - found[1]!.length));
    el.append(word);
  }
  enter(all, calm);
};
/** A copy lies over the title while it changes; screen readers never meet it. */
const copy = (all: All, calm: boolean): void => enter(all, calm, (el) => { el.dataset["text"] = el.textContent ?? ""; });

// Cards, buttons and pictures. Only a mouse or a pen can point, so nothing gets stuck on touch screens.
/** x and y go from -1 to 1 across the element. */
function pointed(all: All, calm: boolean, move: (el: HTMLElement, x: number, y: number) => void, leave: (el: HTMLElement) => void = () => undefined): void {
  if (!calm) for (const el of all) {
    let box: DOMRect;
    const part = (at: number, from: number, size: number): number => Math.max(-1, Math.min(1, ((at - from) / size) * 2 - 1));
    // The place is measured once, before the element moves, so it never runs away from the mouse.
    el.addEventListener("pointerenter", () => { box = el.getBoundingClientRect(); });
    el.addEventListener("pointermove", (e) => { if (e.pointerType !== "touch" && box !== undefined) move(el, part(e.clientX, box.left, box.width), part(e.clientY, box.top, box.height)); });
    el.addEventListener("pointerleave", () => leave(el));
  }
}
const lean = (all: All, calm: boolean, most: number): void => {
  if (!calm) for (const el of all) if (el.parentElement !== null) el.parentElement.style.perspective = "900px";
  pointed(all, calm, (el, x, y) => { el.style.rotate = `${(-y).toFixed(3)} ${x.toFixed(3)} 0 ${(Math.min(1, Math.hypot(x, y)) * most).toFixed(2)}deg`; }, (el) => { el.style.rotate = ""; });
};
const layer = (el: HTMLElement, name: string): HTMLElement => { const i = document.createElement("i"); i.setAttribute("aria-hidden", "true"); i.dataset[name] = ""; el.append(i); return i; };
/** A light that runs round the border. The part that turns is a square large enough for every angle. */
const ring = (all: All, calm: boolean): void => {
  if (!calm) for (const el of all) {
    const make = (): void => { const b = document.createElement("b"); b.style.width = `${Math.ceil(Math.hypot(el.offsetWidth, el.offsetHeight))}px`; layer(el, "ring").append(b); };
    el.addEventListener("pointerenter", make, { once: true });
  }
};
const appear = (part: number) => (all: All): void => whenSeen(all, (el) => { el.dataset["in"] = ""; }, part);
const round = (all: All): void => { for (const el of all) el.style.setProperty("--r", getComputedStyle(el).borderRadius); };
/** The frame of a picture that is cut off at its edge, or the picture itself. */
const frameOf = (el: HTMLElement): HTMLElement => { const up = el.parentElement; return up !== null && up.childElementCount === 1 && getComputedStyle(up).overflow === "hidden" ? up : el; };
/** Tell pictures in view where they are, whenever the page moves. */
function whileScrolling(all: All, tell: (el: HTMLElement, box: DOMRect, high: number) => void): void {
  const near = new Set<HTMLElement>();
  let asked = 0;
  const look = (): void => { asked = 0; for (const el of near) tell(el, (el.parentElement ?? el).getBoundingClientRect(), innerHeight); };
  const ask = (): void => { asked ||= requestAnimationFrame(look); };
  const watch = new IntersectionObserver((entries) => { for (const e of entries) near[e.isIntersecting ? "add" : "delete"](e.target as HTMLElement); ask(); }, { rootMargin: "15% 0px" });
  for (const el of all) watch.observe(el);
  addEventListener("scroll", ask, { passive: true });
  addEventListener("resize", ask);
}

/** Site-wide touches for titles, cards, buttons and photos that need a script. */
export const TOUCHES: Touches = {
  titles: {
    words: pieces("word"), blur: pieces("word"), letters: pieces("letter"), drop: pieces("letter"), type: pieces("inline"),
    settle: pieces("letter", (parts) => {
      // Only letters of about the same width take each other's place, so nothing overlaps.
      const wide = parts.map((p) => p.offsetWidth), start = performance.now();
      const like = wide.map((w) => parts.filter((_, i) => Math.abs(wide[i]! - w) <= w * 0.3).map((p) => p.textContent!));
      const mix = (): void => {
        const done = ((performance.now() - start) / 900) * parts.length;
        parts.forEach((p, i) => { if (i < done) delete p.dataset["mixed"]; else p.dataset["mixed"] = like[i]![Math.floor(Math.random() * like[i]!.length)]; });
        if (done < parts.length) setTimeout(mix, 60);
      };
      mix();
    }),
    stamp: (all, calm) => enter(all, calm),
    cover: (all, calm) => enter(all, calm, (el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const words = range.getBoundingClientRect();
      el.style.setProperty("--left", `${words.left - el.getBoundingClientRect().left}px`);
      el.style.setProperty("--wide", `${words.width}px`);
    }),
    marker: last, line: last, accent: last, shine: copy, colors: copy, outline: copy,
  },
  cards: {
    tilt: (all, calm) => lean(all, calm, 7),
    light: (all, calm) => pointed(all, calm, (el, x, y) => { el.style.setProperty("--x", `${(x + 1) * 50}%`); el.style.setProperty("--y", `${(y + 1) * 50}%`); }),
    beam: ring,
    zoom: (all) => round(all.flatMap((el) => [...el.querySelectorAll<HTMLElement>("img")])),
  },
  buttons: {
    magnet: (all, calm) => pointed(all, calm, (el, x, y) => { el.style.translate = `${(x * 6).toFixed(1)}px ${(y * 4).toFixed(1)}px`; }, (el) => { el.style.translate = ""; }),
    ripple: (all, calm) => {
      if (!calm) for (const el of all) el.addEventListener("click", (e) => {
        const box = el.getBoundingClientRect(), i = layer(el, "ripple"), dot = document.createElement("b");
        // A key press has no place, so the ring starts in the middle.
        dot.style.left = `${e.detail === 0 ? box.width / 2 : e.clientX - box.left}px`;
        dot.style.top = `${e.detail === 0 ? box.height / 2 : e.clientY - box.top}px`;
        i.append(dot);
        dot.animate({ scale: ["0", String(box.width / 8)], opacity: [0.4, 0] }, { duration: 600, easing: "ease-out" }).onfinish = () => i.remove();
      });
    },
    shine: appear(1), pulse: appear(1), run: ring,
    roll: (all, calm) => {
      if (!calm) for (const el of all) {
        const node = [...el.childNodes].find((n) => n instanceof Text && n.data.trim() !== "");
        if (node === undefined) continue;
        const out = document.createElement("span"), inside = document.createElement("span");
        out.dataset["roll"] = "";
        inside.dataset["text"] = node.textContent!;
        node.replaceWith(out);
        inside.append(node);
        out.append(inside);
      }
    },
  },
  photos: {
    zoom: (all) => { round(all); appear(0.2)(all); },
    gray: appear(0.4), sharp: appear(0.2),
    lean: (all, calm) => lean([...new Set(all.map(frameOf))].filter((el) => getComputedStyle(el).rotate === "none"), calm, 8),
    uncover: (all, calm) => { if (!calm) { const far = new Map<HTMLElement, number>(); whileScrolling(all, (el, box, high) => { const p = Math.max(far.get(el) ?? 0, Math.min(1, (high - box.top) / (Math.min(box.height, high) * 0.85))); far.set(el, p); el.style.clipPath = p >= 1 ? "" : `inset(0 ${((1 - p) * 30).toFixed(1)}%)`; }); } },
    depth: (all, calm) => { if (!calm) { round(all); whileScrolling(all, (el, box, high) => el.style.setProperty("--p", Math.max(-1, Math.min(1, (box.top + box.height / 2 - high / 2) / (high / 2 + box.height / 2))).toFixed(3))); } },
    duo: (all) => {
      if (all.length === 0) return;
      // Dark parts take the deep colour, the middle the main one, light parts almost white.
      const style = getComputedStyle(document.documentElement), pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      const tones = ["--deep", "--primary", ""].map((name) => { pen.fillStyle = name === "" ? "#f7f5f2" : style.getPropertyValue(name).trim(); pen.fillRect(0, 0, 1, 1); return [...pen.getImageData(0, 0, 1, 1).data].map((v) => (v / 255).toFixed(3)); });
      const box = document.createElement("div");
      box.innerHTML = `<svg width="0" height="0" aria-hidden="true" style="position:absolute"><filter id="duo" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/><feComponentTransfer>${["R", "G", "B"].map((c, i) => `<feFunc${c} type="table" tableValues="${tones.map((t) => t[i]).join(" ")}"/>`).join("")}</feComponentTransfer></filter></svg>`;
      document.body.append(box.firstElementChild!);
      for (const el of all) el.dataset["in"] = "";
    },
  },
};
