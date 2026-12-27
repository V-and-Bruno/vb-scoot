// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { homedir } from "node:os";
import { ScootError } from "./errors.ts";

// Everything that is said to Cloudflare goes through their own tool, wrangler, with the sign-in the person made in it.
// VB Scoot never reads that sign-in and never sees a password, a token or a code.

export interface Reply { ok: boolean; out: string; err: string; /** it was ended from here, not by itself */ ended: "stopped" | "time" | null }
export interface Ask { input?: string; cwd?: string; account?: string | null; seconds?: number; signal?: AbortSignal | undefined; hear?: (text: string) => void }
export type Cloud = (args: readonly string[], ask?: Ask) => Promise<Reply>;

/** The only words with spaces that may be passed on. They never change. */
export const COUNT_PEOPLE = "SELECT count(*) AS n FROM user";
/** The changes admins made to the tables of the live site, oldest first. */
export const PANEL_CHANGES = "SELECT number, name FROM vbs_changes ORDER BY number";
const FIXED = new Set([COUNT_PEOPLE, PANEL_CHANGES]);
const windows = process.platform === "win32";
const running = new Set<ChildProcess>();
function end(child: ChildProcess): void {
  if (child.pid === undefined || !running.delete(child)) return;
  // The tool starts others; all of them must go.
  if (windows) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  else try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill(); }
}
process.on("exit", () => { for (const child of [...running]) end(child); });

export const cloud: Cloud = (args, { input, cwd, account = null, seconds = 600, signal, hear } = {}) => {
  // Every argument is a fixed word or was made from letters, digits and dashes only, so the shell npx needs on Windows has nothing to misread.
  const bad = args.find((a) => !FIXED.has(a) && !/^[\w./:=@-]+$/.test(a)) ?? (account !== null && !/^[0-9a-f]{32}$/.test(account) ? account : undefined);
  if (bad !== undefined) throw new ScootError("cloud.argument", `${JSON.stringify(bad)} cannot be passed on.`, "Use letters, digits and dashes.");
  const all = ["--yes", "wrangler@4", ...args];
  const options = { ...(cwd === undefined ? {} : { cwd }), windowsHide: true, env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0", ...(account === null ? {} : { CLOUDFLARE_ACCOUNT_ID: account }) }, stdio: "pipe" as const };
  return new Promise((done) => {
    let out = "", err = "", ended: Reply["ended"] = null;
    const child = windows ? spawn(`npx ${all.map((a) => (FIXED.has(a) ? `"${a}"` : a)).join(" ")}`, { ...options, shell: true }) : spawn("npx", all, { ...options, detached: true });
    running.add(child);
    const stop = (why: "stopped" | "time") => (): void => { ended ??= why; end(child); };
    const timer = setTimeout(stop("time"), seconds * 1000), abort = stop("stopped");
    if (signal?.aborted === true) abort(); else signal?.addEventListener("abort", abort, { once: true });
    const finish = (ok: boolean): void => { clearTimeout(timer); signal?.removeEventListener("abort", abort); running.delete(child); done({ ok: ok && ended === null, out: plainText(out), err: plainText(err), ended }); };
    child.stdout.setEncoding("utf8").on("data", (x: string) => { out = (out + x).slice(-2e6); hear?.(plainText(out)); });
    child.stderr.setEncoding("utf8").on("data", (x: string) => { err = (err + x).slice(-2e6); });
    child.stdin.on("error", () => {}); // it may end before it has read everything
    child.stdin.end(input ?? "");
    child.on("error", (e) => { err += e.message; finish(false); });
    child.on("close", (code) => finish(code === 0));
  });
};
const plainText = (text: string): string => text.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, "").replaceAll("\r", "");

