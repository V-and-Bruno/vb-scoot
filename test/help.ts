// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { EventEmitter } from "node:events";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newProject } from "../src/new.ts";
import { Guide } from "../src/guide.ts";
import { Project } from "../src/project.ts";

EventEmitter.defaultMaxListeners = 40;
/** A folder of its own, removed when the whole file is over: by then every database in it is closed. */
export function place(_t: unknown): string {
  const dir = mkdtempSync(join(tmpdir(), "scoot-"));
  process.on("exit", () => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return join(dir, "site");
}
export const NOTES = "Our library is called Blue Shelf, in Ajman. Readers borrow books and ask questions. Staff add books and write down loans. Email hello@blueshelf.ae, phone +971 50 123 4567. Joining costs AED 90 a year.";
export function must(g: Guide, answer: unknown): string {
  const step = g.current?.id;
  const turn = g.answer(typeof answer === "string" ? answer : JSON.stringify(answer));
  if (!turn.ok) throw new Error(`${step}: ${turn.text}`);
  return turn.text;
}
const finished = new Map<number, string>();
/** A finished library app, made only by answering questions. Made once for each file, then copied. */
export function library(dir: string, auth: 1 | 2 = 1): { p: Project; g: Guide } {
  if (!finished.has(auth)) { const first = place(null); make(first, auth); finished.set(auth, first); }
  cpSync(finished.get(auth)!, dir, { recursive: true });
  const p = new Project(dir);
  return { p, g: new Guide(p) };
}
export function make(dir: string, auth: 1 | 2): void {
  const p = newProject(dir, "blank", false);
  const g = new Guide(p);
  must(g, NOTES); must(g, "2");
  must(g, { name: "Blue Shelf", tagline: "Books for everyone", description: "A small library in Ajman where everyone can borrow a book.", email: "hello@blueshelf.ae" });
  must(g, "fresh"); must(g, "mint"); must(g, "2"); must(g, "2"); must(g, "1"); must(g, "1"); must(g, "light"); must(g, "2"); must(g, String(auth));
  must(g, { tables: [{ name: "book", says: "A book that can be borrowed." }, { name: "loans", says: "One time a reader borrowed a book." }, { name: "questions", says: "A question from a reader." }] });
  must(g, "2. book"); must(g, "2, 3");
  must(g, { fields: [{ name: "title", type: "string", required: true }, { name: "pages", type: "int", required: false }, { name: "state", type: "enum", values: ["in", "out"], required: true }], employees: "edit" });
  must(g, "2");
  must(g, { fields: [{ name: "reader", type: "string", required: true }, { name: "due_on", type: "date", required: true }, { name: "book", type: "string" }], employees: "read" });
  must(g, { fields: [{ name: "email", type: "email", required: true }, { name: "question", type: "text", required: true }], employees: "nothing" });
  must(g, "done");
  must(g, { pages: [{ name: "home", title: "Blue Shelf library", description: "A small library in Ajman where everyone can borrow a book and ask us anything.", access: "guest" }, { name: "team", title: "For our staff", description: "The list of loans, only for people who work in the library, with all the dates.", access: "employee" }] });
  // What the user did not say is asked once, for all pages together.
  if (g.current?.id === "details") must(g, "none");
  must(g, "hero, records, form"); must(g, "center");
  must(g, { title: "Borrow a book today", text: "Come in, look around and take a story home.", action: { label: "Ask us", to: "/#form" } });
  must(g, { title: "Our books", table: "books", columns: ["title", "state"] });
  must(g, { title: "Ask us", table: "questions", columns: ["email", "loan_id"], button: "Send", thanks: "Thank you. We will answer soon." });
  must(g, "records");
  must(g, { title: "Loans", table: "loans", columns: ["reader", "book_id", "due_on"], style: "table" });
  must(g, "none"); must(g, "none");
}
