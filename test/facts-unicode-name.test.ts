// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test } from "node:test";
import { checkFacts } from "../src/guide/facts.ts";

test("checkFacts matches team person names case-insensitively with Unicode boundaries", () => {
  assert.doesNotThrow(() =>
    checkFacts("Our coach lina and lead José.", "team", {
      title: "Team",
      items: [
        { name: "Lina", role: "Coach" },
        { name: "josé", role: "Lead" },
      ],
    }, "team"),
  );
  assert.throws(() =>
    checkFacts("Our coach lina and lead José.", "team", {
      title: "Team",
      items: [{ name: "Mark", role: "Coach" }],
    }, "team"),
  );
});
