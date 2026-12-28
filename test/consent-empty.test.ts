// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test } from "node:test";
import { readChoice } from "../runtime/consent.ts";

test("readChoice returns null for malformed consent cookie with empty uses segment", () => {
  assert.equal(readChoice("site_consent=abc.2026-05-01.", "abc"), null);
  assert.deepEqual(readChoice("site_consent=abc.2026-05-01.none", "abc"), []);
  assert.deepEqual(readChoice("site_consent=abc.2026-05-01.stats-ads", "abc"), ["stats", "ads"]);
});
