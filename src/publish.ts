// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { randomUUID } from "node:crypto";
import { cpSync } from "node:fs";
import { buildSite, COMPATIBLE, suggestedName } from "./build.ts";
import { clean, COUNT_PEOPLE, PANEL_CHANGES, trouble, type Ask, type Button, type Cloud, type Reply, type Trouble } from "./cloud.ts";
import { doctor } from "./doctor.ts";
import { ScootError, tell, type Problem } from "./errors.ts";
import { History } from "./history.ts";
import { mustBeRead } from "./legal.ts";
import { Project } from "./project.ts";
import { missing } from "./pull.ts";
import { canFix, fix } from "./repair.ts";
import { isObject } from "./schema.ts";
import { readSecrets } from "./secrets.ts";
import { hashPassword } from "../runtime/password.ts";

// From this computer to the internet. One core for `vbs deploy`, the scooter menu and other programs.
//
// It never asks anything itself. It goes as far as it can with the answers it got, tells what it does on the way, and its last
// event says what it needs next. Then it is started again with one more answer. So a stop at any point does no harm: the next
// start looks at what is already there and goes on from it.

/** What is known about the real site. It is saved with the project and holds nothing secret. */
interface Record { name?: string; /** the name was free, and is being used for this site */ started?: boolean; database?: string; address?: string; at?: string; admin?: boolean }
const RECORD = "context/cloudflare.json", LOCAL = ".vbs/publish.json", LOCK = ".vbs/publish.lock";
/** What is sent is a copy, so that changes made meanwhile cannot mix into it. */
export const SENT = ".vbs/live";
const record = (p: Project): Record => p.json<Record>(RECORD, {});
const note = (p: Project, more: Record): void => p.save(RECORD, { ...record(p), ...more });
/** Where the site is on the internet, and since when. null before the first time. */
export const online = (p: Project): { address: string; at: string } | null => { const { address, at } = record(p); return address === undefined || at === undefined ? null : { address, at }; };

export interface Answers {
  /** the person pressed "Sign in": open Cloudflare's page */
  signIn?: boolean;
  account?: string;
  name?: string;
  /** a site with this name is already there, and the person said that it is this one */
  same?: boolean;
  /** do the safe repairs */
  repair?: boolean;
  /** the person read who can see it, and pressed. Nothing is ever sent or made at Cloudflare without it. */
  yes?: boolean;
  /** the first person of the panel; "form" asks who that is */
  admin?: { email: string; password: string } | "form";
  /** make that person another time */
  later?: boolean;
}
/** One thing that stands in the way, with one way out. */
export interface Hurdle { says: string; way: string; /** repair: a press repairs it. page: where to see it. ask: a text to give to someone who can help */ do: "repair" | "page" | "ask"; page?: string; ask?: string }
export type Event =
  | { step: "looking"; says: string }
  | { step: "account" }
  | { step: "waiting"; link: string | null }
  | { step: "choose"; accounts: { id: string; name: string }[] }
  | { step: "repair"; hurdles: Hurdle[] }
  | { step: "name"; name: string; before: string; after: string; wrong: string | null; taken: boolean }
  | { step: "yes"; name: string; likely: string; web: boolean; pages: number; online: { address: string; at: string } | null; /** it is online, and nobody can sign in yet */ nobody: boolean }
  | { step: "working"; steps: string[]; now: number }
  | { step: "admin"; address: string; wrong: string | null }
  | { step: "online"; address: string; at: string; panel: string | null; web: boolean; first: boolean }
  | { step: "problem"; code: string; says: string; button: Button; detail: string };
/** These end a run: the person has the word. */
export const isLast = (e: Event): boolean => !["looking", "waiting", "working"].includes(e.step);

export interface Tools {
  cloud: Cloud;
  signal?: AbortSignal;
  /** The preview must not build at the same moment. It also puts its own build back afterwards. */
  alone?: <T>(work: () => Promise<T>) => Promise<T>;
}

