// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { directionOf } from "./access.ts";
import { BANNERS, CONSENTS, LEGAL, LEGAL_NAMES, USES, bannerOf, legalDesign, type Consent, type Use, BACKGROUNDS, FOOTERS, HEADERS, HERO_NAMES, HEROES, EFFECTS, EFFECT_KINDS, FIELDS, FIELD_KINDS, fieldsOf, DESIGNS, clash, clashes, designFor, suits, designsOf, fitOf, LOOKS, MOODS, MOTIONS, PALETTES, PALETTE_NAMES, SENDS, palettesOf, sendingOf, type Clash, type EffectKind, type FieldKind, type Fit, type Stands, type Mood, type Send } from "../catalog/index.ts";
import { accentFor, hex, rgb } from "./color.ts";
import { RESPONSIBLE } from "./legal.ts";
import { ScootError, choose, closest, tell } from "./errors.ts";
import { webFiles } from "./new.ts";
import type { Project } from "./project.ts";
import type { Config, PageSpec } from "./spec.ts";

// Every setting of a site, with what it does, what it can be, and what it is now. `vbs set` shows all of it.

interface Setting { says: string; now: (c: Config) => string; options?: () => Record<string, string>; example?: string; set: (p: Project, value: string) => string | void }
const from = (key: "look" | "header" | "footer" | "background" | "motion" | EffectKind, says: string, all: Record<string, unknown>): Setting => ({
  says, now: (c) => c[key], options: () => Object.fromEntries(Object.entries(all).map(([k, v]) => [k, typeof v === "string" ? v : (v as { says: string }).says])), set: (p, value) => p.setConfig({ [key]: choose(value, Object.keys(all), (EFFECT_KINDS as string[]).includes(key) ? `choice for ${key}` : key) }),
});
export const SETTINGS: Record<string, Setting> = {
  palette: { says: "the colours", now: (c) => c.palette, options: () => Object.fromEntries((Object.keys(MOODS) as Mood[]).flatMap((m) => palettesOf(m).map((n) => [n, `${m}: ${PALETTES[n].says}`]))), set: (p, v) => p.setConfig({ palette: choose(v, PALETTE_NAMES, "palette"), accent: null }) },
  accent: { says: "the exact colour of the brand, in place of the main colour of the palette", now: (c) => c.accent ?? "none", example: "#1f5fd6, or none", set: (p, v) => {
    if (v === "none") return p.setConfig({ accent: null });
    const { accent, problems } = accentFor(hex(rgb(v)), PALETTES[p.config.palette as keyof typeof PALETTES].ground);
    p.setConfig({ accent });
    return problems.map(tell).join("\n\n") || undefined;
  } },
  look: from("look", "the fonts and the corners", LOOKS),
  header: from("header", "the bar at the top", HEADERS),
  footer: from("footer", "the end of every page", FOOTERS),
  background: from("background", "what moves softly behind the big words", BACKGROUNDS),
  motion: from("motion", "how things appear", MOTIONS),
  ...Object.fromEntries(EFFECT_KINDS.map((k) => [k, from(k, EFFECTS[k].says, EFFECTS[k].all)])),
  ...Object.fromEntries(FIELD_KINDS.map((k: FieldKind): [string, Setting] => [k, { says: FIELDS[k].says, now: (c) => fieldsOf(c)[k], options: () => ({ ...FIELDS[k].all, auto: "what goes with the look" }), set: (p, v) => { const next = choose(v, [...Object.keys(FIELDS[k].all), "auto"], `choice for ${k}`); p.setConfig({ [k]: next === "auto" ? null : next }); } }])),
  forms: { says: "where ready-made forms are sent", now: (c) => c.forms === null ? "decided by itself" : c.forms.to, options: () => SENDS, example: "email, whatsapp +971501234567, web3forms <key>, other https://formspree.io/f/abc, database", set: (p, v) => setForms(p, v) },
  lang: { says: "the language of the words on the pages, so they are read aloud with the right sounds", now: (c) => c.lang, example: "en, fr, ar, pt-BR", set: (p, v) => {
    let known: string | undefined;
    try { known = new Intl.DisplayNames(["en"], { type: "language", fallback: "none" }).of(v.trim()); } catch { /* not even written like a language */ }
    if (known === undefined) throw new ScootError("lang.form", `${JSON.stringify(v)} is not the short name of a language.`, "Use its two letters, such as en, fr, ar or hi.");
    p.setConfig({ lang: Intl.getCanonicalLocales(v.trim())[0]! });
    return directionOf(v.trim()) === "rtl" ? `${known} is read from right to left, and the pages say so. Look at every page once: some designs are drawn for left to right.` : undefined;
  } },
  legal: { says: "the privacy page, the terms and the cookie banner, all at once", now: (c) => (c.privacy === null && c.terms === null ? "none" : c.consent === "none" ? "pages" : c.consent), options: () => LEGAL_CHOICES, set: (p, v) => setLegal(p, v) },
  consent: { says: "how visitors are asked about cookies", now: (c) => c.consent, options: () => CONSENTS, set: (p, v) => { const consent = choose(v, Object.keys(CONSENTS) as Consent[], "way to ask"); p.setConfig({ consent, ...(consent !== "none" && p.config.privacy === null ? { privacy: "auto" } : {}) }); } },
  uses: { says: "what visitors are asked for, besides what the site needs", now: (c) => c.uses.join(" "), example: `${Object.keys(USES).join(" ")} (one or more: ${Object.entries(USES).map(([k, x]) => `${k} is ${x}`).join("; ")})`, set: (p, v) => p.setConfig({ uses: (Object.keys(USES) as Use[]).filter((u) => v.split(/[\s,]+/).filter((x) => x !== "").map((x) => choose(x, Object.keys(USES), "use")).includes(u)) }) },
  banner: { says: "the design of the cookie banner", now: (c) => bannerOf(c), options: () => ({ ...Object.fromEntries(Object.entries(BANNERS).map(([k, x]) => [k, x.says])), auto: "what goes with the look" }), set: (p, v) => { const next = choose(v, [...Object.keys(BANNERS), "auto"], "banner"); p.setConfig({ banner: next === "auto" ? null : next }); return p.config.consent === "none" ? "Saved. There is no banner yet: vbs set legal eu, or global." : undefined; } },
  ...Object.fromEntries(LEGAL_NAMES.map((n): [string, Setting] => [n, { says: n === "privacy" ? "the page about privacy" : "the page with the terms", now: (c) => (c[n] === null ? "none" : legalDesign(n, c[n], c.look)), options: () => ({ ...LEGAL[n], auto: "what goes with the look", none: "no such page" }), set: (p, v) => { const next = choose(v, [...Object.keys(LEGAL[n]), "auto", "none"], "design"); p.setConfig({ [n]: next === "none" ? null : next }); } }])),
  url: { says: "the address of the real site", now: (c) => c.url ?? "none yet", example: "https://my-site.com", set: (p, v) => { if (!/^https:\/\/[\w-]+(\.[\w-]+)+\/?$/.test(v)) throw new ScootError("url.form", `${JSON.stringify(v)} is not the address of a site.`, "Write it like https://my-site.com"); p.setConfig({ url: v.replace(/\/$/, "") }); } },
  stage: { says: "development while you work, production for the real site", now: (c) => c.stage, options: () => ({ development: "for working on it", production: "for the real site" }), set: (p, v) => p.setConfig({ stage: choose(v, ["development", "production"] as const, "stage") }) },
  gtm: { says: "Google Tag Manager, to count visits and clicks", now: (c) => c.gtm ?? "none", example: "GTM-ABC1234, or none", set: (p, v) => { if (v !== "none" && !/^GTM-[A-Z0-9]{4,12}$/.test(v)) throw new ScootError("gtm.form", `${JSON.stringify(v)} is not a Google Tag Manager ID.`, "It looks like GTM-ABC1234. Find it at the top right in Tag Manager."); p.setConfig({ gtm: v === "none" ? null : v }); } },
  mode: { says: "the kind of site", now: (c) => c.mode, options: () => ({ static: "pages only", web: "also keeps records and lets people sign in" }), set: (p, v) => { const mode = choose(v, ["blank", "static", "web"] as const, "kind of site"); p.setConfig({ mode }); if (mode === "web") webFiles(p); } },
  layers: { says: "who can sign in: 2 is only the owner, 3 is also employees", now: (c) => String(c.layers), options: () => ({ 2: "the owner", 3: "the owner and employees" }), set: (p, v) => p.setConfig({ layers: Number(choose(v, ["2", "3"] as const, "choice")) as 2 | 3 }) },
  auth: { says: "how signing in works", now: (c) => c.auth, options: () => ({ "better-auth": "sessions in the database", jwt: "a signed token" }), set: (p, v) => p.setConfig({ auth: choose(v, ["better-auth", "jwt"] as const, "way to sign in") }) },
  hash: { says: "how passwords are stored", now: (c) => c.hash, options: () => ({ scrypt: "about 90 ms for each sign-in", argon2id: "about 155 ms for each sign-in" }), set: (p, v) => { p.setConfig({ hash: choose(v, ["scrypt", "argon2id"] as const, "way to hash") }); return "Saved. Old passwords keep working."; } },
};

