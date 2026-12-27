// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { cpSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { build as bundle, context, type BuildContext, type BuildFailure, type BuildOptions, type Plugin } from "esbuild";
import { SECTION_NAMES, designsOf, legalDesign, mayGoTo, sendingOf, type LegalName } from "../catalog/index.ts";
import { adminCss, buildImages, ogImage, packageFile, siteCss } from "./assets.ts";
import { accessProblems } from "./access.ts";
import { draftFile, legalOf, legalPages, legalSite, mustBeRead, readWords, wordsFile } from "./legal.ts";
import { ScootError, warning, type Problem } from "./errors.ts";
import { chatButton, currencyOf } from "./facts.ts";
import { HOME, hash, type Project } from "./project.ts";
import { llms, robots, seoOf, sitemap } from "./seo.ts";
import { camel } from "./spec.ts";
import { controllerFile, functionsFile, inOrder, migrate, NOTE, pageFile, pagesController, panelNumber, routesFile, schemaFile, typesFile } from "./tables.ts";
import { compileScoot } from "./scoot-file.ts";
import { appDocs, appDocsHtml } from "./docs.ts";

export const COMPATIBLE = "2026-09-01";
/** The name at Cloudflare. Once it is online it stays, also when the name of the site changes: another name would be another site. */
export const workerName = (p: Project): string => p.json<{ name?: string }>("context/cloudflare.json", {}).name ?? suggestedName(p);
export const suggestedName = (p: Project): string => p.brand.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50).replace(/-$/, "") || "my-site";

/** Write every file that follows from the tables, the pages and the settings. */
export function generate(p: Project): Problem[] {
  const said: (Problem | null)[] = [];
  const { config, brand, pages, tables } = p;
  const web = config.mode === "web";
  const wanted = new Set<string>();
  const make = (file: string, text: string): void => { wanted.add(file); said.push(p.make(file, text)); };
  for (const page of pages) {
    make(`src/views/pages/${page.name}.scoot`, pageFile(page));
    const contents = Object.fromEntries(page.sections.map((s) => [s.id, p.content(page.name, s.id) ?? {}]));
    make(`src/seo/generated/${camel(page.name)}SEO.ts`, `// ${NOTE}\nexport default ${JSON.stringify(seoOf(brand, page, contents, config.url, "Home", config.lang), null, 2)};\n`);
  }
  make("src/seo/brand/BRAND.ts", `// ${NOTE}\n/** The facts about this site. Everything that shows a name, an address or a phone number reads them here. */\nexport const BRAND = ${JSON.stringify({ ...brand, url: config.url }, null, 2)} as const;\n`);
  // A draft that somebody changed is theirs. It stays, without a word about it.
  for (const name of legalOf(p)) { const file = wordsFile(name); wanted.add(file); if (!p.isEdited(file)) said.push(p.make(file, draftFile(p, name))); }
  if (web) {
    inOrder(tables);
    make("src/db/schema.ts", schemaFile(tables));
    make("src/db/tables.json", `${JSON.stringify(tables, null, 2)}\n`);
    for (const t of tables) {
      make(`src/helpers/types/${t.name}.ts`, typesFile(t));
      make(`src/helpers/functions/server/${t.name}.ts`, functionsFile(t));
      make(`src/controllers/${t.name}_controller.ts`, controllerFile(t));
    }
    make("src/controllers/pages_controller.ts", pagesController(p));
    make("src/routes.ts", routesFile(p));
    migrate(p, readFileSync(join(HOME, "runtime/tables.sql"), "utf8"));
  }
  const old = p.json<{ d1_databases?: { database_id?: string }[]; name?: string } | null>(".vbs/cloudflare.json", null);
  make("wrangler.jsonc", `// ${NOTE}\n${JSON.stringify(web
    ? { name: workerName(p), main: "dist/server/index.js", compatibility_date: COMPATIBLE, compatibility_flags: ["nodejs_compat"], no_bundle: true, assets: { directory: "dist/client" }, d1_databases: [{ binding: "DB", database_name: `${workerName(p)}-db`, database_id: p.json<{ database?: string }>("context/cloudflare.json", {}).database ?? old?.d1_databases?.[0]?.database_id ?? "local", migrations_dir: "src/db/migrations" }], observability: { enabled: true } }
    : { name: workerName(p), pages_build_output_dir: "dist/client", compatibility_date: COMPATIBLE }, null, 2)}\n`);
  // Files made for a page or a table that is gone go too, unless someone changed them.
  for (const file of Object.keys(p.made)) if (!wanted.has(file) && p.made[file] !== "yours" && !p.isEdited(file)) { p.remove(file); delete p.made[file]; }
  p.saveMade();
  return said.filter((x) => x !== null);
}

