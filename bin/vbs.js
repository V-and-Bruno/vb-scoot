#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import { existsSync } from "node:fs";

// npm may skip the build when it installs this from GitHub. Then the first start does it: that takes a moment, once.
const cli = new URL("../dist/cli.js", import.meta.url);
if (!existsSync(cli)) await import("../scripts/build.js");
await import(cli.href);