/** The answers to one question: who visits the site, and what has to be there for them. */
export const LEGAL_CHOICES: Record<string, string> = {
  pages: "a privacy page and terms, no banner: for a site that does not count visits and shows no ads",
  eu: "the pages, and a banner for visitors from Europe: accept all, reject all, or choose",
  global: "the pages, and a banner with accept and reject",
  none: "neither: the user has pages of their own",
};
export function setLegal(p: Project, value: string): string {
  const to = choose(value, Object.keys(LEGAL_CHOICES), "choice");
  p.setConfig(to === "none" ? { consent: "none", privacy: null, terms: null } : { consent: to === "pages" ? "none" : (to as Consent), privacy: p.config.privacy ?? "auto", terms: p.config.terms ?? "auto" });
  return to === "none" ? "Saved." : `Saved. ${RESPONSIBLE} The owner of the site has to read and confirm both pages before the real site can be made: with the button at the end of each page in "vbs dev".`;
}

const EMAIL = /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/;
function setForms(p: Project, given: string): string {
  const [word = "", ...rest] = given.trim().split(/\s+/);
  const to = choose(word, Object.keys(SENDS) as Send[], "place");
  const value = rest.join(" ") || null;
  if (to === "database" && p.config.mode !== "web") throw new ScootError("forms.database", "This site has no database.", "Send forms to your email, to WhatsApp or a form service, or make it a web app.", { run: "vbs set mode web" });
  if (to === "email" && value !== null && !EMAIL.test(value)) throw new ScootError("forms.email", `${JSON.stringify(value)} is not an email address.`, "Write it like hello@my-site.com.");
  if (to === "whatsapp" && value !== null && !/^\+?[\d ()-]{8,20}$/.test(value)) throw new ScootError("forms.number", `${JSON.stringify(value)} is not a phone number.`, "Write it with the country code, such as +971501234567.");
  if (to === "web3forms" && value !== null && !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)) throw new ScootError("forms.key", "This is not a Web3Forms key.", "Get a free one at https://web3forms.com with your email. It looks like 1a2b3c4d-….");
  if (to === "other" && value !== null && !/^https:\/\/[\w-]+(?:\.[\w-]+)+\/[\w\-./?=&]*$/.test(value)) throw new ScootError("forms.url", `${JSON.stringify(value)} is not the address of a form.`, "Copy it from your form service. It starts with https://");
  p.setConfig({ forms: { to, value } });
  if (sendingOf(p.config, p.brand).ready) return `Saved. Forms now go here: ${SENDS[to]}.`;
  return `Saved, but forms cannot be sent yet.\n${missingForForms(to)}`;
}
/** What a person must still do before forms work. */
export const missingForForms = (to: Send): string => ({
  email: "Add the email address that gets the messages: vbs set forms email hello@my-site.com",
  whatsapp: "Add the WhatsApp number with its country code: vbs set forms whatsapp +971501234567",
  web3forms: "Get a free key at https://web3forms.com (it is made to be public), then: vbs set forms web3forms <key>",
  other: "Copy the address of your form from the service, then: vbs set forms other https://…",
  database: "Make it a web app: vbs set mode web",
})[to];

