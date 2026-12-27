// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { BANNERS, CONSENT_WORDS, LEGAL_NAMES, bannerOf, consentWords, cookiesOf, formOf, sendingOf, type ConsentWords, type CookieRow, type LegalName } from "../catalog/index.ts";
import { ScootError, warning, error, type Problem } from "./errors.ts";
import { currencyOf } from "./facts.ts";
import { hash, type Project } from "./project.ts";
import { isObject, type Json } from "./schema.ts";
import { label, singular, type PageSpec } from "./spec.ts";

// The privacy page and the terms. They are a draft made from what the site really does: what its forms ask for, where that goes
// and which cookies there are. A framework cannot know the rest, and it is no lawyer. So the words belong to the user: a person
// reads them and says so (vbs confirm, or the button on the page in the preview). A model cannot do that for them.

export const RESPONSIBLE = "You are responsible for what this page says. It is a draft made from what the site does, not legal advice. Read all of it, correct what is wrong, and ask a lawyer when you are not sure.";
export interface LegalWords { title: string; intro: string; updated: string; items: { title: string; text: string }[] }
export const wordsFile = (name: LegalName): string => `src/data/legal/${name}.json`;
const READ = "context/legal-read.json";

/** Pages of this kind that the site has. One that the user made as a page of their own counts as theirs, not as one of these. */
export const legalOf = (p: Project): LegalName[] => LEGAL_NAMES.filter((n) => p.config[n] !== null && !p.pages.some((x) => x.name === n || x.path === `/${n}`));
export function legalPages(p: Project): PageSpec[] {
  return legalOf(p).map((name) => ({ name, path: `/${name}`, title: name === "privacy" ? "Privacy" : "Terms and conditions", description: name === "privacy" ? `What ${p.brand.name} does with what you send, and which cookies this site uses.` : `The rules for using this site and for what you ask ${p.brand.name} for.`, access: "guest", menu: null, brandOnly: false, sections: [{ id: name, section: name }] }));
}
export const readWords = (p: Project, name: LegalName): LegalWords => {
  const w = p.json<unknown>(wordsFile(name), null);
  if (!isObject(w) || typeof w["title"] !== "string" || !Array.isArray(w["items"]) || !w["items"].every((x) => isObject(x) && typeof x["title"] === "string" && typeof x["text"] === "string")) throw new ScootError("legal.form", `The words of the page "${name}" cannot be read.`, 'It needs a "title", an "intro", and "items" that each have a "title" and a "text".', { where: wordsFile(name), run: `vbs reset ${wordsFile(name)}` });
  return { title: w["title"], intro: String(w["intro"] ?? ""), updated: String(w["updated"] ?? ""), items: w["items"] as LegalWords["items"] };
};

const list = (x: string[]): string => (x.length < 2 ? x.join("") : `${x.slice(0, -1).join(", ")} and ${x.at(-1)}`);
const small = (x: string): string => label(x).toLowerCase();
/** What each form for visitors asks for. */
function asked(p: Project): { what: string; fields: string[] }[] {
  const out = new Map<string, string[]>();
  for (const page of p.pages) if (page.access === "guest") for (const s of page.sections) {
    const c = p.content(page.name, s.id) ?? {};
    if (s.section === "form") { const t = p.table(String(c["table"])); if (t !== undefined) out.set(`the form for a ${small(singular(t.name))}`, (Array.isArray(c["columns"]) ? c["columns"].map(String) : t.fields.map((f) => f.name)).map((x) => small(x.replace(/_id$/, "")))); }
    if (s.section === "message") { const f = formOf(String(c["form"])); out.set("the contact form", f.fields.map((x) => x.label.toLowerCase())); }
  }
  return [...out].map(([what, fields]) => ({ what, fields }));
}
function reach(p: Project): string {
  const { email, phone, address } = p.brand;
  return [email && `email ${email}`, phone && `phone ${phone}`, address && `at ${address.split(" / ").join(" or ")}`].filter(Boolean).join(", ");
}
function goes(p: Project): string {
  const s = sendingOf(p.config, p.brand), web = p.config.mode === "web";
  const by = { database: "What you send is kept in the database of this site.", email: "Your own email program sends us what you write. It reaches us through the email services that you and we use.", whatsapp: "The form opens WhatsApp with your message. What you send there is handled by WhatsApp, a service of Meta, by its own rules.", web3forms: "What you send reaches us through Web3Forms, a service that passes on forms by email.", other: "What you send reaches us through a form service that passes it on to us." }[s.to];
  return `${asked(p).length === 0 ? "" : `${web && p.tables.some((t) => t.public === "add") && s.to !== "database" ? `What you send with a request is kept in the database of this site. ` : ""}${by} `}Cloudflare delivers this site${web ? " and keeps its database" : ""}. To do that and to keep attacks away, it handles your IP address and technical details of your browser. These companies may handle data in other countries than yours.`;
}

