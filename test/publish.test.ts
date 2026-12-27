// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { homedir } from "node:os";
import { test } from "node:test";
import { verifyPassword } from "../runtime/password.ts";
import { clean, cloud, COUNT_PEOPLE, DASH, PANEL_CHANGES, trouble, type Ask, type Cloud, type Reply } from "../src/cloud.ts";
import { deployHere, deployJson } from "../src/deploy.ts";
import { dev } from "../src/dev.ts";
import { doctor } from "../src/doctor.ts";
import { ScootError } from "../src/errors.ts";
import { Guide } from "../src/guide.ts";
import { draftFile, markRead, stampOfLegal, unread, wordsFile } from "../src/legal.ts";
import { help, PUBLISH } from "../src/manual.ts";
import { toolList, use } from "../src/mcp.ts";
import { newProject } from "../src/new.ts";
import { Project } from "../src/project.ts";
import { pressOf } from "../src/publish-desk.ts";
import { adminSql, isLast, online, publish, SENT, type Answers, type Event } from "../src/publish.ts";
import { canFix, fix, importController, skeleton } from "../src/repair.ts";
import { setSecret } from "../src/secrets.ts";
import { library, place } from "./help.ts";

const ACCT_A = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const ACCT_B = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const DB_UUID = "11111111-2222-3333-4444-555555555555";

const ok = (out = "", err = ""): Reply => ({ ok: true, out, err, ended: null });
const fail = (err = "", out = "", ended: Reply["ended"] = null): Reply => ({ ok: false, out, err, ended });

/** A minimal valid static site ready to build and publish. */
function staticSite(dir: string, name = "Blue Door Bakery"): Project {
  const p = newProject(dir, "static", false);
  p.save("src/data/brand.json", { name, tagline: "Warm sourdough daily", description: "A small family bakery in Ajman baking fresh sourdough every morning.", email: "hi@bluedoor.ae", phone: null, address: null });
  p.savePage({ name: "home", path: "/", title: `${name} in Ajman`, description: "Fresh sourdough every morning from a small family bakery in Ajman.", access: "guest", menu: "Home", brandOnly: false, sections: [{ id: "hero", section: "hero", design: "center" }, { id: "cta", section: "cta" }] });
  p.save("src/data/home/hero.json", { title: "Fresh sourdough every morning", text: "Baked slowly in Ajman with flour, water and salt.", action: { label: "Visit us", to: "/#cta" } });
  p.save("src/data/home/cta.json", { title: "Come by early", text: "The first loaves leave the oven at seven.", action: { label: "Back to top", to: "/" } });
  return p;
}

async function collect(p: Project, answers: Answers, fake: Cloud, signal?: AbortSignal): Promise<Event[]> {
  const out: Event[] = [];
  for await (const e of publish(p, answers, { cloud: fake, ...(signal === undefined ? {} : { signal }) })) out.push(e);
  return out;
}

/** Raw HTTP helper that lets tests send arbitrary Host, Origin, and proxy headers. */
function httpCall(port: number, method: string, path: string, headers: Record<string, string> = {}, body?: string): Promise<{ status: number; body: string; json: () => any }> {
  return new Promise((done, failReq) => {
    const req = request({ hostname: "127.0.0.1", port, method, path, headers, agent: false }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        done({ status: res.statusCode ?? 0, body: text, json: () => JSON.parse(text) });
      });
    });
    req.on("error", failReq);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

test("cloud: argument validation, secret scrubbing, and trouble translations", () => {
  // Argument validation never lets shell metacharacters or bad account IDs through.
  for (const bad of [["deploy", "a; rm -rf /"], ["deploy", "name with spaces"], ["deploy", "$(whoami)"], ["deploy", "foo&bar"]]) {
    assert.throws(() => cloud(bad), (e: unknown) => e instanceof ScootError && e.problem.code === "cloud.argument");
  }
  assert.throws(() => cloud(["whoami"], { account: "not-a-32-hex-id" }), (e: unknown) => e instanceof ScootError && e.problem.code === "cloud.argument");

  // Secret scrubbing removes explicit secrets, env tokens, Bearer/key=value tokens, OAuth query params, emails and homedir.
  const prevTok = process.env["CLOUDFLARE_API_TOKEN"];
  const prevKey = process.env["CLOUDFLARE_API_KEY"];
  process.env["CLOUDFLARE_API_TOKEN"] = "cf_env_token_secret_val";
  process.env["CLOUDFLARE_API_KEY"] = "cf_env_key_secret_val";
  try {
    const raw = [
      `Path: ${homedir()}\\secret\\file.txt and ${homedir().replaceAll("\\", "/")}/x`,
      "My explicit secret is superSecretAlphaOnly",
      "Env: cf_env_token_secret_val and cf_env_key_secret_val",
      "Authorization: Bearer alphaOnlyBearerTokenHere",
      "password=nonDigitPasswordValue",
      "token: anotherAlphaSecretValue",
      "https://dash.cloudflare.com/oauth2/auth?code=abc123&state=xyz789&code_challenge=chal999",
      "longtoken a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6==",
      "User: owner@example.org",
      "auth token has expired",
    ].join("\n");
    const cleaned = clean(raw, ["superSecretAlphaOnly"]);
    for (const forbidden of ["superSecretAlphaOnly", "cf_env_token_secret_val", "cf_env_key_secret_val", "alphaOnlyBearerTokenHere", "nonDigitPasswordValue", "anotherAlphaSecretValue", "abc123", "xyz789", "chal999", "a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6", "owner@example.org"]) {
      assert.ok(!cleaned.includes(forbidden), `leaked: ${forbidden}`);
    }
    assert.ok(!cleaned.includes(homedir()), "homedir leaked");
    assert.ok(cleaned.includes("~"), "homedir replaced with ~");
    assert.ok(cleaned.includes("[email]"), "email scrubbed");
    assert.ok(cleaned.includes("auth token has expired"), "plain English error kept");
    assert.equal(clean("x".repeat(5000)).length, 4000, "detail truncated to 4000 chars");
  } finally {
    if (prevTok === undefined) delete process.env["CLOUDFLARE_API_TOKEN"]; else process.env["CLOUDFLARE_API_TOKEN"] = prevTok;
    if (prevKey === undefined) delete process.env["CLOUDFLARE_API_KEY"]; else process.env["CLOUDFLARE_API_KEY"] = prevKey;
  }

  // Known error translations.
  const cases: [Reply, string, string, string?][] = [
    [fail("", "", "stopped"), "stopped", "again"],
    [fail("The OAuth callback server could not bind (EADDRINUSE)"), "port", "again"],
    [fail("User oauth consent denied (access_denied)"), "denied", "signIn"],
    [fail("Timed out waiting for authorization code"), "time", "signIn"],
    [fail("getaddrinfo ENOTFOUND api.cloudflare.com"), "network", "again"],
    [fail("Please verify your email address [code: 10034]"), "email", "open", `${DASH}/profile`],
    [fail(`You need to register a workers.dev subdomain at https://dash.cloudflare.com/${ACCT_A}/workers/onboarding`), "subdomain", "open", `https://dash.cloudflare.com/${ACCT_A}/workers/onboarding`],
    [fail("You must register a workers.dev subdomain [code: 10063]"), "subdomain", "open", `${DASH}/?to=/:account/workers/onboarding`],
    [fail("Quota exceeded [code: 10037]"), "limit", "open", `${DASH}/?to=/:account/workers-and-pages`],
    [fail("More than one account available"), "accounts", "again"],
    [fail("A project with this name already exists"), "taken", "name"],
    [fail('{"loggedIn": false}'), "account", "signIn"],
    [fail("Authentication error [code: 10000]"), "account", "signIn"],
    [fail("spawn npx ENOENT"), "npx", "again"],
    [fail("", "", "time"), "slow", "again"],
    [fail("Something totally unexpected"), "unknown", "again"],
  ];
  for (const [reply, code, action, href] of cases) {
    const t = trouble(reply);
    assert.equal(t.code, code, `${code}: ${t.says}`);
    assert.equal(t.button.do, action, code);
    if (href !== undefined) assert.equal(t.button.href, href, code);
  }
});