/** The tool's own words, without anything that opens a door. */
export function clean(text: string, secrets: readonly string[] = []): string {
  let t = text;
  for (const s of [...secrets, process.env["CLOUDFLARE_API_TOKEN"], process.env["CLOUDFLARE_API_KEY"]].filter((x): x is string => x !== undefined && x.length > 3)) t = t.replaceAll(s, "[hidden]");
  return t.replaceAll(homedir(), "~").replaceAll(homedir().replaceAll("\\", "/"), "~")
    .replace(/\b(bearer\s+)[^\s"',]{8,}/gi, "$1[hidden]")
    .replace(/(token|password|secret|api[_ -]?key|authorization)(["']?\s*[:=]\s*["']?)[^\s"',]{8,}/gi, "$1$2[hidden]")
    .replace(/(token|password|secret|api[_ -]?key|authorization)(\s+)(?=[^\s"']*\d)[^\s"',]{8,}/gi, "$1$2[hidden]")
    .replace(/([?&](?:code|state|code_challenge|token|key)=)[^&\s]+/gi, "$1[hidden]")
    .replace(/\b(?=[\w-]*\d)[\w-]{32,}={0,2}/g, "[hidden]")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]")
    .split("\n").map((l) => l.trimEnd()).filter((l, i, all) => l !== "" || all[i - 1] !== "").join("\n").trim().slice(-4000);
}

export const DASH = "https://dash.cloudflare.com";
export const SIGN_UP = `${DASH}/sign-up`;
export interface Button { text: string; /** again: press on. signIn, name: that question once more. open: a page at Cloudflare, then again */ do: "again" | "signIn" | "name" | "open"; href?: string }
export interface Trouble { code: string; says: string; button: Button }
const again: Button = { text: "Try again", do: "again" };
const open = (text: string, href: string): Button => ({ text, do: "open", href });

/** What went wrong, in words for someone who never saw a terminal, with the one thing to press. */
export function trouble(r: Reply): Trouble {
  const t = `${r.out}\n${r.err}`;
  const is = (x: RegExp): boolean => x.test(t);
  if (r.ended === "stopped") return { code: "stopped", says: "Stopped. You can go on at any time.", button: { ...again, text: "Go on" } };
  if (is(/callback server could not bind|callback port|EADDRINUSE/i)) return { code: "port", says: "Another sign-in window is still waiting on this computer. Close it, or wait two minutes.", button: again };
  if (is(/consent denied|access_denied/i)) return { code: "denied", says: "The page at Cloudflare was closed without Allow. Nothing was changed.", button: { text: "Sign in to Cloudflare", do: "signIn" } };
  if (is(/timed out waiting for authorization/i)) return { code: "time", says: "The page at Cloudflare waited two minutes and then closed. That is fine: take your time, then start again.", button: { text: "Sign in to Cloudflare", do: "signIn" } };
  if (is(/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENETUNREACH|fetch failed|could not be reached|network (?:error|problem|request)/i)) return { code: "network", says: "This computer cannot reach Cloudflare. Look if the internet works.", button: again };
  if (is(/verif[^\n]{0,60}e-?mail|e-?mail[^\n]{0,60}verif|code: ?10034\b/i)) return { code: "email", says: "Cloudflare first wants to know that your email is yours. Open the email they sent you and press the link in it.", button: open("Send me the email again", `${DASH}/profile`) };
  if (is(/register a workers\.dev subdomain|workers\/onboarding|code: ?10063\b/i)) return { code: "subdomain", says: "Your Cloudflare account has no address of its own yet. Open the page, choose any short name, and come back.", button: open("Choose a name at Cloudflare", /https:\/\/dash\.cloudflare\.com\/[0-9a-f]{32}\/workers\/onboarding/.exec(t)?.[0] ?? `${DASH}/?to=/:account/workers/onboarding`) };
  if (is(/maximum number|limit (?:reached|exceeded)|(?:reached|exceeded)[^\n]{0,60}(?:limit|quota)|quota exceeded|too many requests|code: ?(?:7406|10037)\b/i)) return { code: "limit", says: "The free plan of your Cloudflare account is full. Remove something old there, or choose a larger plan.", button: open("Look at my account", `${DASH}/?to=/:account/workers-and-pages`) };
  if (is(/more than one account available/i)) return { code: "accounts", says: "You have more than one Cloudflare account. Choose the one for this site.", button: again };
  if (is(/already exists/i)) return { code: "taken", says: "This name is already taken in your Cloudflare account.", button: { text: "Choose another name", do: "name" } };
  if (is(/not authenticated|not logged in|no credentials were found|auth token has expired|login attempt was unsuccessful|authentication error|"loggedIn": ?false|\[code: (?:9106|9109|10000)\]/i)) return { code: "account", says: "You are not signed in to Cloudflare on this computer.", button: { text: "Sign in to Cloudflare", do: "signIn" } };
  if (is(/'?npx'? is not recognized|spawn npx ENOENT|npx: (?:command )?not found/i)) return { code: "npx", says: "A part of Node.js is missing on this computer. Install Node.js again, then start the preview again.", button: again };
  if (r.ended === "time") return { code: "slow", says: "This took too long, so it was stopped. Nothing is broken.", button: again };
  return { code: "unknown", says: "Cloudflare did not accept this. Often it works the second time.", button: again };
}