class Stuck extends Error { readonly event: Event; constructor(event: Event) { super(event.step); this.event = event; } }
const NAME = /^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$/;
const EMAIL = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;
const MIN_PASSWORD = 10;

/** The first admin. The text holds the hash of the password, never the password. With `own` it is the password for good, and nothing happens when somebody is there already. */
export async function adminSql(p: Project, email: string, password: string, own: boolean): Promise<string> {
  if (!EMAIL.test(email)) throw new ScootError("admin.email", "This is not an email address.", "Write it like me@my-site.com");
  if (password.length < MIN_PASSWORD) throw new ScootError("admin.password", "This password is too short.", `Use at least ${MIN_PASSWORD} characters.`);
  const id = randomUUID(), now = Date.now(), hash = await hashPassword(password, p.config.hash), nobody = own ? " WHERE NOT EXISTS (SELECT 1 FROM user)" : "", there = own ? ` WHERE EXISTS (SELECT 1 FROM user WHERE id = '${id}')` : "";
  return `INSERT INTO user (id, name, email, created_at, updated_at, role, must_change) SELECT '${id}', 'Admin', '${email}', ${now}, ${now}, 'admin', ${own ? 0 : 1}${nobody};\nINSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at) SELECT '${randomUUID()}', '${id}', 'credential', '${id}', '${hash}', ${now}, ${now}${there};\n`;
}

function hurdle(p: Project, x: Problem): Hurdle {
  if (canFix(p, x)) return { says: x.what, way: "This can be repaired by itself.", do: "repair" };
  const at = /^src\/data\/([\w-]+)\/([\w-]+)\.json/.exec(x.where ?? ""), page = at === null ? undefined : p.page(at[1]!);
  const ask = `My website is made with VB Scoot. It says:\n\n${tell(x)}\n\nWhat should I do, step by step?`;
  return page === undefined ? { says: x.what, way: x.fix, do: "ask", ask } : { says: x.what, way: x.fix, do: "page", page: page.path + (at![2] === "page" ? "" : `#${at![2]}`), ask };
}
/** What stops a site from going online. */
function hurdles(p: Project): Hurdle[] {
  if (p.config.mode === "blank" || p.pages.length === 0) return [{ says: "This site has no pages yet.", way: "Answer the questions first. Then come back here.", do: "ask", ask: "vbs next" }];
  return doctor(p).filter((x) => x.level === "error").map((x) => hurdle(p, x));
}

/** One run at a time, also when two programs try. */
function take(p: Project): () => void {
  const holder = p.json<{ pid?: number; at?: number }>(LOCK, {});
  let alive = false;
  if (typeof holder.pid === "number" && Date.now() - (holder.at ?? 0) < 60 * 60_000) try { process.kill(holder.pid, 0); alive = true; } catch (e) { alive = (e as NodeJS.ErrnoException).code === "EPERM"; }
  if (alive) throw new Stuck({ step: "problem", code: "busy", says: "This site is already being sent. Wait until that is done.", button: { text: "Look again", do: "again" }, detail: "" });
  p.save(LOCK, { pid: process.pid, at: Date.now() });
  return () => p.remove(LOCK);
}

/** Go as far as the answers allow. The last event is what a person does next. */
export async function* publish(project: Project, answers: Answers, tools: Tools): AsyncGenerator<Event, void> {
  let free: (() => void) | null = null;
  try {
    if (answers.yes === true || answers.signIn === true || typeof answers.admin === "object") free = take(project);
    yield* run(project, answers, tools);
  } catch (e) {
    if (e instanceof Stuck) yield e.event;
    else if (e instanceof ScootError) yield { step: "repair", hurdles: [hurdle(project, e.problem)] };
    else {
      let secrets: string[] = [];
      try { secrets = Object.values(readSecrets(project)); } catch { /* ignore */ }
      yield { step: "problem", code: "unknown", says: "Something went wrong on this computer.", button: { text: "Try again", do: "again" }, detail: clean(String((e as Error).stack ?? e), secrets) };
    }
  } finally { free?.(); }
}