test("repair: safe auto-repairs, canFix accuracy, skeleton, and importController", (t) => {
  const { p } = library(place(t));

  // 1. stage.none
  p.save("vbs.json", { ...p.config, stage: "staging" });
  // 2. secret.none
  p.remove(".dev.vars");
  // 3. place.wrong (stray .scoot file)
  p.write("src/Badge.scoot", "---\n---\n<div>Hi</div>\n");
  // 4. skeleton.none (component using await)
  p.write("src/views/components/custom/PriceCard.tsx", "export async function PriceCard() { return await Promise.resolve(null); }\n");
  // 5. route.import: one missing controller file (NOT auto-fixable) and one existing controller file (auto-fixable)
  p.write("src/controllers/hours_controller.ts", "export default class HoursController {}\n");
  p.write("src/routes.custom.ts", 'import type { Router } from "vb-scoot/http";\nexport default function routes(router: Router): void {\n  router.get("/api/hours", [HoursController, "index"]).as("hours").access("guest");\n  router.get("/api/ghost", [GhostController, "index"]).as("ghost").access("guest");\n}\n');

  const before = doctor(p);
  const ghostErr = before.find((x) => x.code === "route.import" && x.what.includes("GhostController"));
  const hoursErr = before.find((x) => x.code === "route.import" && x.what.includes("HoursController"));
  assert.ok(ghostErr && !canFix(p, ghostErr), "missing controller file is not auto-fixable");
  assert.ok(hoursErr && canFix(p, hoursErr), "existing controller file is auto-fixable");

  const did = fix(p);
  assert.ok(did.some((d) => d.includes("stage")), "repaired stage");
  assert.ok(did.some((d) => d.includes("secret")), "repaired secret");
  assert.ok(did.some((d) => d.includes("Badge.scoot")), "moved misplaced .scoot");
  assert.ok(did.some((d) => d.includes("PriceCard")), "made skeleton");
  assert.ok(did.some((d) => d.includes("HoursController")), "imported HoursController");
  assert.equal(p.config.stage, "development");
  assert.ok(p.has("src/views/components/custom/Badge.scoot") && !p.has("src/Badge.scoot"));
  assert.ok(p.has("src/views/components/skeletons/PriceCardSkeleton.scoot"));
  assert.match(p.text("src/routes.custom.ts"), /const HoursController = \(\) => import\("@\/controllers\/hours_controller"\);/);
  assert.equal(importController(p, "GhostController"), false);

  // place.wrong when destination already exists is NOT auto-fixable and not overwritten.
  p.write("src/Badge.scoot", "---\n---\n<div>Duplicate</div>\n");
  const dup = doctor(p).find((x) => x.code === "place.wrong");
  assert.ok(dup && !canFix(p, dup), "existing target blocks auto-move");

  // Invalid skeleton names are rejected.
  assert.throws(() => skeleton(p, "lowercase"), (e: unknown) => e instanceof ScootError && e.problem.code === "name.form");
  assert.throws(() => skeleton(p, "../Evil"), (e: unknown) => e instanceof ScootError && e.problem.code === "name.form");
});

