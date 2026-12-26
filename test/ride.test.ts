// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { localBase, rideAlong } from "../src/ride.ts";
import { library, place } from "./help.ts";

test("a local model server that rejects chat_template_kwargs still rides along", async (t) => {
  const { g } = library(place(t));
  const seen: Record<string, unknown>[] = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      const sent = JSON.parse(body);
      seen.push(sent);
      if ("chat_template_kwargs" in sent) { res.statusCode = 400; res.end("unknown field chat_template_kwargs"); return; }
      res.end(JSON.stringify({ choices: [{ message: { content: "bold" } }] }));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  g.go("look");
  const base = localBase(`localhost:${(server.address() as AddressInfo).port}`).replace("localhost", "127.0.0.1");
  const ended = await rideAlong(g, { base, model: null, maxTokens: 500 }, 4, () => {});
  assert.deepEqual([ended.stuck, ended.steps, ended.retries, g.p.config.look], [null, 1, 0, "bold"]);
  assert.equal(seen.length, 2);
  assert.ok("chat_template_kwargs" in seen[0]!, "first try sends chat_template_kwargs");
  assert.ok(!("chat_template_kwargs" in seen[1]!), "retry drops it");
});

test("a local model server that rejects both schema and chat_template_kwargs still answers", async (t) => {
  const { p, g } = library(place(t));
  const all = g.steps.map((step) => step.id);
  p.save("context/guide.json", { at: "brand", done: all.filter((id) => id !== "brand") });
  const seen: Record<string, unknown>[] = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      const sent = JSON.parse(body);
      seen.push(sent);
      if ("response_format" in sent || "chat_template_kwargs" in sent) { res.statusCode = 400; res.end("unknown field"); return; }
      const brand = { name: "Blue Shelf", tagline: "Books for everyone", description: "A small library in Ajman." };
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(brand) } }] }));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const base = localBase(`localhost:${(server.address() as AddressInfo).port}`).replace("localhost", "127.0.0.1");
  const ended = await rideAlong(g, { base, model: null, maxTokens: 500 }, 4, () => {});
  assert.deepEqual([ended.stuck, ended.steps, ended.retries], [null, 1, 0]);
  assert.equal(p.brand.name, "Blue Shelf");
  assert.equal(seen.length, 3);
  assert.deepEqual(Object.keys(seen[0]!).filter((k) => ["response_format", "chat_template_kwargs"].includes(k)).sort(), ["chat_template_kwargs", "response_format"]);
  assert.deepEqual(Object.keys(seen[1]!).filter((k) => ["response_format", "chat_template_kwargs"].includes(k)), ["chat_template_kwargs"], "schema is dropped first");
  assert.deepEqual(Object.keys(seen[2]!).filter((k) => ["response_format", "chat_template_kwargs"].includes(k)), [], "then chat_template_kwargs");
});