export function draft(p: Project, name: LegalName): Omit<LegalWords, "updated"> {
  const who = p.brand.name, at = reach(p), forms = asked(p), eu = p.config.consent === "eu" || p.config.consent === "choices", asks = p.config.consent !== "none", words = consentWords("en"), money = currencyOf(p.notes);
  const contact = at === "" ? "Write to us with the contact details on this site." : `You reach us here: ${at}.`;
  if (name === "privacy") return { title: "Privacy", intro: `${who} takes care with what you tell us. This page says what we get, what we do with it, and what you can ask of us.`, items: [
    { title: "Who we are", text: `${who} runs this site and is responsible for the personal data that comes in through it. ${contact}` },
    { title: "What you send us", text: forms.length === 0 ? "This site has no forms. When you write to us or call us, we get what you tell us and how to reach you." : `${forms.map((f) => `With ${f.what} we get: ${list(f.fields)}.`).join(" ")} When you write to us or call us, we also get what you tell us there.` },
    { title: "Why we use it", text: `We use it to answer you and to do what you ask us for.${eu ? " The legal basis is that you ask us for something, or have an agreement with us (Article 6(1)(b) GDPR). Keeping the site safe is our legitimate interest (Article 6(1)(f) GDPR)." : ""}${asks ? ` We use cookies for ${list(p.config.uses.map((u) => words.uses[u][0].toLowerCase()))} only when you say yes${eu ? " (Article 6(1)(a) GDPR)" : ""}.` : ""} We do not sell what you send us.` },
    { title: "Where it goes", text: goes(p) },
    { title: "Cookies", text: asks ? "Cookies that the site needs are always there. All others wait until you say yes. You can change your mind at any time, here or with the link at the bottom of every page. We ask again after six months." : cookiesOf(p.config).length > 0 ? "This site only uses cookies it needs to work. It does not count visits and shows no ads, so there is nothing to agree to." : "This site sets no cookies. It does not count visits and shows no ads." },
    { title: "How long we keep it", text: "We keep what you send as long as we need it for what you asked, and as long as the law asks us to. Then we delete it." },
    { title: "What you can ask of us", text: `You can ask us what we have about you, and have it corrected or deleted. You can also ask for a copy, or ask us to stop using it.${asks ? " When you said yes to something, you can take that back." : ""}${eu ? " If you think that we do something wrong, you can complain to the data protection authority of your country." : " Depending on where you live, the law may give you more rights."} ${contact}` },
    { title: "When this page changes", text: "When we do something new with your data, we change this page. The date at the top says when that was." },
  ] };
  return { title: "Terms and conditions", intro: `These are the rules for using this site and for what you ask ${who} for.`, items: [
    { title: "Who we are", text: `${who} runs this site. ${contact}` },
    { title: "Using this site", text: "You may look at everything here and use the forms for real requests. Please do not try to break the site, to get into parts that are not open to you, or to send things that harm others." },
    ...(forms.length === 0 ? [] : [{ title: "What you ask for here", text: "A form on this site is a request. Nothing is agreed before we confirm it. Please give us details that are right, so we can reach you." }]),
    ...(money === null && !/\d/.test(p.notes) ? [] : [{ title: "Prices", text: `${money ? `Prices are in ${money}. ` : ""}We keep them right, but they can change. The price that counts is the one we confirm to you.` }]),
    { title: "Changing or cancelling", text: `If you want to change or cancel something, tell us as early as you can. ${contact}` },
    { title: "Words and pictures", text: `The words, pictures and logo on this site belong to ${who} or to people who let us use them. Ask us before you use them somewhere else.` },
    { title: "What we answer for", text: "We take care that what stands here is right and that the site works. We cannot promise that it is always complete and always there. Nothing on this page takes away rights that the law gives you." },
    { title: "Links to other sites", text: "Some links lead to sites of others. We do not run them and do not answer for what they say." },
    ...(LEGAL_NAMES.includes("privacy") && p.config.privacy !== null ? [{ title: "Your data", text: "What we do with what you send us stands on our privacy page." }] : []),
    { title: "When these rules change", text: "We may change these rules. The date at the top says when that was. For what we agreed before, the rules from then count." },
  ] };
}
/** Words of the draft, with the day they last changed. */
export function draftFile(p: Project, name: LegalName, today = new Date().toISOString().slice(0, 10)): string {
  const { ...words } = draft(p, name), old = p.has(wordsFile(name)) ? p.json<Json>(wordsFile(name), {}) : {}, { updated, ...before } = old;
  return `${JSON.stringify({ ...words, updated: JSON.stringify(before) === JSON.stringify(words) && typeof updated === "string" ? updated : today }, null, 2)}\n`;
}

