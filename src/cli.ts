#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, statSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { randomUUID } from "node:crypto";
import { cheer, ride, scooter } from "./art.ts";
import { addFolder, addImage, addLogo, sayOf, whyLeft } from "./assets.ts";
import { buildSite, COMPATIBLE, generate } from "./build.ts";
import { dev, FIRST } from "./dev.ts";
import { doctor, doctorPrompt } from "./doctor.ts";
import { controller } from "./tables.ts";
import { ScootError, choose, closest, tell, type Problem } from "./errors.ts";
import { Guide } from "./guide.ts";
import { History } from "./history.ts";
import { chunks, hasHelp, help, index, wholeManual } from "./manual.ts";
import { serveMcp } from "./mcp.ts";
import { newProject } from "./new.ts";
import { setting, settingHelp, settingsHelp } from "./settings.ts";
import { Project, VERSION } from "./project.ts";
import { localBase, rideAlong } from "./ride.ts";
import { sameName } from "./legal-desk.ts";
import { RESPONSIBLE, gaps, legalOf, markRead, readWords, stampOfLegal, unread, wordsFile } from "./legal.ts";
import { missingPictures, putPicture } from "./pictures.ts";
import { makeSecret, readSecrets, secretNames, setSecret } from "./secrets.ts";
import { hashPassword } from "../runtime/password.ts";

/** Commands shown to a person can be copied as they are: without npx, their terminal would not find vbs. Programs and models get the short form. */
const forPeople = (text: string): string => text.replace(/(?<![\w./-])(?<!npx )vbs (?=[a-z])/g, "npx vbs ");
const say = (text = ""): void => { process.stdout.write(`${process.stdout.isTTY === true ? forPeople(text) : text}\n`); };
const color = process.stdout.isTTY === true && process.env["NO_COLOR"] === undefined;
const [, , command = "", ...rest] = process.argv;
const here = (): Project => Project.find(flags.get("project") ?? process.cwd());
const words: string[] = [];
const flags = new Map<string, string>();
const SWITCHES = new Set(["all", "yes", "prompt", "no-git", "no-install", "help"]);
for (let i = 0; i < rest.length; i += 1) {
  const word = rest[i]!;
  if (!word.startsWith("--") || word === "--") { if (word !== "--") words.push(word); continue; }
  const [name = "", inline] = word.slice(2).split(/=(.*)/s);
  if (SWITCHES.has(name)) flags.set(name, "yes"); else flags.set(name, inline ?? rest[(i += 1)] ?? "");
}
const need = (value: string | undefined, what: string, run: string): string => { if (value === undefined || value === "") throw new ScootError("command.missing", `${what} is missing.`, "Add it.", { run }); return value; };
const save = (p: Project, what: string): void => { new History(p.root).save(what); };

