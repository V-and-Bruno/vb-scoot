// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test } from "node:test";
import { readHtml } from "../src/access.ts";

test("readHtml closes self-closing svg and nested svg children properly", () => {
  const root = readHtml('<main><a href="/x"><svg><g><path d="M0"/><path d="M1"/></g></svg>Go</a><svg viewBox="0 0 1 1"/><h2>Sub</h2></main>');
  const main = root.kids.find((k) => k.name === "main");
  assert.ok(main, "expected main element");
  const childNames = main.kids.map((k) => k.name);
  assert.deepEqual(childNames, ["a", "svg", "h2"]);
  const link = main.kids[0]!;
  const svg = link.kids[0]!;
  const g = svg.kids[0]!;
  assert.deepEqual(g.kids.map((k) => k.name), ["path", "path"]);
});
