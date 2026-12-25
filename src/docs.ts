// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { kindOf, SECTION_NAMES, type SectionName } from "../catalog/index.ts";
import { PUBLISH } from "./manual.ts";
import type { Project } from "./project.ts";
import { columnName, fieldName, label, nameOf, oneOf, type Layer, type TableSpec } from "./spec.ts";
import { functionsOf } from "./tables.ts";

const WHO: Record<Layer, string> = { guest: "everyone", employee: "employees and the admin", admin: "only the admin" };
const list = (items: string[]): string => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

/** The manual of the user's own site, in plain language. Written again at every build. */
export function appDocs(p: Project): string {
  const { brand, config, tables, pages } = p;
  const out = [`# How ${brand.name} works`, "", brand.description, "", "This page is written by VB Scoot at every build, so it always fits the site.", "", "## Pages", ""];
  for (const page of pages) {
    out.push(`### ${page.title} (${page.path})`, "", `${page.description} Open to ${WHO[page.access]}.`, "");
    page.sections.forEach((s, i) => {
      const content = p.content(page.name, s.id) ?? {};
      const table = typeof content["table"] === "string" ? nameOf(p.table(content["table"]) ?? { name: content["table"] } as TableSpec).toLowerCase() : null;
      const says = SECTION_NAMES.includes(s.section as SectionName) ? kindOf(s.section as SectionName).says : s.section;
      out.push(`${i + 1}. **${String(content["title"] ?? label(s.id))}**: ${table === null ? says : s.section === "form" ? `a form. What people send is kept in "${table}"` : `shows what is in "${table}"`}.`);
    });
    out.push("");
  }
  const online = ["## Put changes online", "", ...PUBLISH.map(([a, b]) => `- ${a}${b === "" ? "" : ` \`${b}\``}`), ""];
  if (config.mode !== "web") return `${[...out, ...online].join("\n")}\n`;
  out.push(...online, "## What the site keeps", "");
  for (const t of tables) {
    const one = oneOf(t).toLowerCase();
    out.push(`### ${nameOf(t)}`, "", t.says, "", t.fields.length === 0 ? "- **It says** which ones go together." : `- **It has:** ${list(t.fields.map((f) => `${fieldName(f).toLowerCase()}${f.required ? "" : " (can be empty)"}${f.values ? ` (${f.values.join(", ")})` : ""}`))}.`);
    for (const b of t.belongsTo) out.push(`- **Belongs to:** ${b.optional ? `a ${one} can belong` : `every ${one} belongs`} to one ${columnName(t, b.field, tables).toLowerCase()}.`);
    for (const x of tables) if (x.belongsTo.some((b) => b.table === t.name)) out.push(`- **Can have many:** ${nameOf(x).toLowerCase()}. While it has some, it cannot be removed.`);
    out.push(`- **Visitors can** ${{ nothing: "not see it", read: "see all of it", add: `send a new ${one}, but not see any` }[t.public]}.${config.layers === 3 ? ` **Employees can** ${{ nothing: "not see it", read: "see it", edit: "see, add, change and remove it" }[t.employees]}.` : ""} **The admin can** do everything.`, `- **In code:** ${functionsOf(t).map((f) => `\`${f.name}\` (${f.does})`).join("; ")}.`, "");
  }
  out.push("## The panel", "", `At /admin people sign in with their email and password. ${config.layers === 3 ? "There are two kinds of people: employees and admins." : "Everyone who signs in is an admin."} The admin can also change the pages, add or change lists and their fields under "Add or change tables", add people, redirect old addresses and close the site for maintenance.`, "", "## Addresses for programs", "", "| Address | What it does | Open to |", "|---|---|---|");
  for (const t of tables) {
    const read: Layer = t.public === "read" ? "guest" : t.employees === "nothing" ? "admin" : "employee", write: Layer = t.employees === "edit" ? "employee" : "admin";
    out.push(`| GET /api/${t.name} | list, with ?q= to search | ${WHO[read]} |`, `| POST /api/${t.name} | add one | ${WHO[t.public === "add" ? "guest" : write]} |`, `| PUT or DELETE /api/${t.name}/1 | change or remove number 1 | ${WHO[write]} |`);
  }
  return `${out.join("\n")}\n`;
}
