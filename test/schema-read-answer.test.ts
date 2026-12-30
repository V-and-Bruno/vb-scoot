// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test } from "node:test";
import { readAnswer } from "../src/schema.ts";

test("readAnswer slices JSON object cleanly when trailing text contains brackets", () => {
  assert.deepEqual(readAnswer('Here is JSON: {"a": 1} [done]'), { a: 1 });
  assert.deepEqual(readAnswer('Result: [1, 2] {note}'), [1, 2]);
});
