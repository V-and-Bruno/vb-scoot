// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

// Small animated touches for the whole site. Each kind is one setting with one choice, so they never pile up:
// vbs set titles marker · vbs set cards tilt · vbs set buttons sweep · vbs set photos zoom · vbs set extras progress
// How it works: <html data-titles="marker"> and so on. The parts carry data-title, data-card, data-button, data-photo.
// CSS: template/effects/<kind>.css. When CSS is not enough: runtime/effects/<kind>.ts.

export const EFFECTS = {
  titles: { says: "how the titles of sections appear", all: { none: "they appear like the rest" } },
  cards: { says: "what a card does under the mouse", all: { lift: "it rises a little with a soft shadow", none: "nothing" } },
  buttons: { says: "what a button does under the mouse", all: { arrow: "the arrow moves on", none: "nothing" } },
  photos: { says: "what a picture does", all: { none: "nothing" } },
  extras: { says: "a small extra for the whole page", all: { none: "nothing" } },
} as const satisfies Record<string, { says: string; all: Record<string, string> }>;
export type EffectKind = keyof typeof EFFECTS;
export const EFFECT_KINDS = Object.keys(EFFECTS) as EffectKind[];
