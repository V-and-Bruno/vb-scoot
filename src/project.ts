// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { ScootError, type Problem } from "./errors.ts";
import { columnsOf, type Brand, type Config, type Kept, type PageSpec, type TableSpec } from "./spec.ts";
import { isObject, type Json, type Known } from "./schema.ts";

/** the framework's own folder; this file runs from src/ or, built, from dist/ */
export const HOME = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const VERSION = (JSON.parse(readFileSync(join(HOME, "package.json"), "utf8")) as { version: string }).version;
export const hash = (data: string | Uint8Array, length = 10): string => createHash("sha256").update(data).digest("hex").slice(0, length);

export const CONFIG: Config = { mode: "static", stage: "development", url: null, lang: "en", consent: "none", uses: ["stats"], banner: null, privacy: null, terms: null, look: "clean", palette: "ocean", header: "button", footer: "columns", background: "glow", titles: "none", cards: "lift", buttons: "arrow", photos: "none", extras: "none", dropdowns: null, choices: null, checks: null, motion: "light", accent: null, forms: null, gtm: null, layers: 2, auth: "better-auth", hash: "scrypt" };

export class Project {
  readonly root: string;
  readonly #over: Partial<Config>;
  /** @param over settings that count for this object only and are never saved: the real site is built as "production" while the preview stays as it is */
  constructor(root: string, over: Partial<Config> = {}) { this.root = root; this.#over = over; }
  /** The project this folder belongs to. @throws ScootError when there is none */
  static find(from = process.cwd()): Project {
    for (let at = resolve(from); ; at = dirname(at)) {
      if (existsSync(join(at, "vbs.json"))) return new Project(at);
      if (dirname(at) === at) throw new ScootError("project.none", "There is no VB Scoot project here.", "Make one, or go into its folder first.", { run: "vbs new my-site" });
    }
  }
  path(...parts: string[]): string {
    const full = resolve(this.root, ...parts);
    if (full !== this.root && !full.startsWith(this.root + sep)) throw new ScootError("path.outside", "This path is outside the project.", "Use a path inside the project.");
    return full;
  }
  has(file: string): boolean { return existsSync(this.path(file)); }
  /** Always with plain line ends: Git on Windows may have changed them, and that is not an edit. */
  text(file: string): string { return readFileSync(this.path(file), "utf8").replaceAll("\r\n", "\n"); }
  write(file: string, data: string | Uint8Array): void {
    const full = this.path(file);
    if (typeof data === "string" && existsSync(full) && readFileSync(full, "utf8") === data) return;
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, data);
  }
  remove(file: string): void { rmSync(this.path(file), { recursive: true, force: true }); }
  json<T>(file: string, otherwise: T): T {
    if (!this.has(file)) return otherwise;
    try {
      return JSON.parse(this.text(file)) as T;
    } catch (e) {
      throw new ScootError("file.json", `${file} is not valid JSON.`, "Fix the comma or quote it names, or go back to the last saved state.", { where: file, why: (e as Error).message, run: "vbs history" });
    }
  }
  save(file: string, value: unknown): void { this.write(file, `${JSON.stringify(value, null, 2)}\n`); }
  /** every file below a folder, with / between the parts */
  files(folder: string): string[] {
    if (!this.has(folder)) return [];
    return readdirSync(this.path(folder), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(this.root, join(f.parentPath, f.name)).split(sep).join("/")).sort();
  }

  get config(): Config { return { ...CONFIG, ...this.json<Partial<Config>>("vbs.json", {}), ...this.#over }; }
  setConfig(change: Partial<Config>): void { this.save("vbs.json", { ...CONFIG, ...this.json<Partial<Config>>("vbs.json", {}), ...change }); }
  get brand(): Brand { return { name: "My site", tagline: "", description: "", email: null, phone: null, address: null, ...this.json<Partial<Brand>>("src/data/brand.json", {}) }; }
  get notes(): string { return this.has("context/notes.md") ? this.text("context/notes.md") : ""; }
  get tables(): TableSpec[] { return this.files("context/db").filter((f) => /\/[a-z]\w*\.json$/.test(f)).map((f) => this.json<TableSpec>(f, null as never)); }
  /** the tables, and those that were put away in the panel */
  get kept(): Kept { const { tables } = this; return { tables, away: this.json<TableSpec[]>("context/db/_away.json", []).filter((t) => !tables.some((x) => x.name === t.name)) }; }
  table(name: string): TableSpec | undefined { return this.tables.find((t) => t.name === name); }
  get pages(): PageSpec[] {
    return this.files("src/data").filter((f) => /^src\/data\/[^/]+\/page\.json$/.test(f)).map((f) => this.json<PageSpec>(f, null as never)).sort((a, b) => (a.path === "/" ? -1 : b.path === "/" ? 1 : (a.order ?? 50) - (b.order ?? 50) || a.name.localeCompare(b.name)));
  }
  page(name: string): PageSpec | undefined { return this.pages.find((p) => p.name === name); }
  savePage(page: PageSpec): void { this.save(`src/data/${page.name}/page.json`, page); }
  content(page: string, id: string): Json | null { const c = this.json<unknown>(`src/data/${page}/${id}.json`, null); return isObject(c) ? c : null; }
  get images(): Record<string, { file: string; alt: string }> { return this.json("src/data/images.json", {}); }
  get events(): Record<string, string> { return this.json("src/data/events.json", {}); }
  get known(): Known { return { images: Object.keys(this.images), tables: Object.fromEntries(this.tables.map((t) => [t.name, columnsOf(t)])), paths: this.pages.map((p) => p.path), said: this.notes }; }

  #made: Record<string, string> | null = null;
  get made(): Record<string, string> { return (this.#made ??= this.json("context/generated.json", {})); }
  isEdited(file: string): boolean { return this.has(file) && this.made[file] !== undefined && this.made[file] !== "yours" && hash(this.text(file)) !== this.made[file]; }
  /** Write a file the framework owns. A file that a person changed is left alone and reported. */
  make(file: string, text: string): Problem | null {
    if (this.made[file] === "yours") return null;
    if (this.isEdited(file) && this.text(file) !== text) {
      return { level: "warning", code: "file.edited", what: `${file} was changed by hand, so it was not updated.`, where: file, why: "This file is written by the framework.", fix: `Keep your version for good with "vbs own ${file}", or take the framework's version back.`, run: `vbs reset ${file}` };
    }
    this.write(file, text);
    this.made[file] = hash(text);
    return null;
  }
  own(file: string): void { if (this.made[file] === undefined) throw new ScootError("file.own", `${file} is not a file the framework writes.`, "You can already change it freely."); this.made[file] = "yours"; this.saveMade(); }
  reset(file: string): void { if (this.made[file] === undefined) throw new ScootError("file.own", `${file} is not a file the framework writes.`, "There is nothing to take back."); delete this.made[file]; this.remove(file); this.saveMade(); }
  saveMade(): void { this.save("context/generated.json", Object.fromEntries(Object.entries(this.made).sort(([a], [b]) => a.localeCompare(b)))); }
}
