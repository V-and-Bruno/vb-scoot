// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { ScootError } from "./errors.ts";
import { RESPONSIBLE, gaps, isRead, legalOf, stampOfLegal, wordsFile } from "./legal.ts";
import type { Project } from "./project.ts";

// The box at the end of the privacy page and the terms, in the preview only. The owner reads the page, types the name of the
// business, and confirms. The button waits until the end of the page was on the screen.

const bare = (x: string): string => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
/** The name is typed by hand, so nobody confirms by pressing Enter once too often. */
export function sameName(p: Project, typed: string): void {
  if (bare(typed) === "" || bare(typed) !== bare(p.brand.name)) throw new ScootError("confirm.name", "This is not the name of the business.", `Type it as it stands on the site: ${p.brand.name}`);
}
export const legalDesk = (p: Project): string => `(() => {
  const all = ${JSON.stringify(Object.fromEntries(legalOf(p).map((n) => [n, { stamp: stampOfLegal(p, n), gaps: gaps(p, n), read: isRead(p, n), file: wordsFile(n) }]))).replace(/</g, "\\u003c")}, name = document.currentScript.dataset.page, now = all[name], main = document.querySelector("main");
  if (!now || !main) return;
  const host = main.appendChild(document.createElement("div")), root = host.attachShadow({ mode: "open" });
  root.innerHTML = '<style>:host{display:block;padding:0 1rem 4rem}section{max-width:44rem;margin:0 auto;padding:1.5rem;border-radius:12px;background:#14161a;color:#f1f2f4;font:16px/1.6 system-ui}h2{margin:0;font-size:1.25rem}p,ul{margin:.75rem 0 0}ul{padding-left:1.25rem}code{overflow-wrap:anywhere;color:#c9b8ff}label{display:block;margin-top:1rem;font-weight:600}input{box-sizing:border-box;width:100%;min-height:44px;margin-top:.5rem;padding:0 .75rem;border:1px solid #8a8f9a;border-radius:8px;background:#fff;color:#14161a;font:inherit}button{min-height:44px;margin-top:1rem;padding:0 1.25rem;border:0;border-radius:8px;background:#a58bff;color:#14161a;font:600 16px system-ui;cursor:pointer}button:disabled{background:#4a4e57;color:#c9ccd3;cursor:default}:focus-visible{outline:3px solid #fff;outline-offset:2px}</style><section aria-labelledby="t"><h2 id="t"></h2><p id="why"></p><div id="more"><p id="lack"></p><ul id="gaps"></ul><p>The words are in <code id="file"></code></p><form><label for="signed">I am the owner and have read all of this page. Name of the business:</label><input id="signed" autocomplete="off"><button disabled>Read to the end first</button></form></div><p id="says" role="status"></p></section>';
  const $ = (q) => root.querySelector(q), button = $("button");
  const done = () => { $("#t").textContent = "You have read and confirmed this page"; $("#why").textContent = "When its words change, or what the site does, you are asked again."; $("#more").hidden = true; };
  $("#t").textContent = "Only you see this: please read this page";
  $("#why").textContent = ${JSON.stringify(`${RESPONSIBLE} The real site cannot be made before you confirm.`)};
  $("#lack").textContent = now.gaps.length ? "What the framework cannot know. Add it where it applies to you:" : "";
  for (const x of now.gaps) $("#gaps").appendChild(document.createElement("li")).textContent = x;
  $("#file").textContent = now.file;
  if (now.read) done();
  // Every part has to be on the screen once, not only the last one, and none of them folded away.
  if (!now.read) for (const x of main.querySelectorAll("details")) x.open = true;
  const left = new Set(main.querySelectorAll('[id^="part-"]'));
  const watch = new IntersectionObserver((seen) => { for (const x of seen) if (x.isIntersecting) { left.delete(x.target); watch.unobserve(x.target); } if (left.size === 0) { button.disabled = false; button.textContent = "I have read it and it is right"; } }, { threshold: 0.2 });
  for (const x of left) watch.observe(x);
  $("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!e.isTrusted || button.disabled) return;
    const answer = await fetch("/__vbs/legal", { method: "POST", body: JSON.stringify({ name, stamp: now.stamp, signed: $("#signed").value }) });
    if (answer.ok) { done(); $("#says").textContent = "Saved."; } else $("#says").textContent = (await answer.json()).error;
  });
})();
`;
