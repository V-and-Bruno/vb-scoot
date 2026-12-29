// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Project } from "../src/project.ts";
import { readSecrets, secretNames, setSecret } from "../src/secrets.ts";

test("secrets ignores comments and replaces keys with whitespace around equals", () => {
  const dir = mkdtempSync(join(tmpdir(), "vbs-secrets-"));
  try {
    writeFileSync(join(dir, ".dev.vars"), '# local vars\nMAIL_KEY = "old"\nINVALIDLINE\n', "utf8");
    const p = new Project(dir);
    assert.deepEqual(secretNames(p), ["MAIL_KEY"]);
    setSecret(p, "MAIL_KEY", "newval");
    assert.deepEqual(readSecrets(p), { MAIL_KEY: "newval" });
    assert.deepEqual(secretNames(p), ["MAIL_KEY"]);
    assert.match(p.text(".dev.vars"), /^# local vars$/m, "comments stay in the file");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
