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
    out.push(`### ${nameOf(t)}`, "", ...(t.says ? [t.says, ""] : []), t.fields.length === 0 ? "- **It says** which ones go together." : `- **It has:** ${list(t.fields.map((f) => `${fieldName(f).toLowerCase()}${f.required ? "" : " (can be empty)"}${f.values ? ` (${f.values.join(", ")})` : ""}`))}.`);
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

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const inline = (s: string): string => esc(s).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "<code>$1</code>");

/** Printable, Tailwind-prose styled HTML version of docs/APP.md with one-click Save as PDF. */
export function appDocsHtml(p: Project): string {
  const md = appDocs(p);
  const lines = md.split("\n");
  const body: string[] = [];
  let inUl = false;
  let inOl = false;
  let inTable = false;
  const closeLists = (): void => {
    if (inUl) { body.push("</ul>"); inUl = false; }
    if (inOl) { body.push("</ol>"); inOl = false; }
    if (inTable) { body.push("</tbody></table>"); inTable = false; }
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (line === "") { closeLists(); continue; }
    if (line.startsWith("# ")) { closeLists(); body.push(`<h1>${inline(line.slice(2))}</h1>`); continue; }
    if (line.startsWith("## ")) { closeLists(); body.push(`<h2>${inline(line.slice(3))}</h2>`); continue; }
    if (line.startsWith("### ")) { closeLists(); body.push(`<h3>${inline(line.slice(4))}</h3>`); continue; }
    if (/^\|[-|\s]+\|$/.test(line)) continue;
    if (line.startsWith("|") && line.endsWith("|")) {
      const cells = line.slice(1, -1).split("|").map((c) => inline(c.trim()));
      if (!inTable) {
        closeLists();
        body.push(`<table><thead><tr>${cells.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>`);
        inTable = true;
      } else {
        body.push(`<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`);
      }
      continue;
    }
    if (line.startsWith("- ")) {
      if (inOl || inTable) closeLists();
      if (!inUl) { body.push("<ul>"); inUl = true; }
      body.push(`<li>${inline(line.slice(2))}</li>`);
      continue;
    }
    const ol = /^\d+\.\s+(.*)$/.exec(line);
    if (ol) {
      if (inUl || inTable) closeLists();
      if (!inOl) { body.push("<ol>"); inOl = true; }
      body.push(`<li>${inline(ol[1]!)}</li>`);
      continue;
    }
    closeLists();
    body.push(`<p>${inline(line)}</p>`);
  }
  closeLists();
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>How ${esc(p.brand.name)} works</title>
<style>
  :root { --ink:#111827; --muted:#4b5563; --line:#e5e7eb; --soft:#f9fafb; --accent:#1f5fd6; }
  * { box-sizing:border-box; }
  body { margin:0; background:#fff; color:var(--ink); font:16px/1.75 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; -webkit-font-smoothing:antialiased; }
  .bar { position:sticky; top:0; display:flex; align-items:center; justify-content:space-between; gap:12px; padding:12px 24px; border-bottom:1px solid var(--line); background:#fff; }
  .bar span { color:var(--muted); font-size:13.5px; }
  .bar button { padding:8px 16px; border:0; border-radius:8px; background:var(--ink); color:#fff; font:600 13.5px/1 inherit; cursor:pointer; }
  .bar button:hover { opacity:.88; }
  main { max-width:68ch; margin:0 auto; padding:40px 24px 72px; }
  h1 { font-size:2.125rem; line-height:1.15; letter-spacing:-.025em; margin:0 0 1rem; font-weight:800; }
  h2 { font-size:1.375rem; line-height:1.3; letter-spacing:-.015em; margin:2.25rem 0 .75rem; padding-bottom:.35rem; border-bottom:1px solid var(--line); font-weight:700; break-after:avoid; }
  h3 { font-size:1.1rem; line-height:1.4; margin:1.5rem 0 .4rem; font-weight:700; break-after:avoid; }
  p { margin:.75rem 0; color:#1f2937; }
  ul, ol { margin:.65rem 0 1.1rem; padding-left:1.5rem; }
  li { margin:.3rem 0; }
  code { padding:.15em .4em; border-radius:4px; background:var(--soft); border:1px solid var(--line); font:0.875em ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; }
  table { width:100%; border-collapse:collapse; margin:1.25rem 0; font-size:.925rem; break-inside:avoid; }
  th, td { padding:9px 12px; border-bottom:1px solid var(--line); text-align:left; vertical-align:top; }
  th { font-weight:650; color:var(--muted); background:var(--soft); }
  @media print { .bar { display:none !important; } main { max-width:none; padding:0; } @page { margin:18mm 16mm; } }
</style>
</head>
<body>
<div class="bar"><span>Site guide · generated automatically on build</span><button type="button" onclick="window.print()">Save as PDF</button></div>
<main>${body.join("\n")}</main>
</body>
</html>
`;
}