/** Change one setting. @returns what to tell the user */
export function setting(p: Project, given: string, value: string): string {
  const name = nameOf(p, given);
  if (name.startsWith("public:") || name.startsWith("employees:")) {
    const [who = "", table = ""] = name.split(":");
    const spec = p.table(table);
    if (spec === undefined) throw new ScootError("table.none", `There is no table "${table}".`, `Use one of: ${p.tables.map((t) => t.name).join(", ") || "none yet"}.`);
    p.save(`context/db/${table}.json`, { ...spec, [who]: choose(value, who === "public" ? ["nothing", "read", "add"] : ["nothing", "read", "edit"], "choice") });
    return who === "public" && value === "read" ? `Everyone on the internet can now read all of "${table}".` : "Saved.";
  }
  if (name.startsWith("short:")) {
    const page = p.page(name.slice(6));
    if (page === undefined) throw new ScootError("page.none", `There is no page "${name.slice(6)}".`, `Use one of: ${p.pages.map((x) => x.name).join(", ")}.`);
    const { short: _, ...rest } = page, yes = choose(value, ["yes", "no"], "choice") === "yes";
    p.savePage(yes ? { ...rest, short: true } : rest);
    return yes ? `The page "${page.name}" may say little. Nothing is asked or missed there any more.` : "Saved.";
  }
  if (name.startsWith("hero:")) return setDesign(p, `${name.slice(5)}/${heroOn(p, name.slice(5)).id}`, value);
  if (name === "design" || name === "hero") {
    // "vbs set design home/features stack": the place came as a word of its own.
    const [at = "", ...rest] = value.trim().split(/\s+/);
    if (name === "design" && at.includes("/")) return rest.length === 0 ? settingHelp(p, at) : setDesign(p, at, rest.join(" "));
    const first = placesOf(p).find((x) => (name === "design" ? namesOf(x.section).includes(at) : x.section === "hero"));
    throw new ScootError("design.which", name === "hero" ? "Every page has its own top, so the page is missing." : "Every section has its own design, so the section is missing.", name === "hero" ? "Write the page after hero, with a colon." : "Write the page and the section after design. See them all: vbs set design", { run: first === undefined ? "vbs set design" : name === "hero" ? (rest.length > 0 ? `vbs set hero:${at} ${rest.join(" ")}` : `vbs set hero:${first.page} ${at}`) : `vbs set design:${first.at} ${at}` });
  }
  if (name.startsWith("design:")) return setDesign(p, name.slice(7), value);
  return SETTINGS[choose(name, Object.keys(SETTINGS), "setting")]!.set(p, value) ?? "Saved.";
}
/** What people type for a design: designs, design:home/features, home/features. */
const nameOf = (p: Project, given: string): string => { const name = given.trim(); return /^designs?:?$/.test(name) ? "design" : /^(?:section:)?[\w-]+\/[\w-]+$/.test(name) && p.page(name.replace(/^section:/, "").split("/")[0]!) !== undefined ? `design:${name.replace(/^section:/, "")}` : name; };
function heroOn(p: Project, page: string): PageSpec["sections"][number] {
  const hero = p.page(page)?.sections.find((s) => s.section === "hero");
  if (hero === undefined) throw new ScootError("hero.none", p.page(page) === undefined ? `There is no page "${page}".` : `The page "${page}" does not start with a hero.`, p.page(page) === undefined ? `Use one of: ${p.pages.map((x) => x.name).join(", ") || "none yet"}.` : "Choose its sections first.", { run: p.page(page) === undefined ? "vbs set design" : `vbs go page:${page}` });
  return hero;
}
export function setHero(p: Project, page: string, design: string): void {
  const hero = heroOn(p, page), spec = p.page(page)!;
  const name = choose(design, HERO_NAMES, "design");
  p.savePage({ ...spec, sections: spec.sections.map((s) => (s.id === hero.id ? { ...s, design: name } : s)) });
  const content = p.content(page, hero.id);
  if (content !== null) p.save(`src/data/${page}/${hero.id}.json`, { ...content, style: name });
}

