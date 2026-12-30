// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test } from "node:test";
import { checkRecord } from "../runtime/data.ts";
import type { TableSpec } from "../src/spec.ts";

const spec: TableSpec = {
  name: "items", says: "name", employees: "nothing",
  public: "read",
  belongsTo: [],
  fields: [
    { name: "active", type: "boolean", required: false },
    { name: "count", type: "integer", required: false },
    { name: "price", type: "decimal", required: false },
  ],
};

test("checkRecord handles '1'/'yes' booleans and rejects booleans/arrays as numbers", () => {
  assert.equal(checkRecord(spec, { active: "1" })["active"], true);
  assert.equal(checkRecord(spec, { active: "yes" })["active"], true);
  assert.throws(() => checkRecord(spec, { count: true }), /whole number/i);
  assert.throws(() => checkRecord(spec, { count: [] }), /whole number/i);
  assert.throws(() => checkRecord(spec, { price: false }), /number/i);
});