/** Which file of the icon library holds an icon. Naming the file saves reading 2,000 others at every build. */
let icons: Map<string, string> | null = null;
function oneByOne(code: string): string {
  return code.replace(/^import \{([^}]*)\} from "lucide-react";?$/gm, (whole, names: string) => {
    icons ??= new Map([...readFileSync(packageFile("lucide-react", "dist/esm/lucide-react.mjs"), "utf8").matchAll(/^export \{([^}]*)\} from '\.\/(icons\/[\w-]+\.mjs)';$/gm)].flatMap(([, all, file]) => [...all!.matchAll(/default as (\w+)/g)].map(([, name]) => [name!, file!] as const)));
    const wanted = names.split(",").map((x) => x.trim()).filter(Boolean).map((x) => x.split(/\s+as\s+/));
    // One that is not an icon of its own, such as a type: the library is read as usual.
    return wanted.every(([name]) => icons!.has(name!)) ? wanted.map(([name, as]) => `import ${as ?? name} from ${JSON.stringify(packageFile("lucide-react", `dist/esm/${icons!.get(name!)!}`))};`).join(" ") + "\n".repeat(whole.split("\n").length - 1) : whole;
  });
}
const pageFiles = (p: Project): Plugin => ({ name: "page-files", setup(b) {
  b.onLoad({ filter: /\.scoot$/ }, ({ path }) => ({ contents: oneByOne(compileScoot(readFileSync(path, "utf8"), path.slice(p.root.length + 1).replaceAll("\\", "/"))), loader: "tsx", resolveDir: dirname(path) }));
  b.onLoad({ filter: /[\\/](?:ui|admin|views)[\\/].*\.tsx$/ }, ({ path }) => ({ contents: oneByOne(readFileSync(path, "utf8")), loader: "tsx", resolveDir: dirname(path) }));
} });
const scoot: Plugin = { name: "vb-scoot", setup(b) {
  const at = (file: string) => () => ({ path: join(HOME, "runtime", file) });
  b.onResolve({ filter: /^vb-scoot\/jsx\/jsx-(?:dev-)?runtime$/ }, at("jsx-runtime.ts"));
  b.onResolve({ filter: /^vb-scoot\/http$/ }, at("http.ts"));
  b.onResolve({ filter: /^vb-scoot\/auth$/ }, at("auth.ts"));
  b.onResolve({ filter: /^vb-scoot\/site$/ }, at("site.tsx"));
} };

/** Pages without sign-in are never asked for one, so half of the library code stays out of their build. */
const noSignIn: Plugin = { name: "no-sign-in", setup(b) {
  b.onResolve({ filter: /^(?:better-auth|@better-auth\/drizzle-adapter)$/ }, () => ({ path: "none", namespace: "no-sign-in" }));
  b.onLoad({ filter: /.*/, namespace: "no-sign-in" }, () => ({ contents: "export const betterAuth = null, drizzleAdapter = null;" }));
} };

