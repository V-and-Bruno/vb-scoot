// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

export type Level = "error" | "warning";

/** Everything VB Scoot reports has the same shape, so a small model always finds the next step in the same place. */
export interface Problem {
  level: Level;
  /** short and stable, e.g. "section.unknown" */
  code: string;
  /** one sentence: what is wrong */
  what: string;
  /** file or field */
  where?: string;
  /** why it matters or how it came about */
  why?: string;
  /** what to do now */
  fix: string;
  /** a command that does it, when one does */
  run?: string;
}

export class ScootError extends Error {
  readonly problem: Problem;
  constructor(code: string, what: string, fix: string, more: Partial<Pick<Problem, "where" | "why" | "run">> = {}) {
    super(what);
    this.name = "ScootError";
    this.problem = { level: "error", code, what, fix, ...more };
  }
}

export const warning = (code: string, what: string, fix: string, more: Partial<Pick<Problem, "where" | "why" | "run">> = {}): Problem => ({ level: "warning", code, what, fix, ...more });
export const error = (code: string, what: string, fix: string, more: Partial<Pick<Problem, "where" | "why" | "run">> = {}): Problem => ({ level: "error", code, what, fix, ...more });

/** The text both people and models read. */
export function tell(p: Problem): string {
  return [`${p.level === "error" ? "STOP" : "CAREFUL"} ${p.code}`, `What:  ${p.what}`, p.where && `Where: ${p.where}`, p.why && `Why:   ${p.why}`, `Next:  ${p.fix}`, p.run && `Run:   ${p.run}`].filter(Boolean).join("\n");
}

/** @returns the closest name, for "did you mean" */
export function closest(name: string, all: readonly string[]): string | null {
  const distance = (a: string, b: string): number => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i += 1) {
      const next = [i];
      for (let j = 1; j <= b.length; j += 1) next.push(Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
      row = next;
    }
    return row[b.length]!;
  };
  const best = all.map((x) => [x, distance(name.toLowerCase(), x.toLowerCase())] as const).sort((a, b) => a[1] - b[1])[0];
  return best !== undefined && best[1] <= Math.max(2, name.length / 3) ? best[0] : null;
}

/** @throws ScootError naming the choices */
export function choose<T extends string>(value: unknown, all: readonly T[], what: string, where?: string): T {
  const text = String(value ?? "");
  const hit = all.find((x) => x.toLowerCase() === text.trim().toLowerCase());
  if (hit !== undefined) return hit;
  const near = closest(text, all);
  throw new ScootError("choice.unknown", `${JSON.stringify(text)} is not a ${what}.`, `${near ? `Did you mean "${near}"? ` : ""}Use one of: ${all.join(", ")}.`, where === undefined ? {} : { where });
}
