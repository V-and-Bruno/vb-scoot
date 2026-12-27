// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { readFileSync, statSync } from "node:fs";
import { BACKGROUNDS, EFFECTS, EFFECT_KINDS, FIELDS, FIELD_KINDS, fieldsOf, FOOTERS, HEADERS, LOOKS, MOTIONS, PALETTES, SECTIONS, colorsOf, heroOf, kindOf, sendingOf, type SectionName } from "../catalog/index.ts";
import { SHOWS, missingPictures, pictureFields, roomFor } from "./pictures.ts";
import { clashesOn, fitting, missingForForms } from "./settings.ts";
import { stampOf } from "./build.ts";
import { accentFor } from "./color.ts";
import { error, ScootError, closest, tell, warning, type Problem } from "./errors.ts";
import { legalProblems } from "./legal.ts";
import type { Project } from "./project.ts";
import { checkShape } from "./schema.ts";
import { secretNames } from "./secrets.ts";
import { seoProblems } from "./seo.ts";
import { compileScoot } from "./scoot-file.ts";
import { Guide } from "./guide.ts";
import { lostPrices, repeats } from "./repeats.ts";
import { inOrder } from "./tables.ts";
import { nameOf } from "./spec.ts";
import { isThin, openQuestions } from "./guide/ask.ts";
import { PEOPLE } from "./guide/tables.ts";

const STEPS = new Set(["0", "px", "auto", "1", "2", "3", "4", "5", "6", "7", "8", "16", "24", "32"]);

