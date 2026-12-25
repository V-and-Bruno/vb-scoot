// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
// The command line as one plain JavaScript file: Node.js does not run TypeScript from node_modules.
await build({ absWorkingDir: fileURLToPath(new URL("..", import.meta.url)), entryPoints: ["src/cli.ts"], outfile: "dist/cli.js", bundle: true, platform: "node", format: "esm", target: "node22", packages: "external", logLevel: "warning" });
