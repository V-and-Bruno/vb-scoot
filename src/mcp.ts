// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { createInterface } from "node:readline";
import { addImage } from "./assets.ts";
import { buildSite, generate } from "./build.ts";
import { doctor } from "./doctor.ts";
import { ScootError, tell } from "./errors.ts";
import { Guide } from "./guide.ts";
import { History } from "./history.ts";
import { ITEMS, chunks, help } from "./manual.ts";
import { Project, VERSION } from "./project.ts";
import { isObject } from "./schema.ts";
import { putPicture } from "./pictures.ts";
import { SETTINGS, setting, settingHelp } from "./settings.ts";
import { EFFECT_KINDS, FIELD_KINDS } from "../catalog/index.ts";

// The tools a model gets. There is none for reading files, running commands or seeing secrets: it can only answer questions.

/** What a model may set: how the site looks. Who can see what, where forms go and what is online stay with the user. */
const LOOKS = ["palette", "accent", "look", "header", "footer", "background", "motion", ...EFFECT_KINDS, ...FIELD_KINDS];
const text = (description: string) => ({ type: "string", description });
const TOOLS = [
  { name: "scoot_next", description: "Show the ONE question to answer now. Start here, and come back here when you are lost.", properties: {}, required: [] },
  { name: "scoot_answer", description: "Answer the open question. A wrong answer changes nothing and tells you what to correct.", properties: { answer: text("your answer, in exactly the form the question asks for") }, required: ["answer"] },
  { name: "scoot_move", description: "Go to another question, or list them all.", properties: { to: text('"back", "forward", "list", or the number or name of a step') }, required: ["to"] },
  { name: "scoot_say", description: "Save facts the USER told you, in their words. Never save something you made up.", properties: { facts: text("what the user said"), wrong: text("only when this corrects an earlier fact: the old words, exactly as they are saved") }, required: ["facts"] },
  { name: "scoot_set", description: 'Change how the site looks: the design of one section, the colours, a small touch. Without "value" it lists what can be chosen and changes nothing. Start with name "design" to see every section.', properties: { name: text(`"design" for all sections, "design:home/features" for one (page/section), "hero:home", or one of: ${LOOKS.join(", ")}`), value: text("one name from the list; leave it out to see the list") }, required: ["name"] },
  { name: "scoot_docs", description: "Short help for one thing.", properties: { thing: text(`one of: ${Object.keys(ITEMS).join(", ")}; the name of a list of this app; "topics" for what each is about; or "part 1" for the manual in parts`) }, required: ["thing"] },
  { name: "scoot_image", description: "Add a picture from the project folder, or put one that is there already in its place.", properties: { file: text("path inside the project folder, or the name of a picture that was added before"), alt: text("what the picture shows, in a few words"), name: text("a short name for it"), at: text('where to show it, such as "home/hero". scoot_docs "pictures" lists the places') }, required: ["file"] },
  { name: "scoot_check", description: "Build the site and list what is still wrong. Use it when every question is answered.", properties: {}, required: [] },
] as const;