/** Look at everything and report every problem with its way out. Nothing is changed. */
export function doctor(p: Project): Problem[] {
  const out: Problem[] = [];
  const attempt = (look: () => void): void => { try { look(); } catch (e) { if (e instanceof ScootError) out.push(e.problem); else throw e; } };
  const { config } = p;
  const raw = p.json<Record<string, unknown>>("vbs.json", {});
  if (raw["stage"] !== "development" && raw["stage"] !== "production") out.push(error("stage.none", "It is not set whether this site is in development or in production.", "Choose one. Development shows a simple first password; production does not.", { where: "vbs.json", run: "vbs set stage development" }));
  if (!["blank", "static", "web"].includes(config.mode)) out.push(error("mode.none", `"${String(config.mode)}" is not a kind of site.`, "Use blank, static or web.", { where: "vbs.json", run: "vbs set mode static" }));

  // A half-answered site looks fine to every other check.
  if (p.has("context/guide.json") || p.pages.length === 0) attempt(() => {
    const { done } = p.json<{ done: string[] }>("context/guide.json", { done: [] });
    const open = new Guide(p).steps.filter((s) => s.id !== "logo" && !s.id.startsWith("rows:") && s.id !== "contact" && !done.includes(s.id));
    if (open.length > 0) out.push(error("guide.open", `${open.length === 1 ? "One question is" : `${open.length} questions are`} not answered yet. The next one: ${open[0]!.title}.`, "Go on answering.", { run: "vbs next" }));
  });

  for (const t of p.tables) if (/enquir|inquir|lead|application/.test(t.name) && !p.pages.some((x) => x.sections.some((s) => s.section === "form" && p.content(x.name, s.id)?.["table"] === t.name))) out.push(warning("form.none", `Nobody can send you ${t.name}: no page has a form for them.`, "Add a form to a page.", { run: `vbs go page:${p.pages.find((x) => /contact|enquir/.test(x.name))?.name ?? "home"}` }));

  // Every kind of file has one place.
  const views = p.files("src").filter((f) => f.endsWith(".scoot"));
  for (const file of views) {
    const name = file.split("/").at(-1)!;
    if (!/^src\/views\/(?:pages|sections|layouts)\/[^/]+\.scoot$/.test(file) && !/^src\/views\/components\/[^/]+\/[^/]+\.scoot$/.test(file)) {
      const stem = name.replace(/\.scoot$/, "");
      const kind = file.includes("section") || stem in SECTIONS ? "sections" : file.includes("layout") || /Layout/.test(stem) ? "layouts" : file.includes("page") ? "pages" : "components/custom";
      out.push(error("place.wrong", `${file} is in the wrong place.`, `Move it to src/views/${kind}/.`, { where: file, why: "Pages, sections, layouts and components each have one folder, so everyone finds them.", run: `vbs move ${file} src/views/${kind}/${name}` }));
    }
    attempt(() => { compileScoot(p.text(file), file); });
  }
  const homes: [RegExp, string][] = [[/\.(?:tsx?)$/, "src/helpers/ or src/lib/"], [/\.css$/, "src/views/styles/"], [/\.(?:png|jpe?g|webp|avif|gif|svg)$/i, "src/assets/images/ (made small by itself) or public/images/ (kept as it is)"], [/\.json$/, "src/data/<page>/"], [/\.sql$/, "src/db/migrations/"]];
  const KNOWN = /^src\/(?:routes(?:\.custom)?\.ts$|views\/.+\.scoot$|views\/components\/.+\.(?:tsx|ts)$|views\/styles\/.+\.css$|(?:controllers|middleware|helpers|lib|seo|db)\/.+\.ts$|helpers\/.+\.tsx$|db\/migrations\/.+\.sql$|db\/tables\.json$|data\/.+\.json$|assets\/)/;
  for (const file of p.files("src")) {
    if (KNOWN.test(file) || file.endsWith(".scoot") || /(?:^|\/)\.gitkeep$/.test(file)) continue;
    const home = homes.find(([kind]) => kind.test(file))?.[1];
    out.push(warning("place.stray", `${file} does not belong there.`, home === undefined ? "Remove it, or keep it outside src/. Code is written in TypeScript (.ts)." : `Move it to ${home}.`, { where: file, why: "Every kind of file has one folder, so everyone finds it." }));
  }
  for (const file of p.files("src").filter((f) => /^src\/views\/(?:pages|sections|components\/(?!ui\/))/.test(f) && /\.(?:scoot|tsx)$/.test(f))) {
    p.text(file).split("\n").forEach((line, i) => {
      for (const [whole, , value] of line.matchAll(/(?<![\w-])-?((?:p|m)[trblxyse]?|gap(?:-[xy])?|space-[xy])-(\[[^\]]+\]|[\d.]+|px|auto)(?![\w-])/g)) {
        if (!STEPS.has(value!)) out.push(warning("space.step", `"${whole}" is not one of the fixed spaces.`, "Use 1 to 8 (4 to 32 pixels), or 16, 24 and 32 between sections.", { where: `${file}:${i + 1}`, why: "Fixed steps keep every page even, on phones too." }));
      }
    });
  }
  for (const file of p.files("src/views/components").filter((f) => !f.includes("/ui/") && !f.includes("/skeletons/"))) {
    if (!/\bfetch\s*\(|\bawait\b/.test(p.text(file))) continue;
    const name = file.split("/").at(-1)!.replace(/\.\w+$/, "");
    if (!p.has(`src/views/components/skeletons/${name}Skeleton.scoot`)) out.push(warning("skeleton.none", `${name} loads something, but has no skeleton to show while it does.`, "Make one.", { where: file, run: `vbs make skeleton ${name}` }));
  }

  // Pages and their words.
  const paths = new Map<string, string>();
  for (const page of p.pages) {
    const where = `src/data/${page.name}/page.json`;
    const twin = paths.get(page.path);
    if (twin !== undefined) out.push(error("page.same", `"${page.name}" and "${twin}" have the same address ${page.path}.`, "Give one of them another address.", { where, run: "vbs go pages" }));
    paths.set(page.path, page.name);
    if (config.mode !== "web" && page.access !== "guest") out.push(error("page.locked", `"${page.name}" should only open for people who sign in, but this site cannot sign anyone in.`, "Make it a web app, or open the page to everyone.", { where, run: "vbs set mode web" }));
    for (const c of clashesOn(p, page)) {
      const [id, other] = fitting(p, page.name, c.lower).length > 0 ? [c.lower, c.upper] : [c.upper, c.lower];
      const now = p.content(page.name, id)?.["style"], better = fitting(p, page.name, id).find((n) => n !== now);
      out.push(warning("design.clash", `"${c.upper}" and "${c.lower}" on the page "${page.name}" do not go together: ${c.why}.`, better === undefined ? "Put another section between them." : `Give "${id}" a design that goes with "${other}".`, { where, run: better === undefined ? `vbs go page:${page.name}` : `vbs set design:${page.name}/${id} ${better}` }));
    }
    for (const r of repeats(p, page)) out.push(warning("section.repeat", `"${r.id}" on the page "${page.name}" says almost nothing that "${r.of}" does not say already.`, "Take it off the page, or write something new there.", { where, run: `vbs go page:${page.name}` }));
    for (const s of page.sections) {
      const at = `src/data/${page.name}/${s.id}.json`;
      const go = `vbs go section:${page.name}/${s.id}`;
      if (!Object.hasOwn(SECTIONS, s.section)) { const near = closest(s.section, Object.keys(SECTIONS)); out.push(error("section.unknown", `There is no section called "${s.section}".`, near === null ? "Choose the sections again." : `Did you mean "${near}"? Choose the sections again.`, { where, run: `vbs go page:${page.name}` })); continue; }
      if (kindOf(s.section as SectionName).web && config.mode !== "web") out.push(error("section.worker", `The section "${s.section}" needs a database, and a static site on Cloudflare Pages has none.`, "Make the site a web app, or remove the section.", { where, why: "It would need Cloudflare Workers.", run: "vbs set mode web" }));
      attempt(() => {
        const content = p.content(page.name, s.id);
        if (content === null) throw new ScootError("content.none", `The section "${s.id}" on the page "${page.name}" has no words yet.`, "Write them.", { where: at, run: go });
        const put = p.kept.away.find((t) => t.name === content["table"]);
        if (put !== undefined) { out.push(warning("records.away", `"${s.id}" on the page "${page.name}" is hidden, because the list "${nameOf(put)}" was put away.`, "Bring the list back in the panel under \"Add or change tables\", or remove the section.", { where, run: `vbs go page:${page.name}` })); return; }
        try { checkShape(content, kindOf(s.section as SectionName).shape, s.id, p.known); } catch (e) { if (e instanceof ScootError) throw new ScootError(e.problem.code, e.problem.what, e.problem.fix, { ...e.problem, where: `${at} (${e.problem.where ?? s.id})`, run: go }); throw e; }
        const spec = p.table(String(content["table"] ?? ""));
        if (s.section === "form" && spec !== undefined) {
          const missing = [...spec.fields.filter((f) => f.required).map((f) => f.name), ...(page.access === "guest" ? [] : spec.belongsTo.filter((b) => b.optional !== true).map((b) => b.field))].filter((f) => !(content["columns"] as string[]).includes(f));
          if (missing.length > 0) out.push(error("form.missing", `The form "${s.id}" leaves out ${missing.join(", ")}, which every row of "${spec.name}" needs. Nobody could send it.`, `Add ${missing.join(", ")} to the fields of the form.`, { where: at, run: go }));
          if (page.access === "guest" && !spec.fields.some((f) => f.type === "email" || f.type === "phone" || PEOPLE.test(f.name) || /name|who|reader/.test(f.name))) out.push(warning("form.nobody", `The form "${s.id}" does not ask who is writing, so your team cannot answer.`, `Answer the question about "${spec.name}" again; a name and an email are added. Then answer the form again.`, { where: at, run: `vbs go table:${spec.name}` }));
          if (page.access === "guest" && spec.public !== "add") out.push(error("form.closed", `Visitors see the form "${s.id}", but may not add to "${spec.name}".`, `Let visitors add to it.`, { where: `context/db/${spec.name}.json`, run: `vbs set public:${spec.name} add` }));
        }
        if (s.section === "records" && spec !== undefined && page.access === "guest" && spec.public !== "read") out.push(error("records.closed", `Visitors see the list "${s.id}", but may not read "${spec.name}". It would always be empty.`, "Let visitors read it, or show the page only to people who sign in.", { where: `context/db/${spec.name}.json`, run: `vbs set public:${spec.name} read` }));
      });
    }
  }

  if (config.mode === "web") {
    attempt(() => { inOrder(p.tables); });
    if (!secretNames(p).includes("BETTER_AUTH_SECRET")) out.push(error("secret.none", "The secret that protects sign-ins is missing.", "Make one. Nobody needs to see it.", { run: "vbs secret make BETTER_AUTH_SECRET" }));
    if (p.has("src/routes.custom.ts")) {
      const text = p.text("src/routes.custom.ts").replace(/\/\/.*$/gm, "");
      const has = new Set([...text.matchAll(/(?:const|import)\s+(\w+)/g)].map((m) => m[1]!));
      for (const [, name] of text.matchAll(/,\s*\[\s*([A-Z]\w*)\s*,/g)) if (!has.has(name!)) {
        const file = `${name!.replace(/Controller$/, "").replace(/(?<!^)([A-Z])/g, "_$1").toLowerCase()}_controller`;
        out.push(error("route.import", `The routes use ${name}, but it is not imported.`, p.has(`src/controllers/${file}.ts`) ? "Add the import." : `Make src/controllers/${file}.ts first, then add the import.`, { where: "src/routes.custom.ts", run: `vbs fix import ${name}` }));
      }
      for (const [, target] of text.matchAll(/import\(\s*"@\/([^"]+)"/g)) if (!p.has(`src/${target}.ts`)) out.push(error("route.controller", `The routes import "${target}", but there is no such file.`, `Make src/${target}.ts, or remove the route.`, { where: "src/routes.custom.ts" }));
    }
  }
  const routes = p.has("src/routes.ts") ? p.text("src/routes.ts") + (p.has("src/routes.custom.ts") ? p.text("src/routes.custom.ts") : "") : null;
  if (routes !== null) for (const file of p.files("src/controllers")) {
    const stem = file.slice("src/".length).replace(/\.ts$/, "");
    if (!routes.includes(`"@/${stem}"`)) out.push(warning("route.none", `${file} is not in the routes, so nothing can reach it.`, "Import it in src/routes.custom.ts and give it a route, or remove the file.", { where: file, run: "vbs docs routes" }));
  }
  for (const [name, { file }] of Object.entries(p.images)) if (!p.has(file)) out.push(error("image.lost", `The picture "${name}" is missing.`, "Add it again.", { where: file, run: `vbs image <file> --name ${name} --alt "what it shows"` }));
  for (const file of p.files("public")) if (/\.(?:png|jpe?g|webp|gif|tiff?)$/i.test(file) && !file.startsWith("public/images/og/") && readFileSync(p.path(file)).length > 300_000) out.push(warning("image.heavy", `${file} is large, and pictures in public/ are not made smaller.`, "Add it as a picture of the site.", { where: file, run: `vbs image ${file} --alt "what it shows"` }));
  for (const [name, all] of [["look", LOOKS], ["palette", PALETTES], ["header", HEADERS], ["footer", FOOTERS], ["background", BACKGROUNDS], ["motion", MOTIONS], ...EFFECT_KINDS.map((k) => [k, EFFECTS[k].all] as const)] as const) if (!Object.hasOwn(all, config[name])) out.push(error(`${name}.unknown`, `There is no ${name} called "${config[name]}".`, `See what there is: vbs set ${name}`, { where: "vbs.json", run: `vbs set ${name} ${Object.keys(all)[0]}` }));
  for (const k of FIELD_KINDS) if (!Object.hasOwn(FIELDS[k].all, fieldsOf(config)[k])) out.push(error(`${k}.unknown`, `There is no choice for ${k} called "${config[k]}".`, `See what there is: vbs set ${k}`, { where: "vbs.json", run: `vbs set ${k} auto` }));
  if (config.accent !== null) attempt(() => { out.push(...accentFor(config.accent!, colorsOf(config.palette).ground).problems); });
  const sending = sendingOf(config, p.brand);
  if (!sending.ready && p.pages.some((x) => x.sections.some((s) => s.section === "message" || heroOf(s.design ?? "").extra === "form"))) out.push(error("forms.nowhere", "There is a form, but what people send would go nowhere.", p.brand.email !== null && sending.to !== "email" ? `Easiest: send it to ${p.brand.email}. Or: ${missingForForms(sending.to)}` : missingForForms(sending.to), { where: "vbs.json", run: p.brand.email !== null ? "vbs set forms email" : "vbs set forms" }));
  const reachable = p.brand.email !== null || p.brand.phone !== null || p.pages.some((x) => x.sections.some((s) => s.section === "form" || s.section === "message" || heroOf(s.design ?? "").extra === "form" || /"(?:mailto:|tel:|https:)/.test(JSON.stringify(p.content(x.name, s.id)))));
  if (config.mode === "static" && p.pages.length > 0 && !reachable) out.push(warning("contact.none", "Visitors cannot order or ask a question: the site shows no phone, WhatsApp, email or form.", "Ask the user how people should reach them, then add it.", { run: "vbs go contact" }));
  const lost = p.pages.some((x) => x.sections.length > 0) && p.pages.every((x) => x.sections.every((s) => p.content(x.name, s.id) !== null)) ? lostPrices(p) : [];
  if (lost.length > 0) out.push(warning("price.lost", `The user gave ${lost.length === 1 ? "a price" : `${lost.length} prices`} that the site does not show: ${lost.slice(0, 3).map((x) => JSON.stringify(x.length > 90 ? `${x.slice(0, 90)}…` : x)).join(", ")}${lost.length > 3 ? " and more" : ""}.`, "Add what visitors need to know before they order.", { where: "context/notes.md", run: `vbs go page:${p.pages[0]!.name}` }));
  const asked = p.pages.every((x) => x.sections.length > 0) ? openQuestions(p) : [];
  if (asked.length > 0) out.push(warning("details.open", `Visitors will want to know: ${asked.slice(0, 3).map((x) => x.ask).join(" ")}${asked.length > 3 ? ` And ${asked.length - 3} more.` : ""}`, "Ask the user, and send the answers. Then write the pages again that use them.", { run: "vbs go details" }));
  for (const x of p.pages.filter((y) => isThin(p, y))) out.push(warning("page.thin", `The page "${x.name}" says very little.`, `Add a section that tells visitors something. If it should stay short: vbs set short:${x.name} yes`, { where: `src/data/${x.name}`, run: `vbs go page:${x.name}` }));
  const bare = p.pages.filter((x) => roomFor(p, x) > 0 && !pictureFields(p).some((y) => y.page === x.name) && !x.sections.some((y) => SHOWS.has(y.section)));
  if (bare.length > 0) out.push(warning("page.plain", `${bare.length === 1 ? `The page "${bare[0]!.name}" is` : `${bare.length} pages (${bare.map((x) => x.name).join(", ")}) are`} only words. ${bare.length === 1 ? "It has" : "Each has"} room for ${bare.length === 1 && roomFor(p, bare[0]!) === 2 ? "one or two pictures" : "a picture"}.`, 'Add "split" (a text next to a picture) to the sections. Until there is a photo, artwork in the colours of the site is shown.', { where: `src/data/${bare[0]!.name}`, run: `vbs go page:${bare[0]!.name}` }));
  const waiting = Map.groupBy(missingPictures(p), (x) => `${x.page}/${x.section}`);
  for (const all of waiting.values()) { const x = all[0]!; out.push(warning("image.place", all.length === 1 ? `A picture is missing: ${x.says}.` : `${all.length} pictures are missing in "${x.section}" on the page "${x.page}".`, `Artwork is shown there now, so the site works without it. ${x.fits[0]!.toUpperCase()}${x.fits.slice(1)}, fits there. Ask the user for one. They can also run "vbs dev" and press "Add a picture" right on the page.${all.length > 1 ? ` Places: ${all.map((y) => y.at).join(", ")}.` : ""}`, { where: `src/data/${x.page}/${x.section}.json`, run: `vbs image photo.jpg --at ${x.at}`, why: "The name of the file must say what the picture shows, or add --alt \"what it shows\". More: vbs docs pictures" })); }
  if (!p.has("src/assets/brand/logo.png")) out.push(warning("logo.none", "There is no logo yet. The first letter of the name is used.", "Ask the user for their logo. Any picture format works.", { run: "vbs logo <file>" }));
  for (const file of Object.keys(p.made)) if (p.isEdited(file)) out.push(warning("file.edited", `${file} was changed by hand. The framework no longer updates it.`, `Keep your version with "vbs own ${file}", or take the framework's version back.`, { where: file, run: `vbs reset ${file}` }));
  out.push(...legalProblems(p));
  out.push(...seoProblems(p.brand, p.pages, config.url));
  const built = p.json<{ stamp?: string; stage?: string; access?: Problem[] } | null>(".vbs/built.json", null);
  if (built?.stamp === stampOf(p)) out.push(...(built.access ?? []));
  if (p.pages.length > 0 && (built === null || built.stamp !== stampOf(p))) out.push(warning("build.old", built === null ? "The site was never built." : "The site changed since the last build.", "Build it.", { run: "vbs build" }));
  return out.sort((a, b) => a.level.localeCompare(b.level));
}

/** A question for a stronger model, with everything it needs and nothing it may not see. */
export function doctorPrompt(p: Project, problems: Problem[]): string {
  const files = [...new Set(problems.map((x) => x.where?.split(/[ :]/)[0]).filter((f): f is string => f !== undefined && p.has(f) && statSync(p.path(f)).isFile() && !f.startsWith(".")))].slice(0, 8);
  return `A website made with VB Scoot has problems that the usual commands did not solve. VB Scoot writes most of the code itself: people change settings with commands, not files. Files marked "Written by VB Scoot" must not be edited.

Kind of site: ${p.config.mode}. Pages: ${p.pages.map((x) => `${x.name} (${x.path})`).join(", ") || "none"}. Tables: ${p.tables.map((t) => t.name).join(", ") || "none"}.

## Problems
${problems.map(tell).join("\n\n")}

## Files
${files.map((f) => `### ${f}\n\`\`\`\n${p.text(f).slice(0, 6000)}\n\`\`\``).join("\n\n")}

## Your answer
For each problem: one sentence with the cause, then the exact command to run, or the exact file and lines to change. Prefer commands. Do not ask for or guess secrets.
`;
}
