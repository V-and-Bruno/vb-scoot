// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { setSecret } from "../src/secrets.ts";
import { doctor, doctorPrompt } from "../src/doctor.ts";
import { newProject } from "../src/new.ts";
import { SECTIONS } from "../catalog/index.ts";
import { library, place } from "./help.ts";

const CLI = resolve(import.meta.dirname, "../src/cli.ts");
const vbs = (dir: string, ...args: string[]) => { const r = spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8", env: { ...process.env, NO_COLOR: "1" }, timeout: 60_000 }); return { code: r.status, out: r.stdout + r.stderr }; };

test("history: every step back can itself be undone", (t) => {
  const { p } = library(place(t));
  assert.equal(vbs(p.root, "history").code, 0);
  vbs(p.root, "go", "look");
  assert.equal(vbs(p.root, "answer", "bold").code, 0);
  assert.equal(p.config.look, "bold");
  const undone = vbs(p.root, "undo");
  assert.equal(undone.code, 0, undone.out);
  assert.equal(p.config.look, "warm");
  vbs(p.root, "undo");
  assert.equal(p.config.look, "bold");
  p.write("src/lib/mine.ts", "export {};\n");
  assert.equal(vbs(p.root, "undo").code, 0);
  assert.ok(!p.has("src/lib/mine.ts"), "unsaved work is put away");
  vbs(p.root, "undo");
  assert.ok(p.has("src/lib/mine.ts"), "and comes back");
});

test("the command line says what went wrong and what to run", (t) => {
  const { p } = library(place(t));
  for (const [args, code] of [[["buidl"], /build/], [["go", "nowhere"], /STOP/], [["image", "nothing.png", "--alt", "A cat"], /STOP/], [["docs", "heroo"], /hero/]] as const) {
    const r = vbs(p.root, ...args);
    assert.notEqual(r.code, 0, args.join(" "));
    assert.match(r.out, code);
    assert.doesNotMatch(r.out, /\n\s+at .*\.ts:\d+/, "never a stack trace");
  }
  const outside = vbs(join(p.root, ".."), "next");
  assert.match(outside.out, /vbs new/);
});

test("secrets are stored, never shown, never committed, and the model has no tool for them", (t) => {
  const { p } = library(place(t));
  const r = spawnSync(process.execPath, [CLI, "secret", "set", "MAIL_KEY"], { cwd: p.root, input: "hush-hush-value\n", encoding: "utf8" });
  assert.equal(r.status, 1, "a program, such as a model, cannot set one");
  assert.match(r.stdout + r.stderr, /Only a person/);
  assert.ok(!(r.stdout + r.stderr).includes("hush-hush"));
  setSecret(p, "MAIL_KEY", "hush-hush-value");
  assert.match(readFileSync(join(p.root, ".dev.vars"), "utf8"), /hush-hush-value/);
  const list = vbs(p.root, "secret", "list");
  assert.match(list.out, /MAIL_KEY/);
  assert.ok(!list.out.includes("hush-hush"));
  assert.ok(!doctorPrompt(p, doctor(p)).includes("hush-hush"));
});

test("the doctor finds what is broken and what is out of place", (t) => {
  const { p } = library(place(t));
  p.write("src/old.js", "x");
  p.write("src/controllers/orders_controller.ts", "export default class OrdersController {}\n");
  p.write("src/data/home/hero.json", '{"title": "Hi"}');
  const text = JSON.stringify(doctor(p));
  for (const part of ["old.js", "orders_controller", "hero"]) assert.ok(text.includes(part), part);
  p.write("src/routes.ts", p.text("src/routes.ts").replaceAll("\n", "\r\n"));
  assert.ok(!p.isEdited("src/routes.ts"), "other line ends are not an edit");
  for (const x of doctor(p)) assert.ok(x.what !== "" && x.fix !== "", x.code);
  assert.match(doctorPrompt(p, doctor(p)), /orders_controller/);
});

test("a model works through MCP, and only inside the project", async (t) => {
  const { p } = library(place(t));
  const child = spawn(process.execPath, [CLI, "mcp"], { cwd: p.root, stdio: ["pipe", "pipe", "inherit"] });
  t.after(() => child.kill());
  let text = "", id = 0;
  const waiting = new Map<number, (x: any) => void>();
  child.stdout.on("data", (chunk) => { text += chunk; for (let at; (at = text.indexOf("\n")) >= 0; text = text.slice(at + 1)) { const m = JSON.parse(text.slice(0, at)); waiting.get(m.id)?.(m); } });
  const call = (method: string, params: unknown = {}): Promise<any> => new Promise((done) => { id += 1; waiting.set(id, done); child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`); });
  const use = async (name: string, args: unknown = {}): Promise<any> => (await call("tools/call", { name, arguments: args })).result;
  assert.equal((await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } })).result.serverInfo.name, "vb-scoot");
  const tools = (await call("tools/list")).result.tools;
  assert.ok(tools.length <= 8);
  assert.ok(!JSON.stringify(tools).match(/secret|password|\.env/i) || !tools.some((x: any) => /secret|env/.test(x.name)));
  assert.match((await use("scoot_next")).content[0].text, /EVERY QUESTION/);
  assert.match((await use("scoot_move", { to: "look" })).content[0].text, /The look/);
  const wrong = await use("scoot_answer", { answer: "purple rain" });
  assert.equal(wrong.isError, true);
  assert.match((await use("scoot_answer", { answer: "round" })).content[0].text, /^OK/);
  assert.equal(p.config.look, "round");
  assert.match((await use("scoot_docs", { item: "hero" })).content[0].text, /hero/);
  for (const path of ["../../secret.png", ".dev.vars", "C:/Windows/win.ini", "/etc/passwd"]) assert.equal((await use("scoot_image", { file: path, alt: "Something" })).isError, true, path);
  assert.equal((await call("nothing/here")).error.code, -32601);
});

test("a local model rides along, is corrected, and survives a dropped line", async (t) => {
  const { p, g } = library(place(t));
  let calls = 0;
  const server = createServer((req, res) => {
    calls += 1;
    if (calls === 1) { req.socket.destroy(); return; }
    let body = ""; req.on("data", (x) => (body += x)); req.on("end", () => {
      const seen = JSON.parse(body);
      const answer = calls === 2 ? "maybe" : (assert.match(seen.messages.at(-1).content, /STOP/), "3");
      res.end(JSON.stringify({ choices: [{ message: { content: answer } }] }));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const { localBase, rideAlong } = await import("../src/ride.ts");
  assert.throws(() => localBase("https://api.example.org/v1"), /not on this computer/);
  g.go("look");
  const ended = await rideAlong(g, { base: localBase(`localhost:${(server.address() as AddressInfo).port}`).replace("localhost", "127.0.0.1"), model: null, maxTokens: 500 }, 4, () => {});
  assert.deepEqual([ended.stuck, ended.steps, ended.retries, p.config.look], [null, 1, 1, "bold"]);
});

test("the database file is made from the migrations alone", (t) => {
  const { p } = library(place(t));
  const db = new DatabaseSync(":memory:");
  for (const f of p.files("src/db/migrations")) db.exec(p.text(f));
  const names = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((x) => x["name"]);
  for (const t2 of p.tables) assert.ok(names.includes(t2.name), t2.name);
  db.close();
});

test("every section of the catalog has its view, and every view its section", () => {
  const dir = resolve(import.meta.dirname, "../template/views/sections");
  for (const name of Object.keys(SECTIONS)) assert.ok([`${name}.scoot`, `${name[0]!.toUpperCase()}${name.slice(1)}.scoot`].some((f) => existsSync(join(dir, f))), name);
});

test("the starter and VB Scoot have one version, and the starter's folder can be used", (t) => {
  const read = (file: string): any => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
  const { version } = read("../package.json");
  assert.deepEqual([read("../create/package.json").version, read("../package-lock.json").version], [version, version]);
  assert.match(readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8"), new RegExp(`^## ${version.replaceAll(".", "\\.")}$`, "m"));
  const root = place(t);
  mkdirSync(join(root, "node_modules"), { recursive: true });
  const made = { private: true, devDependencies: { "vb-scoot": "^9.9.9" } };
  writeFileSync(join(root, "package.json"), JSON.stringify(made));
  assert.throws(() => newProject(root, "static", false), /already has files/, "somebody's own folder is left alone");
  writeFileSync(join(root, "package.json"), JSON.stringify({ ...made, createdBy: "create-vb-scoot" }));
  assert.equal(newProject(root, "static", false).json<any>("package.json", {}).devDependencies["vb-scoot"], "^9.9.9");
});