test("publish: static site full flow, sign-in, multi-account, name checks, stop & retry, URL update, and custom domain", async (t) => {
  const p = staticSite(place(t));
  let loggedIn = false;
  let accounts = [{ id: ACCT_A, name: "Personal" }, { id: ACCT_B, name: "Bakery" }];
  const projects: { "Project Name": string; "Project Domains": string }[] = [{ "Project Name": "taken-site", "Project Domains": "taken-site.pages.dev" }];
  const calls: { args: readonly string[]; ask?: Ask }[] = [];
  let failNextDeploy: Reply | null = null;
  let rejectForceCreate = true;
  let hideCreateUrl = false;
  let missingOnFirstDeploy = false;

  const fake: Cloud = async (args, ask) => {
    calls.push({ args, ...(ask === undefined ? {} : { ask }) });
    if (args[0] === "whoami") return ok(JSON.stringify(loggedIn ? { loggedIn: true, accounts } : { loggedIn: false }));
    if (args[0] === "login") {
      const link = "https://dash.cloudflare.com/oauth2/auth?client_id=1&code=secret123";
      ask?.hear?.(`Open ${link}`);
      if (ask?.signal?.aborted) return fail("", "", "stopped");
      if (ask?.signal) {
        const stopped = await new Promise<boolean>((done) => {
          const tmr = setTimeout(() => done(false), 120);
          ask.signal!.addEventListener("abort", () => { clearTimeout(tmr); done(true); }, { once: true });
        });
        if (stopped) return fail("", "", "stopped");
      }
      loggedIn = true;
      return ok("Successfully logged in.");
    }
    if (args[0] === "pages" && args[1] === "project" && args[2] === "list") return ok(JSON.stringify(projects));
    if (args[0] === "pages" && args[1] === "project" && args[2] === "create") {
      if (rejectForceCreate && args.includes("--force")) { rejectForceCreate = false; return fail("Unknown argument: force"); }
      const n = args[3]!;
      if (!projects.some((x) => x["Project Name"] === n)) projects.push({ "Project Name": n, "Project Domains": hideCreateUrl ? "" : `${n}.pages.dev` });
      return ok(hideCreateUrl ? `Created project ${n}` : `Successfully created the '${n}' project. Visit https://${n}.pages.dev`);
    }
    if (args[0] === "pages" && args[1] === "deploy") {
      if (failNextDeploy !== null) { const r = failNextDeploy; failNextDeploy = null; return r; }
      const n = args[args.indexOf("--project-name") + 1]!;
      if (missingOnFirstDeploy) { missingOnFirstDeploy = false; return fail(`Project '${n}' does not exist.`); }
      return ok(`Deployment complete! Take a peek over at https://1a2b3c4d.${n}.pages.dev`);
    }
    return fail(`Unexpected wrangler args: ${args.join(" ")}`);
  };

  // 1. Not signed in -> stops at account.
  let events = await collect(p, {}, fake);
  assert.equal(events.at(-1)?.step, "account");

  // 1b. Cancel sign-in mid-wait -> returns cleanly to account.
  const ac = new AbortController();
  const waitEvents: Event[] = [];
  for await (const e of publish(p, { signIn: true }, { cloud: fake, signal: ac.signal })) {
    waitEvents.push(e);
    if (e.step === "waiting" && e.link !== null) ac.abort();
  }
  assert.ok(waitEvents.some((e) => e.step === "waiting" && e.link?.startsWith("https://dash.cloudflare.com/oauth2/auth")));
  assert.equal(waitEvents.at(-1)?.step, "account");
  assert.equal(loggedIn, false);

  // 1c. Sign in succeeds -> multiple accounts -> choose.
  events = await collect(p, { signIn: true }, fake);
  assert.equal(events.at(-1)?.step, "choose");

  // 2. Choose account -> doctor hurdle (inject a safe fixable problem) -> repair.
  p.write("src/Extra.scoot", "---\n---\n<p>hi</p>\n");
  events = await collect(p, { account: ACCT_B }, fake);
  const repairEv = events.at(-1);
  assert.equal(repairEv?.step, "repair");
  assert.equal(repairEv.hurdles[0]?.do, "repair");

  // 2b. Repair fixes it -> moves to step 3 (name).
  events = await collect(p, { repair: true }, fake);
  const nameEv = events.at(-1);
  assert.equal(nameEv?.step, "name");
  assert.equal(nameEv.name, "blue-door-bakery");
  assert.equal(nameEv.after, ".pages.dev");
  assert.equal(p.json<{ account?: string }>(".vbs/publish.json", {}).account, ACCT_B);

  // 3. Invalid name rejected; taken name flagged; nothing deployed yet.
  events = await collect(p, { name: "-Bad Name!" }, fake);
  assert.equal(events.at(-1)?.step, "name");
  assert.ok((events.at(-1) as Extract<Event, { step: "name" }>).wrong);

  events = await collect(p, { name: "taken-site" }, fake);
  const takenEv = events.at(-1) as Extract<Event, { step: "name" }>;
  assert.equal(takenEv.step, "name");
  assert.equal(takenEv.taken, true);

  // 3b. Confirming same: true proceeds to step 4 (yes).
  events = await collect(p, { name: "taken-site", same: true }, fake);
  assert.equal(events.at(-1)?.step, "yes");

  // 4. Fresh free name -> stops at yes; NOTHING sent before yes: true.
  const callsBeforeYes = calls.length;
  events = await collect(p, { name: "blue-door-bakery" }, fake);
  const yesEv = events.at(-1) as Extract<Event, { step: "yes" }>;
  assert.equal(yesEv.step, "yes");
  assert.equal(yesEv.likely, "https://blue-door-bakery.pages.dev");
  assert.equal(yesEv.web, false);
  assert.ok(calls.slice(callsBeforeYes).every((c) => !c.args.includes("create") && !c.args.includes("deploy")));

  // 5. Mid-deploy failure (stop & retry safety) + secret scrubbing in detail.
  setSecret(p, "MAIL_KEY", "TopSecretBakeryKey");
  failNextDeploy = fail("fetch failed with TopSecretBakeryKey and Bearer SecretBearerAlpha");
  events = await collect(p, { name: "blue-door-bakery", yes: true }, fake);
  const probEv = events.at(-1) as Extract<Event, { step: "problem" }>;
  assert.equal(probEv.step, "problem");
  assert.equal(probEv.code, "network");
  assert.ok(!probEv.detail.includes("TopSecretBakeryKey"), "project secret scrubbed from detail");
  assert.ok(!probEv.detail.includes("SecretBearerAlpha"), "Bearer token scrubbed from detail");
  assert.equal(p.config.stage, "development", "project stays in development while real site built as production");

  // 5b. Retry after mid-deploy failure succeeds without re-asking name, and recovers if project was removed remotely.
  missingOnFirstDeploy = true;
  events = await collect(p, { yes: true }, fake);
  const onlineEv = events.at(-1) as Extract<Event, { step: "online" }>;
  assert.equal(onlineEv.step, "online");
  assert.equal(onlineEv.address, "https://blue-door-bakery.pages.dev");
  assert.equal(onlineEv.first, true);
  assert.equal(onlineEv.panel, null);
  assert.equal(p.config.url, "https://blue-door-bakery.pages.dev");
  assert.ok(p.has(`${SENT}/dist/client/sitemap.xml`), "sitemap built with live URL");
  assert.equal(online(p)?.address, "https://blue-door-bakery.pages.dev");

  // 6. Custom domain is preserved on later updates (not overwritten with .pages.dev).
  p.setConfig({ url: "https://bluedoor.ae" });
  events = await collect(p, { yes: true }, fake);
  assert.equal(events.at(-1)?.step, "online");
  assert.equal(p.config.url, "https://bluedoor.ae");

  // 7. Active lock rejects concurrent run with busy.
  p.save(".vbs/publish.lock", { pid: process.pid, at: Date.now() });
  try {
    events = await collect(p, { yes: true }, fake);
    assert.equal(events.at(-1)?.step, "problem");
    assert.equal((events.at(-1) as Extract<Event, { step: "problem" }>).code, "busy");
  } finally {
    p.remove(".vbs/publish.lock");
  }

  // 8. Static site where URL is only learned from pages deploy output still saves URL and rebuilds/redeploys.
  const p2 = staticSite(place(t), "Quiet Oven");
  hideCreateUrl = true;
  accounts = [{ id: ACCT_A, name: "Personal" }];
  const deployCountBefore = calls.filter((c) => c.args[0] === "pages" && c.args[1] === "deploy").length;
  events = await collect(p2, { name: "quiet-oven", yes: true }, fake);
  const online2 = events.at(-1) as Extract<Event, { step: "online" }>;
  assert.equal(online2.step, "online");
  assert.equal(online2.address, "https://quiet-oven.pages.dev");
  assert.equal(p2.config.url, "https://quiet-oven.pages.dev");
  const deployCountAfter = calls.filter((c) => c.args[0] === "pages" && c.args[1] === "deploy").length;
  assert.equal(deployCountAfter - deployCountBefore, 2, "rebuilt and redeployed once URL was learned");
});

