// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { EXTRAS } from "./extras.ts";
import { LIST_PARTS } from "./lists.ts";
import { MEDIA_PARTS } from "./media.ts";
import { MORE_PARTS } from "./more.ts";
import { PARTS } from "./parts.ts";
import { TOUCHES } from "./touches.ts";

/** What gives an element its movement. Called once for each element with that data-move. */
export type Part = (el: HTMLElement, calm: boolean) => void;
/** What a site-wide choice needs a script for: { cards: { tilt: (all, calm) => … } }. `all` are the elements of that kind. */
export type Touches = Record<string, Record<string, (all: HTMLElement[], calm: boolean) => void>>;

// A form has data-title too: its name. It is not a title.
const MARKS: Record<string, string> = { titles: "[data-title]:not(form)", cards: "[data-card]", buttons: "[data-button]", photos: "[data-photo]", extras: "body" };
/** Start everything that moves on this page. One broken part never stops the others. */
export function startEffects(): void {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset["motion"] === "none";
  const all: Record<string, Part> = { ...PARTS, ...LIST_PARTS, ...MEDIA_PARTS, ...MORE_PARTS };
  for (const el of document.querySelectorAll<HTMLElement>("[data-move]")) try { all[el.dataset["move"]!]?.(el, calm); } catch (e) { console.error(e); }
  const touches: Touches = { ...TOUCHES, extras: EXTRAS };
  for (const [kind, mark] of Object.entries(MARKS)) try { touches[kind]?.[document.documentElement.dataset[kind] ?? ""]?.([...document.querySelectorAll<HTMLElement>(mark)], calm); } catch (e) { console.error(e); }
}