/** Every section that has more than one design. */
export interface At { at: string; page: string; id: string; section: string; now: string; designs: number }
const namesOf = (section: string): readonly string[] => (section === "hero" ? HERO_NAMES : designsOf(section));
const nowOf = (p: Project, page: string, s: PageSpec["sections"][number]): string => { const names = namesOf(s.section), style = String(p.content(page, s.id)?.["style"] ?? s.design ?? ""); return names.includes(style) ? style : names[0] ?? ""; };
export const placesOf = (p: Project): At[] => p.pages.flatMap((x) => x.sections.filter((s) => namesOf(s.section).length > 1 && p.content(x.name, s.id) !== null).map((s) => ({ at: `${x.name}/${s.id}`, page: x.name, id: s.id, section: s.section, now: nowOf(p, x.name, s), designs: namesOf(s.section).length })));
function placeOf(p: Project, at: string): { page: PageSpec; section: PageSpec["sections"][number] } {
  const [name = "", id = ""] = at.split("/"), page = p.page(name), section = page?.sections.find((s) => s.id === id);
  if (page === undefined) throw new ScootError("design.place", `There is no page "${name}".`, `The pages are: ${p.pages.map((x) => x.name).join(", ") || "none yet"}. Write the page, a slash and the section, such as ${placesOf(p).find((x) => x.section !== "hero")?.at ?? "home/features"}.`, { run: "vbs set design" });
  if (section === undefined) { const near = closest(id, page.sections.map((s) => s.id)); throw new ScootError("design.place", id === "" ? `Which section of "${name}"?` : `The page "${name}" has no section "${id}".`, `${near === null || id === "" ? "" : `Did you mean "${near}"? `}Its sections are: ${page.sections.map((s) => s.id).join(", ")}.`, { run: "vbs set design" }); }
  if (namesOf(section.section).length < 2) throw new ScootError("design.one", `"${id}" has one design only, so there is nothing to choose.`, "Change another section.", { run: "vbs set design" });
  if (section.section !== "hero" && p.content(name, id) === null) throw new ScootError("content.none", `The section "${id}" has no words yet.`, "Write them first. Then it gets a design.", { run: `vbs go section:${at}` });
  return { page, section };
}
/** The design of one section, by its place: home/features. @returns what to tell the user */
export function setDesign(p: Project, at: string, design: string): string {
  const { page, section } = placeOf(p, at);
  const name = choose(design, namesOf(section.section), "design");
  if (section.section === "hero") setHero(p, page.name, name); else p.save(`src/data/${page.name}/${section.id}.json`, { ...p.content(page.name, section.id), style: name });
  const all = choices(p, page.name, section.id), mine = all.find((c) => c.name === name)!, fit = all.filter(fits).map((c) => c.name);
  if (fits(mine)) return "Saved.";
  return `Saved, but look at it once: ${[mine.clash === null ? null : `it does not go well with "${mine.clash.id}" next to it, because ${mine.clash.why}`, mine.words].filter(Boolean).join("; and ")}.\nDesigns that fit here: ${fit.slice(0, 8).join(", ") || "none, so change the section next to it"}\nTake it back: vbs undo`;
}
const standing = (p: Project, page: PageSpec): Stands[] => page.sections.map((s) => { const style = p.content(page.name, s.id)?.["style"] ?? s.design; return { id: s.id, design: `${s.section}/${String(style ?? "")}`, fit: fitOf(s.section, style) }; });
export const clashesOn = (p: Project, page: PageSpec): Clash[] => clashes(standing(p, page));