/** Ask a person. The typed text is hidden for secrets, and never comes from a model: without a terminal there is no question. */
async function ask(question: string, hidden = false): Promise<string> {
  if (process.stdin.isTTY !== true) throw new ScootError("ask.person", "Only a person can answer this, in their own terminal.", "Ask the user to run this command themselves.", { why: "Secrets and passwords never go through a model.", run: `vbs ${[command, ...rest].join(" ")}` });
  if (!hidden) { const rl = createInterface({ input: process.stdin, output: process.stdout }); try { return (await rl.question(question)).trim(); } finally { rl.close(); } }
  process.stdout.write(question);
  process.stdin.setRawMode(true);
  return new Promise((done, fail) => {
    let typed = "";
    const on = (data: Buffer): void => {
      for (const c of data.toString("utf8")) {
        if (c === "\r" || c === "\n" || c === "\u0003") { process.stdin.setRawMode(false); process.stdin.off("data", on); process.stdin.pause(); say(); if (c === "\u0003") fail(new ScootError("ask.stopped", "Stopped.", "Nothing was changed.")); else done(typed.trim()); return; }
        typed = c === "\u007f" || c === "\b" ? typed.slice(0, -1) : c >= " " ? typed + c : typed;
      }
    };
    process.stdin.on("data", on);
  });
}
function report(problems: Problem[]): number {
  problems.forEach((p) => say(`${tell(p)}\n`));
  const stops = problems.filter((p) => p.level === "error").length;
  say(problems.length === 0 ? "Nothing is wrong. Scoot on." : `${stops} to repair, ${problems.length - stops} to think about.`);
  return stops > 0 ? 1 : 0;
}
const cloud = (args: string[], input?: string): { ok: boolean; out: string } => {
  // Every argument is a fixed word or was made from letters, digits and dashes only.
  const bad = args.find((a) => !/^[\w./:=@-]+$/.test(a));
  if (bad !== undefined) throw new ScootError("cloud.argument", `${JSON.stringify(bad)} cannot be passed on.`, "Use letters, digits and dashes.");
  const r = spawnSync("npx", ["--yes", "wrangler@4", ...args], { encoding: "utf8", shell: process.platform === "win32", input, stdio: [input === undefined ? "inherit" : "pipe", "pipe", "inherit"] });
  return { ok: r.status === 0, out: r.stdout ?? "" };
};
const mustCloud = (args: string[], input?: string): string => { const r = cloud(args, input); if (!r.ok) throw new ScootError("cloud.failed", `Cloudflare refused: wrangler ${args.slice(0, 3).join(" ")}.`, "Read its message above. Often it is the sign-in.", { run: "npx wrangler login" }); return r.out; };

