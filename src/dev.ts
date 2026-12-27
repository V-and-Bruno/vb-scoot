// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, watch, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { pathToFileURL } from "node:url";
import type { LegalName } from "../catalog/index.ts";
import { legalDesk, sameName } from "./legal-desk.ts";
import { markRead } from "./legal.ts";
import { buildSite, generate, stampOf, stayWarm, type Result } from "./build.ts";
import { ScootError, tell } from "./errors.ts";
import { hash, type Project } from "./project.ts";
import { readSecrets } from "./secrets.ts";
import { addImage } from "./assets.ts";
import { missingPictures, putPicture } from "./pictures.ts";
import { History } from "./history.ts";
import { setting } from "./settings.ts";
import type { Config } from "./spec.ts";
import { pull } from "./pull.ts";
import { rooms, toolbar, touches, tries } from "./toolbar.ts";
import { desk } from "./publish-desk.ts";
import { online } from "./publish.ts";
import type { Cloud } from "./cloud.ts";
import { hashPassword } from "../runtime/password.ts";

/** Cloudflare's D1, played by the SQLite inside Node.js. The same code then runs on both. */
export function localD1(file: string): { d1: unknown; sql: DatabaseSync } {
  mkdirSync(join(file, ".."), { recursive: true });
  const sql = new DatabaseSync(file);
  sql.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
  const statement = (query: string, values: SQLInputValue[] = []) => {
    const run = () => {
      const s = sql.prepare(query);
      if (s.columns().length > 0) return { results: s.all(...values), success: true, meta: {} };
      const { changes, lastInsertRowid } = s.run(...values);
      return { results: [], success: true, meta: { changes: Number(changes), last_row_id: Number(lastInsertRowid) } };
    };
    return {
      run_: run,
      bind: (...next: unknown[]) => statement(query, next.map((v) => (typeof v === "boolean" ? Number(v) : v)) as SQLInputValue[]),
      all: async () => run(), run: async () => run(),
      first: async (column?: string) => { const row = run().results[0] as Record<string, unknown> | undefined; return row === undefined ? null : column === undefined ? row : row[column]; },
      raw: async () => { const s = sql.prepare(query); s.setReturnArrays(true); return s.all(...values); },
    };
  };
  return { sql, d1: { prepare: (query: string) => statement(query), exec: async (query: string) => sql.exec(query), batch: async (all: ReturnType<typeof statement>[]) => {
    sql.exec("BEGIN");
    try { const out = all.map((s) => s.run_()); sql.exec("COMMIT"); return out; } catch (e) { sql.exec("ROLLBACK"); throw e; }
  } } };
}
/** Run the migrations this database has not seen, all or none of each. */
export function applyMigrations(p: Project, sql: DatabaseSync): string[] {
  sql.exec("CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)");
  const done = new Set(sql.prepare("SELECT name FROM d1_migrations").all().map((r) => String(r["name"])));
  const files = p.files("src/db/migrations").map((f) => f.split("/").at(-1)!);
  const lost = [...done].find((name) => !files.includes(name));
  if (lost !== undefined) throw new ScootError("database.ahead", `The local test database knows a change (${lost}) that this version of the project does not have.`, "Start with an empty test database. Only test data on this computer is lost.", { why: "This happens after going back in history.", run: "vbs db reset" });
  const fresh = files.filter((name) => !done.has(name));
  for (const name of fresh) {
    sql.exec("BEGIN");
    try { sql.exec(p.text(`src/db/migrations/${name}`)); sql.prepare("INSERT INTO d1_migrations (name) VALUES (?)").run(name); sql.exec("COMMIT"); } catch (e) { sql.exec("ROLLBACK"); throw new ScootError("database.change", `The database change ${name} did not work.`, "Go back to the last state that worked.", { why: (e as Error).message, run: "vbs history" }); }
  }
  return fresh;
}
export const FIRST = { email: "admin@scoot.local", password: "scoot" };
export async function seedAdmin(p: Project, sql: DatabaseSync): Promise<boolean> {
  if (sql.prepare("SELECT 1 FROM user LIMIT 1").get() !== undefined) return false;
  const now = Date.now();
  sql.prepare("INSERT INTO user (id, name, email, created_at, updated_at, role, must_change) VALUES ('first', 'Admin', ?, ?, ?, 'admin', 1)").run(FIRST.email, now, now);
  sql.prepare("INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at) VALUES ('first', 'first', 'credential', 'first', ?, ?, ?)").run(await hashPassword(FIRST.password, p.config.hash), now, now);
  return true;
}

