// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { randomBytes } from "node:crypto";
import { ScootError } from "./errors.ts";
import type { Project } from "./project.ts";

// Secrets live in .dev.vars, which git ignores and Cloudflare's tools read. Their values are never printed, and the tools
// a model gets can only see their names.
const FILE = ".dev.vars";
const lines = (p: Project): string[] => (p.has(FILE) ? p.text(FILE).split(/\r?\n/).filter((l) => l.trim() !== "") : []);
/** The name a line sets, or null for a comment and for a line that sets nothing. */
const nameOf = (line: string): string | null => /^\s*(?!#)([^\s=]+)\s*=/.exec(line)?.[1] ?? null;
export const secretNames = (p: Project): string[] => lines(p).map(nameOf).filter((n) => n !== null);
export function setSecret(p: Project, name: string, value: string): void {
  if (!/^[A-Z][A-Z0-9_]{1,60}$/.test(name)) throw new ScootError("secret.name", `${JSON.stringify(name)} cannot be the name of a secret.`, "Use capital letters, digits and _, such as MAIL_KEY.");
  if (value === "" || /[\r\n"]/.test(value)) throw new ScootError("secret.value", "This value cannot be saved.", "Paste it again: one line, without quotes.");
  p.write(FILE, `${[...lines(p).filter((l) => nameOf(l) !== name), `${name}="${value}"`].join("\n")}\n`);
}
export const makeSecret = (p: Project, name: string): void => setSecret(p, name, randomBytes(32).toString("base64url"));
export const readSecrets = (p: Project): Record<string, string> => Object.fromEntries(lines(p).filter((l) => nameOf(l) !== null).map((l) => { const at = l.indexOf("="); return [l.slice(0, at).trim(), l.slice(at + 1).trim().replace(/^"|"$/g, "")]; }));
