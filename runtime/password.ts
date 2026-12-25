// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { randomBytes, scrypt as run, timingSafeEqual } from "node:crypto";
import { argon2id } from "@noble/hashes/argon2.js";

// scrypt is Better Auth's own way and uses Cloudflare's built-in code: about 90 ms a check where Argon2id takes about 155 ms.
const N = 16384, r = 16;
const scrypt = (password: string, salt: string): Promise<Buffer> => new Promise((done, fail) => run(password.normalize("NFKC"), salt, 64, { N, r, p: 1, maxmem: 256 * N * r }, (e, key) => (e ? fail(e) : done(key as Buffer))));
const argon = (password: string, salt: string): Buffer => Buffer.from(argon2id(password.normalize("NFKC"), Buffer.from(salt, "hex"), { m: 19456, t: 2, p: 1 }));

export async function hashPassword(password: string, how: "scrypt" | "argon2id" = "scrypt"): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  return how === "argon2id" ? `argon2id:${salt}:${argon(password, salt).toString("hex")}` : `${salt}:${(await scrypt(password, salt)).toString("hex")}`;
}
/** Reads both kinds, so a site can change its mind without locking anyone out. */
export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  const parts = hash.split(":");
  const [salt, key] = parts.slice(-2);
  if (!salt || !key) return false;
  const made = parts[0] === "argon2id" ? argon(password, salt) : await scrypt(password, salt);
  const kept = Buffer.from(key, "hex");
  return kept.length === made.length && timingSafeEqual(kept, made);
}
