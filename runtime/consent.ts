// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

// Asks once, remembers the answer for six months, and loads what counts or advertises only after a yes.
// The answer stays in this browser: site_consent = <version>.<day>.<uses, or none>.

const NAME = "site_consent", MONTHS = 6;
/** What people allow, or null when they have not been asked yet, or something new was added since. */
export function readChoice(cookies: string, version: string): string[] | null {
  const [v, , uses] = (new RegExp(`(?:^|;\\s*)${NAME}=([^;]*)`).exec(cookies)?.[1] ?? "").split(".");
  return v !== version || uses === undefined ? null : uses === "none" ? [] : uses.split("-");
}
export const writeChoice = (uses: string[], version: string, safe: boolean, now = new Date()): string => `${NAME}=${version}.${now.toISOString().slice(0, 10)}.${uses.length === 0 ? "none" : uses.join("-")}; path=/; max-age=${MONTHS * 30 * 86400}; samesite=lax${safe ? "; secure" : ""}`;
/** The names Google gives to these uses (consent mode, version 2). */
export const forGoogle = (uses: readonly string[]): Record<string, string> => {
  const is = (u: string): string => (uses.includes(u) ? "granted" : "denied");
  return { analytics_storage: is("stats"), ad_storage: is("ads"), ad_user_data: is("ads"), ad_personalization: is("ads"), functionality_storage: is("extras"), personalization_storage: is("extras"), security_storage: "granted" };
};
const OF: Record<string, RegExp> = { stats: /^_ga|^_gid|^_gat|^_hj|^_clck|^_clsk|^_pk_/, ads: /^_gcl|^_fbp|^_fbc|^_uet|^_ttp/, extras: /^$/ };

/** @param load called once, when something may be loaded */
export function startConsent(load: (uses: string[]) => void): boolean {
  const root = document.documentElement, version = root.dataset["consent"];
  if (version === undefined) return false;
  const all = (root.dataset["uses"] ?? "").split(" ").filter((x) => x !== ""), banner = document.querySelector<HTMLElement>("[data-consent-banner]");
  // The browser of this visitor says "do not sell or share" (GPC). That is an answer already.
  const follows = (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
  let now = readChoice(document.cookie, version), from: HTMLElement | null = null;
  const layer = window as unknown as { dataLayer?: unknown[] };
  // Google reads this call only as "arguments", not as a list.
  const google = function (..._: unknown[]): void { (layer.dataLayer ??= []).push(arguments); } as (...x: unknown[]) => void;
  google("consent", "default", { ...forGoogle([]), wait_for_update: 500 });
  const switches = (): HTMLInputElement[] => [...document.querySelectorAll<HTMLInputElement>("[data-use]")];
  const show = (yes: boolean): void => {
    if (banner === null) return;
    banner.hidden = !yes;
    if (typeof banner.showPopover === "function") { try { if (yes) banner.showPopover(); else banner.hidePopover(); } catch { /* it is that way already */ } }
    if (!yes) { from?.focus(); from = null; }
  };
  const start = (uses: string[]): void => {
    google("consent", "update", forGoogle(uses));
    // Scripts of your own wait as <script type="text/plain" data-consent="stats" src="…">
    for (const old of document.querySelectorAll<HTMLScriptElement>('script[type="text/plain"][data-consent]')) if (uses.includes(old.dataset["consent"]!)) {
      const made = document.createElement("script");
      for (const { name, value } of old.attributes) if (name !== "type" && name !== "data-consent") made.setAttribute(name, value);
      made.textContent = old.textContent;
      old.replaceWith(made);
    }
    if (uses.length > 0) load(uses);
  };
  const answer = (uses: string[]): void => {
    const lost = (now ?? []).filter((x) => !uses.includes(x));
    now = uses;
    document.cookie = writeChoice(uses, version, location.protocol === "https:");
    for (const x of switches()) x.checked = uses.includes(x.dataset["use"]!);
    document.dispatchEvent(new CustomEvent("consent", { detail: uses }));
    show(false);
    // What runs already cannot be taken out of a page. Its cookies go, and the page starts again without it.
    if (lost.length > 0) {
      const hosts = location.hostname.split(".").map((_, i, x) => x.slice(i).join(".")).filter((x) => x.includes("."));
      for (const name of document.cookie.split(";").map((x) => x.split("=")[0]!.trim())) if (lost.some((x) => OF[x]?.test(name))) for (const at of ["", ...hosts.map((h) => `; domain=.${h}`)]) document.cookie = `${name}=; path=/; max-age=0${at}`;
      location.reload();
    } else start(uses);
  };
  const chosen = (box: ParentNode): string[] => all.filter((u) => box.querySelector<HTMLInputElement>(`[data-use="${u}"]`)?.checked === true);
  document.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLElement>("[data-answer], [data-ask-more], [data-consent-open]");
    if (button === null) return;
    if (button.dataset["consentOpen"] !== undefined) { from = button; show(true); banner?.querySelector<HTMLElement>("button:not([hidden])")?.focus(); return; }
    if (button.dataset["askMore"] !== undefined) {
      banner!.querySelector<HTMLElement>("[data-ask-choose]")!.hidden = false;
      banner!.querySelector<HTMLElement>('[data-answer="some"]')!.hidden = false;
      button.hidden = true;
      banner!.querySelector<HTMLElement>("[data-use]")?.focus();
      return;
    }
    answer(button.dataset["answer"] === "yes" ? all : button.dataset["answer"] === "no" ? [] : chosen(banner!));
  });
  document.addEventListener("submit", (e) => {
    const form = e.target as HTMLFormElement;
    if (!("consentForm" in form.dataset)) return;
    e.preventDefault();
    answer(chosen(form));
    form.querySelector("[data-consent-says]")!.textContent = root.dataset["saved"] ?? "";
  });
  for (const x of switches()) x.checked = now?.includes(x.dataset["use"]!) ?? false;
  if (now !== null) start(now); else if (follows) for (const x of document.querySelectorAll("[data-consent-says]")) x.textContent = root.dataset["follows"] ?? ""; else show(true);
  return true;
}
