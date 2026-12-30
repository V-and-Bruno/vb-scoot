// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test } from "node:test";
import { dateOf } from "../src/lists.ts";

test("dateOf rejects 4-digit year 0000 instead of expanding it to 2000", () => {
  assert.equal(dateOf("0000-01-01", "day"), null);
  assert.equal(dateOf("03/04/26", "day"), "2026-04-03");
});