/** Repairs that cannot destroy anything. */
function fix(p: Project): string[] {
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
const skeleton = (p: Project, name: string): void => { if (!/^[A-Z]\w{0,40}$/.test(name)) throw new ScootError("name.form", `${JSON.stringify(name)} is not a component name.`, "Start with a capital letter, such as PriceList."); p.write(`src/views/components/skeletons/${name}Skeleton.scoot`, `---\nimport { Skeleton } from "@/views/components/ui/skeleton";\n---\n<div class="grid gap-4" aria-busy="true" aria-label="Loading"><Skeleton class="h-8 w-48" /><Skeleton class="h-24 w-full" /></div>\n`); };
function importController(p: Project, name: string): boolean {
  const file = `${name.replace(/Controller$/, "").replace(/(?<!^)([A-Z])/g, "_$1").toLowerCase()}_controller`;
  if (!p.has(`src/controllers/${file}.ts`)) return false;
  const text = p.text("src/routes.custom.ts");
  const last = text.lastIndexOf("\nimport ") < 0 ? 0 : text.indexOf("\n", text.lastIndexOf("\nimport ") + 1) + 1;
  const at = last === 0 ? text.indexOf("\n") + 1 : last;
  p.write("src/routes.custom.ts", `${text.slice(0, at)}const ${name} = () => import("@/controllers/${file}");\n${text.slice(at)}`);
  return true;
}
const progress = (g: Guide): string => { const all = g.steps.length; return ride(all - (g.current === null ? 0 : g.steps.filter((s) => !g.state.done.includes(s.id)).length), all); };

const COMMANDS: Record<string, () => Promise<number | void> | number | void> = {
  async new() {
    const folder = need(words[0], "The name of the folder", "vbs new my-site");
    const p = newProject(folder, choose(flags.get("mode") ?? "blank", ["blank", "static", "web"] as const, "kind of site"), !flags.has("no-git"));
    if (color) say(scooter({ color }));
    const started = flags.get("started"); // the name, when "npm create vb-scoot" has already installed everything
    let ready = started !== undefined;
    if (!ready && !flags.has("no-install")) {
      say("\nGetting the parts it needs. This takes a minute or two, once.");
      // One fixed line, so the shell that npm needs on Windows has nothing to misread. Scripts of packages stay off.
      ready = spawnSync("npm install --ignore-scripts --no-fund --no-audit --loglevel=error", { cwd: p.root, shell: true, stdio: ["ignore", "ignore", "inherit"], windowsHide: true }).status === 0;
      if (ready) new History(p.root).save("installed");
    }
    say(`\nYour project is in ${started ?? folder}. Made with VB Scoot ${VERSION}.\n\nNow type:\n\n  cd ${started ?? folder}\n${ready ? "" : "  npm install\n"}  npx vbs next\n`);
  },
  next() { const g = new Guide(here()); if (color) say(progress(g)); say(g.next()); },
  async answer() {
    const p = here(), g = new Guide(p);
    const text = flags.has("file") ? readFileSync(need(flags.get("file"), "The file", "vbs answer --file answer.json"), "utf8") : words[0] === "-" ? readFileSync(0, "utf8") : words.join(" ");
    const title = g.current?.title ?? "changes";
    const turn = g.answer(text);
    if (turn.ok) save(p, title);
    if (turn.ok && color) say(`${progress(g)}\n`);
    say(turn.text);
    return turn.ok ? 0 : 1;
  },
  back() { say(new Guide(here()).go("back")); },
  forward() { say(new Guide(here()).go("forward")); },
  go() { say(new Guide(here()).go(need(words[0], "The step", "vbs where"))); },
  where() { say(new Guide(here()).where()); },
  say() { const p = here(); say(new Guide(p).say(words.join(" "))); save(p, "new facts"); },
  correct() { const p = here(), run = 'vbs correct "<old words>" "<right words>"'; say(new Guide(p).correct(need(words[0], "What is wrong", run), need(words.slice(1).join(" "), "What is right", run))); save(p, "a corrected fact"); },
  async image() {
    const p = here();
    const given = need(words[0], "The picture", 'vbs image photo.jpg --alt "what it shows"');
    if (existsSync(given) && statSync(given).isDirectory()) {
      const { added, skipped } = await addFolder(p, given);
      save(p, `${added.length} pictures`);
      return say([`${added.length} pictures were added: ${added.join(", ") || "none"}.`, ...skipped.map((f) => `Left out: ${f}. ${whyLeft(f)}`), ...(added.length > 0 && missingPictures(p).length > 0 ? [`Now put each in its place: vbs image ${added[0]} --at ${missingPictures(p)[0]!.at}\nAll places: vbs pictures`] : [])].join("\n"));
    }
    // A picture that is in the project already is only put in its place.
    const known = !existsSync(given) && Object.hasOwn(p.images, given);
    if (known && !flags.has("at")) return say(`"${given}" is in the project already. Put it in a place: vbs image ${given} --at home/hero\nAll places: vbs pictures`);
    const name = known ? given : await addImage(p, given, flags.get("alt") ?? sayOf(given) ?? "", flags.get("name"));
    if (flags.has("at")) { const where = putPicture(p, flags.get("at")!, name); generate(p); save(p, `picture ${name}`); return say(`Done. It is now ${where}.`); }
    save(p, `picture ${name}`);
    const waits = missingPictures(p)[0];
    say(`Added. Its name is "${name}". No page shows it yet.${waits === undefined ? "" : ` Put it in a place: vbs image ${name} --at ${waits.at}`}\nAll places: vbs pictures`);
  },
  /** every place that still waits for a picture */
  pictures() { const list = missingPictures(here()); say(list.length === 0 ? "Every place that shows a picture has one." : `${list.length} ${list.length === 1 ? "place waits" : "places wait"} for a picture. Artwork is shown there now.\n\n${list.map((x) => `- ${x.says}\n  Fits: ${x.fits}\n  vbs image photo.jpg --alt "what it shows" --at ${x.at}`).join("\n")}\n\nEasier: vbs dev, then press "Add a picture" on the page.`); },
  async logo() {
    const p = here();
    const notes = await addLogo(p, need(words[0], "The logo", "vbs logo logo.png"), flags.get("icon"));
    new Guide(p).finish("logo");
    save(p, "the logo");
    say(["The logo is in, and every size of icon is made from it.", ...notes].join("\n"));
  },
  set() {
    const p = here();
    const [name, ...value] = words;
    if (name === undefined || name === "help" || flags.has("help")) return say(name === undefined || name === "help" ? settingsHelp(p) : settingHelp(p, name));
    if (value.length === 0) return say(settingHelp(p, name));
    say(setting(p, name, value.join(" ")));
    if (p.config.mode !== "blank") generate(p);
    save(p, `${name} is ${value.join(" ")}`.slice(0, 80));
  },
  async secret() {
    const p = here();
    const what = choose(words[0] ?? "list", ["set", "make", "list"] as const, "command");
    if (what === "list") return say(secretNames(p).join("\n") || "There are no secrets.");
    const name = need(words[1], "The name", `vbs secret ${what} MAIL_KEY`);
    if (what === "make") { if (secretNames(p).includes(name) && !flags.has("yes")) throw new ScootError("secret.there", `${name} already exists.`, "A new value signs everyone out. Add --yes if you want that.", { run: `vbs secret make ${name} --yes` }); makeSecret(p, name); return say(`${name} is made. Nobody needs to see it.`); }
    if (words[2] !== undefined) throw new ScootError("secret.open", "Do not write the value in the command: it would stay in the history of your terminal.", "Leave it out. You are asked for it, and what you type stays hidden.", { run: `vbs secret set ${name}` });
    setSecret(p, name, await ask(`${name}: `, true));
    say("Saved.");
  },
  async build() {
    const p = here();
    const { pages, files, problems, web } = await buildSite(p);
    save(p, "a build");
    const all = doctor(p);
    say(`Built ${pages} ${pages === 1 ? "page" : "pages"}, ${files} files, for ${web ? "Cloudflare Workers" : "Cloudflare Pages"}.${p.config.stage === "development" ? "\nThis is a development build. See how to put it online: vbs docs publish" : ""}\n`);
    return report([...problems, ...all.filter((x) => !problems.some((y) => y.code === x.code && y.where === x.where))]);
  },
  async dev() {
    const p = here();
    const port = Number(flags.get("port") ?? 4600);
    const { stop } = await dev(p, port, say);
    if (color) say(scooter({ color }));
    say(`\nYour site: http://localhost:${port}`);
    if (p.config.mode === "web") say(`The panel: http://localhost:${port}/admin${p.config.stage === "development" ? `\n  Email:    ${FIRST.email}\n  Password: ${FIRST.password}   (you choose your own after the first time)` : ""}`);
    say("\nIt follows your changes. The scooter at the bottom right has colours to try, help, and how to put the site online.\nStop with Ctrl+C.");
    await new Promise<void>((done) => { process.once("SIGINT", done); process.once("SIGTERM", done); });
    stop();
  },
  doctor() {
    const p = here();
    const problems = doctor(p);
    if (flags.has("prompt")) { p.write(".vbs/doctor.md", doctorPrompt(p, problems)); say(doctorPrompt(p, problems)); return 0; }
    const code = report(problems);
    if (code !== 0) say("\nSafe repairs by itself: vbs fix\nA question for a stronger model: vbs doctor --prompt");
    return code;
  },
  fix() {
    const p = here();
    if (words[0] === "import") { const name = need(words[1], "The controller", "vbs fix import HelloController"); if (!importController(p, name)) throw new ScootError("route.controller", `There is no controller file for ${name}.`, "Make it in src/controllers/ first."); say(`Imported ${name}.`); return save(p, `import ${name}`); }
    const did = fix(p);
    save(p, "repairs");
    say(did.join("\n") || "There is nothing that can be repaired without a decision from you. See: vbs doctor");
  },
  move() { const p = here(); const from = need(words[0], "The file", "vbs doctor"), to = need(words[1], "The new place", "vbs doctor"); if (!p.has(from)) throw new ScootError("file.none", `There is no file ${from}.`, "Check the name."); if (p.has(to)) throw new ScootError("file.there", `${to} already exists.`, "Remove or rename it first."); p.write(to, readFileSync(p.path(from))); p.remove(from); save(p, `moved ${from}`); say("Moved."); },
  make() {
    const what = choose(words[0] ?? "", ["skeleton", "controller"] as const, "thing to make");
    const p = here();
    if (what === "skeleton") { skeleton(p, need(words[1], "The name", "vbs make skeleton PriceList")); return say("Made."); }
    const { file, address, layer } = controller(p, need(words[1], "The name", "vbs make controller hours"));
    say(`Made ${file}, and gave it a route: ${address}\nWrite what it should answer in that file.\nOnly people who sign in may open it (${layer}). To open it for everyone, write .access("guest") in src/routes.custom.ts.`);
  },
  /** Only for the owner of the site. There is no way around the question: a model has no terminal of its own. */
  async confirm() {
    const p = here(), open = unread(p), all = legalOf(p);
    if (all.length === 0) return say("This site has no privacy page or terms made by VB Scoot, so there is nothing to confirm.");
    const name = words[0] === undefined ? open[0] : choose(words[0], all, "page");
    if (name === undefined) return say("You have confirmed everything. When the words change, you are asked again.");
    if (process.stdin.isTTY !== true) throw new ScootError("confirm.person", "Only the owner of the site can confirm this, in their own terminal.", "Ask them to open the page in the preview, read it, and use the button at its end. Or they run this command themselves.", { why: RESPONSIBLE, run: `vbs confirm ${name}` });
    const w = readWords(p, name), stamp = stampOfLegal(p, name), lack = gaps(p, name);
    say(`${w.title.toUpperCase()}\n\n${w.intro}`);
    for (const x of w.items) { say(`\n${x.title}\n${x.text}`); await ask("\n(Enter to read on) "); }
    say(`\n${RESPONSIBLE}${lack.length === 0 ? "" : `\n\nWhat VB Scoot cannot know. Add it where it applies to you:\n${lack.map((x) => `- ${x}`).join("\n")}`}\n\nThe words are in ${wordsFile(name)}`);
    sameName(p, await ask(`\nIf all of this is right, type the name of your business (${p.brand.name}): `));
    markRead(p, name, "terminal", stamp);
    save(p, `${name} was read`);
    const next = unread(p);
    say(next.length === 0 ? "Thank you. The real site can be made now." : `Thank you. Next: vbs confirm ${next[0]}`);
  },
  history() { const list = new History(here().root).list(Number(flags.get("last") ?? 20)); list.forEach((s, i) => say(`${String(i + 1).padStart(3)}  ${s.when.padEnd(16)} ${s.what}`)); say("\nGo back to one: vbs undo <number>. You can always come back."); },
  undo() { const p = here(); const s = new History(p.root).back(words[0] === undefined ? null : Number(words[0])); say(`Back at "${s.what}" (${s.when}). To return: vbs undo`); },
  own() { const p = here(); p.own(need(words[0], "The file", "vbs own src/routes.ts")); say("This file is yours now. The framework leaves it alone."); },
  reset() { const p = here(); p.reset(need(words[0], "The file", "vbs doctor")); generate(p); say("The framework's version is back."); },
  docs() {
    if (flags.has("all")) return say(wholeManual(flags.has("yes")));
    if (flags.has("part")) { const all = chunks(); const n = Number(flags.get("part")); const one = all[n - 1]; if (one === undefined) throw new ScootError("docs.part", `There is no part ${n}.`, `Use 1 to ${all.length}.`); return say(`Part ${n} of ${all.length}\n\n${one}${n < all.length ? `\n\nNext: vbs docs --part ${n + 1}` : ""}`); }
    let p: Project | undefined;
    try { p = here(); } catch { /* the help also works outside a project */ }
    say(words[0] === undefined ? index() : help(words.join(" "), p));
  },
  db() { choose(words[0] ?? "", ["reset"], "command"); const p = here(); for (const f of ["local.db", "local.db-wal", "local.db-shm"]) rmSync(p.path(".vbs", f), { force: true }); say("The test database on this computer is empty again."); },
  mcp() { return serveMcp(here); },
  async ride() {
    const p = here(), g = new Guide(p);
    const base = localBase(need(flags.get("model"), "The address of the model", "vbs ride --model http://localhost:8080"));
    const r = await rideAlong(g, { base, model: flags.get("name") ?? null, maxTokens: Number(flags.get("tokens") ?? 3000) }, Number(flags.get("tries") ?? 4), (step, turn, ok, answer, said) => {
      say(`${color ? `${progress(g)}\n` : ""}${ok ? "ok  " : "again"} ${step}${turn > 1 ? ` (try ${turn})` : ""}${ok ? "" : `\n      ${said.split("\n")[1] ?? ""}`}`);
      p.write(".vbs/ride.jsonl", `${p.has(".vbs/ride.jsonl") ? p.text(".vbs/ride.jsonl") : ""}${JSON.stringify({ step, turn, ok, answer, said: ok ? undefined : said })}\n`);
      if (ok) save(p, step);
    });
    say(`\n${r.steps} questions answered, ${r.retries} corrections.`);
    if (r.stuck !== null) throw new ScootError("ride.stuck", `The model could not answer the step "${r.stuck}".`, "Answer it yourself, then ride on.", { run: `vbs go ${r.stuck}` });
    return COMMANDS["build"]!();
  },
  async admin() {
    const p = here();
    if (p.config.mode !== "web") throw new ScootError("admin.web", "This site has no sign-in.", "Only web apps have one.", { run: "vbs set mode web" });
    const email = need(words[0], "The email", "vbs admin me@my-site.com").toLowerCase();
    if (!/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(email)) throw new ScootError("admin.email", "This is not an email address.", "Write it like me@my-site.com");
    const password = await ask("Choose a first password (at least 10 characters): ", true);
    if (password.length < 10) throw new ScootError("admin.password", "This password is too short.", "Use at least 10 characters.");
    const id = randomUUID(), now = Date.now();
    p.write(".vbs/admin.sql", `INSERT INTO user (id, name, email, created_at, updated_at, role, must_change) VALUES ('${id}', 'Admin', '${email}', ${now}, ${now}, 'admin', 1);\nINSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at) VALUES ('${randomUUID()}', '${id}', 'credential', '${id}', '${await hashPassword(password, p.config.hash)}', ${now}, ${now});\n`);
    process.chdir(p.root);
    try { mustCloud(["d1", "execute", "DB", "--remote", "--yes", "--file", ".vbs/admin.sql"]); } finally { p.remove(".vbs/admin.sql"); }
    say("Done. Sign in at /admin. You choose your own password there.");
  },
  async deploy() {
    const p = here();
    if (p.config.stage !== "production") throw new ScootError("deploy.stage", "This is still a development build.", "Switch to production first.", { why: "In development everyone could read the first password.", run: "vbs set stage production" });
    const stops = doctor(p).filter((x) => x.level === "error");
    if (stops.length > 0) { report(stops); return 1; }
    process.chdir(p.root);
    await buildSite(p);
    const name = JSON.parse(p.text("wrangler.jsonc").replace(/^\/\/.*\n/, "")) as { name: string };
    if ((await ask(`Put "${name.name}" on the internet now? Type yes: `)).toLowerCase() !== "yes") return say("Stopped. Nothing was sent.");
    if (p.config.mode !== "web") {
      cloud(["pages", "project", "create", name.name, "--production-branch", "main", "--compatibility-date", COMPATIBLE]);
      say(mustCloud(["pages", "deploy", "dist/client", "--project-name", name.name, "--branch", "main"]));
      return;
    }
    const kept = p.json<{ database?: string }>("context/cloudflare.json", {});
    if (kept.database === undefined) {
      const id = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/.exec(mustCloud(["d1", "create", `${name.name}-db`]))?.[0];
      if (id === undefined) throw new ScootError("deploy.database", "Cloudflare made the database, but did not say its number.", "Look it up with: npx wrangler d1 list", { run: "npx wrangler d1 list" });
      p.save("context/cloudflare.json", { database: id });
      generate(p);
    }
    mustCloud(["d1", "migrations", "apply", "DB", "--remote"]);
    say(mustCloud(["deploy"]));
    for (const [key, value] of Object.entries(readSecrets(p))) mustCloud(["secret", "put", key], value);
    save(p, "on the internet");
    say("Your app is live. If this was the first time, make the first admin: vbs admin you@mail.com");
  },
  version() { say(VERSION); },
  help() { if (color) say(`${scooter({ color })}\n`); say(`VB Scoot ${VERSION}. Scoot forward or scoot away.\n\n  vbs new my-site   start\n  vbs next          the next question\n  vbs dev           look at your site\n\nEvery command: vbs docs commands\nEvery topic:   vbs docs`); },
};

/** Words from other tools, and what they are called here. */
const CHANGE: [string, string] = ["Every part of the site is a step. Find it, then go there with: vbs go <step>. For the rows of a list: vbs docs api", "vbs where"];
const SAME: Record<string, [string, string]> = { add: CHANGE, edit: CHANGE, change: CHANGE, update: CHANGE, remove: CHANGE, delete: CHANGE, create: ["A project is made with new.", "vbs new my-site"], init: ["A project is made with new.", "vbs new my-site"], start: ["To look at the site, use dev. To begin, use next.", "vbs dev"], serve: ["It is called dev here.", "vbs dev"], run: ["It is called dev here.", "vbs dev"], preview: ["It is called dev here.", "vbs dev"], check: ["It is called doctor here.", "vbs doctor"], test: ["It is called doctor here.", "vbs doctor"], publish: ["It is called deploy here. All steps before it: vbs docs publish", "vbs deploy"], generate: ["It is called make here.", "vbs docs make"], list: ["All steps of this project are under where.", "vbs where"], ls: ["All steps of this project are under where.", "vbs where"] };

try {
  const name = ({ "": "help", "-h": "help", "--help": "help", "-v": "version", "--version": "version", "--vbs-doctor": "doctor", status: "where" } as Record<string, string>)[command] ?? command;
  if (command === "commands") { say(help("commands")); process.exit(0); }
  if (flags.has("help") && Object.hasOwn(COMMANDS, name)) { say(help(name)); process.exit(0); }
  if (!Object.hasOwn(COMMANDS, name)) { const other = SAME[name]; if (other !== undefined) throw new ScootError("command.unknown", `There is no command "${name}".`, other[0], { run: other[1] });
    if (hasHelp(name)) throw new ScootError("command.unknown", `"${name}" is not a command, but there is help about it.`, "Read it.", { run: `vbs docs ${name}` });
    const near = closest(name, Object.keys(COMMANDS)); throw new ScootError("command.unknown", `There is no command "${name}".`, near === null ? "See the list of commands." : `Did you mean "vbs ${near}"?`, { run: near === null ? "vbs docs commands" : `vbs ${near}` }); }
  process.exitCode = (await COMMANDS[name]!()) || 0;
} catch (e) {
  if (!(e instanceof ScootError)) throw e;
  process.stderr.write(`${color ? `${cheer(e.problem.code.length)}\n\n` : ""}${process.stderr.isTTY === true ? forPeople(tell(e.problem)) : tell(e.problem)}\n`);
  process.exitCode = 1;
}
