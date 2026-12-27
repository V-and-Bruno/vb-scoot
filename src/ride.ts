// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { ScootError } from "./errors.ts";
import type { Guide } from "./guide.ts";
import type { Json } from "./schema.ts";

// Let a model on this computer answer the questions, without any other program. Every question starts a new, short
// conversation, so the model needs no memory: a context of 8,000 tokens is enough.

const SYSTEM = "You help build a website by answering one question at a time. Answer ONLY in the form the question asks for: no explanations, no code fences. Use only facts the user gave. Never invent numbers, names, prices or quotes.";
interface Message { role: "system" | "user" | "assistant"; content: string }
export interface Ride { base: string; model: string | null; maxTokens: number }

async function ask(ride: Ride, messages: Message[], schema: Json | null, heat: number, waited = 0, dropped = 0, thinking = true): Promise<string> {
  let answer: Response;
  try {
    answer = await fetch(`${ride.base}/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...(ride.model === null ? {} : { model: ride.model }), messages, temperature: heat, ...(schema === null ? {} : { response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema } } }), max_tokens: ride.maxTokens, stream: false, ...(thinking ? { chat_template_kwargs: { enable_thinking: false } } : {}) }), signal: AbortSignal.timeout(600_000) });
  } catch (e) {
    // A single dropped connection is no reason to give up a long ride.
    if (dropped < 4) { await new Promise((done) => setTimeout(done, 2000)); return ask(ride, messages, schema, heat, waited, dropped + 1, thinking); }
    throw new ScootError("ride.model", "The model does not answer.", "Start it first, then try again.", { where: ride.base, why: (e as Error).message });
  }
  // A model that is still loading says 503. Wait for it, at most five minutes.
  if (answer.status === 503 && waited < 300) { await new Promise((done) => setTimeout(done, 3000)); return ask(ride, messages, schema, heat, waited + 3, dropped, thinking); }
  if (answer.status === 400) {
    // Some model servers cannot enforce a shape. Then the checks alone have to do.
    if (schema !== null) return ask(ride, messages, null, heat, waited, dropped, thinking);
    // Some reject unknown keys such as chat_template_kwargs.
    if (thinking) return ask(ride, messages, schema, heat, waited, dropped, false);
  }
  if (!answer.ok) throw new ScootError("ride.model", `The model answered with an error (${answer.status}).`, "Look at the window of the model.", { where: ride.base, why: (await answer.text()).slice(0, 200) });
  const body = (await answer.json()) as { choices?: { message?: { content?: unknown } }[] };
  const text = body.choices?.[0]?.message?.content;
  if (typeof text !== "string") throw new ScootError("ride.answer", "The model sent an answer without text.", "Try again, or use another model.");
  return text.replace(/^[\s\S]*<\/think>/, "").trim();
}
export function localBase(address: string): string {
  const url = new URL(/^\w+:\/\//.test(address) ? address : `http://${address}`);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new ScootError("ride.place", "This model is not on this computer.", "Use an address such as http://localhost:8080. What the user said stays on this computer that way.");
  return `${url.origin}${url.pathname.replace(/\/$/, "").replace(/\/chat\/completions$/, "") || "/v1"}`;
}
/** @returns how each step went */
export async function rideAlong(guide: Guide, ride: Ride, tries: number, tellStep: (step: string, turn: number, ok: boolean, answer: string, said: string) => void): Promise<{ stuck: string | null; steps: number; retries: number }> {
  let steps = 0, retries = 0;
  for (;;) {
    const step = guide.current;
    if (step === null) return { stuck: null, steps, retries };
    if (step.id === "about" && guide.p.notes.trim().length >= 40) { guide.answer("done"); continue; }
    if (step.id === "about") throw new ScootError("ride.about", "First say what the site is for.", "Answer the first question yourself.", { run: "vbs next" });
    if (step.id === "pictures") { guide.answer("done"); continue; }
    // Only the user knows this. The doctor tells them that it is missing.
    if (step.id === "contact") { guide.answer("none"); continue; }
    if (step.id === "details") { guide.answer("none"); continue; }
    if (step.id === "logo") { guide.answer("none"); continue; }
    const question: Message[] = [{ role: "system", content: SYSTEM }, { role: "user", content: guide.next().replace(/\n\nSend it with: vbs answer[\s\S]*$/, "") }];
    let messages = question;
    let done = false;
    for (let turn = 1; turn <= tries && !done; turn += 1) {
      const answer = await ask(ride, messages, step.schema?.() ?? null, turn === 1 ? 0.2 : 0.7);
      const result = guide.answer(answer);
      done = result.ok;
      tellStep(step.title, turn, done, answer, result.text);
      if (!done) { retries += 1; // Seeing its own words again, a model writes them again.
        messages = /section\.repeat/.test(result.text) ? [...question.slice(0, -1), { role: "user", content: `${question.at(-1)!.content}\n\n${result.text.match(/^What:.*$/m)?.[0] ?? ""}\n${result.text.match(/^Next:.*$/m)?.[0] ?? ""}` }] : /text\.alphabet/.test(result.text) ? [...question.slice(0, -1), { role: "user", content: `${question.at(-1)!.content}\n\nUse only the letters of the user's own language.` }] : [...question, { role: "assistant", content: answer }, { role: "user", content: `${result.text}\n\nSend the whole corrected answer.` }]; }
    }
    if (!done) {
      // A section that will not work is left out: a smaller site is better than none.
      if (step.id.startsWith("section:") && guide.answer("drop").ok) { tellStep(step.title, 0, true, "drop", "left out"); continue; }
      return { stuck: step.id, steps, retries };
    }
    steps += 1;
  }
}
