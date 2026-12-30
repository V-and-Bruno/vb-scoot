// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test } from "node:test";
import { Router } from "../runtime/http.ts";

test("Router.url throws when a required route parameter is missing", () => {
  const router = new Router();
  router.get("/members/:id", [async () => ({ default: class { show(): object { return {}; } } }), "show"]).as("members.show");
  assert.equal(router.url("members.show", { id: 7 }), "/members/7");
  assert.throws(() => router.url("members.show"), /parameter "id"/);
});
