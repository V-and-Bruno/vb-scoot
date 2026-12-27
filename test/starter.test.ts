// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { place } from "./help.ts";

const HOME = join(dirname(fileURLToPath(import.meta.url)), "../create");
interface Look { columns: number; depth: number; says: string; seconds: number; driving: boolean }
interface Terminal { isTTY: boolean; columns: number; rows: number }
const { canDrive, picture, drive, NARROW, WIDE } = (await import(new URL("../create/scooter.js", import.meta.url).href)) as {
  picture(turn: number, look: Look): string[]; canDrive(out: Terminal, env: Record<string, string>, platform: string): boolean;
  drive(says: string, out: unknown, env: Record<string, string>): { arrive(words: string): void }; NARROW: number; WIDE: number;
};
const strip = (text: string): string => text.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
const look = (more: Partial<Look> = {}): Look => ({ columns: 100, depth: 24, says: "Getting VB Scoot. This can take a few minutes, once.", seconds: 5, driving: true, ...more });

test("every picture of the ride fits the window, so it can draw over itself", () => {
  for (const columns of [NARROW + 1, WIDE, WIDE + 1, 120]) for (let turn = 0; turn < 48; turn += 1) for (const seconds of [0, 12, 25, 39, 3599]) {
    const lines = picture(turn, look({ columns, seconds }));
    for (const line of lines) assert.ok([...strip(line)].length < columns, `${columns} columns, turn ${turn}: ${strip(line)}`);
  }
});

test("colour changes nothing but the colour, and stops at the end of a line", () => {
  const plain = picture(3, look({ depth: 1 })).join("\n");
  assert.doesNotMatch(plain, /\x1b/);
  for (const depth of [8, 24]) assert.equal(strip(picture(3, look({ depth })).join("\n")), plain);
  for (const line of picture(3, look()).filter((l) => l.includes("\x1b[38"))) assert.match(line, /\x1b\[39m/);
});

test("the wheels, the wind and the road move, and stand still at the end", () => {
  assert.notDeepEqual(picture(1, look()), picture(2, look()));
  assert.deepEqual(picture(1, look({ driving: false })), picture(2, look({ driving: false })));
});

test("only a real terminal that is large enough gets the scooter", () => {
  const ok: Terminal = { isTTY: true, columns: 100, rows: 40 };
  assert.equal(canDrive(ok, {}, "linux"), true);
  assert.equal(canDrive(ok, { WT_SESSION: "x" }, "win32"), true);
  for (const [out, env, os] of [[{ ...ok, isTTY: false }, {}, "linux"], [ok, { CI: "true" }, "linux"], [ok, { TERM: "dumb" }, "linux"], [{ ...ok, columns: 50 }, {}, "linux"], [{ ...ok, rows: 12 }, {}, "linux"], [ok, {}, "win32"]] as const) assert.equal(canDrive(out, env, os), false);
});

test("the cursor is hidden while it drives and comes back", () => {
  let wrote = "";
  drive("Going", { columns: 100, rows: 40, write: (text: string) => { wrote += text; return true; }, getColorDepth: () => 8 }, {}).arrive("There");
  assert.ok(wrote.indexOf("\x1b[?25l") === 0 && wrote.endsWith("\x1b[?25h"));
  assert.match(strip(wrote), /There/);
});

test("without a terminal the starter writes plain lines, and a failed download leaves nothing behind", (t) => {
  const at = place(t);
  const got = spawnSync(process.execPath, [join(HOME, "index.js"), "my-site"], { cwd: dirname(at), encoding: "utf8", env: { ...process.env, VB_SCOOT_FROM: "file:./not-there.tgz" } });
  assert.equal(got.status, 1);
  assert.doesNotMatch(got.stdout, /[\x1b▄]/);
  assert.match(got.stderr, /STOP {2}VB Scoot could not be downloaded/);
  assert.equal(existsSync(join(dirname(at), "my-site")), false);
});

test("the starter brings every file it uses", () => {
  const files = (JSON.parse(readFileSync(join(HOME, "package.json"), "utf8")) as { files: string[] }).files;
  for (const [, name] of readFileSync(join(HOME, "index.js"), "utf8").matchAll(/from "\.\/([^"]+)"/g)) assert.ok(files.includes(name!), name);
});