async function* run(project: Project, answers: Answers, { cloud, signal, alone = (work) => work() }: Tools): AsyncGenerator<Event, void> {
  // The real site is always built as "production": without the well-known first password, the hints and this menu. The project itself stays as it is, so the preview goes on.
  const p = new Project(project.root, { stage: "production" });
  mustBeRead(p);
  const web = p.config.mode === "web";
  let account: string | null = p.json<{ account?: string }>(LOCAL, {}).account ?? null;
  const ask = (args: readonly string[], more: Ask = {}): Promise<Reply> => cloud(args, { cwd: p.root, signal, account, ...more });
  const stuck = (r: Reply | Trouble): never => {
    const t = "ok" in r ? trouble(r) : r, detail = "ok" in r ? clean(`${r.out}\n${r.err}`, Object.values(readSecrets(p))) : "";
    if (t.code === "account") throw new Stuck({ step: "account" });
    if (t.code === "taken") throw new Stuck(nameEvent(name(), t.says, true));
    throw new Stuck({ step: "problem", ...t, detail });
  };
  const must = async (args: readonly string[], more: Ask = {}): Promise<string> => { const r = await ask(args, more); if (!r.ok) stuck(r); return r.out; };
  const name = (): string => record(p).name ?? answers.name ?? suggestedName(p);
  const nameEvent = (value: string, wrong: string | null, taken = false): Event => ({ step: "name", name: value, before: "https://", after: web ? ".….workers.dev" : ".pages.dev", wrong, taken });
  const list = async (args: string[]): Promise<{ [key: string]: unknown }[]> => {
    const all = json(await must(args));
    return Array.isArray(all) ? all : stuck({ code: "unknown", says: "Cloudflare's tool gave an answer that cannot be read.", button: { text: "Try again", do: "again" } });
  };

  // 1. Who is this? The person signs in at Cloudflare's own page, which their tool opens.
  yield { step: "looking", says: "Looking if you are signed in to Cloudflare. The very first time this takes a minute or two: their tool is fetched." };
  const who = async (): Promise<{ id: string; name: string }[] | null> => {
    const r = await cloud(["whoami", "--json"], { cwd: p.root, signal, seconds: 300 }), said = json(r.out) as { loggedIn?: boolean; accounts?: { id: string; name: string }[] } | null;
    if (r.ok && said?.loggedIn === true) return (said.accounts ?? []).filter((a) => /^[0-9a-f]{32}$/.test(a.id)).map((a) => ({ id: a.id, name: clean(String(a.name)) }));
    if (said?.loggedIn !== false) stuck(r);
    return null;
  };
  let accounts = await who();
  if (accounts === null) {
    if (answers.signIn !== true) throw new Stuck({ step: "account" });
    let link: string | null = null, wake = (): void => {};
    yield { step: "waiting", link };
    const signedIn = cloud(["login"], { cwd: p.root, signal, seconds: 150, hear: (text) => { const found = /https:\/\/dash\.cloudflare\.com\/oauth2\/auth\?\S+/.exec(text)?.[0]; if (found !== undefined && link === null) { link = found; wake(); } } });
    if (link === null) await Promise.race([signedIn, new Promise<void>((done) => { wake = done; })]);
    if (link !== null) yield { step: "waiting", link };
    const r = await signedIn;
    if (r.ended === "stopped") throw new Stuck({ step: "account" });
    if (!r.ok) stuck(r.ended === "time" ? { ...r, ended: null, err: `${r.err}\nTimed out waiting for authorization` } : r);
    yield { step: "looking", says: "You are signed in. Looking at your account." };
    accounts = await who();
    if (accounts === null) throw new Stuck({ step: "account" });
  }
  const wish = answers.account ?? account;
  const mine = accounts.find((a) => a.id === wish) ?? (accounts.length === 1 ? accounts[0] : undefined);
  if (mine === undefined && accounts.length > 1) throw new Stuck({ step: "choose", accounts });
  account = mine?.id ?? null;
  if (account !== null) p.save(LOCAL, { account });

  // 2. Is the site in order?
  yield { step: "looking", says: "Looking if your site is ready." };
  if (answers.repair === true && fix(p).length > 0) keep(p, "repairs");
  const wrong = hurdles(p);
  if (wrong.length > 0) throw new Stuck({ step: "repair", hurdles: wrong });
  // TABLES: here `vbs deploy` looks whether the database of the real site has changes that this project lacks, and stops with
  // one hurdle that says so and what to press. Nothing was built or sent up to this point.
  if (web && record(p).database !== undefined) {
    const r = await ask(["d1", "execute", "DB", "--remote", "--json", "--command", PANEL_CHANGES]);
    let rows: { [key: string]: unknown }[] | null = null;
    if (r.ok) {
      const all = json(r.out), first = Array.isArray(all) ? all[0] : null;
      if (isObject(first) && Array.isArray(first["results"])) rows = first["results"].filter(isObject);
      else stuck({ code: "unknown", says: "Cloudflare's tool gave an answer that cannot be read.", button: { text: "Try again", do: "again" } });
    } else if (!/no such table/i.test(`${r.out}\n${r.err}`)) stuck(r);
    const names = rows === null ? [] : missing(p, () => rows!);
    if (names.length > 0) {
      const times = names.length === 1 ? "once" : `${names.length} times`;
      throw new Stuck({ step: "repair", hurdles: [{ says: `The tables of the live site were changed in the panel ${times}, and this project does not know it yet.`, way: "Bring that in first: run `vbs pull` in your terminal, then put the site online again (or press Check again).", do: "ask", ask: "vbs pull" }] });
    }
  }

  // 3. Its name.
  const before = record(p), first = online(p) === null;
  let projects: { [key: string]: unknown }[] | null = null;
  const pagesProject = async (n: string): Promise<{ [key: string]: unknown } | undefined> => (projects ??= await list(["pages", "project", "list", "--json"])).find((x) => x["Project Name"] === n);
  const databaseOf = async (n: string): Promise<string | undefined> => { const id = (await list(["d1", "list", "--json"])).find((x) => x["name"] === n)?.["uuid"]; return typeof id === "string" && UUID.test(id) ? id : undefined; };
  // A project with a database of its own was already sent by an earlier version, under this name.
  const ours = before.started === true || before.address !== undefined || before.database !== undefined;
  if (!ours) {
    if (answers.name === undefined) throw new Stuck(nameEvent(suggestedName(p), null));
    if (!NAME.test(answers.name)) throw new Stuck(nameEvent(answers.name, "Use 1 to 50 letters a to z, digits and dashes. It cannot start or end with a dash."));
    // A name that is in use would replace another site of this person. Only they can say that it is the same one.
    if (answers.same !== true) {
      yield { step: "looking", says: "Looking if this name is free." };
      let there: boolean;
      if (web) {
        const r = await ask(["deployments", "list", "--name", answers.name, "--json"]);
        if (!r.ok && !/does not exist|not found|code: ?(?:10007|10090)\b/i.test(r.out + r.err)) stuck(r);
        there = r.ok || (await databaseOf(`${answers.name}-db`)) !== undefined;
      } else there = (await pagesProject(answers.name)) !== undefined;
      if (there) throw new Stuck(nameEvent(answers.name, "Your Cloudflare account already has a site with this name.", true));
    }
  }

  // A panel needs somebody who can sign in to it.
  const needsAdmin = async function* (): AsyncGenerator<Event, void> {
    const { address, admin } = record(p);
    if (!web || address === undefined || admin === true || answers.later === true) return;
    if (typeof answers.admin === "object") {
      yield { step: "looking", says: "Making your sign-in." };
      let sql: string;
      try { sql = await adminSql(p, answers.admin.email.trim().toLowerCase(), answers.admin.password, true); } catch (e) { if (e instanceof ScootError) throw new Stuck({ step: "admin", address, wrong: `${e.problem.what} ${e.problem.fix}` }); throw e; }
      p.write(".vbs/admin.sql", sql);
      try { await must(["d1", "execute", "DB", "--remote", "--yes", "--file", ".vbs/admin.sql"]); } finally { p.remove(".vbs/admin.sql"); }
    } else {
      const r = await ask(["d1", "execute", "DB", "--remote", "--yes", "--json", "--command", COUNT_PEOPLE]);
      if (!r.ok) stuck(r);
      if (!(Number((json(r.out) as { results?: { n?: number }[] }[] | null)?.[0]?.results?.[0]?.n) > 0)) throw new Stuck({ step: "admin", address, wrong: null });
    }
    note(p, { admin: true });
    keep(p, "the first admin");
  };
  const done = (isFirst: boolean): Event => { const now = online(p)!; return { step: "online", ...now, panel: web ? `${now.address}/admin` : null, web, first: isFirst }; };

  // 4. The press. Up to here nothing was made or sent.
  if (answers.yes !== true) {
    if (!first && (answers.admin !== undefined || answers.later === true)) { yield* needsAdmin(); yield done(true); return; }
    yield { step: "yes", name: name(), likely: online(p)?.address ?? `https://${name()}${web ? ".….workers.dev" : ".pages.dev"}`, web, pages: p.pages.length, online: online(p), nobody: web && !first && before.admin !== true };
    return;
  }
  const willSetUrl = p.config.url === null || /\.(?:pages|workers)\.dev$/.test(p.config.url);
  const steps = web ? ["Making a place for your records", "Building your site", "Getting the records ready", "Sending it to Cloudflare", "Handing over the keys your site needs", ...(before.address === undefined && willSetUrl ? ["Telling your site its address"] : [])]
    : [...(before.address === undefined ? ["Reserving the address"] : []), "Building your site", "Sending it to Cloudflare"];
  const at = (what: string): Event => ({ step: "working", steps, now: steps.indexOf(what) });
  const live = p.path(SENT);
  /** An address of the person's own stays. */
  const address = (url: string): boolean => { const now = p.config.url; if (now === url || (now !== null && !/\.(?:pages|workers)\.dev$/.test(now))) return false; p.setConfig({ url }); return true; };
  const build = (url?: string): Promise<boolean> => alone(async () => {
    if (url !== undefined && !address(url)) return false;
    await buildSite(p);
    p.remove(SENT);
    cpSync(p.path("dist"), p.path(SENT, "dist"), { recursive: true });
    if (web) cpSync(p.path("src/db/migrations"), p.path(SENT, "src/db/migrations"), { recursive: true });
    p.write(`${SENT}/wrangler.jsonc`, p.text("wrangler.jsonc"));
    return true;
  });
  // Written down before anything is made, so that after a stop the name is known to be ours.
  if (!ours) { note(p, { name: name(), started: true }); keep(p, "a name at Cloudflare"); } else if (before.name === undefined) note(p, { name: name() });
  const n = name();

  let where = before.address;
  if (web) {
    if (before.database === undefined) {
      yield at("Making a place for your records");
      let id = await databaseOf(`${n}-db`);
      if (id === undefined) { const r = await ask(["d1", "create", `${n}-db`]); if (!r.ok && !/already exists/i.test(r.out + r.err)) stuck(r); id = UUID.exec(r.out)?.[0] ?? (await databaseOf(`${n}-db`)); }
      if (id === undefined) stuck({ code: "database", says: "Cloudflare made the place for your records, but did not say where it is.", button: { text: "Try again", do: "again" } });
      note(p, { database: id! });
      keep(p, "a database at Cloudflare");
    }
    yield at("Building your site");
    await build();
    yield at("Getting the records ready");
    await must(["d1", "migrations", "apply", "DB", "--remote"], { cwd: live });
    yield at("Sending it to Cloudflare");
    const sent = await must(["deploy"], { cwd: live });
    where = /https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev/.exec(sent)?.[0] ?? where;
    yield at("Handing over the keys your site needs");
    for (const [key, value] of Object.entries(readSecrets(p))) await must(["secret", "put", key], { cwd: live, input: value });
    if (where !== undefined && where !== p.config.url && (p.config.url === null || /\.(?:pages|workers)\.dev$/.test(p.config.url))) {
      if (steps.includes("Telling your site its address")) yield at("Telling your site its address");
      if (await build(where)) await must(["deploy"], { cwd: live });
    }
  } else {
    const create = async (): Promise<void> => {
      const args = ["pages", "project", "create", n, "--production-branch", "main", "--compatibility-date", COMPATIBLE];
      // --force: a person pressed a button for Pages, so the tool must not turn this into something else when it believes that a model is at work. Older versions do not know the word.
      let r = await ask([...args, "--force"]);
      if (!r.ok && /unknown argument/i.test(r.out + r.err)) r = await ask(args);
      if (!r.ok && !/already exists/i.test(r.out + r.err)) stuck(r);
      where = pagesAddress(r.out) ?? where;
      projects = null;
    };
    const deployPages = async (args: string[]): Promise<Reply> => {
      let r = await ask(args, { cwd: live });
      if (!r.ok && /pages deploy --force/i.test(r.out + r.err)) r = await ask([...args, "--force"], { cwd: live });
      return r;
    };
    if (where === undefined) {
      yield at("Reserving the address");
      const there = await pagesProject(n);
      if (there === undefined) await create();
      where ??= pagesAddress(String((await pagesProject(n))?.["Project Domains"] ?? "").split(", ").map((d) => `https://${d}`).join(" "));
    }
    // The address is known before the first sending, so the site is told at once.
    yield at("Building your site");
    if (where === undefined || !(await build(where))) await build();
    yield at("Sending it to Cloudflare");
    const send = ["pages", "deploy", "dist/client", "--project-name", n, "--branch", "main", "--commit-dirty=true"];
    let r = await deployPages(send);
    if (!r.ok && /project [^\n]{0,80}does not exist/i.test(r.out + r.err)) { await create(); r = await deployPages(send); } // somebody removed it at Cloudflare
    if (!r.ok) stuck(r);
    // The tool shows the address of this one version, such as https://1a2b3c4d.my-site.pages.dev. Without the first part it is the site.
    where ??= /https:\/\/[0-9a-f]{8}\.([a-z0-9-]+\.pages\.dev)/.exec(r.out)?.[1]?.replace(/^/, "https://") ?? pagesAddress(r.out);
    if (where !== undefined && where !== p.config.url && (p.config.url === null || /\.(?:pages|workers)\.dev$/.test(p.config.url))) {
      if (await build(where)) { const r2 = await deployPages(send); if (!r2.ok) stuck(r2); }
    }
  }
  if (where === undefined) return stuck({ code: "address", says: "Your site was sent, but Cloudflare did not say its address. You find it on their page.", button: { text: "Look at my account", do: "open", href: "https://dash.cloudflare.com/?to=/:account/workers-and-pages" } });
  note(p, { address: where, at: new Date().toISOString() });
  keep(p, "on the internet");
  yield* needsAdmin();
  yield done(first);
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;
const pagesAddress = (text: string): string | undefined => /https:\/\/[a-z0-9-]+\.pages\.dev/.exec(text)?.[0];
/** The tool may say something before its answer. */
function json(text: string): unknown { const at = text.search(/^[[{]/m); try { return at < 0 ? null : JSON.parse(text.slice(at)); } catch { return null; } }
/** The site is online whether or not this computer can keep its history. */
function keep(p: Project, what: string): void { try { new History(p.root).save(what); } catch { /* git is missing */ } }