/** One design a section could have. `clash`: the neighbour it does not go with, and why. `words`: why it does not suit what the section says. */
export interface Choice { name: string; says: string; clash: { id: string; why: string } | null; words: string | null }
export const fits = (c: Choice): boolean => c.clash === null && c.words === null;
/** Every design of a section, with what speaks against it where it stands. The menu, the commands and the doctor all ask here. */
export function choices(p: Project, page: string, id: string): Choice[] {
  const spec = p.page(page)!, i = spec.sections.findIndex((s) => s.id === id), section = spec.sections[i]!.section, all = standing(p, spec);
  const above = all[i - 1], below = all[i + 1], content = p.content(page, id) ?? {}, pictures = Object.keys(p.images).length > 0;
  const scrolling = all.filter((s) => s.id !== id && s.fit.move === "scroll");
  const next = (own: Fit): Choice["clash"] => {
    const up = above === undefined ? null : clash(above.fit, own), down = below === undefined ? null : clash(own, below.fit);
    if (up !== null) return { id: above!.id, why: up };
    if (down !== null) return { id: below!.id, why: down };
    return own.move === "scroll" && scrolling.length > 1 ? { id: scrolling[1]!.id, why: "a third section that moves with the scrolling makes the page feel stuck" } : null;
  };
  const wants = "it is made for real pictures, and there are none yet";
  if (section === "hero") return HERO_NAMES.map((name) => ({ name, says: HEROES[name].says, clash: next(fitOf("hero", name)), words: "photo" in HEROES[name] && !pictures ? wants : "extra" in HEROES[name] && HEROES[name].extra === "form" && !sendingOf(p.config, p.brand).ready ? "its form has nowhere to send to yet" : null }));
  return designsOf(section).map((name) => {
    const d = DESIGNS[section]![name]!, { min, max } = d;
    return { name, says: d.says, clash: next(fitOf(section, name)), words: !suits(d, content, true) ? `it is made for ${min === undefined ? `up to ${max}` : max === undefined ? `${min} or more` : `${min} to ${max}`} items` : !suits(d, content, pictures) ? wants : null };
  });
}
/** The designs of a section that suit its words and go with its neighbours. */
export const fitting = (p: Project, page: string, id: string): string[] => choices(p, page, id).filter(fits).map((c) => c.name);
/** Decide the design of a section that has none yet. */
export function decideDesign(p: Project, page: PageSpec, id: string, content: Record<string, unknown>): string | null {
  const i = page.sections.findIndex((s) => s.id === id), all = standing(p, page);
  // A neighbour without words has no design yet, so it cannot clash.
  const known = (n: number): Stands["fit"] | undefined => { const s = page.sections[n]; return s === undefined || p.content(page.name, s.id) === null ? undefined : all[n]!.fit; };
  return designFor(page.sections[i]!.section, content, `${p.brand.name}/${page.name}/${id}`, { above: known(i - 1), below: known(i + 1), page: all.filter((s) => s.id !== id && p.content(page.name, s.id) !== null), pictures: Object.keys(p.images).length > 0, still: p.config.motion === "none" });
}

