// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { MotionName } from "./index.ts";

// Small animated touches for the whole site. Each kind is one setting with one choice, so they never pile up:
// vbs set titles marker · vbs set cards tilt · vbs set buttons sweep · vbs set photos zoom · vbs set extras progress
// How it works: <html data-titles="marker"> and so on. The parts carry data-title, data-card, data-button, data-photo.
// CSS: template/effects/<kind>.css. When CSS is not enough: runtime/effects/touches.ts and extras.ts.

export const EFFECTS = {
  titles: { says: "how the titles of sections appear", all: {
    none: "they appear like the rest",
    words: "the words rise one after another",
    letters: "the letters unfold one after another",
    drop: "the letters fall into place in a small wave",
    type: "typed once, letter by letter",
    blur: "the words go from blurred to sharp",
    settle: "the letters are mixed up for a moment, then settle",
    cover: "a coloured bar passes and leaves the title behind",
    stamp: "the title lands from slightly larger",
    marker: "a marker stroke behind the last words",
    line: "a line draws itself under the last words",
    accent: "the last words turn to the main colour",
    shine: "a light passes over the title once",
    colors: "a soft run of colour moves into the title",
    outline: "only an outline at first, then it fills up",
  } },
  cards: { says: "what a card does under the mouse", all: {
    lift: "it rises a little with a soft shadow",
    tilt: "it leans towards the mouse, in 3D",
    light: "a soft light follows the mouse",
    glow: "its border glows",
    beam: "a light runs round its border",
    frame: "a frame draws itself around it from below",
    fill: "the main colour fills it from below",
    corner: "one corner folds over",
    shine: "a light passes over it once",
    sink: "it sinks in a little",
    block: "it steps aside and shows a block of colour behind",
    quiet: "the other cards step back",
    zoom: "the picture inside comes closer",
    hop: "its icon jumps",
    none: "nothing",
  } },
  buttons: { says: "what a button does under the mouse", all: {
    arrow: "the arrow moves on",
    swap: "the arrow flies out and comes back from the other side",
    sweep: "a band of light passes over it",
    fill: "it fills with the colour of the text from the side",
    magnet: "it is drawn towards the mouse",
    ripple: "a ring spreads from where it is pressed",
    shine: "a light passes over it three times when it appears",
    run: "a light runs round its border",
    press: "a solid button that goes down when it is pressed",
    roll: "the words roll up and come back from below",
    pulse: "a glow spreads from it once when it appears",
    lift: "it rises a little with a soft shadow",
    none: "nothing",
  } },
  photos: { says: "what a picture does", all: {
    none: "nothing",
    zoom: "it settles slowly when it appears, and comes closer under the mouse",
    uncover: "it opens to its full width while you scroll",
    depth: "it moves a little slower than the page",
    gray: "it goes from grey to colour",
    sharp: "it goes from blurred to sharp",
    soft: "its edges fade into the page",
    duo: "shown in the colours of the site, and in its own under the mouse",
    lean: "it leans towards the mouse, in 3D",
    corners: "two round corners, that change sides under the mouse",
  } },
  extras: { says: "a small extra for the whole page", all: {
    none: "nothing",
    progress: "a thin line at the top shows how far you have read",
    top: "a button that brings you back to the top",
    light: "a soft light follows the mouse",
    cue: "a small arrow at the start says that there is more below",
    confetti: "confetti once after a form was sent",
    fade: "pages fade into each other",
    dots: "a dot for every section at the side, on large screens",
    hide: "the bar at the top steps aside while you scroll down",
    grain: "a fine grain like on printed paper",
  } },
} as const satisfies Record<string, { says: string; all: Record<string, string> }>;
export type EffectKind = keyof typeof EFFECTS;
export const EFFECT_KINDS = Object.keys(EFFECTS) as EffectKind[];

export type Touch = { [K in EffectKind]: keyof (typeof EFFECTS)[K]["all"] };
/** What every site has before anyone chooses. */
export const PLAIN_TOUCHES: Touch = { titles: "none", cards: "lift", buttons: "arrow", photos: "none", extras: "none" };
/** What goes with each way to move. Never more than two that are not plain: calm sites look better. */
export const EFFECTS_FOR: Record<MotionName, Touch> = {
  none: { ...PLAIN_TOUCHES, cards: "none", buttons: "none" },
  light: { ...PLAIN_TOUCHES, photos: "zoom" },
  quick: { ...PLAIN_TOUCHES, cards: "frame", buttons: "swap" },
  premium: { ...PLAIN_TOUCHES, titles: "words", photos: "zoom" },
  sharp: { ...PLAIN_TOUCHES, titles: "cover", buttons: "fill" },
  playful: { ...PLAIN_TOUCHES, cards: "hop", buttons: "press" },
  calm: { ...PLAIN_TOUCHES, cards: "light", photos: "zoom" },
  reveal: { ...PLAIN_TOUCHES, titles: "line", photos: "uncover" },
  zoom: { ...PLAIN_TOUCHES, titles: "stamp", photos: "zoom" },
  drift: { ...PLAIN_TOUCHES, buttons: "swap", photos: "depth" },
  focus: { ...PLAIN_TOUCHES, titles: "blur", photos: "sharp" },
};
/** The touches to go with a new way to move. What a person chose by hand stays. */
export function touchesFor(motion: MotionName, now: Record<EffectKind | "motion", string>): Partial<Touch> {
  const same = (t: Touch | undefined): boolean => t !== undefined && EFFECT_KINDS.every((k) => t[k] === now[k]);
  return same(PLAIN_TOUCHES) || same(EFFECTS_FOR[now.motion as MotionName]) ? EFFECTS_FOR[motion] : {};
}
