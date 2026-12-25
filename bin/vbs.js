#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import { existsSync } from "node:fs";

// Older versions of Node.js 22 and 24 call their built-in database experimental, on every command. Only that one note is left out.
const warn = process.emitWarning;
process.emitWarning = (what, ...rest) => { if (!/^SQLite is an experimental/.test(String(what?.message ?? what))) warn.call(process, what, ...rest); };

// npm may skip the build when it installs this from GitHub. Then the first start does it: that takes a moment, once.
const cli = new URL("../dist/cli.js", import.meta.url);
if (!existsSync(cli)) await import("../scripts/build.js");
await import(cli.href);