export type Handler = (request: Request) => Promise<Response>;
/** The built app, running in this process. */
export async function openApp(p: Project): Promise<{ handle: Handler; ask(query: string): Record<string, unknown>[]; close(): void }> {
  const { d1, sql } = localD1(p.path(".vbs/local.db"));
  applyMigrations(p, sql);
  if (p.config.stage === "development") await seedAdmin(p, sql);
  const file = p.path("dist/server/index.js");
  const app = ((await import(`${pathToFileURL(file).href}?v=${hash(readFileSync(file))}`)) as { default: { fetch(r: Request, env: unknown): Promise<Response> } }).default;
  const env = { ...readSecrets(p), DB: d1 };
  let closed = false;
  return { handle: async (request) => app.fetch(request, env), ask: (query) => sql.prepare(query).all() as Record<string, unknown>[], close: () => { if (!closed) { closed = true; sql.close(); } } };
}

const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".ico": "image/x-icon", ".json": "application/json", ".pdf": "application/pdf" };
const send = (res: ServerResponse, status: number, type: string, body: string | Uint8Array): void => { res.writeHead(status, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
const read = async (req: IncomingMessage, most = 5e6): Promise<Buffer> => { const parts: Buffer[] = []; let size = 0; for await (const part of req) { size += (part as Buffer).length; if (size > most) throw new Error("too large"); parts.push(part as Buffer); } return Buffer.concat(parts); };

/** What the scooter menu may change: how things look, and nothing else. @returns how to take it back */
export function tryOut(p: Project, name: string, value: string): () => void {
  const at = /^(?:design|hero):([\w-]+)(?:\/([\w-]+))?$/.exec(name), page = at?.[1] ?? "";
  if (at === null ? ![...tries(p, ""), ...touches(p)].some((t) => t.name === name) : p.page(page) === undefined) throw new ScootError("set.unknown", "This cannot be changed here.", "Use vbs set.");
  const before = p.config, room = rooms(p, page).find((r) => r.id === (at?.[2] ?? p.page(page)?.sections.find((s) => s.section === "hero")?.id));
  setting(p, name, value);
  if (at !== null) return () => { setting(p, name, room!.now); };
  const now = p.config, changed = (Object.keys(now) as (keyof Config)[]).filter((k) => JSON.stringify(now[k]) !== JSON.stringify(before[k]));
  return () => p.setConfig(Object.fromEntries(changed.map((k) => [k, before[k]])));
}

/** Look at the site while working on it. Only this computer can reach it. */
export async function dev(p: Project, port: number, say: (text: string) => void, cloud?: Cloud): Promise<{ server: Server; stop(): void }> {
  let app: Awaited<ReturnType<typeof openApp>> | null = null;
  let broken: string | null = null;
  let busy: Promise<unknown> = Promise.resolve();
  const live = new Set<ServerResponse>();
  // Every build has a number, so a page knows when it is old. `seen` is what the last build was made from.
  let builds = 0, seen = "";
  const make = async (): Promise<Result | null> => {
    try {
      // The files the framework writes come first: they are part of what the build is made from.
      seen = stampOf(p);
      if (p.config.mode !== "blank") generate(p);
      seen = stampOf(p);
      const result = await buildSite(p, true);
      // The new one first: whoever is working in the panel notices nothing.
      const next = result.web ? await openApp(p) : null;
      app?.close();
      app = next;
      broken = null;
      for (const problem of result.problems) say(tell(problem));
      return result;
    } catch (e) {
      broken = e instanceof ScootError ? tell(e.problem) : String((e as Error).stack);
      say(broken);
      return null;
    } finally { builds += 1; for (const res of live) res.write(`data: ${builds}\n\n`); }
  };
  stayWarm(true);
  await make();
  // One build after another, and none when nothing changed since the last one started.
  const again = (): void => { busy = busy.then(async () => { if (stampOf(p) !== seen) await make(); }).catch((e: unknown) => say(String(e))); };
  /** What was tried in the scooter menu, so that it can be taken back one by one. */
  const tried: { what: string; back: () => void }[] = [];
  const saved = (what: string): void => { if (p.config.mode !== "blank") generate(p); new History(p.root).save(what); again(); };
  const refused = (e: unknown): string => JSON.stringify({ error: e instanceof ScootError ? `${e.problem.what} ${e.problem.fix}` : "This did not work." });
  /** The page asks for the script with the number of its build. */
  const numbered = (html: string): string => html.replace("/__vbs/toolbar.js", `/__vbs/toolbar.js?${builds}`);
  // The real site is built in the same folder, so the preview waits for it and then puts its own build back.
  const publishing = desk(p, (work) => { const done = busy.then(async () => { try { return await work(); } finally { await make(); } }); busy = done.catch(() => {}); return done; }, cloud);
  const answer = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    // Only names of this computer: another website must not reach the preview through a made-up name.
    if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return send(res, 403, "text/plain", "Open the preview at http://localhost");
    if (url.pathname === "/__vbs/live") { res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" }); res.write(`data: ${builds}\n\n`); live.add(res); res.on("close", () => live.delete(res)); return; }
    if (url.pathname === "/__vbs/toolbar.js") return send(res, 200, TYPES[".js"]!, toolbar());
    if (url.pathname.startsWith("/__vbs/publish")) return send(res, ...await publishing.answer(req, url, read));
    if (url.pathname === "/__vbs/legal.js") return send(res, 200, TYPES[".js"]!, legalDesk(p));
    if (url.pathname === "/__vbs/legal" && req.method === "POST") {
      if (req.headers.origin !== url.origin) return send(res, 403, TYPES[".json"]!, '{"error":"Not from here."}');
      try {
        const sent = JSON.parse((await read(req)).toString()) as Record<string, unknown>;
        sameName(p, String(sent["signed"]));
        markRead(p, String(sent["name"]) as LegalName, "preview", String(sent["stamp"]));
        new History(p.root).save(`${String(sent["name"])} was read`);
        return send(res, 200, TYPES[".json"]!, '{"ok":true}');
      } catch (e) { return send(res, 400, TYPES[".json"]!, refused(e)); }
    }
    if (url.pathname === "/__vbs/tries") return send(res, 200, TYPES[".json"]!, JSON.stringify({ tries: tries(p, url.searchParams.get("page") ?? ""), touches: touches(p), sections: rooms(p, url.searchParams.get("page") ?? ""), missing: missingPictures(p), undo: tried.length > 0, online: online(p) }));
    if (url.pathname === "/__vbs/set" && req.method === "POST") {
      if (req.headers.origin !== url.origin) return send(res, 403, TYPES[".json"]!, '{"error":"Not from here."}');
      try {
        const sent = JSON.parse((await read(req)).toString()) as Record<string, unknown>, what = `${String(sent["name"])} is ${String(sent["value"])}`;
        tried.push({ what, back: tryOut(p, String(sent["name"]), String(sent["value"])) });
        saved(what);
        return send(res, 200, TYPES[".json"]!, '{"ok":true}');
      } catch (e) { return send(res, 400, TYPES[".json"]!, refused(e)); }
    }
    if (url.pathname === "/__vbs/undo" && req.method === "POST") {
      if (req.headers.origin !== url.origin) return send(res, 403, TYPES[".json"]!, '{"error":"Not from here."}');
      try {
        const last = tried.pop();
        if (last === undefined) throw new ScootError("undo.none", "There is nothing to take back here.", "In the terminal, vbs history shows every saved state.");
        last.back();
        saved(`back from "${last.what}"`);
        return send(res, 200, TYPES[".json"]!, '{"ok":true}');
      } catch (e) { return send(res, 400, TYPES[".json"]!, refused(e)); }
    }
    if (url.pathname === "/__vbs/picture" && req.method === "POST") {
      if (req.headers.origin !== url.origin) return send(res, 403, TYPES[".json"]!, '{"error":"Not from here."}');
      const [at, alt, file] = ["at", "alt", "file"].map((k) => url.searchParams.get(k) ?? "") as [string, string, string];
      const temp = join(tmpdir(), `vbs-${randomUUID()}${/\.[a-z]{3,4}$/i.exec(file)?.[0] ?? ".jpg"}`);
      try {
        writeFileSync(temp, await read(req, 30e6));
        putPicture(p, at, await addImage(p, temp, alt));
        return send(res, 200, TYPES[".json"]!, '{"ok":true}');
      } catch (e) { return send(res, 400, TYPES[".json"]!, JSON.stringify({ error: e instanceof ScootError ? `${e.problem.what} ${e.problem.fix}` : "This picture did not work. It can be at most 30 MB." })); } finally { rmSync(temp, { force: true }); }
    }
    if (url.pathname === "/__vbs/event" && req.method === "POST") {
      if (req.headers.origin !== url.origin) return send(res, 403, TYPES[".json"]!, '{"error":"Not from here."}');
      const sent = JSON.parse((await read(req)).toString()) as Record<string, unknown>;
      const problem = nameEvent(p, String(sent["page"]), String(sent["section"]), String(sent["label"]), String(sent["name"]));
      return send(res, problem === null ? 200 : 400, TYPES[".json"]!, JSON.stringify(problem === null ? { ok: true } : { error: problem }));
    }
    // While a build runs, the old files are gone and the new ones are not there yet.
    for (let now; now !== busy;) await (now = busy);
    if (broken !== null) return send(res, 500, TYPES[".html"]!, numbered(`<!doctype html><meta name="viewport" content="width=device-width"><title>Stopped</title><body style="margin:0;padding:32px;background:#14161a;color:#f1f2f4;font:16px/1.6 system-ui"><h1>The scooter stopped</h1><pre style="white-space:pre-wrap;font:15px/1.7 ui-monospace,monospace">${broken.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre><script src="/__vbs/toolbar.js" data-page=""></script>`));
    const path = decodeURIComponent(url.pathname);
    if (!path.includes("..") && !path.includes("\0")) for (const file of [path, `${path.replace(/\/$/, "")}/index.html`]) {
      const full = join(p.root, "dist/client", file);
      if (extname(file) !== "" && !file.startsWith("/_") && existsSync(full)) return send(res, 200, TYPES[extname(file)] ?? "application/octet-stream", extname(file) === ".html" ? numbered(readFileSync(full, "utf8")) : readFileSync(full));
    }
    if (app === null) return send(res, 404, TYPES[".html"]!, p.has("dist/client/404.html") ? p.text("dist/client/404.html") : "Not found");
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
    const body = req.method === "GET" || req.method === "HEAD" ? undefined : new Uint8Array(await read(req));
    const reply = await app.handle(new Request(url, { method: req.method ?? "GET", headers, ...(body === undefined ? {} : { body }) }));
    // Tables that were changed in the panel go into the files at once, so both always tell the same.
    if (req.method === "POST" && url.pathname === "/admin/api/tables/change" && reply.ok) {
      try { for (const what of pull(p, app.ask)) { new History(p.root).save(`in the panel: ${what}`.slice(0, 80)); say(`Changed in the panel: ${what}`); } } catch (e) { say(e instanceof ScootError ? tell(e.problem) : String(e)); }
    }
    res.statusCode = reply.status;
    reply.headers.forEach((v, k) => { if (k !== "set-cookie") res.setHeader(k, v); });
    const cookies = reply.headers.getSetCookie();
    if (cookies.length > 0) res.setHeader("set-cookie", cookies);
    res.end(reply.headers.get("content-type")?.includes("html") === true ? numbered(await reply.text()) : Buffer.from(await reply.arrayBuffer()));
  };
  const server = createServer((req, res) => { answer(req, res).catch((e) => { say(String(e)); if (!res.headersSent) send(res, 500, "text/plain", "Something went wrong."); else res.end(); }); });
  await new Promise<void>((done, fail) => { server.once("error", (e: NodeJS.ErrnoException) => fail(e.code === "EADDRINUSE" ? new ScootError("dev.port", `Something already uses port ${port}.`, "Use another number.", { run: `vbs dev --port ${port + 1}` }) : e)); server.listen(port, "127.0.0.1", done); });
  let timer: NodeJS.Timeout | undefined;
  // vbs.json is watched through its folder: going back in history puts a new file in its place, and a watch on the old one would be lost.
  const watchers = [...["src", "public"].filter((f) => p.has(f)), "."].map((f) => watch(p.path(f), { recursive: f !== "." }, (_, file) => {
    if (f === "." && file !== "vbs.json") return;
    clearTimeout(timer);
    timer = setTimeout(again, 150);
  }));
  return { server, stop: () => { clearTimeout(timer); stayWarm(false); publishing.stop(); watchers.forEach((w) => w.close()); live.forEach((r) => r.end()); server.close(); server.closeAllConnections(); app?.close(); } };
}

/** @returns what is wrong, or null when it is saved */
export function nameEvent(p: Project, page: string, section: string, label: string, name: string): string | null {
  const event = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40);
  if (event === "") return "Use letters and digits.";
  const content = p.content(page, section);
  if (content === null || !JSON.stringify(content).includes(JSON.stringify(label))) return "Only buttons and links in the sections of a page can be named.";
  p.save("src/data/events.json", { ...p.events, [`${page}/${section}/${label}`]: event });
  return null;
}
