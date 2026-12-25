// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { ScootError } from "./errors.ts";
import { CONFIG, HOME, Project, VERSION } from "./project.ts";
import { History } from "./history.ts";
import { makeSecret, secretNames } from "./secrets.ts";
import type { Config } from "./spec.ts";

const IGNORE = "node_modules/\ndist/\n.vbs/\n.wrangler/\n.dev.vars\n.env\n*.log\n.DS_Store\n";
const CUSTOM_ROUTES = `import type { Router } from "vb-scoot/http";

// Your own routes. They come before the framework's.
//   router.get("/api/hello", [() => import("@/controllers/hello_controller"), "index"]).as("hello").access("guest");
export default function routes(_router: Router): void {}
`;
const CUSTOM_MIDDLEWARE = `import type { Context } from "hono";

// Runs before every page. Return a Response to answer yourself, or nothing to go on.
// Redirects, blocked addresses and maintenance need no code: they are in the panel, under Rules.
export default function before(_c: Context): Response | undefined {
  return undefined;
}
`;
const TSCONFIG = { compilerOptions: { target: "ES2023", module: "ESNext", moduleResolution: "Bundler", strict: true, noEmit: true, skipLibCheck: true, jsx: "react-jsx", allowImportingTsExtensions: true, resolveJsonModule: true, baseUrl: ".", paths: { "@/*": ["./src/*"] } }, include: ["src"] };

/** What a web app has on top of a static site. */
export function webFiles(p: Project): void {
  if (!p.has("src/routes.custom.ts")) p.write("src/routes.custom.ts", CUSTOM_ROUTES);
  if (!p.has("src/middleware/custom.ts")) p.write("src/middleware/custom.ts", CUSTOM_MIDDLEWARE);
  if (!secretNames(p).includes("BETTER_AUTH_SECRET")) makeSecret(p, "BETTER_AUTH_SECRET");
}
/** "npm create vb-scoot" installs VB Scoot in the new folder first, and then calls this. @returns where that VB Scoot came from, or null for any other folder */
function prepared(root: string): string | null {
  if (!existsSync(join(root, "package.json")) || readdirSync(root).some((f) => !["package.json", "package-lock.json", "node_modules"].includes(f))) return null;
  const made = new Project(root).json<{ createdBy?: string; devDependencies?: Record<string, string> }>("package.json", {});
  return made.createdBy === "create-vb-scoot" ? (made.devDependencies?.["vb-scoot"] ?? null) : null;
}
/** Make a new project. @throws ScootError when the folder is in use */
export function newProject(folder: string, mode: Config["mode"], git = true): Project {
  const root = resolve(folder);
  const from = prepared(root);
  if (from === null && existsSync(root) && readdirSync(root).some((f) => f !== ".git")) throw new ScootError("new.used", `The folder "${basename(root)}" already has files in it.`, "Choose another name.", { run: "vbs new my-other-site" });
  mkdirSync(root, { recursive: true });
  const p = new Project(root);
  const web = mode === "web";
  p.save("vbs.json", { ...CONFIG, mode });
  p.write(".gitignore", IGNORE);
  p.write(".gitattributes", "* text=auto eol=lf\n*.scoot linguist-language=HTML\n");
  p.save(".vscode/settings.json", { "files.associations": { "*.scoot": "html" } });
  p.save("package.json", { name: basename(root).toLowerCase().replace(/[^a-z0-9-]+/g, "-") || "site", private: true, type: "module", scripts: { dev: "vbs dev", build: "vbs build", doctor: "vbs doctor" }, devDependencies: { "vb-scoot": from ?? `^${VERSION}` } });
  p.save("tsconfig.json", TSCONFIG);
  cpSync(join(HOME, "template/views"), join(root, "src/views"), { recursive: true });
  cpSync(join(HOME, "template/ui"), join(root, "src/views/components/ui"), { recursive: true });
  cpSync(join(HOME, "template/hooks"), join(root, "src/helpers/hooks"), { recursive: true });
  p.write("src/views/styles/custom.css", "/* Your own styles. Try the settings first: vbs set */\n");
  p.save("src/data/images.json", {});
  p.save("src/data/events.json", {});
  mkdirSync(join(root, "public"), { recursive: true });
  p.write("AGENTS.md", AGENTS);
  if (web) webFiles(p);
  if (git) {
    const history = new History(root);
    history.start();
    history.save("a new start");
  }
  return p;
}
const AGENTS = `# This is a VB Scoot project

Do not write code here. Answer small questions and the framework writes the code.

1. \`vbs next\` shows the one question to answer now.
2. \`vbs answer '<your answer>'\` answers it. If something is wrong, it says exactly what to change.
3. Repeat until it says the site is ready.

Lost? \`vbs where\`. Wrong turn? \`vbs back\`. Need help with one thing? \`vbs docs <thing>\`.
Settings such as colours, fonts and headers: \`vbs set\`. Put the site online: \`vbs docs publish\`.
Never read or print .dev.vars. Never invent facts about the user's business: ask the user.
`;
