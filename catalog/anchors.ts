// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

// The menu of a site with one page: a few of its sections, each with one or two plain words.

const WORDS: Record<string, string> = { features: "What we offer", steps: "How it works", split: "About", pricing: "Prices", stats: "In numbers", testimonials: "Reviews", team: "Team", gallery: "Pictures", faq: "Questions", text: "About", contact: "Contact", bento: "Highlights", links: "Where to next", checklist: "Included", compare: "Compare", timeline: "Our story", hours: "Opening hours", menu: "Prices", partners: "Partners", message: "Write to us", form: "Write to us" };
/** Not a place people look for. */
const SKIP = new Set(["hero", "banner", "cta", "highlight"]);
const LAST = new Set(["contact", "message", "form"]);
const MOST = 5;

interface Part { id: string; section: string; content: Record<string, unknown> }
/** Up to five sections in the order of the page. The way to get in touch is always among them. */
export function anchorsOf(path: string, parts: readonly Part[]): { label: string; to: string }[] {
  const all: { label: string; to: string; last: boolean }[] = [];
  for (const { id, section, content } of parts) {
    if (SKIP.has(section)) continue;
    // Its own title when that is short and plain, else a word for this kind of section.
    const title = String(content["title"] ?? "").replace(/[.:]+$/, "").trim(), name = section.replaceAll("-", " ");
    const label = title !== "" && title.length <= 16 && !/[?!,"“”]/.test(title) ? title : WORDS[section] ?? `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
    if (!all.some((x) => x.label.toLowerCase() === label.toLowerCase())) all.push({ label, to: `${path}#${id}`, last: LAST.has(section) });
  }
  const shown = all.slice(0, MOST), reach = all.slice(MOST).find((x) => x.last);
  if (reach !== undefined && !shown.some((x) => x.last)) shown[MOST - 1] = reach;
  return shown.map(({ label, to }) => ({ label, to }));
}
