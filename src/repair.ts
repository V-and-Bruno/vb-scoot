// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { doctor } from "./doctor.ts";
import { ScootError, type Problem } from "./errors.ts";
import type { Project } from "./project.ts";
import { makeSecret } from "./secrets.ts";

/** What `fix` can put right without a decision from a person. */
export const SAFE = new Set(["place.wrong", "stage.none", "secret.none", "skeleton.none", "route.import"]);
/** Whether `fix` can actually repair this problem as the project stands now. */
export function canFix(p: Project, x: Problem): boolean {
  if (!SAFE.has(x.code)) return false;
  if (x.code === "place.wrong") { const [, , , to = ""] = (x.run ?? "").split(" "); return to !== "" && !p.has(to); }
  if (x.code === "route.import") {
    const name = (x.run ?? "").split(" ").at(-1) ?? "";
    const file = `${name.replace(/Controller$/, "").replace(/(?<!^)([A-Z])/g, "_$1").toLowerCase()}_controller`;
    return name !== "" && p.has(`src/controllers/${file}.ts`);
  }
  return true;
}
/** Repairs that cannot destroy anything. */
export function fix(p: Project): string[] {
  const did: string[] = [];
  for (const x of doctor(p)) {
    if (x.code === "place.wrong") { const [, , from = "", to = ""] = x.run!.split(" "); if (!p.has(to)) { p.write(to, p.text(from)); p.remove(from); did.push(`Moved ${from} to ${to}.`); } }
    if (x.code === "stage.none") { p.setConfig({ stage: "development" }); did.push("Set the stage to development."); }
    if (x.code === "secret.none") { makeSecret(p, "BETTER_AUTH_SECRET"); did.push("Made the secret for sign-ins."); }
    if (x.code === "skeleton.none") { const name = x.run!.split(" ").at(-1)!; skeleton(p, name); did.push(`Made a skeleton for ${name}.`); }
    if (x.code === "route.import") { const name = x.run!.split(" ").at(-1)!; if (importController(p, name)) did.push(`Imported ${name}.`); }
  }
  return did;
}
export const skeleton = (p: Project, name: string): void => { if (!/^[A-Z]\w{0,40}$/.test(name)) throw new ScootError("name.form", `${JSON.stringify(name)} is not a component name.`, "Start with a capital letter, such as PriceList."); p.write(`src/views/components/skeletons/${name}Skeleton.scoot`, `---\nimport { Skeleton } from "@/views/components/ui/skeleton";\n---\n<div class="grid gap-4" aria-busy="true" aria-label="Loading"><Skeleton class="h-8 w-48" /><Skeleton class="h-24 w-full" /></div>\n`); };
export function importController(p: Project, name: string): boolean {
  const file = `${name.replace(/Controller$/, "").replace(/(?<!^)([A-Z])/g, "_$1").toLowerCase()}_controller`;
  if (!p.has(`src/controllers/${file}.ts`)) return false;
  const text = p.text("src/routes.custom.ts");
  const last = text.lastIndexOf("\nimport ") < 0 ? 0 : text.indexOf("\n", text.lastIndexOf("\nimport ") + 1) + 1;
  const at = last === 0 ? text.indexOf("\n") + 1 : last;
  p.write("src/routes.custom.ts", `${text.slice(0, at)}const ${name} = () => import("@/controllers/${file}");\n${text.slice(at)}`);
  return true;
}
