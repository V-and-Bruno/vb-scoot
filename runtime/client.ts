// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { onView } from "@/helpers/hooks/onView";
import { numberUp } from "@/helpers/hooks/numberUp";
// The only script visitors load. Pages work without it.
declare global { interface Window { dataLayer?: unknown[] } }
const script = document.currentScript as HTMLScriptElement | null;
document.documentElement.classList.add("js");
const report = (event: string, more: Record<string, unknown> = {}): void => { (window.dataLayer ??= []).push({ event, ...more }); };
const gtm = script?.dataset["gtm"];
if (gtm !== undefined && /^GTM-[A-Z0-9]+$/.test(gtm)) {
  (window.dataLayer ??= []).push({ "gtm.start": Date.now(), event: "gtm.js" });
  const tag = document.createElement("script");
  tag.async = true;
  tag.src = `https://www.googletagmanager.com/gtm.js?id=${gtm}`;
  document.head.append(tag);
}
onView();
numberUp();
document.addEventListener("click", (e) => {
  const target = e.target as Element;
  const hit = target.closest<HTMLElement>("[data-event]");
  if (hit !== null && hit.getAttribute("type") !== "submit") report(hit.dataset["event"]!, { section: hit.closest<HTMLElement>("[data-section]")?.dataset["section"], text: hit.textContent?.trim().slice(0, 80) });
  for (const menu of document.querySelectorAll<HTMLDetailsElement>("[data-menu][open]")) if (!menu.contains(target)) menu.open = false;
});
document.addEventListener("submit", async (e) => {
  const form = e.target as HTMLFormElement;
  if (!("vbsForm" in form.dataset)) return;
  e.preventDefault();
  const says = form.querySelector<HTMLElement>("[data-says]")!;
  const button = form.querySelector<HTMLButtonElement>("[type=submit]")!;
  button.disabled = true;
  says.textContent = "Sending…";
  try {
    const answer = await fetch(form.action, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    const body = await answer.json().catch(() => ({})) as { error?: string; fields?: Record<string, string> };
    for (const input of form.querySelectorAll<HTMLElement>("[name]")) input.toggleAttribute("aria-invalid", body.fields?.[input.getAttribute("name")!] !== undefined);
    if (!answer.ok) throw new Error(body.error ?? "This could not be sent. Please try again.");
    says.textContent = form.dataset["thanks"]!;
    report(button.dataset["event"]!);
    form.reset();
  } catch (problem) {
    says.textContent = problem instanceof TypeError ? "There is no connection. Please try again." : (problem as Error).message;
  } finally { button.disabled = false; }
});
