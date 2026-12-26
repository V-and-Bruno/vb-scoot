// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test } from "node:test";
import { daysOf, rowsOf } from "../runtime/effects/lists.ts";

test("today is marked in the opening hours only when it is clear", () => {
  assert.deepEqual(daysOf("Monday to Thursday"), [1, 2, 3, 4]);
  assert.deepEqual(daysOf("Sat – Mon"), [6, 0, 1]);
  assert.deepEqual(daysOf("Tues, Thurs & Sun."), [2, 4, 0]);
  assert.deepEqual(daysOf("Mondays and Wednesday"), [1, 3]);
  assert.equal(daysOf("Every day")!.length, 7);
  for (const unclear of ["Weekend", "Weekdays", "First Monday of the month", "Friday in summer", "Public holidays", "Montag", "Sunset", ""]) assert.equal(daysOf(unclear), null, unclear);
  const rows = ["Monday to Thursday", "Friday", "Weekend"];
  assert.deepEqual([0, 1, 5, 6].map((d) => rowsOf(rows, d)), [[2], [0], [1], [2]]);
  assert.deepEqual(rowsOf(["Weekdays", "Weekend"], 6), [], "nobody says which days a weekend has here");
  assert.deepEqual(rowsOf(["Sunday to Thursday", "Weekend"], 5), [1]);
});
