// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

/** Count up to a number, keeping what is written around it: "1,200+" or "AED 90". */
export function numberUp(selector = "[data-number-up]"): void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset["motion"] === "none") return;
  const watch = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      watch.unobserve(entry.target);
      const whole = entry.target.textContent ?? "";
      const found = /\d[\d,]*/.exec(whole);
      if (found === null) continue;
      const goal = Number(found[0].replaceAll(",", ""));
      const start = performance.now();
      const step = (now: number): void => {
        const t = Math.min(1, (now - start) / 1200);
        const value = Math.round(goal * (1 - (1 - t) ** 3));
        entry.target.textContent = t === 1 ? whole : whole.replace(found[0], found[0].includes(",") ? value.toLocaleString("en-US") : String(value));
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
  });
  document.querySelectorAll(selector).forEach((item) => watch.observe(item));
}
