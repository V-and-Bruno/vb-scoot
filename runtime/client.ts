// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { onView } from "@/helpers/hooks/onView";
import { numberUp } from "@/helpers/hooks/numberUp";
import { foldOut } from "@/helpers/hooks/foldOut";
import { startConsent } from "./consent.ts";
import { startEffects } from "./effects/index.ts";
// The only script visitors load. Pages work without it.
declare global { interface Window { dataLayer?: unknown[] } }
const script = document.currentScript as HTMLScriptElement | null;
document.documentElement.classList.add("js");
const report = (event: string, more: Record<string, unknown> = {}): void => { (window.dataLayer ??= []).push({ event, ...more }); };
const gtm = script?.dataset["gtm"];
// Nothing that counts is loaded before a visitor says yes. Without a question about it, it is not loaded at all.
let counting = false;
startConsent((uses) => {
  if (counting || gtm === undefined || !/^GTM-[A-Z0-9]+$/.test(gtm) || !uses.some((x) => x === "stats" || x === "ads")) return;
  counting = true;
  (window.dataLayer ??= []).push({ "gtm.start": Date.now(), event: "gtm.js" });
  const tag = document.createElement("script");
  tag.async = true;
  tag.src = `https://www.googletagmanager.com/gtm.js?id=${gtm}`;
  document.head.append(tag);
});
onView();
numberUp();
startEffects();
const fold = foldOut();
// Jumps end right below the header, however high it is at this width. Without this script a fixed height does nearly the same.
const bar = document.querySelector<HTMLElement>("header.sticky");
if (bar !== null) new ResizeObserver(() => { document.documentElement.style.scrollPaddingTop = `${Math.floor(parseFloat(getComputedStyle(bar).top) + bar.offsetHeight)}px`; }).observe(bar);
const menus = (): HTMLDetailsElement[] => [...document.querySelectorAll<HTMLDetailsElement>("[data-menu][open]")];
document.addEventListener("keydown", (e) => { if (e.key === "Escape") for (const menu of menus()) { fold(menu, false); menu.querySelector("summary")?.focus(); } });
document.addEventListener("click", (e) => {
  const target = e.target as Element;
  const hit = target.closest<HTMLElement>("[data-event]");
  if (hit !== null && hit.getAttribute("type") !== "submit") report(hit.dataset["event"]!, { section: hit.closest<HTMLElement>("[data-section]")?.dataset["section"], text: hit.textContent?.replace("→", "").trim().slice(0, 80) });
  for (const menu of menus()) if (!menu.contains(target) || target.closest("a") !== null) fold(menu, false);
});
/** Say at each field what is wrong with it, in words that belong to it, and go to the first one. */
function mark(form: HTMLFormElement, wrong: Record<string, string>): void {
  for (const old of form.querySelectorAll("[data-wrong]")) old.remove();
  for (const x of form.querySelectorAll("[aria-invalid]")) { x.removeAttribute("aria-invalid"); x.removeAttribute("aria-describedby"); }
  let first: HTMLElement | null = null;
  for (const [name, why] of Object.entries(wrong)) {
    const inputs = [...form.querySelectorAll<HTMLElement>(`[name="${CSS.escape(name)}"]:not([type=hidden])`)];
    if (inputs.length === 0) continue;
    const says = document.createElement("p");
    says.id = `${form.dataset["title"]?.replace(/\W+/g, "-") ?? "form"}-${name}-wrong`;
    says.dataset["wrong"] = "";
    says.textContent = why;
    (inputs[0]!.closest("fieldset") ?? inputs[0]!.closest("[data-check]")?.parentElement ?? inputs[0]!.closest("[data-dropdown]")?.parentElement ?? inputs[0]!.parentElement!).append(says);
    for (const x of inputs) { x.setAttribute("aria-invalid", "true"); x.setAttribute("aria-describedby", says.id); }
    first ??= inputs[0]!;
  }
  first?.focus();
}
// Who corrects a field does not need to hear that it is wrong any longer.
document.addEventListener("input", (e) => {
  const input = e.target as HTMLInputElement, says = input.getAttribute("aria-invalid") === "true" ? document.getElementById(input.getAttribute("aria-describedby")!) : null;
  if (says === null) return;
  says.remove();
  for (const x of input.form?.querySelectorAll(`[name="${CSS.escape(input.name)}"]`) ?? []) { x.removeAttribute("aria-invalid"); x.removeAttribute("aria-describedby"); }
});
// Whatever moves without an end can be stopped, on every page, and stays stopped (WCAG 2.2.2).
const endless = (): Animation[] => document.getAnimations().filter((x) => x.effect?.getTiming().iterations === Infinity);
const row = document.querySelector<HTMLElement>("[data-still]");
if (row !== null) {
  const button = row.querySelector("button")!;
  let still = false;
  try { still = localStorage.getItem("still") === "yes"; } catch { /* a browser that keeps nothing */ }
  const settle = (): void => {
    const all = endless();
    if (all.length > 0) row.hidden = false;
    for (const x of all) if (still) x.pause(); else if (x.playState === "paused") x.play();
    button.textContent = still ? "Start the movement" : "Stop the movement";
  };
  button.addEventListener("click", () => { still = !still; try { localStorage.setItem("still", still ? "yes" : "no"); } catch { /* the same */ } settle(); });
  document.addEventListener("animationstart", () => { if (still || row.hidden) settle(); });
  settle();
}
document.addEventListener("submit", async (e) => {
  const form = e.target as HTMLFormElement;
  if (!("vbsForm" in form.dataset)) return;
  e.preventDefault();
  const says = form.querySelector<HTMLElement>("[data-says]")!;
  const button = form.querySelector<HTMLButtonElement>("[type=submit]")!;
  const to = form.dataset["send"];
  const data = new FormData(form);
  const written = (): [string, string][] => [...form.querySelectorAll<HTMLInputElement>("[name]:not([type=hidden]):not([name=website_url])")].filter((x) => x.value.trim() !== "" && (!/^(?:radio|checkbox)$/.test(x.type) || x.checked)).map((x) => {
    // One of a few is read by its question and its words, a tick by its own words.
    const near = x.closest("label")?.textContent?.trim();
    return x.type === "radio" ? [x.closest("fieldset")?.querySelector("legend")?.firstChild?.textContent ?? x.name, near ?? x.value] : x.type === "checkbox" ? [near ?? x.name, "Yes"] : [form.querySelector(`label[for="${x.id}"]`)?.firstChild?.textContent ?? x.name, x.value.trim()];
  });
  if (to === "whatsapp") {
    // The visitor's own WhatsApp opens with everything written out. Nothing is sent before they press send there.
    const lines = written().map(([name, value]) => `*${name}:* ${value}`);
    open(`https://wa.me/${form.dataset["number"]!}?text=${encodeURIComponent([form.dataset["title"], ...lines].join("\n"))}`, "_blank", "noopener");
    says.textContent = "WhatsApp is open with your message. Press send there.";
    report(button.dataset["event"]!);
    return;
  }
  if (to === "email") {
    // The same with the visitor's own email program. A browser does not say whether one opened, so the address is shown too.
    const lines = written().map(([name, value]) => `${name}: ${value}`), address = form.getAttribute("action")!;
    location.href = `${address}?subject=${encodeURIComponent(form.dataset["title"]!)}&body=${encodeURIComponent(lines.join("\r\n"))}`;
    says.textContent = `Your email program should be open with the message. Press send there. If nothing opened, write to ${address.slice("mailto:".length)}`;
    report(button.dataset["event"]!);
    return;
  }
  const outside = to === "web3forms" || to === "other";
  if (outside && data.get("website_url") !== "") { says.textContent = form.dataset["thanks"]!; return; }
  if (outside) data.delete("website_url");
  button.disabled = true;
  says.textContent = "Sending…";
  try {
    const answer = await fetch(form.action, outside ? { method: "POST", headers: { accept: "application/json" }, body: data } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.fromEntries(data)) });
    const body = await answer.json().catch(() => ({})) as { error?: string; message?: string; success?: boolean; fields?: Record<string, string> };
    mark(form, body.fields ?? {});
    if (!answer.ok || body.success === false) throw new Error(body.error ?? body.message ?? "This could not be sent. Please try again.");
    says.textContent = form.dataset["thanks"]!;
    report(button.dataset["event"]!);
    form.reset();
  } catch (problem) {
    says.textContent = problem instanceof TypeError ? "There is no connection. Please try again." : (problem as Error).message;
  } finally { button.disabled = false; }
});
