// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { join } from "node:path";
import { cloud as wrangler, type Cloud } from "./cloud.ts";
import { unread } from "./legal.ts";
import { HOME, type Project } from "./project.ts";
import { isLast, online, publish, type Answers, type Event, type Tools } from "./publish.ts";
import { isObject } from "./schema.ts";

// "Put it online" in the scooter menu: what the preview answers to that button.
//
// Only a person at this computer can use it. The address must be this computer, the page must be the preview itself, and every
// press needs a word that only the page can read and that works once. The browser sends choices, never commands.

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
type Answer = [status: number, type: string, body: string];
const JSON_TYPE = "application/json; charset=utf-8";
const no = (status: number, error: string): Answer => [status, JSON_TYPE, JSON.stringify({ error })];

export interface Desk { answer(req: IncomingMessage, url: URL, read: (req: IncomingMessage, most: number) => Promise<Buffer>): Promise<Answer>; stop(): void }

/** @returns what was pressed, or null when it is nothing this button knows */
export function pressOf(sent: unknown, kept: Answers): Answers | "stop" | null {
  if (!isObject(sent)) return null;
  const text = (k: string, most: number): string | null => { const v = sent[k]; return typeof v === "string" && v.length <= most ? v : null; };
  const stay: Answers = { ...(kept.account === undefined ? {} : { account: kept.account }), ...(kept.name === undefined ? {} : { name: kept.name }), ...(kept.same === undefined ? {} : { same: kept.same }) };
  switch (sent["press"]) {
    case "stop": return "stop";
    case "start": return {};
    case "go": return stay;
    case "signIn": return { ...stay, signIn: true };
    case "repair": return { ...stay, repair: true };
    case "yes": return { ...stay, yes: true };
    case "later": return { ...stay, later: true };
    case "nobody": return { ...stay, admin: "form" };
    case "account": { const account = text("account", 32); return account === null || !/^[0-9a-f]{32}$/.test(account) ? null : { ...stay, account }; }
    case "name": { const name = text("name", 80); return name === null ? null : { ...(stay.account === undefined ? {} : { account: stay.account }), name: name.trim(), same: sent["same"] === true }; }
    case "admin": { const email = text("email", 200), password = text("password", 200); return email === null || password === null ? null : { ...stay, admin: { email, password } }; }
    default: return null;
  }
}

export function desk(p: Project, alone: NonNullable<Tools["alone"]>, cloud: Cloud = wrangler): Desk {
  let state: Event | null = null, kept: Answers = {}, run: AbortController | null = null;
  const words = new Map<string, number>();
  const word = (): string => {
    const w = randomBytes(24).toString("base64url");
    words.set(w, Date.now() + 30 * 60_000);
    for (const [old, until] of words) if (words.size > 40 || until < Date.now()) words.delete(old);
    return w;
  };
  const now = (): Answer => [200, JSON_TYPE, JSON.stringify({ state, busy: run !== null, online: online(p), unread: unread(p), word: word() })];
  const start = (answers: Answers): void => {
    const mine = (run = new AbortController());
    // The password is used once and not kept.
    const { admin: _, yes: _yes, ...rest } = answers;
    kept = rest;
    state = { step: "looking", says: "One moment." };
    void (async () => {
      let last: Event | null = null;
      try {
        for await (const e of publish(p, answers, { cloud, signal: mine.signal, alone })) { if (isLast(e)) last = e; else state = e; }
      } catch { /* publish turns everything it knows into an event */ }
      state = last ?? { step: "problem", code: "unknown", says: "Something went wrong on this computer.", button: { text: "Try again", do: "again" }, detail: "" };
      run = null;
    })();
  };
  return {
    async answer(req, url, read) {
      // Names of this computer only is checked before this. A tunnel or a proxy brings others in through this computer: they are not at it.
      if (!LOOPBACK.has(req.socket.remoteAddress ?? "") || Object.keys(req.headers).some((h) => /^(?:forwarded|x-forwarded-.+|x-real-ip|cf-connecting-ip|via)$/.test(h))) return no(403, "This button only works on the computer where the preview runs.");
      const site = req.headers["sec-fetch-site"];
      if (site !== undefined && site !== "same-origin") return no(403, "Not from here.");
      if (req.headers.origin !== undefined && req.headers.origin !== url.origin) return no(403, "Not from here.");
      if (req.method === "GET" && url.pathname === "/__vbs/publish.js") return [200, "text/javascript; charset=utf-8", readFileSync(join(HOME, "runtime/preview/publish.js"), "utf8")];
      if (url.pathname !== "/__vbs/publish") return no(404, "Not found.");
      if (req.method === "GET") return now();
      if (req.method !== "POST") return no(405, "Not like this.");
      if (req.headers.origin !== url.origin) return no(403, "Not from here.");
      const given = String(req.headers["x-vbs-word"] ?? ""), until = words.get(given);
      if (until === undefined || until < Date.now()) return no(403, "This page is old. Load it again.");
      words.delete(given);
      let sent: unknown;
      try { sent = JSON.parse((await read(req, 4000)).toString()); } catch { return no(400, "Not understood."); }
      const press = pressOf(sent, kept);
      if (press === null) return no(400, "Not understood.");
      if (press === "stop") { if (run !== null && state?.step === "waiting") run.abort(); return now(); }
      if (run !== null) return no(409, "This is already running.");
      start(press);
      return now();
    },
    stop: () => run?.abort(),
  };
}