const pad = (text: string, to: number): string => text.padEnd(to);
const row = (name: string, now: string, says: string): string => `  ${pad(name, 12)}${pad(now.slice(0, 22), 24)}${says}`;
/** `vbs set` alone: every setting, what it is now, and how to change it. */
export function settingsHelp(p: Project): string {
  const some = (names: string[]): string => names.map((k) => row(k, SETTINGS[k]!.now(p.config), SETTINGS[k]!.says)).join("\n");
  const looks = ["palette", "accent", "look", "header", "footer", "background", "motion"], touches: string[] = [...EFFECT_KINDS], fields: string[] = [...FIELD_KINDS];
  const places = placesOf(p), hero = places.find((x) => x.section === "hero");
  return `SETTINGS

  ${pad("name", 12)}${pad("now", 24)}what it does

How the whole site looks
${some(looks)}

One section at a time
${row("design", places.length === 0 ? "no sections yet" : `${places.length} sections`, "how a section is arranged; the words stay the same")}
${row("hero", hero === undefined ? "none yet" : `${hero.page}: ${hero.now}`, "the top of a page")}

Small touches
${some(touches)}

The fields of forms
${some(fields)}

How it works
${some(Object.keys(SETTINGS).filter((k) => !looks.includes(k) && !touches.includes(k) && !fields.includes(k)))}

See what one can be:     vbs set palette
Change it:               vbs set palette ocean
The design of a section: vbs set design
Try them while looking:  vbs dev, then the scooter at the bottom right
Take the last one back:  vbs undo
Put the site online:     vbs docs publish`;
}
/** `vbs set palette` without a value: everything it can be. */
export function settingHelp(p: Project, given: string): string {
  const name = nameOf(p, given), mark = (n: string, now: string): string => (n === now ? "   (now)" : "");
  if (name === "design") {
    const places = placesOf(p), one = places.find((x) => x.section !== "hero") ?? places[0];
    if (one === undefined) return "No section has words yet, so there is no design to choose. First: vbs next";
    return `Every section can be arranged in other ways. The words stay the same.\n\n  ${pad("section", 26)}${pad("design now", 14)}it can be\n${places.map((x) => `  ${pad(x.at, 26)}${pad(x.now, 14)}${x.designs} designs`).join("\n")}\n\nSee the designs of one: vbs set design:${one.at}\nWhat goes together:     vbs docs fit`;
  }
  if (name === "hero" && !placesOf(p).some((x) => x.section === "hero")) return `The designs for the top of a page:\n\n${HERO_NAMES.map((n) => `  ${pad(n, 12)}${HEROES[n].says}`).join("\n")}\n\nChange it: vbs set hero:home ${HERO_NAMES[0]}`;
  if (name === "hero" || name.startsWith("hero:") || name.startsWith("design:")) {
    const at = name.startsWith("design:") ? name.slice(7) : name === "hero" ? placesOf(p).find((x) => x.section === "hero")!.at : `${name.slice(5)}/${heroOn(p, name.slice(5)).id}`;
    const { page, section } = placeOf(p, at), all = choices(p, page.name, section.id), good = all.filter(fits), rest = all.filter((c) => !fits(c)), now = nowOf(p, page.name, section);
    return `The designs for "${section.id}" on the page "${page.name}". The words stay the same.\n\n${good.map((c) => `  ${pad(c.name, 14)}${c.says}${mark(c.name, now)}`).join("\n") || "  None fits here. Change the section next to it, or put another one between them."}${rest.length === 0 ? "" : `\n\nThese do not fit here. You can still choose them:\n${rest.map((c) => `  ${pad(c.name, 14)}${c.clash === null ? c.words : `not next to "${c.clash.id}": ${c.clash.why}`}${mark(c.name, now)}`).join("\n")}`}\n\nChange it: vbs set design:${at} ${(good.find((c) => c.name !== now) ?? all.find((c) => c.name !== now))!.name}`;
  }
  if (/^(?:effects?|touch(?:es)?)$/.test(name)) return `Small touches for the whole site. Each one has a single choice.\n\n${EFFECT_KINDS.map((k) => `${k}: ${EFFECTS[k].says}\n${Object.entries(EFFECTS[k].all as Record<string, string>).map(([n, says]) => `  ${pad(n, 14)}${says}${mark(n, p.config[k])}`).join("\n")}`).join("\n\n")}\n\nChange one: vbs set cards ${Object.keys(EFFECTS.cards.all)[0]}`;
  const key = choose(name, Object.keys(SETTINGS), "setting");
  const s = SETTINGS[key]!, options = s.options?.(), now = s.now(p.config);
  return `${key}: ${s.says}\nNow: ${now}\n${options === undefined ? "" : `\n${Object.entries(options).map(([k, v]) => `  ${pad(k, 14)}${v}${mark(k, now)}`).join("\n")}\n`}\nChange it: vbs set ${key} ${s.example ?? Object.keys(options ?? {}).find((k) => k !== now) ?? now}`;
}
