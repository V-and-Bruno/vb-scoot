// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { test } from "node:test";
import { cheer, ride, scooter } from "../src/art.ts";

const ASCII = /^[\x20-\x7e\n]*$/;
const strip = (text: string): string => text.replace(/\x1b\[[0-9;]*m/g, "");
const widest = (text: string): number => Math.max(...text.split("\n").map((line) => line.length));

/** Runs with a terminal (or none) and a NO_COLOR value, and puts both back. */
function withTerminal(tty: boolean, noColor: string | undefined, run: () => void): void {
  const before = Object.getOwnPropertyDescriptor(process.stdout, "isTTY");
  const env = process.env["NO_COLOR"];
  Object.defineProperty(process.stdout, "isTTY", { value: tty, configurable: true });
  if (noColor === undefined) delete process.env["NO_COLOR"]; else process.env["NO_COLOR"] = noColor;
  try { run(); } finally {
    if (before === undefined) Reflect.deleteProperty(process.stdout, "isTTY"); else Object.defineProperty(process.stdout, "isTTY", before);
    if (env === undefined) delete process.env["NO_COLOR"]; else process.env["NO_COLOR"] = env;
  }
}

test("the large scooter fits 60 columns and 12 lines, in plain ASCII", () => {
  const art = scooter({ color: false, width: 80 });
  assert.ok(widest(art) <= 60, `${widest(art)} columns`);
  assert.ok(art.split("\n").length <= 12);
  assert.match(art, ASCII);
  assert.ok(art.split("\n").every((line) => line === line.trimEnd()), "no spaces at line ends");
});

test("a narrow terminal gets the small scooter with the name on it", () => {
  const art = scooter({ color: false, width: 40 });
  assert.ok(widest(art) <= 28, `${widest(art)} columns`);
  assert.ok(art.split("\n").length <= 12);
  assert.match(art, ASCII);
  assert.match(art.replaceAll(" ", ""), /VBSCOOT/);
});

test("the large scooter is used exactly from the width it needs", () => {
  const large = scooter({ color: false, width: 80 });
  assert.equal(scooter({ color: false, width: widest(large) }), large);
  assert.ok(widest(scooter({ color: false, width: widest(large) - 1 })) <= 28);
});

test("colour changes nothing but the colour", () => {
  for (const width of [28, 80]) {
    const colored = scooter({ color: true, width });
    assert.match(colored, /\x1b\[38;2;/);
    assert.equal(strip(colored), scooter({ color: false, width }));
    for (const line of colored.split("\n")) assert.ok(line.endsWith("\x1b[0m"), "every line ends its colour");
  }
});

test("without a choice, the terminal and NO_COLOR decide", () => {
  withTerminal(true, undefined, () => assert.match(scooter({ width: 80 }), /\x1b/));
  withTerminal(true, "1", () => {
    assert.match(scooter({ width: 80 }), ASCII);
    assert.match(ride(1, 2), ASCII);
    assert.match(scooter({ width: 80, color: true }), /\x1b/);
  });
  withTerminal(false, undefined, () => assert.match(scooter({ width: 80 }), ASCII));
});

test("the ride moves forward on a road of one length", () => {
  const rides = Array.from({ length: 13 }, (_, step) => ride(step, 12, { color: false }));
  const at = rides.map((line) => line.indexOf("o_\\o"));
  assert.equal(new Set(rides.map((line) => line.length)).size, 1);
  assert.ok(rides[0]!.length <= 60);
  for (const line of rides) { assert.match(line, ASCII); assert.ok(!line.includes("\n")); }
  for (let i = 1; i < at.length; i++) assert.ok(at[i]! > at[i - 1]!);
  assert.match(rides[12]!, /o_\\o\| 12\/12$/);
  assert.equal(strip(ride(5, 12, { color: true })), rides[5]);
});

test("the ride stays on the road with odd numbers", () => {
  const plain = { color: false };
  assert.equal(ride(-3, 5, plain), ride(0, 5, plain));
  assert.equal(ride(9, 5, plain), ride(5, 5, plain));
  assert.equal(ride(0, 0, plain), ride(0, 1, plain));
  assert.equal(ride(Number.NaN, 5, plain), ride(0, 5, plain));
});

test("cheers are short, vary, and repeat for the same index", () => {
  for (const kind of ["done", "stop"] as const) {
    const said = Array.from({ length: 5 }, (_, i) => cheer(i, kind));
    assert.equal(new Set(said).size, 5);
    for (const line of said) { assert.match(line, ASCII); assert.ok(line.length > 0 && line.length <= 60); }
    assert.equal(cheer(3, kind), cheer(3, kind));
    assert.ok(cheer(-1, kind) && cheer(1000, kind) && cheer(Number.NaN, kind));
  }
});
