// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Touches } from "./index.ts";
import { control } from "./parts.ts";

const add = (name: string, tag = "div"): HTMLElement => { const el = document.createElement(tag); el.dataset["extra"] = name; if (tag === "div") el.setAttribute("aria-hidden", "true"); document.body.append(el); return el; };
const scrolled = (look: () => void): void => { addEventListener("scroll", look, { passive: true }); addEventListener("resize", look); look(); };
const sections = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>("main [data-section][id]")];

/** Extras for the whole page that need a script. "grain" and "fade" are only CSS. */
export const EXTRAS: Touches[string] = {
  progress(_, calm) {
    if (calm) return;
    const line = add("progress"), page = document.documentElement;
    scrolled(() => { line.style.scale = `${Math.min(1, page.scrollTop / Math.max(1, page.scrollHeight - page.clientHeight))} 1`; });
  },
  top(_, calm) {
    const b = control("Back to the top", "up", () => {
      // The button goes away, so the keyboard continues at the top as well. First, or it would stop the scrolling.
      document.querySelector<HTMLElement>("header a")?.focus({ preventScroll: true });
      scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
    });
    b.dataset["extra"] = "top";
    b.classList.add("shadow-lg");
    document.body.append(b);
    scrolled(() => { b.hidden = scrollY < innerHeight * 0.8; });
  },
  light(_, calm) {
    if (calm || !matchMedia("(hover: hover)").matches) return;
    const spot = add("light");
    addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; spot.style.translate = `${e.clientX}px ${e.clientY}px`; spot.style.opacity = "1"; }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => { spot.style.opacity = "0"; });
  },
  cue(_, calm) {
    const next = sections()[1];
    if (next === undefined || scrollY > 40 || document.documentElement.scrollHeight < innerHeight * 1.4) return;
    const b = control("More below", "down", () => next.scrollIntoView({ behavior: calm ? "auto" : "smooth" }));
    b.dataset["extra"] = "cue";
    b.classList.add("shadow-lg");
    document.body.append(b);
    addEventListener("scroll", () => { if (scrollY > 40) b.remove(); }, { passive: true });
  },
  confetti(_, calm) {
    if (calm) return;
    for (const form of document.querySelectorAll<HTMLFormElement>("[data-vbs-form]")) {
      const says = form.querySelector("[data-says]"), thanks = form.dataset["thanks"] ?? "";
      // The words of thanks appear only when the form really arrived.
      if (says !== null && thanks !== "") new MutationObserver(() => {
        if (says.textContent !== thanks) return;
        const from = (form.querySelector("[type=submit]") ?? form).getBoundingClientRect(), box = add("confetti");
        for (let n = 0; n < 36; n += 1) {
          const bit = document.createElement("i"), x = (Math.random() - 0.5) * 440, up = 120 + Math.random() * 220;
          bit.style.cssText = `left:${from.left + from.width / 2}px;top:${from.top}px;background:var(--${["primary", "second", "link"][n % 3]!})`;
          box.append(bit);
          bit.animate([{ translate: "0 0", rotate: "0deg", opacity: 1, easing: "cubic-bezier(0.2, 0.8, 0.4, 1)" }, { translate: `${x * 0.8}px ${-up}px`, rotate: `${x}deg`, opacity: 1, offset: 0.4, easing: "ease-in" }, { translate: `${x}px ${160 - up / 4}px`, rotate: `${x * 3}deg`, opacity: 0 }], { duration: 1300 + Math.random() * 500, fill: "forwards" });
        }
        setTimeout(() => box.remove(), 2000);
      }).observe(says, { childList: true, characterData: true, subtree: true });
    }
  },
  dots() {
    const all = sections();
    if (all.length < 3) return;
    const nav = add("dots", "nav"), dots = new Map<Element, HTMLAnchorElement>();
    nav.setAttribute("aria-label", "Sections of this page");
    for (const s of all) {
      const a = document.createElement("a"), says = s.querySelector("h1, h2")?.textContent?.trim() || s.id.replaceAll("-", " ");
      a.href = `#${s.id}`; a.title = says; a.setAttribute("aria-label", says);
      nav.append(a); dots.set(s, a);
    }
    const watch = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) for (const [s, a] of dots) if (s === e.target) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); }, { rootMargin: "-50% 0px -50% 0px" });
    all.forEach((s) => watch.observe(s));
  },
  hide(_, calm) {
    const bar = document.querySelector<HTMLElement>("[data-bar]");
    if (bar === null || calm) return;
    let before = scrollY;
    addEventListener("scroll", () => {
      if (Math.abs(scrollY - before) < 6) return;
      bar.toggleAttribute("data-away", scrollY > before && scrollY > 240 && !bar.contains(document.activeElement) && bar.querySelector("[open]") === null);
      before = scrollY;
    }, { passive: true });
    bar.addEventListener("focusin", () => bar.removeAttribute("data-away"));
  },
};
