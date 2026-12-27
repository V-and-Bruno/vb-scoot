// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { FIELDS, FIELDS_FOR, FIELD_KINDS, LOOKS, fieldsOf } from "../catalog/index.ts";
import { ITEMS } from "../src/manual.ts";
import { newProject } from "../src/new.ts";
import { HOME } from "../src/project.ts";
import { setting, settingHelp } from "../src/settings.ts";
import { place } from "./help.ts";

// How the fields of forms look: many designs, one setting each, and always something that fits.
const css = readFileSync(join(HOME, "template/effects/fields.css"), "utf8");

test("every design of a field is one word, is drawn, and is used with the colours of the site only", () => {
  assert.ok(Object.keys(FIELDS.dropdowns.all).length >= 10 && Object.keys(FIELDS.choices.all).length + Object.keys(FIELDS.checks.all).length >= 10);
  for (const kind of FIELD_KINDS) for (const [name, says] of Object.entries(FIELDS[kind].all)) {
    assert.match(name, /^[a-z]{3,12}$/); assert.ok(says.length <= 90);
    // The first of each kind is what every field is drawn as anyway.
    if (!["box", "tick"].includes(name)) assert.ok(css.includes(`[data-${kind}="${name}"]`), `${kind}: ${name}`);
  }
  assert.doesNotMatch(css, /#[\da-f]{3,8}\b|rgba?\(|hsla?\(/i, "only colours of the site");
  assert.match(css, /forced-colors: active/); assert.ok(css.indexOf("transition:") > css.indexOf("prefers-reduced-motion: no-preference"), "movement only for people who like it");
});

test("each look brings its fields, a choice by hand stays, and auto takes it back", (t) => {
  assert.deepEqual(Object.keys(FIELDS_FOR), Object.keys(LOOKS));
  for (const kind of FIELD_KINDS) assert.ok(new Set(Object.values(FIELDS_FOR).map((f) => f[kind])).size >= 5, `${kind}: the looks differ`);
  const p = newProject(place(t), "static", false);
  setting(p, "look", "round"); assert.equal(fieldsOf(p.config).dropdowns, "pill");
  setting(p, "dropdowns", "split"); setting(p, "look", "elegant"); assert.deepEqual(fieldsOf(p.config), { dropdowns: "split", choices: "tabs", checks: "outline" });
  setting(p, "dropdowns", "auto"); assert.equal(fieldsOf(p.config).dropdowns, "line");
  assert.throws(() => setting(p, "checks", "wobbly"), /wobbly|checks/);
  assert.match(settingHelp(p, "choices"), /tabs .*\(now\)/); assert.match(ITEMS["fields"]!, /vbs set dropdowns/);
});
