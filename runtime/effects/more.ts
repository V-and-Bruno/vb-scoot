// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Part } from "./index.ts";

/** Movements only the newer kinds of sections use. */
export const MORE_PARTS: Record<string, Part> = {
  /** Topics below each other become tabs. The names of the tabs are the headings. */
  tabs(el) {
    const panels = [...el.querySelectorAll<HTMLElement>(":scope > [data-panel]")];
    if (panels.length < 2) return;
    const list = document.createElement("div");
    list.setAttribute("role", "tablist");
    list.setAttribute("aria-label", el.dataset["label"] ?? "");
    const tabs = panels.map((panel, i) => {
      const tab = document.createElement("button"), name = panel.querySelector("h3")!;
      tab.type = "button";
      tab.id = `${panel.id}-name`;
      tab.textContent = name.textContent;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", panel.id);
      name.hidden = true;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tab.id);
      panel.tabIndex = 0;
      tab.addEventListener("click", () => open(i));
      return tab;
    });
    const open = (now: number): void => tabs.forEach((tab, i) => { tab.setAttribute("aria-selected", String(i === now)); tab.tabIndex = i === now ? 0 : -1; panels[i]!.hidden = i !== now; });
    list.addEventListener("keydown", (e) => {
      const now = tabs.indexOf(document.activeElement as HTMLButtonElement), last = tabs.length - 1;
      const next = { ArrowRight: now + 1, ArrowDown: now + 1, ArrowLeft: now - 1, ArrowUp: now - 1, Home: 0, End: last }[e.key];
      if (now < 0 || next === undefined) return;
      e.preventDefault();
      const to = next < 0 ? last : next > last ? 0 : next;
      open(to);
      tabs[to]!.focus();
    });
    list.append(...tabs);
    el.prepend(list);
    el.dataset["on"] = "";
    open(0);
  },
  /** Two pictures on each other, with a line to pull. It is a real slider, so keys and screen readers work. */
  wipe(el) {
    const line = document.createElement("span"), pull = document.createElement("input");
    line.setAttribute("aria-hidden", "true");
    line.dataset["line"] = "";
    Object.assign(pull, { type: "range", min: "0", max: "100", value: "50" });
    const move = (): void => { el.style.setProperty("--at", String(Number(pull.value) / 100)); pull.setAttribute("aria-valuetext", `${pull.value}% before, ${100 - Number(pull.value)}% after`); };
    pull.setAttribute("aria-label", `${el.dataset["label"] ?? ""}: before and after`);
    pull.addEventListener("input", move);
    el.append(pull, line);
    el.dataset["on"] = "";
    move();
  },
  /** What is left until a date, in the time of the visitor. Changes once a minute, never every second. */
  count(el) {
    const to = new Date(el.dataset["to"] ?? "").getTime(), left = el.querySelector<HTMLElement>("[data-left]");
    if (Number.isNaN(to) || left === null) return;
    const show = (): void => {
      const minutes = Math.ceil((to - Date.now()) / 60_000), over = minutes <= 0;
      left.hidden = over;
      const after = el.querySelector<HTMLElement>("[data-after]");
      if (after !== null) after.hidden = !over;
      if (over) return;
      for (const [unit, name, n] of [["d", "days", Math.floor(minutes / 1440)], ["h", "hours", Math.floor(minutes / 60) % 24], ["m", "minutes", minutes % 60]] as const) {
        left.querySelector(`[data-unit="${unit}"]`)!.textContent = String(n);
        left.querySelector(`[data-name="${name}"]`)!.textContent = n === 1 ? name.slice(0, -1) : name;
      }
      setTimeout(show, 60_000 - (Date.now() % 60_000) + 50);
    };
    show();
  },
};
