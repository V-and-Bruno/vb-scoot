// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { error, warning, type Problem } from "./errors.ts";

// Can everybody use the finished page: with a keyboard, a screen reader, large text or little sight?
// The sections of the framework are made that way. This reads the finished HTML, so it also covers sections people write themselves.
// What a machine cannot judge (is the description of a picture any good?) stays with people: vbs docs access

interface Tag { name: string; at: Record<string, string>; kids: Tag[]; up: Tag | null; text: string }
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const plain = (text: string): string => text.replace(/&nbsp;|&#160;/g, " ").replace(/&(?:amp|#38);/g, "&").replace(/&(?:quot|#34);/g, '"').replace(/&(?:#x27|#39|apos);/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** A small reader for the HTML that the framework writes. What is inside scripts and styles is skipped. */
export function readHtml(html: string): Tag {
  const root: Tag = { name: "", at: {}, kids: [], up: null, text: "" };
  let now = root;
  for (const m of html.matchAll(/<!--[\s\S]*?-->|<(script|style)\b([^>]*)>[\s\S]*?<\/\1>|<!doctype[^>]*>|<\/([a-z][\w-]*)\s*>|<([a-z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|[^<]+|</gi)) {
    const [all, , , end, name, attributes = "", closed] = m;
    if (end !== undefined) {
      let x: Tag | null = now;
      while (x !== null && x.name !== end.toLowerCase()) x = x.up;
      if (x?.up) now = x.up;
    } else if (name !== undefined) {
      const at = Object.fromEntries([...attributes.matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map((a) => [a[1]!.toLowerCase(), plain(a[2] ?? a[3] ?? a[4] ?? "")]));
      const tag: Tag = { name: name.toLowerCase(), at, kids: [], up: now, text: "" };
      now.kids.push(tag);
      if (!VOID.has(tag.name) && !(closed === "/" && (tag.name === "svg" || inside(tag, "svg") !== null))) now = tag;
    } else if (!all.startsWith("<")) now.kids.push({ name: "#text", at: {}, kids: [], up: now, text: plain(all) });
  }
  return root;
}
const under = (tag: Tag): Tag[] => tag.kids.flatMap((k) => (k.name === "#text" ? [] : [k, ...under(k)]));
const hidden = (tag: Tag | null): boolean => tag !== null && (tag.at["aria-hidden"] === "true" || "hidden" in tag.at || tag.name === "noscript" || tag.name === "template" || hidden(tag.up));
const inside = (tag: Tag, name: string): Tag | null => { let x = tag.up; while (x !== null && x.name !== name) x = x.up; return x; };
/** The words a screen reader reads for this. */
function nameOf(tag: Tag, ids: Map<string, Tag>): string {
  if (tag.name === "#text") return tag.text;
  if (tag.at["aria-hidden"] === "true" || "hidden" in tag.at) return "";
  const by = tag.at["aria-labelledby"]?.split(/\s+/).map((id) => ids.get(id)).filter((x) => x !== undefined).map((x) => x.kids.map((k) => nameOf(k, ids)).join(" ")).join(" ").trim();
  if (by) return by;
  if (tag.at["aria-label"]?.trim()) return tag.at["aria-label"].trim();
  if (tag.name === "img") return tag.at["alt"] ?? "";
  if (tag.name === "svg") return tag.kids.filter((k) => k.name === "title").flatMap((k) => k.kids.map((x) => x.text)).join(" ");
  return tag.kids.map((k) => nameOf(k, ids)).join(" ").replace(/\s+/g, " ").trim() || (tag.at["title"] ?? "").trim();
}

const RTL = /^(?:ar|he|fa|ur|ps|sd|ug|yi|dv|ku-arab)\b/;
export const directionOf = (lang: string): "rtl" | "ltr" => (RTL.test(lang) ? "rtl" : "ltr");
/** Letters that give a language away when the page says it is another one. */
const SCRIPTS: [RegExp, RegExp, string][] = [
  [/\p{Script=Arabic}/gu, /^(?:ar|fa|ur|ps|sd|ug|ku)/, "ar"], [/\p{Script=Hebrew}/gu, /^(?:he|yi)/, "he"], [/\p{Script=Cyrillic}/gu, /^(?:ru|uk|bg|sr|mk|be|kk|ky|mn|tg)/, "ru"], [/\p{Script=Greek}/gu, /^el/, "el"],
  [/\p{Script=Thai}/gu, /^th/, "th"], [/[\p{Script=Hiragana}\p{Script=Katakana}]/gu, /^ja/, "ja"], [/\p{Script=Hangul}/gu, /^ko/, "ko"], [/\p{Script=Devanagari}/gu, /^(?:hi|mr|ne|sa)/, "hi"], [/\p{Script=Han}/gu, /^(?:zh|ja)/, "zh"],
];
const NOTHING = /^(?:(?:click|tap|press|go|look|see)?\s*here|more|link|this|read)$/i;

/** @returns what keeps people from using this page, each kind of problem once */
export function accessProblems(html: string, page: string): Problem[] {
  const all = under(readHtml(html)), out = new Map<string, Problem>(), many = new Map<string, number>();
  const find = (make: typeof error, code: string, what: string, fix: string): void => {
    many.set(code, (many.get(code) ?? 0) + 1);
    if (!out.has(code)) out.set(code, make(`access.${code}`, `On the page "${page}": ${what}`, fix, { where: `src/data/${page}/page.json`, run: "vbs docs access" }));
  };
  const ids = new Map<string, Tag>(), seen = all.filter((t) => !hidden(t)), said = (t: Tag): string => { const s = nameOf(t, ids) || t.at["id"] || t.at["name"] || t.at["class"] || t.name; return JSON.stringify(s.length > 50 ? `${s.slice(0, 50)}…` : s); };
  for (const t of all) if (t.at["id"] !== undefined) { if (ids.has(t.at["id"]) && !inside(t, "svg")) find(error, "twice", `two things have the id "${t.at["id"]}", so labels and links reach the wrong one.`, "Give each its own id."); else ids.set(t.at["id"], t); }

  const root = all.find((t) => t.name === "html"), lang = root?.at["lang"] ?? "";
  if (lang === "") find(error, "language", "it does not say its language, so it is read aloud with the wrong sounds.", 'Write <html lang="en">, with your language.');
  const words = all.filter((t) => t.name === "body").flatMap((b) => [b, ...under(b)]).flatMap((t) => t.kids.filter((k) => k.name === "#text").map((k) => k.text)).join(" "), letters = words.match(/\p{L}/gu)?.length ?? 0;
  for (const [script, fits, guess] of SCRIPTS) if (lang !== "" && !fits.test(lang) && (words.match(script)?.length ?? 0) > letters / 2) { find(error, "language", `its words are not in "${lang}", the language it says, so it is read aloud with the wrong sounds.`, `Set the language of the site, such as: vbs set lang ${guess}`); break; }
  if (!all.some((t) => t.name === "title" && t.kids.some((k) => k.text.trim() !== "") && !inside(t, "svg"))) find(error, "title", "it has no title.", "Give the page a title.");
  if (/user-scalable\s*=\s*(?:no|0)|maximum-scale\s*=\s*[01](?:\.\d+)?\b/i.test(all.find((t) => t.at["name"] === "viewport")?.at["content"] ?? "")) find(error, "zoom", "people cannot make it larger.", "Take user-scalable and maximum-scale out of the viewport.");

  const mains = seen.filter((t) => t.name === "main" || t.at["role"] === "main").length;
  if (mains !== 1) find(error, "main", mains === 0 ? "it has no <main>, so people cannot jump to the content." : `it has ${mains} <main> parts; one is right.`, "Put everything between the header and the footer in one <main>.");
  let last = 0;
  const heads = seen.filter((t) => /^h[1-6]$/.test(t.name)), tops = heads.filter((t) => t.name === "h1").length;
  if (tops !== 1) find(error, "top", tops === 0 ? "it has no main heading (h1)." : `it has ${tops} main headings (h1); one is right.`, 'The first section of a page has the h1, the others h2. A section gets "top" for that.');
  for (const h of heads) {
    const level = Number(h.name[1]);
    if (nameOf(h, ids) === "") find(error, "heading", `a heading (${h.name}) is empty.`, "Write it, or take it out.");
    if (last > 0 && level > last + 1) find(warning, "order", `the heading ${said(h)} is an ${h.name} right after an h${last}, so it sounds as if something is missing.`, `Use h${last + 1}. How large it looks is set with a class.`);
    last = level;
  }

  for (const t of seen) {
    if (t.name === "img" && t.at["alt"] === undefined && t.at["role"] !== "presentation") find(error, "picture", `the picture ${JSON.stringify((t.at["src"] ?? "").split("/").at(-1))} has no description.`, 'Say what it shows: alt="two people lifting weights". For pure decoration: alt="".');
    if (/^(?:input|select|textarea)$/.test(t.name) && !/^(?:hidden|submit|button|reset|image)$/.test(t.at["type"] ?? "")) {
      const tied = t.at["id"] !== undefined && seen.some((l) => l.name === "label" && l.at["for"] === t.at["id"] && nameOf(l, ids) !== ""), around = inside(t, "label");
      if (!tied && !(around !== null && nameOf(around, ids) !== "") && !t.at["aria-label"]?.trim() && !t.at["aria-labelledby"]) find(error, "label", `the field ${JSON.stringify(t.at["name"] ?? t.at["id"] ?? t.name)} has no label. A placeholder is not one: it is gone when people type.`, "Add <label for=\"its-id\">What to write here</label>.");
    }
    if (t.name === "button" || t.name === "summary" || (t.name === "a" && t.at["href"] !== undefined) || t.at["role"] === "button") {
      const name = nameOf(t, ids);
      if (name === "") find(error, "name", `a ${t.name === "a" ? `link to ${JSON.stringify(t.at["href"])}` : "button"} has no words, only a picture. It is read as "${t.name === "a" ? "link" : "button"}".`, 'Write words in it, or add aria-label="What it does".');
      else if (t.name === "a" && NOTHING.test(name)) find(warning, "vague", `a link only says ${JSON.stringify(name)}. Screen readers list links without the text around them.`, "Say where it goes, such as \"See all classes\".");
    }
    if (t.name === "a" && t.at["href"] === undefined && "onclick" in t.at || /^(?:div|span|li|p|td|img)$/.test(t.name) && "onclick" in t.at && t.at["role"] === undefined) find(error, "keyboard", `a <${t.name}> can be clicked, but not reached with the keyboard.`, "Use a <button> for doing something and an <a href> for going somewhere.");
    if (Number(t.at["tabindex"] ?? 0) > 0) find(error, "tabs", `tabindex="${t.at["tabindex"]}" makes the keyboard jump around the page.`, "Take it out, and put things in the order they are read.");
    if (/^(?:video|audio)$/.test(t.name) && "autoplay" in t.at && !("muted" in t.at)) find(error, "sound", "something plays with sound by itself.", "Take out autoplay, or add muted and controls.");
    if (t.name === "iframe" && !t.at["title"]?.trim()) find(error, "frame", "something from another site is shown without a title.", 'Add title="Map of our studio" to the iframe.');
    if (t.name === "table" && !under(t).some((x) => x.name === "th")) find(error, "table", "a table has no headings.", "Use <th> for the first row or the first column.");
    if (t.name === "fieldset" && !under(t).some((x) => x.name === "legend") && !t.at["aria-label"] && !t.at["aria-labelledby"]) find(error, "group", "a group of choices does not say what is asked.", "Add a <legend> with the question.");
    for (const key of ["aria-labelledby", "aria-describedby", "aria-controls"]) for (const id of (t.at[key] ?? "").split(/\s+/).filter((x) => x !== "")) if (!ids.has(id)) find(error, "lost", `${key}="${id}" points to nothing.`, "Use the id of something on the same page.");
  }
  // Something hidden from screen readers must not be reached with the keyboard either: people would land on nothing.
  for (const t of all) if (hidden(t) && !("hidden" in t.at) && (t.name === "a" && t.at["href"] !== undefined || /^(?:button|input|select|textarea)$/.test(t.name)) && t.at["tabindex"] !== "-1" && !("disabled" in t.at) && t.at["type"] !== "hidden" && !gone(t)) find(error, "ghost", `${said(t)} is hidden from screen readers, but the keyboard still stops there.`, 'Add tabindex="-1", or take aria-hidden away.');
  return [...out.entries()].map(([code, p]) => (many.get(code)! > 1 ? { ...p, what: `${p.what} (${many.get(code)} times on this page)` } : p));
}
/** Not shown at all, so the keyboard does not stop there. */
const gone = (tag: Tag | null): boolean => tag !== null && ("hidden" in tag.at || "inert" in tag.at || tag.name === "noscript" || tag.name === "template" || gone(tag.up));
