// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { statSync } from "node:fs";
import { ScootError } from "../errors.ts";
import type { Project } from "../project.ts";
import { isObject, type Json } from "../schema.ts";
import { label, nameColumn, singular, type PageSpec } from "../spec.ts";
import { answersFor } from "./ask.ts";
import { askerOf, forTeam, offered } from "./tables.ts";

// Checks on the words of a section, beyond what its shape alone can say.

/** The user does not want a form. */
export const NO_FORM = /\b(?:no|not|without|don'?t|doesn'?t|never)\b[^.;\n]{0,24}\bforms?\b(?! of)/i;

/** The user explicitly asked for a single-page site. */
export function wantsOnePage(notes: string): boolean {
  if (/\b(?:two|three|four|five|six|multiple|several|[2-9])\s+pages?\b|\b(?:another|second|separate)\s+page\b/i.test(notes)) return false;
  // "The single home page", as long as the sentence names no other page.
  if (/\b(?:one|single|1)\s+(?:home|landing|web)[- ]?page\b(?![^.\n]*\bpages?\b)/i.test(notes)) return true;
  return /\b(?:one|single|1)[- ]page\b|\b(?:just|only|want|need|keep it|all on)\s+(?:a\s+)?(?:one|single|1)\s+page\b|\bno\s+other\s+pages?\b/i.test(notes);
}

const INTERNAL_SECTION = /\s*[-–—:|/]\s*(?:text|hero|features|steps|split|cta|banner|highlight|bento|links|checklist|compare|timeline|hours|menu|partners|message|records|form|faq|gallery|stats|pricing|team|testimonials)\s*$/i;
const BARE_SECTION = new Set(["features", "text", "split", "hero", "cta", "banner", "highlight", "bento", "checklist", "links", "steps", "compare", "records", "form"]);
const norm = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Reject mechanical titles that leak section names ("... - text", "Features"), section descriptions ("Text next to a picture") or "<brand> — <page>" labels. */
export function checkTitle(title: unknown, brand: string, page: PageSpec, s: { id: string; section: string }, says = ""): void {
  if (typeof title !== "string" || title.trim() === "") return;
  const t = title.trim();
  const nt = norm(t), ns = norm(says).replace(/^(?:a|an|the) /, "");
  if (BARE_SECTION.has(nt) || (ns !== "" && (nt === ns || nt === `a ${ns}`)) || INTERNAL_SECTION.test(t) || new RegExp(`[-–—:|/]\\s*${s.section}\\s*$`, "i").test(t)) {
    throw new ScootError("title.mechanical", `${JSON.stringify(t)} reads like a section description, not a heading for visitors.`, "Write a real heading about the business or its work, such as \"Our studio\" or \"Our classes\".", { where: `${s.id}.title` });
  }
  const parts = t.split(/\s*[-–—:|/]\s*/);
  if (parts.length === 2 && norm(parts[0]!) === norm(brand) && [norm(page.name), norm(page.menu ?? ""), norm(s.section)].includes(norm(parts[1]!))) {
    throw new ScootError("title.mechanical", `${JSON.stringify(t)} reads like a page label, not a real heading.`, "Write a welcoming headline for visitors instead of repeating the brand and page name.", { where: `${s.id}.title` });
  }
}

/** What a shape alone cannot say about the newer kinds. */
export function fits(p: Project, section: string, content: Json, id: string): void {
  const items = (content["items"] ?? []) as Json[];
  if (section === "specs") {
    const heads = (content["heads"] as string[]).length, row = (content["rows"] as Json[]).findIndex((r) => (r["cells"] as string[]).length !== heads);
    if (row >= 0) throw new ScootError("specs.cells", `There are ${heads} columns, but this row has ${((content["rows"] as Json[])[row]!["cells"] as string[]).length} cells.`, "Give every row one cell for each column.", { where: `${id}.rows[${row}]` });
  }
  if (section === "countdown" && content["time"] !== undefined && !/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(String(content["time"]))) throw new ScootError("countdown.time", `${JSON.stringify(content["time"])} is not a time.`, 'Write it as hours and minutes, such as "18:00", or leave it out.', { where: `${id}.time` });
  // Cloudflare takes files of up to 25 MB.
  for (const file of [content["video"], ...items.map((x) => x["file"])]) if (typeof file === "string" && file.startsWith("/") && p.has(`public${file}`) && statSync(p.path(`public${file}`)).size > 25 * 1024 * 1024) throw new ScootError("file.heavy", `${file} is larger than 25 MB, and Cloudflare does not take such files.`, section === "video" ? "Ask the user for a shorter one, or to put it on YouTube and send the address." : "Ask the user for a smaller file.", { where: id });
  // The chat opens with a first sentence, so the shop knows what it is about.
  if (section === "products") for (const x of items) { const link = x["action"]; if (isObject(link) && /^https:\/\/wa\.me\/\d+$/.test(String(link["to"]))) link["to"] = `${String(link["to"])}?text=${encodeURIComponent(`Hello, I would like to ask about: ${String(x["name"])}`)}`; }
}

