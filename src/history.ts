// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ScootError } from "./errors.ts";

export interface Save { id: string; when: string; what: string }
/** Saved states of a project, kept with git. */
export class History {
  readonly root: string;
  constructor(root: string) { this.root = root; }
  #git(...args: string[]): string {
    try {
      return execFileSync("git", ["-C", this.root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    } catch (e) {
      const { code, stderr } = e as { code?: string; stderr?: string };
      if (code === "ENOENT") throw new ScootError("git.none", "Git is not installed.", "Install it from https://git-scm.com. VB Scoot uses it to save your work, so you can go back.");
      throw new ScootError("git.failed", "Saving with git did not work.", "Read the message below.", { why: (stderr ?? "").trim().split("\n").slice(0, 3).join(" ") });
    }
  }
  start(): void { this.#git("init", "-q", "-b", "main"); }
  /** Save everything as it is now. @returns false when nothing changed */
  save(what: string): boolean {
    // The project always has its own history, also inside the folder of another project.
    if (!existsSync(join(this.root, ".git"))) this.start();
    this.#git("add", "-A", "--", ".");
    if (this.#git("status", "--porcelain", "--", ".").trim() === "") return false;
    let who: string[] = [];
    try { this.#git("config", "user.email"); } catch { who = ["-c", "user.name=VB Scoot", "-c", "user.email=scoot@localhost"]; }
    this.#git(...who, "commit", "-q", "--no-verify", "-m", `vbs: ${what}`, "--", ".");
    return true;
  }
  list(max = 20): Save[] {
    if (!existsSync(join(this.root, ".git"))) this.save("start");
    return this.#git("log", `-${max}`, "--format=%h%x09%cr%x09%s", "--", ".").trim().split("\n").filter(Boolean).map((line) => { const [id = "", when = "", what = ""] = line.split("\t"); return { id, when, what: what.replace(/^vbs: /, "") }; });
  }
  /** Go to an earlier state: a number from the list, or null for the one before now. What is there now is saved first,
   *  so this can be undone the same way. */
  back(number: number | null): Save {
    // The numbers are the ones the person just saw, so read the list before saving.
    const all = this.list(200);
    const changed = this.save("before going back");
    const to = number ?? (changed ? 1 : 2);
    const save = all[to - 1];
    if (save === undefined) throw new ScootError("history.none", `There is no saved state number ${to}.`, `Use a number from 1 to ${all.length}.`, { run: "vbs history" });
    this.#git("rm", "-rq", "--cached", "--", ".");
    this.#git("read-tree", save.id);
    // Files that came later are removed; ignored files, such as secrets and the local database, are never touched.
    for (const file of this.#git("ls-files", "--others", "--exclude-standard", "-z").split("\0").filter(Boolean)) this.#git("clean", "-fq", "--", file);
    this.#git("checkout-index", "-af");
    this.save(`back to "${save.what}"`);
    return save;
  }
}
