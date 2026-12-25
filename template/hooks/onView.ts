// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

/** Mark an element as seen when it scrolls into view; animations.css does the rest. */
export function onView(selector = "[data-reveal]"): void {
  const all = [...document.querySelectorAll<HTMLElement>(selector)];
  for (const item of all) item.style.setProperty("--turn", String(Math.min(6, [...(item.parentElement?.children ?? [])].indexOf(item))));
  if (!("IntersectionObserver" in window)) return all.forEach((item) => { item.dataset["seen"] = ""; });
  const watch = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) { (entry.target as HTMLElement).dataset["seen"] = ""; watch.unobserve(entry.target); }
  }, { rootMargin: "0px 0px -8% 0px" });
  all.forEach((item) => watch.observe(item));
}