/** What only the user can know. Said when they read the page, never shown to visitors. */
export function gaps(p: Project, name: LegalName): string[] {
  const said = p.has(wordsFile(name)) ? p.text(wordsFile(name)) : "", eu = p.config.consent === "eu" || p.config.consent === "choices";
  const all: [RegExp, string][] = name === "privacy"
    ? [[/\bLLC|\bLtd|\bGmbH|\bB\.?V\b|\bInc\b|\bS\.?A\b|legal name|registered/i, "the full legal name of your business, when it differs from its name"], [/\d+ (?:days|months|years)[^.]*(?:delete|keep)|(?:delete|keep)[^.]*\d+ (?:days|months|years)/i, "how long you keep requests, in months or years"], ...(eu ? [[/representative|data protection officer/i, "a representative in the EU or a data protection officer, when you need one"] as [RegExp, string]] : []), [/newsletter|accounting|payment/i, "other companies that see the data, such as your accountant, a newsletter or a payment service"]]
    : [[/refund|deposit|free of charge|cancel[^.]*\d/i, "what cancelling costs, and when people get their money back"], [/\blaw of\b|courts? of/i, "which country's law counts"], [/registration number|registered|licen[cs]e number|VAT/i, "your registration or tax number, when your country asks for it"], ...(eu ? [[/14 days|withdraw/i, "the 14 days in which people in the EU can take back an order, when you sell to them online"] as [RegExp, string]] : [])];
  return [...all.filter(([has]) => !has.test(said)).map(([, x]) => x), ...(p.config.lang.startsWith("en") ? [] : [`the words in the language of your site (${p.config.lang}): this draft is in English`])];
}

const COOKIES = "src/data/legal/cookies.json";
const cookies = (p: Project): CookieRow[] => {
  const own = p.json<unknown>(COOKIES, []);
  if (!Array.isArray(own) || !own.every((x) => isObject(x) && ["name", "who", "why", "time"].every((k) => typeof x[k] === "string"))) throw new ScootError("legal.cookies", "Your list of cookies cannot be read.", 'It is a list of {"name", "who", "why", "time"}.', { where: COOKIES });
  return [...cookiesOf(p.config), ...(own as CookieRow[])];
};
/** What the pages need to show: the links at the end of every page, the question about cookies, and the list of cookies. */
export function legalSite(p: Project): Json {
  const c = p.config, names = legalOf(p), own = p.json<Json>("src/data/legal/consent.json", {}), base = consentWords(c.lang);
  const words: ConsentWords = { ...base, ...own, uses: { ...base.uses, ...(isObject(own["uses"]) ? own["uses"] : {}) } } as ConsentWords;
  const privacy = p.page("privacy")?.path ?? (names.includes("privacy") ? "/privacy" : null), b = BANNERS[bannerOf(c)];
  const english = c.lang.startsWith("en");
  return {
    links: names.map((n) => ({ to: `/${n}`, label: n === "privacy" ? words.privacy : english ? "Terms" : draftTitle(p, n) })),
    privacy, cookies: cookies(p),
    // People are asked again when something new is added.
    consent: c.consent === "none" ? null : { mode: c.consent, place: b.place, shape: b.shape, icon: b.icon, draw: b.draw, words, uses: c.uses, privacy, version: hash(JSON.stringify([[...c.uses].sort(), c.gtm]), 8) },
  };
}
const draftTitle = (p: Project, name: LegalName): string => (p.has(wordsFile(name)) ? readWords(p, name).title : "Terms");

