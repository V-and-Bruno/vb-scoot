// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { and, count, eq, gt, lt, ne } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { getCookie, deleteCookie, setCookie } from "hono/cookie";
import { sign, verify } from "hono/jwt";
import type { Context } from "hono";
import type { Config, Layer } from "../src/spec.ts";
import * as own from "./tables.ts";
import { hashPassword, verifyPassword } from "./password.ts";

export type Db = DrizzleD1Database<Record<string, unknown>>;
export interface Person { id: string; name: string; email: string; role: Exclude<Layer, "guest">; mustChange: boolean }
const DAY = 86_400;
const COOKIE = "vbs_token";
const isSafe = (c: Context): boolean => new URL(c.req.url).protocol === "https:";

function secretOf(c: Context): string {
  const secret = c.env.BETTER_AUTH_SECRET as string | undefined;
  if (!secret || secret.length < 32) throw new Error("The secret BETTER_AUTH_SECRET is missing. Run: vbs secret make BETTER_AUTH_SECRET");
  return secret;
}

const better = (c: Context, db: Db, config: Config) => betterAuth({
  baseURL: new URL(c.req.url).origin, basePath: "/admin/auth", secret: secretOf(c), telemetry: { enabled: false },
  database: drizzleAdapter(db, { provider: "sqlite", schema: own }),
  emailAndPassword: { enabled: true, disableSignUp: true, password: { hash: (p) => hashPassword(p, config.hash), verify: ({ hash, password }) => verifyPassword(hash, password) } },
  session: { expiresIn: 7 * DAY, updateAge: DAY },
  user: { additionalFields: { role: { type: "string", input: false }, mustChange: { type: "boolean", input: false } } },
  rateLimit: { enabled: false },
});

/** At most `max` tries in `minutes`; kept in the database because a Worker remembers nothing. */
export async function tooMany(db: Db, key: string, max: number, minutes: number): Promise<boolean> {
  const now = Date.now();
  const since = now - minutes * 60_000;
  const [row] = await db.select({ n: count() }).from(own.hits).where(and(eq(own.hits.key, key), gt(own.hits.at, since)));
  if ((row?.n ?? 0) >= max) return true;
  await db.batch([db.insert(own.hits).values({ key, at: now }), db.delete(own.hits).where(lt(own.hits.at, now - DAY * 1000))]);
  return false;
}
export const address = (c: Context): string => c.req.header("cf-connecting-ip") ?? "local";

const person = (row: typeof own.user.$inferSelect): Person => ({ id: row.id, name: row.name, email: row.email, role: row.role === "admin" ? "admin" : "employee", mustChange: row.mustChange });

/** @returns who is asking, or null */
export async function whoIs(c: Context, db: Db, config: Config): Promise<Person | null> {
  if (!c.req.header("cookie")) return null;
  let id: string | undefined;
  let issued = 0;
  if (config.auth === "jwt") {
    const token = getCookie(c, COOKIE);
    if (token === undefined) return null;
    try {
      const claims = await verify(token, secretOf(c), "HS256");
      id = String(claims["sub"]);
      issued = Number(claims["v"]);
    } catch { return null; }
  } else {
    id = (await better(c, db, config).api.getSession({ headers: c.req.raw.headers }))?.user.id;
  }
  if (id === undefined) return null;
  const [row] = await db.select().from(own.user).where(eq(own.user.id, id));
  // A changed password or role ends the tokens that were given out before it.
  if (row === undefined || (config.auth === "jwt" && row.updatedAt.getTime() !== issued)) return null;
  return person(row);
}

/** @returns null after signing in, or what to tell the person */
export async function signIn(c: Context, db: Db, config: Config, email: string, password: string): Promise<string | null> {
  const mail = email.trim().toLowerCase();
  if (await tooMany(db, `login:${address(c)}:${mail}`, 8, 15)) return "Too many tries. Wait 15 minutes and try again.";
  const wrong = "The email or the password is not right.";
  if (config.auth === "better-auth") {
    const answer = await better(c, db, config).api.signInEmail({ body: { email: mail, password }, headers: c.req.raw.headers, asResponse: true });
    if (!answer.ok) return wrong;
    for (const cookie of answer.headers.getSetCookie()) c.header("set-cookie", cookie, { append: true });
    return null;
  }
  const [row] = await db.select().from(own.user).innerJoin(own.account, eq(own.account.userId, own.user.id)).where(eq(own.user.email, mail));
  // The same work is done for an unknown email, so the time it takes gives nothing away.
  const good = await verifyPassword(row?.account.password ?? `${"0".repeat(32)}:${"0".repeat(128)}`, password);
  if (row === undefined || !good) return wrong;
  await giveToken(c, row.user.id, row.user.updatedAt);
  return null;
}
async function giveToken(c: Context, id: string, version: Date): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  setCookie(c, COOKIE, await sign({ sub: id, v: version.getTime(), iat: now, exp: now + 7 * DAY }, secretOf(c), "HS256"), { httpOnly: true, secure: isSafe(c), sameSite: "Lax", path: "/", maxAge: 7 * DAY });
}
export async function signOut(c: Context, db: Db, config: Config): Promise<void> {
  if (config.auth === "jwt") return void deleteCookie(c, COOKIE, { path: "/" });
  const answer = await better(c, db, config).api.signOut({ headers: c.req.raw.headers, asResponse: true });
  for (const cookie of answer.headers.getSetCookie()) c.header("set-cookie", cookie, { append: true });
}

export async function addPerson(db: Db, config: Config, p: { name: string; email: string; role: Person["role"]; password: string }): Promise<string> {
  const now = new Date();
  const id = crypto.randomUUID();
  await db.batch([
    db.insert(own.user).values({ id, name: p.name, email: p.email.trim().toLowerCase(), role: p.role, mustChange: true, createdAt: now, updatedAt: now }),
    db.insert(own.account).values({ id: crypto.randomUUID(), accountId: id, providerId: "credential", userId: id, password: await hashPassword(p.password, config.hash), createdAt: now, updatedAt: now }),
  ]);
  return id;
}
/** Sets a password and ends every session of that person. */
export async function setPassword(c: Context, db: Db, config: Config, id: string, password: string, mustChange: boolean): Promise<void> {
  const now = new Date();
  await db.batch([
    db.update(own.account).set({ password: await hashPassword(password, config.hash), updatedAt: now }).where(eq(own.account.userId, id)),
    db.update(own.user).set({ mustChange, updatedAt: now }).where(eq(own.user.id, id)),
    db.delete(own.session).where(eq(own.session.userId, id)),
  ]);
  if (!mustChange && config.auth === "jwt") await giveToken(c, id, now);
}
export async function checkPassword(db: Db, id: string, password: string): Promise<boolean> {
  const [row] = await db.select().from(own.account).where(eq(own.account.userId, id));
  return verifyPassword(row?.password ?? "", password);
}
export async function otherAdmins(db: Db, id: string): Promise<number> {
  const [row] = await db.select({ n: count() }).from(own.user).where(and(eq(own.user.role, "admin"), ne(own.user.id, id)));
  return row?.n ?? 0;
}
