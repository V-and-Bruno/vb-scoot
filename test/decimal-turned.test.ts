// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { turned } from "../src/table-core.ts";

test("turned decimal rejects empty, whitespace, and bare minus strings instead of returning 0", () => {
  const db = new DatabaseSync(":memory:");
  const sql = `SELECT (${turned("string", "decimal", "v")}) AS out FROM (SELECT ? AS v)`;
  const q = db.prepare(sql);
  for (const bad of ["", "   ", "-"]) {
    const row = q.get(bad) as { out: number | null };
    assert.equal(row.out, null, `expected null for ${JSON.stringify(bad)}, got ${row.out}`);
  }
  assert.equal((q.get("12.5") as { out: number | null }).out, 12.5);
});