/** Links to a part of a page must lead somewhere. */
export function anchors(p: Project, page: PageSpec, content: Json): string[] {
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!isObject(v)) return;
    const to = v["to"];
    if (typeof to === "string" && /^[/#]/.test(to) && to.includes("#")) {
      const [path, id] = to.split("#");
      const goal = path === "" ? page : p.pages.find((x) => x.path === path);
      if (goal !== undefined && !goal.sections.some((s) => s.id === id)) throw new ScootError("content.link", `The page "${goal.name}" has no section "${id}".`, `Use one of: ${goal.sections.map((s) => `${goal.path}#${s.id}`).join(", ") || p.pages.map((x) => x.path).join(", ")}.`, { where: to });
    }
    Object.values(v).forEach(walk);
  };
  walk(content);
  return [];
}

/** A form or a list must be allowed to do its work. */
export function opens(p: Project, page: PageSpec, section: string, content: Json): string[] {
  const t = p.table(String(content["table"]))!;
  if (section === "form") {
    const columns = content["columns"] as string[];
    const notes: string[] = [];
    // A visitor cannot know which member or order a record belongs to. The team fills that in later.
    const hidden = page.access === "guest" ? t.belongsTo.filter((b) => { const parent = p.table(b.table); return parent === null || parent === undefined || !offered(t, parent); }).map((b) => b.field).concat(t.fields.filter((f) => !f.required && forTeam(t, f.name)).map((f) => f.name)) : [];
    const choose = t.belongsTo.filter((b) => { const parent = p.table(b.table); return parent != null && parent.public !== "read" && offered(t, parent); });
    const missing = [...t.fields.filter((f) => f.required).map((f) => f.name), ...(page.access === "guest" ? [...askerOf(t), ...(askerOf(t).length > 0 ? t.fields.filter((f) => f.type === "phone" && !f.required).map((f) => f.name) : [])] : []), ...(page.access === "guest" ? choose : t.belongsTo).map((b) => b.field)].filter((f) => !columns.includes(f));
    const fixed = [...columns.filter((c) => !hidden.includes(c)), ...missing];
    if (missing.length > 0) notes.push(`Added to the form, because every ${label(singular(t.name)).toLowerCase()} needs it: ${missing.join(", ")}.`);
    if (columns.some((c) => hidden.includes(c))) notes.push(`Not on the form, because visitors cannot know it: ${hidden.join(", ")}. Your team can fill it in.`);
    if (page.access === "guest" && choose.length > 0) notes.push(`People choose the ${choose.map((b) => label(singular(b.table)).toLowerCase()).join(" and the ")} by name. Fill that list in the panel; until then the form does not ask.`);
    // Words beside the form: what the user said happens next, or at least that somebody answers.
    if (page.access === "guest" && content["text"] === undefined) { const next = answersFor(p.notes, page.name).find(([q]) => q.startsWith("What happens after"))?.[1]; content["text"] = next !== undefined && next.length <= 180 ? next : "Send us the details and we will get back to you."; notes.push(`A line was added beside the form: ${JSON.stringify(content["text"])}`); }
    if (fixed.length === 0) throw new ScootError("form.empty", "This form would ask for nothing.", `Add a field to "${t.name}" first.`, { where: "columns", run: `vbs go table:${t.name}` });
    if (fixed.length > 8) throw new ScootError("form.long", `This form would ask ${fixed.length} questions; 8 is the most.`, missing.length > 0 ? `Ask only for what is needed: ${t.fields.filter((f) => f.required).map((f) => f.name).slice(0, 8).join(", ")}.` : "Leave some out.", { where: "columns" });
    content["columns"] = fixed;
    if (page.access === "guest" && t.public === "nothing") { p.save(`context/db/${t.name}.json`, { ...t, public: "add" }); notes.push(`Visitors may now add to "${t.name}" with this form. They cannot read it.`); }
    if (page.access === "guest" && t.public === "read") throw new ScootError("form.closed", `Everyone can read "${t.name}", so visitors should not send their details into it.`, "Use another table for this form, or answer: drop", { where: "table" });
    return notes;
  } else if (page.access === "guest" && t.public !== "read") throw new ScootError("records.closed", `Visitors may not read "${t.name}", so this list would stay empty for them.`, `Ask the user: may EVERYONE on the internet see all ${label(t.name).toLowerCase()}? If yes, allow it. If no, choose another table or answer: drop`, { where: "table", run: `vbs set public:${t.name} read` });
  // A list is easier to read when each entry begins with its name, and visitors want the price.
  if (section === "records" && t.fields.length > 0) {
    // Which customer has the bike is nothing for visitors.
    if (page.access === "guest") { const closed = t.belongsTo.filter((b) => p.table(b.table)?.public !== "read").map((b) => b.field), open = (content["columns"] as string[]).filter((c) => !closed.includes(c)); if (open.length > 0) content["columns"] = open; }
    const columns = content["columns"] as string[], first = nameColumn(t), price = page.access === "guest" ? t.fields.find((f) => /price|cost|fee/.test(f.name))?.name : undefined;
    const next = [...new Set([...(/^(?:full_)?name$|^title$/.test(first) ? [first] : []), ...columns, ...(price === undefined ? [] : [price])])];
    if (next.length <= 5) content["columns"] = next; else if (columns.includes(first)) content["columns"] = [first, ...columns.filter((c) => c !== first)];
  }
  return [];
}