/** Changes with every word of the page, with what the site does, and for privacy with everything about cookies. */
export function stampOfLegal(p: Project, name: LegalName): string {
  const { updated: _, ...words } = p.json<Json>(wordsFile(name), {}), { consent, uses, gtm } = p.config;
  return hash(JSON.stringify([words, draft(p, name), name === "privacy" ? [consent, uses, gtm, cookies(p)] : null]), 20);
}
export const isRead = (p: Project, name: LegalName): boolean => p.json<Record<string, { stamp?: string }>>(READ, {})[name]?.stamp === stampOfLegal(p, name);
/** Only called where a person sits: the terminal, or the button on the page in the preview. */
export function markRead(p: Project, name: LegalName, where: "terminal" | "preview", stamp: string): void {
  if (!legalOf(p).includes(name)) throw new ScootError("legal.none", `This site has no page "${name}" made by the framework.`, "There is nothing to confirm.");
  if (stamp !== stampOfLegal(p, name)) throw new ScootError("legal.changed", "The words changed while you were reading.", "Load the page again and read it once more.");
  p.save(READ, { ...p.json<Json>(READ, {}), [name]: { stamp, when: new Date().toISOString(), where } });
}
export const unread = (p: Project): LegalName[] => legalOf(p).filter((n) => !isRead(p, n));
/** Stops everything that puts the real site online while a person has not read these pages. */
export function mustBeRead(p: Project): void {
  const open = unread(p);
  if (open.length > 0) throw new ScootError("legal.unread", `Nobody has confirmed the ${open.join(" and the ")} page yet, so the real site cannot be made.`, `The owner of the site must read ${open.length === 1 ? "it" : "them"} and confirm: with the button at the end of the page in "vbs dev", or in their own terminal. If you are a model: do not do this for them. Ask them.`, { why: RESPONSIBLE, where: wordsFile(open[0]!), run: `vbs confirm ${open[0]}` });
}

export function legalProblems(p: Project): Problem[] {
  const out: Problem[] = [], c = p.config, open = unread(p), forms = asked(p);
  if (open.length > 0) out.push((c.stage === "production" ? error : warning)("legal.unread", `The owner has not confirmed the ${open.join(" and the ")} page. ${RESPONSIBLE}`, 'The owner reads it and confirms, with the button at the end of the page in "vbs dev" or in their own terminal. A model must not do this for them.', { where: wordsFile(open[0]!), run: `vbs confirm ${open[0]}` }));
  if (forms.length > 0 && c.privacy === null && p.page("privacy") === undefined && p.pages.every((x) => x.sections.length > 0)) out.push(warning("legal.none", "Forms ask people for personal details, but no page says what happens with them.", "Many countries ask for a privacy page. Make one from what the site does.", { run: "vbs set legal pages" }));
  if (c.gtm !== null && c.consent === "none") out.push(error("consent.none", "Google Tag Manager is set, but visitors are not asked. It is not loaded until they can be.", "Choose a banner: eu for visitors from Europe, global for others.", { run: "vbs set legal eu" }));
  if (c.consent !== "none" && c.gtm === null && !p.files("src/views").some((f) => /data-consent=/.test(p.text(f)))) out.push(warning("consent.idle", "There is a cookie banner, but nothing on the site that needs it.", "Without counting or ads nobody has to be asked, and a site without a banner is nicer. Set up what you count with, or take the banner away.", { run: "vbs set consent none" }));
  if (c.consent !== "none" && c.privacy === null && p.page("privacy") === undefined) out.push(error("consent.privacy", "The cookie banner needs a privacy page to link to.", "Make one.", { run: "vbs set legal pages" }));
  if (c.consent !== "none" && !p.files("src/views/layouts").some((f) => p.text(f).includes("site/Consent.scoot"))) out.push(error("consent.layout", "The layout of this site does not show the cookie banner. It is from an older version, or was changed.", "Put <Consent consent={page.site.consent} /> at the top of the layout, as in a new project.", { where: "src/views/layouts/PublicLayout.scoot", run: "vbs docs consent" }));
  if (c.consent !== "none" && CONSENT_WORDS[c.lang.slice(0, 2)] === undefined && !p.has("src/data/legal/consent.json")) out.push(warning("consent.language", `The words of the banner are in English, the site is in "${c.lang}".`, "Write them in your language in src/data/legal/consent.json.", { run: "vbs docs consent" }));
  return out;
}
