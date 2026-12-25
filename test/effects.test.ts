// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { EFFECTS, EFFECTS_FOR, EFFECT_KINDS, MOTIONS, PLAIN_TOUCHES, touchesFor, type MotionName } from "../catalog/index.ts";
import { Guide } from "../src/guide.ts";
import { newProject } from "../src/new.ts";
import { CONFIG, HOME } from "../src/project.ts";
import { place } from "./help.ts";

test("every way to move has touches that fit, and never many", () => {
  assert.deepEqual(Object.keys(EFFECTS_FOR), Object.keys(MOTIONS));
  for (const [motion, touch] of Object.entries(EFFECTS_FOR)) {
    for (const kind of EFFECT_KINDS) assert.ok(Object.hasOwn(EFFECTS[kind].all, touch[kind]), `${motion}: ${kind}`);
    assert.ok(EFFECT_KINDS.filter((k) => touch[k] !== PLAIN_TOUCHES[k]).length <= 2, motion);
  }
  for (const kind of EFFECT_KINDS) {
    assert.equal(CONFIG[kind], PLAIN_TOUCHES[kind], "a new site starts plain");
    assert.ok(EFFECTS_FOR.none[kind] === "none", "nothing moves");
    for (const [name, says] of Object.entries(EFFECTS[kind].all)) { assert.match(name, /^[a-z]{3,12}$/); assert.ok(says.length <= 90, `${kind}: ${name}`); }
  }
});

test("choosing how things move also chooses the touches, but not over a choice made by hand", (t) => {
  const p = newProject(place(t), "static", false), guide = new Guide(p);
  const choose = (motion: MotionName): void => { guide.steps.find((s) => s.id === "motion")!.take(String(Object.keys(MOTIONS).indexOf(motion) + 1)); };
  choose("premium");
  assert.equal(p.config.titles, "words");
  choose("none");
  assert.equal(p.config.titles, "none");
  assert.equal(p.config.cards, "none");
  choose("light");
  p.setConfig({ cards: "tilt" });
  choose("sharp");
  assert.equal(p.config.motion, "sharp");
  assert.equal(p.config.cards, "tilt");
  assert.equal(p.config.titles, "none");
  assert.deepEqual(touchesFor("sharp", p.config), {});
});

test("what moves waits for people who like movement, and never uses transform", () => {
  for (const kind of EFFECT_KINDS) {
    const css = readFileSync(join(HOME, "template/effects", `${kind}.css`), "utf8");
    assert.ok(!/[\s{;]transform\s*:/.test(css), `${kind}: transform belongs to data-reveal`);
    for (const [, line] of css.matchAll(/^(\[data-(?:titles|cards|buttons|photos).*)$/gm)) assert.ok(!/animation\s*:/.test(line!), `${kind}: ${line!}`);
  }
});
