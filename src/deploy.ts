// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { suggestedName, stampOf } from "./build.ts";
import { cloud as defaultCloud, type Cloud } from "./cloud.ts";
import { doctor } from "./doctor.ts";
import { ScootError, type Problem } from "./errors.ts";
import type { Project } from "./project.ts";
import { isLast, publish, type Answers, type Event } from "./publish.ts";
import { isObject } from "./schema.ts";

// `vbs deploy`, for a person in a terminal and for other programs.

/** Ctrl+C also ends the tool that is at work. */
function ended(): { signal: AbortSignal; free: () => void } {
  const c = new AbortController();
  const stop = (): void => { c.abort(); process.exit(130); };
  for (const s of ["SIGINT", "SIGTERM"] as const) process.once(s, stop);
  return { signal: c.signal, free: () => { for (const s of ["SIGINT", "SIGTERM"] as const) process.off(s, stop); } };
}

/** Ask as few questions as possible: how it always was. */
export async function deployHere(p: Project, { say, ask, report, cloud = defaultCloud }: { say: (text?: string) => void; ask: (question: string) => Promise<string>; report: (problems: Problem[]) => number; cloud?: Cloud }): Promise<number> {
  if (p.config.stage !== "production") throw new ScootError("deploy.stage", "This is still a development build.", "Switch to production first.", { why: "In development everyone could read the first password.", run: "vbs set stage production" });
  const stops = doctor(p).filter((x) => x.level === "error");
  if (stops.length > 0) return report(stops);
  const answers: Answers = { name: suggestedName(p) };
  const { signal, free } = ended();
  try {
    for (;;) {
      let last: Event | undefined, told = -1;
      for await (const e of publish(p, answers, { cloud, signal })) {
        last = e;
        if (e.step === "working" && e.now !== told) { told = e.now; say(`${e.steps[e.now]}…`); }
      }
      delete answers.yes; delete answers.later;
      switch (last!.step) {
        case "account": throw new ScootError("cloud.account", "You are not signed in to Cloudflare on this computer.", "Sign in first. A page opens; press Allow.", { run: "npx wrangler login" });
        case "choose": {
          say(`You have ${last.accounts.length} accounts:\n${last.accounts.map((a, i) => `  ${i + 1}  ${a.name}`).join("\n")}`);
          const picked = last.accounts[Number(await ask("Which one? Type its number: ")) - 1];
          if (picked === undefined) { say("Stopped. Nothing was sent."); return 0; }
          answers.account = picked.id;
          break;
        }
        case "name":
          if (!last.taken) throw new ScootError("deploy.name", last.wrong ?? "This name cannot be used.", "Change the name of the site.", { run: "vbs docs brand" });
          if ((await ask(`Your Cloudflare account already has "${last.name}". Is that this site? Type yes to update it: `)).toLowerCase() !== "yes") { say("Stopped. Nothing was sent."); return 0; }
          answers.same = true;
          break;
        case "yes":
          if ((await ask(`Put "${last.name}" on the internet now? Type yes: `)).toLowerCase() !== "yes") { say("Stopped. Nothing was sent."); return 0; }
          answers.yes = answers.later = true;
          break;
        case "online": say(`\nYour site is online: ${last.address}${last.web && last.first ? "\nMake the first admin: vbs admin you@mail.com" : ""}`); return 0;
        case "repair": throw new ScootError("deploy.repair", last.hurdles[0]!.says, last.hurdles[0]!.way, { run: "vbs doctor" });
        case "problem": throw new ScootError(`cloud.${last.code}`, last.says, last.button.href === undefined ? "Run the same command again." : `${last.button.text}: ${last.button.href}`, last.detail === "" ? {} : { why: last.detail });
        default: throw new Error(`Ended at ${last!.step}`);
      }
    }
  } finally { free(); }
}

const PRESS = ".vbs/press.json";
/** For other programs, such as VB Harness: one event on every line. Each call goes one step further.
 *
 *  Nothing is made or sent without --confirm and the code of the last "yes" event. That code is for the press of a person: it is
 *  shown once, works once, for ten minutes, and only while the site is still the one that was asked about. */
export async function deployJson(p: Project, flags: Map<string, string>, { cloud = defaultCloud, write = (line: string) => { process.stdout.write(line); }, readStdin = () => readFileSync(0, "utf8") }: { cloud?: Cloud; write?: (line: string) => void; readStdin?: () => string } = {}): Promise<number> {
  const tell = (e: Event | (Event & { confirm: string })): void => { write(`${JSON.stringify(e)}\n`); };
  const text = (name: string): string | undefined => flags.get(name);
  const kept = p.json<{ code?: string; until?: number; stamp?: string; name?: string; same?: boolean }>(PRESS, {}), code = text("confirm");
  const answers: Answers = { ...(text("account") === undefined ? {} : { account: text("account")! }), ...(text("name") === undefined ? {} : { name: text("name")! }), signIn: flags.has("sign-in"), same: flags.has("same"), repair: flags.has("fix"), later: flags.has("later") };
  if (code !== undefined) {
    p.remove(PRESS);
    answers.yes = code !== "" && code === kept.code && Date.now() < (kept.until ?? 0) && kept.stamp === stampOf(p);
    // What was agreed to is what is sent: the name comes from the question, not from this call.
    if (answers.yes) { if (kept.name !== undefined) answers.name = kept.name; answers.same = kept.same === true; }
  }
  if (flags.has("admin")) {
    // The password comes in through standard input: an argument could be read by other programs.
    let sent: unknown = null;
    try { sent = JSON.parse(readStdin()); } catch { /* then the form comes again */ }
    answers.admin = isObject(sent) && typeof sent["email"] === "string" && typeof sent["password"] === "string" ? { email: sent["email"], password: sent["password"] } : "form";
  }
  const { signal, free } = ended();
  let last: Event | undefined;
  try {
    for await (const e of publish(p, answers, { cloud, signal })) {
      last = e;
      if (e.step !== "yes") { tell(e); continue; }
      const confirm = randomBytes(12).toString("hex");
      p.save(PRESS, { code: confirm, until: Date.now() + 10 * 60_000, stamp: stampOf(p), name: e.name, same: answers.same === true });
      tell({ ...e, confirm });
    }
  } finally { free(); }
  return last !== undefined && isLast(last) && last.step !== "problem" ? 0 : 1;
}