/** While the preview runs, the bundler remembers what it has read, so a change shows up in a fraction of the time. */
let warm: Map<string, Promise<BuildContext>> | null = null;
export function stayWarm(on: boolean): void {
  for (const c of warm?.values() ?? []) void c.then((x) => x.dispose(), () => undefined);
  warm = on ? new Map() : null;
}
async function bundled(options: BuildOptions): Promise<void> {
  if (warm === null) { await bundle(options); return; }
  const cache = warm;
  const key = JSON.stringify([options, options.plugins?.map((x) => x.name)]);
  if (!cache.has(key)) {
    const pending = context(options).catch((e) => { if (cache.get(key) === pending) cache.delete(key); throw e; });
    cache.set(key, pending);
  }
  await (await cache.get(key)!).rebuild();
}
async function run(p: Project, options: Parameters<typeof bundle>[0]): Promise<void> {
  const nodePaths: string[] = [];
  for (let at = HOME; ; at = dirname(at)) { if (existsSync(join(at, "node_modules"))) nodePaths.push(join(at, "node_modules")); if (dirname(at) === at) break; }
  try {
    await bundled({ absWorkingDir: p.root, bundle: true, format: "esm", target: "es2023", jsx: "automatic", logLevel: "silent", nodePaths, plugins: [pageFiles(p), scoot, ...(p.config.mode === "web" ? [] : [noSignIn])], minify: p.config.stage === "production", alias: { "@/views/components/ui": existsSync(p.path("src/views/components/ui")) ? p.path("src/views/components/ui") : join(HOME, "template/ui"), "@": p.path("src") }, ...options, define: { "process.env.NODE_ENV": JSON.stringify(p.config.stage), ...options.define } });
  } catch (e) {
    const first = (e as BuildFailure).errors?.[0];
    if (first === undefined) throw e;
    const problem = (first.detail as { problem?: Problem } | undefined)?.problem;
    if (problem !== undefined) throw new ScootError(problem.code, problem.what, problem.fix, problem);
    const where = first.location === null ? undefined : `${first.location.file}:${first.location.line}`;
    const lost = /Could not resolve "([^"]+)"/.exec(first.text)?.[1];
    if (lost !== undefined) throw new ScootError("import.lost", `${where ?? "A file"} imports "${lost}", which does not exist.`, lost.startsWith("@/") ? "Check the name and the folder, or remove the import." : "Only what VB Scoot brings can be imported. Remove the import.", { ...(where === undefined ? {} : { where }), run: "vbs doctor" });
    throw new ScootError("build.code", first.text, "Fix this line, or go back to the last state that worked.", { ...(where === undefined ? {} : { where }), run: "vbs history" });
  }
}

