// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { ScootError, choose } from "../errors.ts";
import { isObject, readAnswer, type Json } from "../schema.ts";

// Small helpers that read an answer and build the shapes of questions.

export const listSchema = (key: string, properties: Json, max: number, none = false): Json => ({ type: "object", properties: { [key]: { type: "array", minItems: none ? 0 : 1, maxItems: max, items: { type: "object", properties, required: Object.keys(properties), additionalProperties: false } } }, required: [key], additionalProperties: false });
export const short = (maxLength: number, minLength = 1): Json => ({ type: "string", minLength, maxLength });

const readJson = (text: string): unknown => { try { return JSON.parse(text); } catch { return readAnswer(text); } };

/** "2", "2.", "warm", "I choose warm" and {"choice": 2} all mean the same. */
export function pick(answer: string, all: readonly string[], what: string): string {
  let text = answer.trim();
  if (/^\s*[{["]/.test(text)) { const v = readJson(text); text = String(isObject(v) ? Object.values(v)[0] : Array.isArray(v) ? v[0] : v); }
  const number = /^\D{0,12}?(\d+)\b/.exec(text)?.[1];
  if (number !== undefined && all[Number(number) - 1] !== undefined) return all[Number(number) - 1]!;
  const named = all.filter((x) => new RegExp(`\\b${x}\\b`, "i").test(text));
  return named.length === 1 ? named[0]! : choose(text.slice(0, 40), all, what);
}

export const menu = (items: Record<string, string>): string => Object.entries(items).map(([k, says], i) => `${i + 1}. ${k}: ${says}`).join("\n");
export const an = (word: string): string => `${/^[aeio]|^u(?!s|ni)/i.test(word) ? "an" : "a"} ${word}`;
export const listOf = (answer: string, key: string): unknown[] => { const v = readAnswer(answer); const list = Array.isArray(v) ? v : isObject(v) ? v[key] : undefined; if (!Array.isArray(list)) throw new ScootError("answer.shape", `The answer has no list "${key}".`, `Send {"${key}": [ … ]}.`); return list; };
