#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { canDrive, drive } from "./scooter.js";

const stop = (what, next) => { console.error(`\nSTOP  ${what}\nNext: ${next}\n`); process.exit(1); };
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 18)) stop(`Your Node.js is ${process.versions.node}. VB Scoot needs 22.18 or newer.`, "Get the newest one from https://nodejs.org, then try again.");

const args = process.argv.slice(2);
let mode = "blank", name;
for (let i = 0; i < args.length; i += 1) {
  const [flag, inline] = args[i].split("=");
  if (flag === "--mode") mode = inline ?? args[(i += 1)];
  else if (!args[i].startsWith("-") && name === undefined) name = args[i];
  else stop(`"${args[i]}" is not known here.`, "npm create vb-scoot my-site");
}
if (!["blank", "static", "web"].includes(mode)) stop(`"${mode}" is not a kind of site.`, "Use --mode static for pages, or --mode web for a site where people sign in.");
if (name === undefined) {
  if (process.stdin.isTTY) {
    const ask = createInterface({ input: process.stdin, output: process.stdout });
    name = (await ask.question("What should the folder be called? (my-site) ")).trim() || "my-site";
    ask.close();
  } else name = "my-site";
}
if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,60}$/.test(name)) stop(`"${name}" cannot be a folder name here.`, "Use letters, numbers and dashes, such as my-site.");
const root = resolve(name);
if (existsSync(root) && readdirSync(root).length > 0) stop(`The folder "${name}" already has files in it.`, "Choose another name: npm create vb-scoot my-other-site");

// The same version as this starter. Our own tests put a packed file here.
const { version } = JSON.parse(readFileSync(new URL("package.json", import.meta.url), "utf8"));
const from = process.env.VB_SCOOT_FROM ?? `^${version}`;
mkdirSync(root, { recursive: true });
writeFileSync(join(root, "package.json"), `${JSON.stringify({ private: true, createdBy: "create-vb-scoot", devDependencies: { "vb-scoot": from } }, null, 2)}\n`);
const ride = canDrive() ? drive("Getting VB Scoot. This can take a few minutes, once.") : null;
if (ride === null) console.log("\nGetting VB Scoot. This can take a few minutes, once.");
let stopped = false;
const leave = () => { if (stopped) process.exit(130); stopped = true; }; // npm hears the same Ctrl+C and ends; a second one does not wait for it
process.on("SIGINT", leave);
// One fixed line, so the shell that npm needs on Windows has nothing to misread. Scripts of packages stay off.
const got = await new Promise((done) => {
  let said = "";
  const npm = spawn("npm install --ignore-scripts --no-fund --no-audit --loglevel=error", { cwd: root, shell: true, stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  npm.stderr.on("data", (part) => { said += part; });
  npm.on("error", () => done({ ok: false, said }));
  npm.on("close", (code) => done({ ok: code === 0, said }));
});
process.off("SIGINT", leave);
ride?.arrive(stopped ? "Stopped." : got.ok ? "VB Scoot is here." : "That did not work.");
if (got.said.trim() !== "" && !stopped) console.error(got.said.trimEnd());
if (stopped || !got.ok) {
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); // it was empty or new, and holds only what was put there above
  if (stopped) { console.error(`\nNothing was left behind. Start again with: npm create vb-scoot ${name}\n`); process.exit(130); }
  stop("VB Scoot could not be downloaded.", "Check your internet connection, then try again.");
}
const made = spawnSync(process.execPath, [join(root, "node_modules", "vb-scoot", "bin", "vbs.js"), "new", root, "--mode", mode, "--started", name], { stdio: "inherit", env: ride === null ? process.env : { ...process.env, VB_SCOOT_ART: "shown" } });
process.exit(made.status ?? 1);