export interface Result { pages: number; files: number; problems: Problem[]; web: boolean }
/** Build the whole site into dist/. */
/** @param preview for looking at it on this computer: only there may the legal pages be unread */
export async function buildSite(p: Project, preview = false): Promise<Result> {
  const problems = generate(p);
  if (p.config.stage === "production" && !preview) mustBeRead(p);
  const { config, brand, tables } = p, legal = legalPages(p), pages = [...p.pages, ...legal];
  const contentOf = (page: string, id: string): Record<string, unknown> | null => (legal.some((x) => x.name === page) ? { ...readWords(p, page as LegalName) } : p.content(page, id));
  if (pages.length === legal.length) throw new ScootError("page.none", "There are no pages yet.", "Answer the next question first.", { run: "vbs next" });
  if (!pages.some((x) => x.path === "/")) throw new ScootError("page.home", 'There is no page at "/".', "One page must be the home page.", { run: "vbs go pages" });
  for (const page of pages) for (const s of page.sections) if (contentOf(page.name, s.id) === null) throw new ScootError("content.none", `The section "${s.id}" on the page "${page.name}" has no words yet.`, "Write them.", { run: `vbs go section:${page.name}/${s.id}` });
  const web = config.mode === "web";
  // A project made with an older version does not have the newer kinds of sections yet.
  for (const s of SECTION_NAMES) if (!p.has(`src/views/sections/${s}.scoot`)) cpSync(join(HOME, "template/views/sections", `${s}.scoot`), p.path(`src/views/sections/${s}.scoot`));
  p.remove("dist");
  let files = 0;
  const out = (file: string, data: string | Uint8Array): void => { files += 1; p.write(`dist/client/${file}`, data); };
  if (p.has("public")) cpSync(p.path("public"), p.path("dist/client"), { recursive: true });
  const named = (name: string, ext: string, data: string): string => { const file = `assets/${name}-${hash(data)}.${ext}`; out(file, data); return `/${file}`; };

  const [{ images, logo }, css] = await Promise.all([buildImages(p, out), siteCss(p, out)]);
  for (const page of pages) out(`images/og/${page.name}.png`, await ogImage(p, page, brand));
  await Promise.all([
    run(p, { entryPoints: { site: join(HOME, "runtime/client.ts") }, outdir: p.path(".vbs/build"), platform: "browser", format: "iife" }),
    web ? run(p, { entryPoints: { admin: join(HOME, "runtime/admin/main.tsx") }, outdir: p.path(".vbs/build"), platform: "browser" }) : null,
  ]);
  const urls = { css: named("site", "css", css), js: named("site", "js", p.text(".vbs/build/site.js")), adminJs: web ? named("admin", "js", p.text(".vbs/build/admin.js")) : "", adminCss: web ? named("admin", "css", await adminCss(out)) : "" };
  const docs = appDocs(p);
  p.write("docs/APP.md", docs);
  p.write("docs/APP.html", appDocsHtml(p));

  const used = SECTION_NAMES.filter((s) => web || pages.some((x) => x.sections.some((y) => y.section === s)));
  // A static page needs only the designs it shows; in a web app the panel can choose any.
  const shown = used.flatMap((s) => designsOf(s).slice(1).filter((d) => web || pages.some((x) => x.sections.some((y) => y.section === s && p.content(x.name, y.id)?.["style"] === d))).map((d) => `${s}/${d}`));
  const fileOf = (d: string): string => { const own = p.path(`src/views/designs/${d}.scoot`); return existsSync(own) ? own : join(HOME, "template/designs", `${d}.scoot`); };
  const own = web && p.has("src/middleware/custom.ts");
  p.write(".vbs/entry.ts", `import { createSite } from "vb-scoot/site";
${used.map((s) => `import S_${s} from "@/views/sections/${s}.scoot";`).join("\n")}
${shown.map((d, i) => `import D${i} from ${JSON.stringify(fileOf(d))};`).join("\n")}
${pages.map((x, i) => (legal.includes(x) ? `import P${i} from ${JSON.stringify(join(HOME, "template/legal/page.scoot"))};\nimport S_${x.name} from ${JSON.stringify(join(HOME, "template/legal", x.name, `${legalDesign(x.name as LegalName, config[x.name as LegalName]!, config.look)}.scoot`))};\nconst E${i} = ${JSON.stringify(seoOf(brand, x, { [x.name]: contentOf(x.name, x.name)! }, config.url, "Home", config.lang))};` : `import P${i} from "@/views/pages/${x.name}.scoot";\nimport E${i} from "@/seo/generated/${camel(x.name)}SEO";`)).join("\n")}
${web ? 'import router from "@/routes";\nimport * as schema from "@/db/schema";' : "const router = null, schema = {};"}
${own ? 'import before from "@/middleware/custom";' : "const before = null;"}
export const site = createSite({ router, schema, before, config: ${JSON.stringify(config)}, brand: ${JSON.stringify(brand)}, chat: ${JSON.stringify(chatButton(p.notes, brand.phone))}, currency: ${JSON.stringify(currencyOf(p.notes))}, tables: ${JSON.stringify(web ? tables : [])}, away: ${JSON.stringify(web ? p.kept.away : [])}, change: ${web ? panelNumber(p) : 0}, images: ${JSON.stringify(images)}, logo: ${JSON.stringify(logo)}, events: ${JSON.stringify(p.events)}, files: ${JSON.stringify(urls)}, docs: ${JSON.stringify(web ? docs : "")},
  sections: { ${[...used, ...legal.map((x) => x.name)].map((s) => `${JSON.stringify(s)}: S_${s}`).join(", ")} },
  legal: ${JSON.stringify(legalSite(p))},
  designs: { ${shown.map((d, i) => `${JSON.stringify(d)}: D${i}`).join(", ")} },
  pages: { ${pages.map((x, i) => `${JSON.stringify(x.name)}: { view: P${i}, seo: E${i}, spec: ${JSON.stringify(x)}, contents: ${JSON.stringify(Object.fromEntries(x.sections.map((s) => [s.id, contentOf(x.name, s.id)])))} }`).join(",\n    ")} } } as any);
${web ? "export default site.server();" : ""}
`);
  await run(p, { entryPoints: { index: p.path(".vbs/entry.ts") }, outdir: p.path(web ? "dist/server" : ".vbs/build"), platform: "neutral", mainFields: ["module", "main"], conditions: ["workerd", "worker", "node", "module", "import"], external: ["node:*", "cloudflare:*"], banner: { js: 'import { createRequire as __r } from "node:module"; const require = __r("file:///C:/x.js");' } });
  if (!web) {
    const { site } = (await import(`${pathToFileURL(p.path(".vbs/build/index.js")).href}?v=${hash(p.text(".vbs/build/index.js"))}`)) as { site: { show(name: string): Promise<string> } };
    for (const page of pages) out(page.path === "/" ? "index.html" : `${page.path.slice(1)}/index.html`, await site.show(page.name));
    if (!p.has("public/404.html")) out("404.html", (await site.show(pages[0]!.name)).replace(/<main id="main"[^>]*>[\s\S]*<\/main>/, '<main id="main" tabindex="-1" class="flex min-h-96 flex-col items-center justify-center gap-4 p-8 text-center"><h1 class="text-h1">This page took another road</h1><a class="underline" href="/">Back to the start</a></main>').replace("</title>", '</title><meta name="robots" content="noindex">'));
    const outside = mayGoTo(sendingOf(config, brand));
    const open = config.gtm !== null && config.stage === "production";
    out("_headers", `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Content-Security-Policy: default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'${outside.form}; img-src 'self' data:${open ? " https:" : ""}; style-src 'self' 'unsafe-inline'; script-src 'self'${open ? " 'unsafe-inline' https:" : ""}; connect-src 'self'${outside.connect}${open ? " https:; frame-src https:" : ""}\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n`);
  } else out("_headers", "/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n  X-Content-Type-Options: nosniff\n");
  // Every finished page is read once the way a screen reader does, also the parts people wrote themselves.
  const access: Problem[] = [];
  try {
    const made = p.path(web ? "dist/server/index.js" : ".vbs/build/index.js");
    const { site } = (await import(`${pathToFileURL(made).href}?v=${hash(readFileSync(made))}`)) as { site: { show(name: string, placed: null, db: null, person: null): Promise<string> } };
    for (const page of pages) access.push(...accessProblems(await site.show(page.name, null, null, null), page.name));
  } catch (e) { access.push(warning("access.unread", `The finished pages could not be checked for people with a disability: ${e instanceof Error ? e.message.split("\n")[0] : "unknown reason"}`, "Open them with \"vbs dev\" and look whether they work.", { run: "vbs docs access" })); }
  problems.push(...access);
  out("robots.txt", robots(config.url, web));
  out("llms.txt", llms(brand, pages, config.url));
  if (config.url !== null) out("sitemap.xml", sitemap(pages, config.url));
  p.write(".vbs/built.json", JSON.stringify({ stamp: stampOf(p), stage: config.stage, access }));
  return { pages: pages.length, files, problems, web };
}
/** Changes whenever something that goes into the site changes. */
export const stampOf = (p: Project): string => hash(["vbs.json", ...p.files("src"), ...p.files("public")].map((f) => `${f}:${hash(readFileSync(p.path(f)))}`).join("\n"), 20);
