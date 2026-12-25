// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { ScootError } from "./errors.ts";

/**
 * A .scoot file is a page part: imports and values between two --- lines, then HTML with {values}.
 * It becomes one function component. Line numbers stay the same, so errors point to the right place.
 */
export function compileScoot(source: string, file: string): string {
  const lines = source.replaceAll("\r\n", "\n").split("\n");
  if (lines[0]?.trim() !== "---") throw new ScootError("scoot.start", `${file} must start with a line of three dashes.`, 'Write "---", then imports and values, then "---", then the HTML.', { where: `${file}:1` });
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === "---");
  if (end < 0) throw new ScootError("scoot.end", `The second --- line is missing in ${file}.`, 'Close the part with the imports and values with a line "---".', { where: `${file}:1` });
  const script = lines.findIndex((l, i) => i > end && /<script(?![^>]*(?:\bsrc=|ld\+json))/.test(l));
  if (script >= 0) throw new ScootError("scoot.script", "A script is written inside the page.", "Move it to src/helpers/functions/static/ and import it there.", { where: `${file}:${script + 1}`, why: "Scripts inside a page are blocked in the browser by the security rules." });
  let last = 0;
  for (let i = 1; i < end; i += 1) if (/^\s*import\b/.test(lines[i]!)) { while (i < end - 1 && !/["'];?\s*$/.test(lines[i]!)) i += 1; last = i; }
  const out = [...lines];
  out[0] = "/** @jsxImportSource vb-scoot/jsx */";
  out[last] += " export default function ScootPage(props: any) {";
  out[end] = "return (<>";
  const body = out.slice(end + 1).join("\n").replace(/<!--([\s\S]*?)-->/g, (_, text: string) => `{/*${text}*/}`);
  return `${out.slice(0, end + 1).join("\n")}\n${body}</>); } ScootPage.scoot = true;`;
}