export async function use(p: Project, name: string, args: Record<string, unknown>, save = true): Promise<{ text: string; failed: boolean }> {
  const arg = (key: string): string => { const only = Object.values(args); // a single value under a wrong name is still clear
    const v = args[key] ?? (TOOLS.find((t) => t.name === name)?.required.length === 1 && only.length === 1 ? only[0] : undefined); if (v === undefined || v === null) throw new ScootError("tool.argument", `"${key}" is missing.`, `Call ${name} with "${key}".`); return typeof v === "string" ? v : JSON.stringify(v); };
  const keep = (what: string): void => { if (save) new History(p.root).save(what); };
  const guide = new Guide(p);
  try {
    switch (name) {
      case "scoot_next": return { text: guide.next(), failed: false };
      case "scoot_answer": { const title = guide.current?.title ?? "changes"; const turn = guide.answer(arg("answer")); if (turn.ok) keep(title); return { text: turn.text, failed: !turn.ok }; }
      case "scoot_move": { const to = arg("to").trim(); return { text: to === "list" ? guide.where() : guide.go(to), failed: false }; }
      case "scoot_say": { const wrong = args["wrong"], said = typeof wrong === "string" && wrong.trim() !== "" ? guide.correct(wrong, arg("facts")) : guide.say(arg("facts")); keep("new facts"); return { text: `${said}\n\n${guide.next()}`, failed: false }; }
      case "scoot_set": {
        const asked = arg("name").trim(), value = typeof args["value"] === "string" ? args["value"].trim() : "";
        if (!LOOKS.includes(asked) && !/^(?:designs?|hero|effects?)$|^(?:design|hero):|^[\w-]+\/[\w-]+$/.test(asked)) throw Object.hasOwn(SETTINGS, asked) || asked.includes(":") ? new ScootError("set.person", `Only the user can change "${asked}".`, "Ask them to run the command themselves.", { run: `vbs set ${asked}` }) : new ScootError("set.unknown", `There is no "${asked}" to change.`, `Use "design", "design:page/section", "hero:page", or one of: ${LOOKS.join(", ")}.`);
        if (value === "") return { text: settingHelp(p, asked), failed: false };
        const said = setting(p, asked, value);
        if (p.config.mode !== "blank") generate(p);
        keep(`${asked} is ${value}`.slice(0, 80));
        return { text: said, failed: false };
      }
      case "scoot_docs": { const thing = arg("thing"); const part = /^part\s*(\d+)$/i.exec(thing)?.[1]; if (part === undefined) return { text: help(thing, p), failed: false }; const all = chunks(); const one = all[Number(part) - 1]; if (one === undefined) throw new ScootError("docs.part", `There is no part ${part}.`, `Use 1 to ${all.length}.`); return { text: `Part ${part} of ${all.length}\n\n${one}`, failed: false }; }
      case "scoot_image": { const file = arg("file"), made = Object.hasOwn(p.images, file) ? file : await addImage(p, p.path(file), arg("alt"), typeof args["name"] === "string" ? args["name"] : undefined), at = typeof args["at"] === "string" ? args["at"].trim() : "";
        const where = at === "" ? null : putPicture(p, at, made);
        if (where !== null) generate(p);
        keep(`picture ${made}`);
        return { text: where === null ? `Added. Its name is "${made}". No page shows it yet: call scoot_image with "file": "${made}" and "at". Places: scoot_docs "pictures".` : `Done. It is now ${where}.`, failed: false }; }
      case "scoot_check": {
        const open = guide.current;
        if (open !== null) return { text: `Not yet: ${guide.steps.length - guide.state.done.length} questions are still open.\n\n${guide.next()}`, failed: false };
        const { pages, files } = await buildSite(p);
        const problems = doctor(p);
        keep("a build");
        const errors = problems.filter((x) => x.level === "error");
        return { text: `BUILT: ${pages} pages, ${files} files.\n${problems.length === 0 ? "Nothing is wrong." : problems.map(tell).join("\n\n")}\n\n${errors.length === 0 ? "The site is ready. Tell the user to run: vbs dev" : `Repair the ${errors.length} marked STOP.`}`, failed: errors.length > 0 };
      }
      default: throw new ScootError("tool.none", `There is no tool "${name}".`, `Use one of: ${TOOLS.map((t) => t.name).join(", ")}.`);
    }
  } catch (e) {
    if (e instanceof ScootError) return { text: tell(e.problem), failed: true };
    throw e;
  }
}
export const toolList = () => TOOLS.map(({ name, description, properties, required }) => ({ name, description, inputSchema: { type: "object", properties, required, additionalProperties: false } }));

/** Model Context Protocol over standard input and output. */
export async function serveMcp(open: () => Project): Promise<void> {
  const send = (message: unknown): void => { process.stdout.write(`${JSON.stringify(message)}\n`); };
  for await (const line of createInterface({ input: process.stdin })) {
    if (line.trim() === "") continue;
    let m: unknown;
    try { m = JSON.parse(line); } catch { send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Not JSON" } }); continue; }
    if (!isObject(m) || m["id"] === undefined) continue;
    const id = m["id"];
    const params = isObject(m["params"]) ? m["params"] : {};
    const reply = (result: unknown): void => send({ jsonrpc: "2.0", id, result });
    try {
      if (m["method"] === "initialize") reply({ protocolVersion: typeof params["protocolVersion"] === "string" ? params["protocolVersion"] : "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "vb-scoot", version: VERSION }, instructions: "Build a website by answering one small question at a time. Call scoot_next first, then scoot_answer, again and again. Never write code or files. Never invent facts: ask the user." });
      else if (m["method"] === "ping") reply({});
      else if (m["method"] === "tools/list") reply({ tools: toolList() });
      else if (m["method"] === "tools/call") { const r = await use(open(), String(params["name"]), isObject(params["arguments"]) ? params["arguments"] : {}); reply({ content: [{ type: "text", text: r.text }], isError: r.failed }); }
      else send({ jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown method" } });
    } catch (e) {
      if (e instanceof ScootError) reply({ content: [{ type: "text", text: tell(e.problem) }], isError: true });
      else send({ jsonrpc: "2.0", id, error: { code: -32603, message: (e as Error).message } });
    }
  }
}