test("publish: web app full flow (D1, migrations, worker deploy, secrets via stdin, URL rebuild, first admin)", async (t) => {
  const { p } = library(place(t));
  setSecret(p, "EXTRA_KEY", "web-secret-value-99");
  let dbCreated = false;
  let adminCount = 0;
  let deployCalls = 0;
  const secretInputs: Record<string, string> = {};
  let capturedSql = "";
  let failAt: "migrations" | "secret" | null = "migrations";

  const fake: Cloud = async (args, ask) => {
    if (args[0] === "whoami") return ok(JSON.stringify({ loggedIn: true, accounts: [{ id: ACCT_A, name: "Library" }] }));
    if (args[0] === "deployments" && args[1] === "list") return fail("This script does not exist [code: 10007]");
    if (args[0] === "d1" && args[1] === "list") return ok(JSON.stringify(dbCreated ? [{ name: "blue-shelf-db", uuid: DB_UUID }] : []));
    if (args[0] === "d1" && args[1] === "create") { dbCreated = true; return ok(`Created DB with database_id = "${DB_UUID}"`); }
    if (args[0] === "d1" && args[1] === "migrations" && args[2] === "apply") {
      if (failAt === "migrations") { failAt = "secret"; return fail("network error"); }
      return ok("Migrations applied");
    }
    if (args[0] === "deploy") {
      deployCalls += 1;
      return ok("Uploaded blue-shelf\nPublished https://blue-shelf.library.workers.dev");
    }
    if (args[0] === "secret" && args[1] === "put") {
      if (failAt === "secret") { failAt = null; return fail("quota exceeded"); }
      assert.ok(!args.includes("web-secret-value-99"), "secret never passed in argv");
      secretInputs[args[2]!] = ask?.input ?? "";
      return ok("Success");
    }
    if (args[0] === "d1" && args[1] === "execute") {
      if (args.includes(COUNT_PEOPLE)) return ok(JSON.stringify([{ results: [{ n: adminCount }] }]));
      if (args.includes(PANEL_CHANGES)) return ok(JSON.stringify([{ results: [] }]));
      const fileIdx = args.indexOf("--file");
      assert.ok(fileIdx >= 0);
      capturedSql = p.text(args[fileIdx + 1]!);
      adminCount = 1;
      return ok("Executed");
    }
    return fail(`Unexpected: ${args.join(" ")}`);
  };

  // Stop at migrations -> database ID already saved for safe retry.
  let events = await collect(p, { name: "blue-shelf", yes: true }, fake);
  assert.equal(events.at(-1)?.step, "problem");
  assert.equal(p.json<{ database?: string }>("context/cloudflare.json", {}).database, DB_UUID);

  // Stop at secret put -> next retry finishes cleanly.
  events = await collect(p, { yes: true }, fake);
  assert.equal(events.at(-1)?.step, "problem");
  assert.equal((events.at(-1) as Extract<Event, { step: "problem" }>).code, "limit");

  // Retry succeeds, sets secrets via stdin, rebuilds with live URL, and stops at admin form (0 users).
  deployCalls = 0;
  events = await collect(p, { yes: true }, fake);
  const adminEv = events.at(-1) as Extract<Event, { step: "admin" }>;
  assert.equal(adminEv.step, "admin");
  assert.equal(adminEv.address, "https://blue-shelf.library.workers.dev");
  assert.equal(secretInputs["EXTRA_KEY"], "web-secret-value-99");
  assert.ok(secretInputs["BETTER_AUTH_SECRET"]!.length > 20);
  assert.equal(p.config.url, "https://blue-shelf.library.workers.dev");
  assert.ok(deployCalls >= 1);

  // Choosing "later" yields online with panel link, and next visit reports nobody: true.
  events = await collect(p, { later: true }, fake);
  assert.equal(events.at(-1)?.step, "online");
  events = await collect(p, {}, fake);
  const yesAgain = events.at(-1) as Extract<Event, { step: "yes" }>;
  assert.equal(yesAgain.step, "yes");
  assert.equal(yesAgain.nobody, true);

  // Invalid admin email / short password returns to admin step with clear message, no D1 call.
  events = await collect(p, { admin: { email: "not-an-email", password: "longenoughpass" } }, fake);
  assert.equal(events.at(-1)?.step, "admin");
  assert.ok((events.at(-1) as Extract<Event, { step: "admin" }>).wrong);

  events = await collect(p, { admin: { email: "owner@blueshelf.ae", password: "short" } }, fake);
  assert.equal(events.at(-1)?.step, "admin");
  assert.ok((events.at(-1) as Extract<Event, { step: "admin" }>).wrong);

  // Valid admin creates hashed user, removes .vbs/admin.sql, never leaks plaintext password.
  const secretPass = "MySuperSecretPass123!";
  events = await collect(p, { admin: { email: "Owner@BlueShelf.ae", password: secretPass } }, fake);
  const doneEv = events.at(-1) as Extract<Event, { step: "online" }>;
  assert.equal(doneEv.step, "online");
  assert.equal(doneEv.panel, "https://blue-shelf.library.workers.dev/admin");
  assert.equal(doneEv.web, true);
  assert.ok(!p.has(".vbs/admin.sql"), "temporary admin SQL file removed");
  assert.ok(!capturedSql.includes(secretPass), "plaintext password never written to SQL");
  assert.ok(!JSON.stringify(events).includes(secretPass), "plaintext password never in events");
  assert.match(capturedSql, /owner@blueshelf\.ae/);
  assert.match(capturedSql, /WHERE NOT EXISTS \(SELECT 1 FROM user\)/);

  // Verify adminSql hashes match verifyPassword() and own=false sets must_change=1.
  const ownSql = await adminSql(p, "a@b.ae", secretPass, true);
  const tempSql = await adminSql(p, "a@b.ae", secretPass, false);
  const hashMatch = /'credential', '[^']+', '([^']+)'/.exec(ownSql);
  assert.ok(hashMatch, "hash present in SQL");
  assert.equal(await verifyPassword(hashMatch[1]!, secretPass), true);
  assert.match(ownSql, /'admin', 0\b/);
  assert.match(tempSql, /'admin', 1\b/);
});

test("publish: TABLES hook stops a web deploy when the live database has panel changes the project lacks", async (t) => {
  const { p } = library(place(t));
  const calls: string[][] = [];
  let rows: { number: number; name: string }[] = [{ number: 7, name: "0012_panel_7_a1b2c3.sql" }];
  let queryError: string | null = null;
  const fake: Cloud = async (args) => {
    calls.push([...args]);
    if (args[0] === "whoami") return ok(JSON.stringify({ loggedIn: true, accounts: [{ id: ACCT_A, name: "Library" }] }));
    if (args[0] === "d1" && args[1] === "execute") {
      assert.ok(args.includes(PANEL_CHANGES), `unexpected d1 execute: ${args.join(" ")}`);
      if (queryError !== null) return fail(queryError);
      return ok(JSON.stringify([{ results: rows }]));
    }
    return fail(`Unexpected: ${args.join(" ")}`);
  };
  p.save("context/cloudflare.json", { name: "blue-shelf", started: true, database: DB_UUID, address: "https://blue-shelf.library.workers.dev", at: "2026-01-01T00:00:00Z" });

  // One missing panel change -> repair hurdle asking for `vbs pull`; nothing was built or sent.
  let events = await collect(p, { yes: true }, fake);
  const repairEv = events.at(-1);
  assert.equal(repairEv?.step, "repair");
  const hurdles = (repairEv as Extract<Event, { step: "repair" }>).hurdles;
  assert.equal(hurdles.length, 1);
  assert.equal(hurdles[0]!.do, "ask");
  assert.equal(hurdles[0]!.ask, "vbs pull");
  assert.match(hurdles[0]!.says, /changed in the panel once/);
  assert.match(hurdles[0]!.way, /vbs pull/);
  assert.ok(!p.has(SENT), "nothing was built");
  assert.ok(!p.has("dist"), "no dist was made");
  assert.ok(calls.every((c) => c[0] !== "deploy" && c[0] !== "secret" && !(c[0] === "d1" && c[1] === "migrations")), "nothing was sent");

  // Two missing changes are counted in the hurdle.
  rows = [{ number: 7, name: "0012_panel_7_a1b2c3.sql" }, { number: 8, name: "0013_panel_8_d4e5f6.sql" }];
  events = await collect(p, { yes: true }, fake);
  assert.match((events.at(-1) as Extract<Event, { step: "repair" }>).hurdles[0]!.says, /changed in the panel 2 times/);

  // A single pending change was brought in -> the hook lets the deploy go on to the yes question.
  p.write("src/db/migrations/0012_panel_7_a1b2c3.sql", "-- Made in the panel, change 7.\n");
  rows = [{ number: 7, name: "0012_panel_7_a1b2c3.sql" }];
  events = await collect(p, {}, fake);
  assert.equal(events.at(-1)?.step, "yes");

  // A database without the changes table (an older site) is not blocked.
  p.remove("src/db/migrations/0012_panel_7_a1b2c3.sql");
  queryError = "no such table: vbs_changes";
  events = await collect(p, {}, fake);
  assert.equal(events.at(-1)?.step, "yes");

  // Other database errors are not mistaken for an old site: they stop as a problem.
  queryError = "Quota exceeded [code: 10037]";
  events = await collect(p, {}, fake);
  const problemEv = events.at(-1);
  assert.equal(problemEv?.step, "problem");
  assert.equal((problemEv as Extract<Event, { step: "problem" }>).code, "limit");
});

test("deploy: deployHere (terminal) and deployJson (programmatic --confirm handshake)", async (t) => {
  const p = staticSite(place(t));
  let loggedIn = false;
  let deployed = 0;
  const projects = [{ "Project Name": "blue-door-bakery", "Project Domains": "blue-door-bakery.pages.dev" }];
  const fake: Cloud = async (args) => {
    if (args[0] === "whoami") return ok(JSON.stringify(loggedIn ? { loggedIn: true, accounts: [{ id: ACCT_A, name: "One" }, { id: ACCT_B, name: "Two" }] } : { loggedIn: false }));
    if (args[0] === "pages" && args[1] === "project" && args[2] === "list") return ok(JSON.stringify(projects));
    if (args[0] === "pages" && args[1] === "project" && args[2] === "create") return ok(`https://${args[3]}.pages.dev`);
    if (args[0] === "pages" && args[1] === "deploy") { deployed += 1; return ok(`https://1a2b3c4d.${args[args.indexOf("--project-name") + 1]}.pages.dev`); }
    return fail(`Unexpected: ${args.join(" ")}`);
  };

  // deployHere refuses development stage.
  await assert.rejects(() => deployHere(p, { say: () => {}, ask: async () => "yes", report: () => 1, cloud: fake }), (e: unknown) => e instanceof ScootError && e.problem.code === "deploy.stage");

  // Production stage, not logged in -> cloud.account error.
  p.setConfig({ stage: "production" });
  await assert.rejects(() => deployHere(p, { say: () => {}, ask: async () => "yes", report: () => 1, cloud: fake }), (e: unknown) => e instanceof ScootError && e.problem.code === "cloud.account");

  // Logged in with 2 accounts + taken name: canceling at yes sends nothing.
  loggedIn = true;
  const answers1 = ["2", "yes", "no"];
  const lines1: string[] = [];
  const rc1 = await deployHere(p, { say: (s = "") => lines1.push(s), ask: async () => answers1.shift() ?? "", report: () => 1, cloud: fake });
  assert.equal(rc1, 0);
  assert.equal(deployed, 0);
  assert.ok(lines1.some((l) => l.includes("Stopped")));

  // Answering yes deploys and prints online address.
  const answers2 = ["yes", "yes"];
  const lines2: string[] = [];
  const rc2 = await deployHere(p, { say: (s = "") => lines2.push(s), ask: async () => answers2.shift() ?? "", report: () => 1, cloud: fake });
  assert.equal(rc2, 0);
  assert.equal(deployed, 1);
  assert.ok(lines2.some((l) => l.includes("https://blue-door-bakery.pages.dev")));

  // deployJson: --confirm handshake on a fresh static site.
  const p2 = staticSite(place(t), "Cedar Tea");
  deployed = 0;
  let deployedName = "";
  const fake2: Cloud = async (args) => {
    if (args[0] === "whoami") return ok(JSON.stringify({ loggedIn: true, accounts: [{ id: ACCT_A, name: "One" }] }));
    if (args[0] === "pages" && args[1] === "project" && args[2] === "list") return ok("[]");
    if (args[0] === "pages" && args[1] === "project" && args[2] === "create") return ok(`https://${args[3]}.pages.dev`);
    if (args[0] === "pages" && args[1] === "deploy") { deployed += 1; deployedName = args[args.indexOf("--project-name") + 1]!; return ok(`https://1a2b3c4d.${deployedName}.pages.dev`); }
    return fail(`Unexpected: ${args.join(" ")}`);
  };
  const runJson = async (flags: Record<string, string>) => {
    const out: any[] = [];
    const rc = await deployJson(p2, new Map(Object.entries(flags)), { cloud: fake2, write: (line) => out.push(JSON.parse(line)) });
    return { rc, out };
  };

  // Step 1: emits yes + confirm code, deploys nothing.
  const r1 = await runJson({ name: "cedar-tea" });
  assert.equal(r1.rc, 0);
  const confirm1 = r1.out.at(-1).confirm as string;
  assert.equal(r1.out.at(-1).step, "yes");
  assert.match(confirm1, /^[0-9a-f]{24}$/);
  assert.equal(deployed, 0);

  // Wrong confirm code refuses to send and invalidates the old code.
  const rBad = await runJson({ name: "cedar-tea", confirm: "000000000000000000000000" });
  assert.equal(deployed, 0);
  assert.equal(rBad.out.at(-1).step, "yes");
  const confirm2 = rBad.out.at(-1).confirm as string;
  assert.notEqual(confirm2, confirm1);

  // Modifying project invalidates confirm2 (stamp mismatch).
  p2.save("src/data/home/cta.json", { title: "Come by anytime", text: "Open daily.", action: { label: "Back", to: "/" } });
  const rStale = await runJson({ name: "cedar-tea", confirm: confirm2 });
  assert.equal(deployed, 0);
  assert.equal(rStale.out.at(-1).step, "yes");
  const confirm3 = rStale.out.at(-1).confirm as string;

  // Valid confirm deploys the CONFIRMED name even if --name is tampered on the confirm call!
  const rGo = await runJson({ name: "tampered-name", confirm: confirm3 });
  assert.equal(rGo.rc, 0);
  assert.equal(rGo.out.at(-1).step, "online");
  assert.equal(deployed, 1);
  assert.equal(deployedName, "cedar-tea");

  // Reusing confirm3 does not deploy again.
  const rReuse = await runJson({ confirm: confirm3 });
  assert.equal(deployed, 1);
  assert.equal(rReuse.out.at(-1).step, "yes");

  // deployJson --admin reads credentials from stdin and never echoes the password.
  const { p: webP } = library(place(t));
  let sqlSeen = "";
  const fakeWeb: Cloud = async (args) => {
    if (args[0] === "whoami") return ok(JSON.stringify({ loggedIn: true, accounts: [{ id: ACCT_A, name: "Web" }] }));
    if (args[0] === "d1" && args[1] === "execute") {
      if (args.includes(COUNT_PEOPLE)) return ok(JSON.stringify([{ results: [{ n: 0 }] }]));
      if (args.includes(PANEL_CHANGES)) return fail("no such table: vbs_changes");
      sqlSeen = webP.text(args[args.indexOf("--file") + 1]!);
      return ok("Executed");
    }
    return fail(`Unexpected: ${args.join(" ")}`);
  };
  webP.save("context/cloudflare.json", { name: "blue-shelf", started: true, database: DB_UUID, address: "https://blue-shelf.acct.workers.dev", at: "2026-01-01T00:00:00Z" });
  const adminOut: string[] = [];
  const adminPass = "StdinOnlySecretPass1!";
  const rcAdmin = await deployJson(webP, new Map([["admin", "yes"]]), {
    cloud: fakeWeb,
    write: (line) => adminOut.push(line),
    readStdin: () => JSON.stringify({ email: "boss@blueshelf.ae", password: adminPass }),
  });
  assert.equal(rcAdmin, 0);
  assert.equal(JSON.parse(adminOut.at(-1)!).step, "online");
  assert.ok(!adminOut.join("").includes(adminPass), "admin password never echoed");
  assert.ok(!sqlSeen.includes(adminPass), "admin password hashed in SQL");
});

test("publish-desk & dev server: security boundaries, one-time tokens, concurrency, and HTTP flow", async (t) => {
  // Unit tests for pressOf.
  assert.equal(pressOf(null, {}), null);
  assert.equal(pressOf({ press: "exec", cmd: "rm -rf /" }, {}), null);
  assert.equal(pressOf({ press: "account", account: "short" }, {}), null);
  assert.deepEqual(pressOf({ press: "account", account: ACCT_A }, {}), { account: ACCT_A });
  assert.equal(pressOf({ press: "name", name: "x".repeat(81) }, {}), null);
  assert.deepEqual(pressOf({ press: "name", name: "  my-site  ", same: true }, { account: ACCT_A }), { account: ACCT_A, name: "my-site", same: true });
  assert.deepEqual(pressOf({ press: "admin", email: "a@b.ae", password: "secret" }, {}), { admin: { email: "a@b.ae", password: "secret" } });
  assert.equal(pressOf({ press: "admin", email: 123, password: "x" }, {}), null);
  assert.equal(pressOf({ press: "stop" }, {}), "stop");

  // Integration tests over real HTTP against dev().
  const p = staticSite(place(t), "Sunny Desk");
  let gate: (() => void) | null = null;
  let blockDeploy = false;
  let loggedIn = false;
  const fake: Cloud = async (args, ask) => {
    if (args[0] === "whoami") return ok(JSON.stringify(loggedIn ? { loggedIn: true, accounts: [{ id: ACCT_A, name: "Desk" }] } : { loggedIn: false }));
    if (args[0] === "login") {
      ask?.hear?.("Open https://dash.cloudflare.com/oauth2/auth?client_id=desk");
      const stopped = await new Promise<boolean>((done) => {
        const tmr = setTimeout(() => done(false), 2000);
        ask?.signal?.addEventListener("abort", () => { clearTimeout(tmr); done(true); }, { once: true });
      });
      if (stopped) return fail("", "", "stopped");
      loggedIn = true;
      return ok("ok");
    }
    if (args[0] === "pages" && args[1] === "project" && args[2] === "list") return ok("[]");
    if (args[0] === "pages" && args[1] === "project" && args[2] === "create") return ok(`https://${args[3]}.pages.dev`);
    if (args[0] === "pages" && args[1] === "deploy") {
      if (blockDeploy) await new Promise<void>((done) => { gate = done; });
      return ok(`https://1a2b3c4d.${args[args.indexOf("--project-name") + 1]}.pages.dev`);
    }
    return fail(`Unexpected: ${args.join(" ")}`);
  };

  const { server, stop } = await dev(p, 0, () => {}, fake);
  t.after(() => stop());
  const port = (server.address() as AddressInfo).port;
  const origin = `http://127.0.0.1:${port}`;

  // 1. Serves runtime/preview/publish.js cleanly.
  const js = await httpCall(port, "GET", "/__vbs/publish.js", { host: `127.0.0.1:${port}` });
  assert.equal(js.status, 200);
  assert.match(js.body, /export async function open/);

  // 2. Rejects bad Host, proxy headers, cross-site Sec-Fetch-Site, wrong Origin, missing/reused token, bad method, bad route, bad body.
  assert.equal((await httpCall(port, "GET", "/__vbs/publish", { host: "evil.example" })).status, 403);
  for (const h of ["x-forwarded-for", "forwarded", "cf-connecting-ip", "x-real-ip", "via"]) {
    assert.equal((await httpCall(port, "GET", "/__vbs/publish", { host: `127.0.0.1:${port}`, [h]: "1.2.3.4" })).status, 403, h);
  }
  assert.equal((await httpCall(port, "GET", "/__vbs/publish", { host: `127.0.0.1:${port}`, "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await httpCall(port, "GET", "/__vbs/publish", { host: `127.0.0.1:${port}`, origin: "https://evil.example" })).status, 403);
  assert.equal((await httpCall(port, "GET", "/__vbs/publish/other", { host: `127.0.0.1:${port}` })).status, 404);
  assert.equal((await httpCall(port, "PUT", "/__vbs/publish", { host: `127.0.0.1:${port}`, origin })).status, 405);

  const init = await httpCall(port, "GET", "/__vbs/publish", { host: `127.0.0.1:${port}` });
  assert.equal(init.status, 200);
  const { word: w1 } = init.json();
  assert.equal(typeof w1, "string");

  // Missing token -> 403; wrong origin -> 403.
  assert.equal((await httpCall(port, "POST", "/__vbs/publish", { host: `127.0.0.1:${port}`, origin }, '{"press":"start"}')).status, 403);
  assert.equal((await httpCall(port, "POST", "/__vbs/publish", { host: `127.0.0.1:${port}`, origin: "https://evil.example", "x-vbs-word": w1 }, '{"press":"start"}')).status, 403);

  // Invalid JSON consumes token and returns 400; reusing that same token returns 403.
  assert.equal((await httpCall(port, "POST", "/__vbs/publish", { host: `127.0.0.1:${port}`, origin, "x-vbs-word": w1 }, "not-json")).status, 400);
  assert.equal((await httpCall(port, "POST", "/__vbs/publish", { host: `127.0.0.1:${port}`, origin, "x-vbs-word": w1 }, '{"press":"start"}')).status, 403);

  const pollUntilIdle = async (): Promise<any> => {
    for (let i = 0; i < 100; i += 1) {
      const r = (await httpCall(port, "GET", "/__vbs/publish", { host: `127.0.0.1:${port}` })).json();
      if (!r.busy) return r;
      await new Promise((d) => setTimeout(d, 20));
    }
    throw new Error("Timed out waiting for desk");
  };
  const postPress = async (word: string, payload: unknown) =>
    httpCall(port, "POST", "/__vbs/publish", { host: `127.0.0.1:${port}`, origin, "content-type": "application/json", "x-vbs-word": word }, JSON.stringify(payload));

  // 3. Sign-in wait + stop over HTTP desk.
  const s0 = (await httpCall(port, "GET", "/__vbs/publish", { host: `127.0.0.1:${port}` })).json();
  assert.equal((await postPress(s0.word, { press: "start" })).status, 200);
  const atAccount = await pollUntilIdle();
  assert.equal(atAccount.state.step, "account");

  const signRes = await postPress(atAccount.word, { press: "signIn" });
  assert.equal(signRes.status, 200);
  let waitingSnap = signRes.json();
  for (let i = 0; i < 40 && waitingSnap.state?.step !== "waiting"; i += 1) {
    await new Promise((d) => setTimeout(d, 15));
    waitingSnap = (await httpCall(port, "GET", "/__vbs/publish", { host: `127.0.0.1:${port}` })).json();
  }
  assert.equal(waitingSnap.state.step, "waiting");
  assert.equal((await postPress(waitingSnap.word, { press: "stop" })).status, 200);
  const afterStop = await pollUntilIdle();
  assert.equal(afterStop.state.step, "account");

  // 4. Full desk flow once signed in: start -> name -> yes (with concurrent 409 check) -> online.
  loggedIn = true;
  const fresh = (await httpCall(port, "GET", "/__vbs/publish", { host: `127.0.0.1:${port}` })).json();
  assert.equal((await postPress(fresh.word, { press: "start" })).status, 200);
  const atName = await pollUntilIdle();
  assert.equal(atName.state.step, "name");
  assert.equal(atName.state.name, "sunny-desk");

  assert.equal((await postPress(atName.word, { press: "name", name: "sunny-desk", same: false })).status, 200);
  const atYes = await pollUntilIdle();
  assert.equal(atYes.state.step, "yes");

  blockDeploy = true;
  const started = await postPress(atYes.word, { press: "yes" });
  assert.equal(started.status, 200);
  const wordWhileBusy = started.json().word as string;
  // Second concurrent run is rejected with 409!
  const second = await postPress(wordWhileBusy, { press: "start" });
  assert.equal(second.status, 409);

  // Release the blocked deploy and wait for online.
  while (gate === null) await new Promise((d) => setTimeout(d, 10));
  (gate as () => void)();
  const atOnline = await pollUntilIdle();
  assert.equal(atOnline.state.step, "online");
  assert.equal(atOnline.state.address, "https://sunny-desk.pages.dev");
  assert.equal(atOnline.online.address, "https://sunny-desk.pages.dev");

  const triesRes = (await httpCall(port, "GET", "/__vbs/tries?page=home", { host: `127.0.0.1:${port}` })).json();
  assert.equal(triesRes.online.address, "https://sunny-desk.pages.dev");
});

test("model isolation: models have no way to publish via MCP or vbs next, and docs state so", async (t) => {
  const names = toolList().map((x) => x.name);
  for (const name of names) assert.doesNotMatch(name, /deploy|publish|cloud|wrangler/i);

  const { p } = library(place(t));
  for (const forbidden of ["scoot_deploy", "scoot_publish", "deploy", "publish"]) {
    const res = await use(p, forbidden, {});
    assert.equal(res.failed, true);
    assert.match(res.text, /no tool/i);
  }

  const nextText = new Guide(p).next();
  assert.match(nextText, /only a person can publish/i);
  assert.doesNotMatch(nextText, /vbs deploy/);

  const pubHelp = help("publish");
  const depHelp = help("deploy");
  assert.match(pubHelp, /only a person can publish/i);
  assert.match(depHelp, /only a person can publish/i);
  assert.ok(!PUBLISH.some(([text]) => text.startsWith("6.")), "old step 6 is gone");
  assert.equal(isLast({ step: "looking", says: "x" }), false);
  assert.equal(isLast({ step: "waiting", link: null }), false);
  assert.equal(isLast({ step: "working", steps: ["a"], now: 0 }), false);
  assert.equal(isLast({ step: "online", address: "https://a.pages.dev", at: "2026-01-01T00:00:00Z", panel: null, web: false, first: true }), true);
});

test("publish: unread legal pages stop before any Cloudflare call and proceed once both are confirmed", async (t) => {
  const p = staticSite(place(t), "Quiet Cedar");
  p.setConfig({ privacy: "clean", terms: "clean" });
  p.write(wordsFile("privacy"), draftFile(p, "privacy"));
  p.write(wordsFile("terms"), draftFile(p, "terms"));
  assert.deepEqual(unread(p), ["privacy", "terms"]);

  let cloudCalls = 0;
  const fake: Cloud = async (args) => {
    cloudCalls += 1;
    if (args[0] === "whoami") return ok(JSON.stringify({ loggedIn: true, accounts: [{ id: ACCT_A, name: "Cedar" }] }));
    if (args[0] === "pages" && args[1] === "project" && args[2] === "list") return ok("[]");
    if (args[0] === "pages" && args[1] === "project" && args[2] === "create") return ok(`https://${args[3]}.pages.dev`);
    if (args[0] === "pages" && args[1] === "deploy") return ok(`https://1a2b3c4d.${args[args.indexOf("--project-name") + 1]}.pages.dev`);
    return fail(`Unexpected: ${args.join(" ")}`);
  };

  // Both unread: stops immediately with zero Cloudflare calls.
  let events = await collect(p, { name: "quiet-cedar", yes: true }, fake);
  assert.equal(cloudCalls, 0, "no Cloudflare call before legal pages are confirmed");
  assert.equal(events.at(-1)?.step, "repair");
  assert.match((events.at(-1) as Extract<Event, { step: "repair" }>).hurdles[0]!.says, /privacy and the terms/i);

  // Confirming only privacy still stops with zero Cloudflare calls.
  markRead(p, "privacy", "terminal", stampOfLegal(p, "privacy"));
  assert.deepEqual(unread(p), ["terms"]);
  events = await collect(p, { name: "quiet-cedar", yes: true }, fake);
  assert.equal(cloudCalls, 0, "still no Cloudflare call while terms is unread");
  assert.equal(events.at(-1)?.step, "repair");
  assert.match((events.at(-1) as Extract<Event, { step: "repair" }>).hurdles[0]!.says, /terms/i);

  // Confirming terms as well lets publish proceed cleanly.
  markRead(p, "terms", "preview", stampOfLegal(p, "terms"));
  assert.deepEqual(unread(p), []);
  events = await collect(p, { name: "quiet-cedar", yes: true }, fake);
  assert.ok(cloudCalls > 0);
  assert.equal(events.at(-1)?.step, "online");
  assert.equal((events.at(-1) as Extract<Event, { step: "online" }>).address, "https://quiet-cedar.pages.dev");
});
