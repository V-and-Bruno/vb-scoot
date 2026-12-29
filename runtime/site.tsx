// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { drizzle } from "drizzle-orm/d1";
import { desc, eq, inArray } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { csrf } from "hono/csrf";
import { EFFECT_KINDS, fieldsOf, sizeOfChoices, SECTIONS, SECTION_NAMES, anchorsOf, kindOf, mayGoTo, HEROES, HERO_NAMES, colorsOf, formOf, heroOf, sendingOf, type SectionName } from "../catalog/index.ts";
import { checkShape, isObject, type Json, type Known } from "../src/schema.ts";
import { ScootError } from "../src/errors.ts";
import { directionOf } from "../src/access.ts";
import { LAYERS, columnName, columnsOf, fieldName, label, nameOf, type Brand, type Config, type Layer, type PageSpec, type TableSpec } from "../src/spec.ts";
import { addPerson, address, checkPassword, otherAdmins, setPassword, signIn, signOut, tooMany, whoIs, type Db, type Person } from "./auth.ts";
import { askerOf, mayRead as mayReadAs, offered, titleOf } from "../src/guide/tables.ts";
import { Refused, leftOut, viewOf, type Table } from "./data.ts";
import { live, type Live } from "./live.ts";
import { tableRoutes, totals } from "./change.ts";
import { fitColumns } from "../src/table-core.ts";
import type { Ctx, Router } from "./http.ts";
import * as own from "./tables.ts";

export interface Image { src: string; srcset: string; width: number; height: number; alt: string }
/** What the admin changed about a page in the panel: its name in the menu, its title for search, its address. */
export interface PageMeta { label?: string; title?: string; path?: string }
export interface Seo { title: string; description: string; url: string | null; image: string | null; noindex: boolean; schema: unknown }
export interface Site {
  config: Config; brand: Brand;
  /** the button that opens a chat, when that is how to reach the business */
  chat?: { label: string; to: string } | null;
  /** how a price in a list is written: "AED" or "$" */
  currency?: string | null;
  pages: Record<string, { spec: PageSpec; contents: Record<string, Json>; view: ComponentType<any>; seo: Seo }>;
  sections: Record<string, ComponentType<any>>;
  /** "features/stack": designs other than the first of a section */
  designs?: Record<string, ComponentType<any>>;
  /** the pages about privacy and terms, and the question about cookies: see src/legal.ts */
  legal?: Json;
  images: Record<string, Image>; logo: Image | null;
  /** names the user gave to clicks: "home/hero/Join now" -> "join_now" */
  events: Record<string, string>;
  tables: TableSpec[]; schema: Record<string, any>;
  /** tables that were put away, and the number of the last change from the panel that this build knows */
  away?: TableSpec[]; change?: number;
  router: Router | null;
  files: { css: string; js: string; adminJs: string; adminCss: string };
  docs: string;
  before: ((c: Context) => Response | undefined | Promise<Response | undefined>) | null;
}
export interface Rules { maintenance: boolean; message: string; redirects: { from: string; to: string }[]; blocked: string[] }
const NO_RULES: Rules = { maintenance: false, message: "We are making some changes. Please come back soon.", redirects: [], blocked: [] };
interface Placed { id: string; section: string; design?: string; content: Json }

/** The privacy page and the terms are changed in their files and read by the owner again, not in the panel. */
const isLegal = (spec: PageSpec): boolean => spec.sections.some((s) => s.section === "privacy" || s.section === "terms");

const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40);
export const eventKey = (page: string, section: string, name: string): string => `${page}/${section}/${name}`;

/** One address, or several with a slash between them, each with its map. */
const spots = (address: unknown): { label: string; to: string }[] => (typeof address === "string" ? address.split(" / ") : []).map((label) => ({ label, to: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(label)}` }));

export function createSite(site: Site) {
  const { config } = site;
  // The tables can change while the site runs, so everything below asks for them again.
  const now = live({ tables: site.tables, away: site.away ?? [] }, site.change ?? 0, site.schema);
  const at = (db: Db | null): Live => (db === null ? now.first : (viewOf(db) as Live | undefined) ?? now.first);
  const known = (db: Db): Known => ({ images: Object.keys(site.images), tables: Object.fromEntries(at(db).specs.map((t) => [t.name, columnsOf(t)])), paths: Object.values(site.pages).map((p) => p.spec.path), said: JSON.stringify([site.brand, Object.values(site.pages).map((p) => p.contents)]) });
  /** The sections as they fit the tables of this moment: fields that were changed or put away are followed. */
  const fitted = (items: Placed[], db: Db | null, visitor: boolean): Placed[] => items.map((item) => {
    const t = at(db).tables[String(item.content["table"] ?? "")]?.spec, columns = item.content["columns"];
    return t === undefined || !Array.isArray(columns) ? item : { ...item, content: { ...item.content, columns: fitColumns(t, columns.map(String), item.section === "form", visitor) } };
  });

  const phoneLink = site.brand.phone === null ? null : { label: site.brand.phone, to: site.chat?.to ?? `tel:${site.brand.phone.replace(/[^+\d]/g, "")}` };
  const ways = (): Json[] => [
    ...(phoneLink === null ? [] : [{ icon: site.chat ? "chat" : "phone", ...phoneLink }]),
    ...(site.brand.email === null ? [] : [{ icon: "mail", label: site.brand.email, to: `mailto:${site.brand.email}` }]),
    ...spots(site.brand.address).map(({ label, to }) => ({ icon: "map", label, to })),
  ];
  /** What a contact section shows: [name, words, link, icon]. Where the chat is the way to order, the number opens it. */
  const reach = (c: Json): [string, unknown, string | null, string][] => [
    ...(c["email"] === undefined ? [] : [["Email", c["email"], `mailto:${String(c["email"])}`, "mail"] as [string, unknown, string, string]]),
    ...(c["phone"] === undefined ? [] : [[site.chat ? "WhatsApp" : "Phone", c["phone"], site.chat?.to ?? `tel:${String(c["phone"]).replace(/[^+\d]/g, "")}`, site.chat ? "chat" : "phone"] as [string, unknown, string, string]]),
    ...spots(c["address"]).map(({ label, to }): [string, unknown, string, string] => ["Address", label, to, "map"]),
    ...(c["hours"] === undefined ? [] : [["Hours", c["hours"], null, "clock"] as [string, unknown, null, string]]),
  ];
  /** A number that is money, written the way the user writes it. */
  const MONEY = /price|cost|fee|rate|deposit|total|amount/;
  const money = (n: number): string => { const text = n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }); return !site.currency ? text : /^[A-Z]/.test(site.currency) ? `${site.currency} ${text}` : `${site.currency}${text}`; };
  /** The one button of the header and the footer: what the home page asks people to do when that is a form, else the best place to get in touch. */
  const contact = ((): Json | null => {
    const pages = Object.values(site.pages).filter((p) => p.spec.access === "guest");
    const first = Object.values(site.pages["home"]?.contents ?? {}).map((c) => c["action"] as Json | undefined).find((a) => typeof a?.["to"] === "string" && typeof a["label"] === "string" && String(a["label"]).length <= 22 && pages.some((p) => p.spec.name !== "home" && p.spec.path === String(a["to"]).split("#")[0] && p.spec.sections.some((s) => s.section === "form")));
    if (first !== undefined) return { label: first["label"], to: first["to"], event: "click_contact" };
    for (const kinds of [["message", "form"], ["contact"]]) {
      // A chat is one step; a section with the number in it is two.
      if (kinds[0] === "contact" && site.chat) return { ...site.chat, event: "click_contact" };
      const found = pages.flatMap((p) => p.spec.sections.filter((s) => kinds.includes(s.section)).map((s) => ({ page: p.spec, id: s.id }))).sort((a, b) => Number(b.page.name === "contact") - Number(a.page.name === "contact"))[0];
      if (found !== undefined) return { label: found.page.path === "/" || found.page.name === "contact" ? "Contact us" : found.page.menu ?? "Contact us", to: found.page.path === "/" ? `/#${found.id}` : found.page.path, event: "click_contact" };
    }
    return phoneLink === null ? null : { label: "Call us", to: phoneLink.to, event: "click_contact" };
  })();

  /** Links get their event name, image names become images, tables become rows. */
  async function fill(page: string, item: Placed, db: Db | null, person: Person | null): Promise<Json> {
    const walk = (v: unknown, field?: string): unknown => {
      if (Array.isArray(v)) return v.map((x) => walk(x));
      if (isObject(v)) return typeof v["to"] === "string" && typeof v["label"] === "string" ? { ...v, event: site.events[eventKey(page, item.id, v["label"])] ?? `click_${slug(v["label"])}` } : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]));
      return field !== undefined && /^image\d?$/.test(field) ? site.images[String(v)] : v;
    };
    const out = walk(item.content) as Json;
    // The same page always gets the same artwork, and pages differ from each other.
    out["seed"] = [...`${site.brand.name}/${page}/${item.id}`].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 99991, 7);
    out["background"] = config.background;
    const ready = (kind: string): Json => {
      const f = formOf(kind);
      const send = sendingOf(config, site.brand, label(kind));
      return { privacy: site.legal?.["privacy"] ?? null, form: { kind, title: label(kind), button: f.button, fields: f.fields.map((x) => ({ ...x, size: sizeOfChoices((x.options ?? []).map((o) => ({ label: o }))), options: x.options?.map((o) => ({ value: o, label: o })) })) }, send: { ...send, action: send.to === "database" ? `/api/form/${page}/${item.id}` : send.action } };
    };
    if (item.section === "hero") {
      const free = HERO_NAMES.filter((n) => !("photo" in HEROES[n]) && !("extra" in HEROES[n]));
      const design = heroOf(String(item.content["style"] ?? item.design ?? (item.content["image"] === undefined ? free[(out["seed"] as number) % free.length] : "classic")));
      return { ...out, design, ...(design.extra === "form" ? ready("callback") : {}) };
    }
    if (item.section === "message") return { ...out, ...ready(String(item.content["form"])), ways: ways() };
    if (item.section === "contact") return { ...out, ways: reach(item.content) };
    if (item.section === "menu") return { ...out, order: site.chat ? { ...site.chat, event: "click_order" } : null };
    const name = item.content["table"];
    if (typeof name !== "string") return out;
    const { tables, cruds, specs } = at(db);
    const spec = tables[name]?.spec;
    if (spec === undefined || db === null) return { ...out, rows: [], inputs: [] };
    const columns = out["columns"] as string[];
    if (item.section === "records") {
      if (!mayRead(spec, person)) return { ...out, rows: [], empty: "Sign in to see this." };
      const { rows, names } = await cruds[name]!.list(db, { size: 100, may: (t) => mayRead(t, person) });
      const show = (column: string, value: unknown): string => {
        if (value === null || value === undefined) return "–";
        const kind = spec.fields.find((f) => f.name === column)?.type;
        return names[column]?.[value as number] ?? (kind === "choice" ? label(String(value)) : (kind === "decimal" || kind === "integer") && MONEY.test(column) ? money(Number(value)) : kind === "boolean" ? (value ? "Yes" : "No") : kind === "date" ? new Date(`${String(value)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : String(value));
      };
      // A column without a single word says nothing to visitors. The team sees it, to fill it in.
      const guest = site.pages[page]?.spec.access === "guest", told = columns.filter((c, i) => i === 0 || !guest || rows.length === 0 || rows.some((r) => r[c] !== null && r[c] !== undefined && r[c] !== ""));
      // People at work read a table faster; visitors like cards.
      return { ...out, columns: told, style: item.content["style"] ?? (guest ? "cards" : "table"), prices: columns.filter((c) => MONEY.test(c) && spec.fields.some((f) => f.name === c && (f.type === "decimal" || f.type === "integer"))), labels: Object.fromEntries(columns.map((c) => [c, columnName(spec, c, specs)])), rows: rows.map((row) => ({ id: row.id, ...Object.fromEntries(columns.map((c) => [c, show(c, row[c])])) })) };
    }
    /** "Monday 19:30, AED 50": what helps to choose, only from a list everyone may read. */
    const about = (t: TableSpec, row: Record<string, unknown>): string | undefined => {
      if (t.public !== "read") return undefined;
      const of = (name: RegExp, types: string[]): unknown => { const f = t.fields.find((x) => name.test(x.name) && types.includes(x.type)); return f === undefined || row[f.name] === null || row[f.name] === "" ? undefined : row[f.name]; };
      const day = of(/^(?:week)?day$|^date$|_day$/, ["choice", "string"]), time = of(/time|^starts?$/, ["string", "choice"]), price = of(MONEY, ["decimal", "integer"]);
      const unit = /_per_([a-z_]+)$/.exec(t.fields.find((x) => MONEY.test(x.name) && (x.type === "decimal" || x.type === "integer"))?.name ?? "")?.[1], per = unit === undefined ? "" : ` per ${unit.replaceAll("_", " ")}`;
      return [[day === undefined ? "" : label(String(day)), time ?? ""].filter((x) => x !== "").join(" "), price === undefined ? "" : `${money(Number(price))}${per}`].filter((x) => x !== "").join(", ") || undefined;
    };
    const inputs = (await Promise.all(columns.filter((c) => person !== null || spec.belongsTo.every((b) => b.field !== c || offered(spec, tables[b.table]!.spec))).map(async (column) => {
      const f = spec.fields.find((x) => x.name === column);
      if (f !== undefined) return { name: f.name, label: fieldName(f), type: f.type, required: f.required || (person === null && askerOf(spec).includes(f.name)), options: f.values?.map((v) => ({ value: v, label: label(v) })) };
      const { table: parent, optional } = spec.belongsTo.find((b) => b.field === column)!;
      // Names of other records are only offered to people who may read them, or when the form is for choosing one.
      const options = mayRead(tables[parent]!.spec, person) || offered(spec, tables[parent]!.spec) ? await cruds[parent]!.list(db, { size: 100, may: (t) => mayRead(t, person) }) : { rows: [], names: {} };
      return { name: column, label: columnName(spec, column, specs), type: "choice", required: (person !== null || tables[parent]!.spec.public !== "read") && optional !== true, options: [...options.rows].sort((a, b) => Number(a.id) - Number(b.id)).map((row) => ({ value: String(row.id), label: titleOf(tables[parent]!.spec, row, options.names), detail: about(tables[parent]!.spec, row) })) };
    }))).map((x) => ({ ...x, size: sizeOfChoices([...(x.options ?? []), ...(x.required ? [] : [{ label: "Not sure" }])]) })).filter((x) => person !== null || x.type !== "choice" || (x.options ?? []).length > 0);
    return { ...out, inputs, privacy: person === null ? site.legal?.["privacy"] ?? null : null, ways: site.pages[page]?.spec.access === "guest" ? ways() : [] };
  }

  async function show(name: string, placed: Placed[] | null, db: Db | null, person: Person | null, preview = false): Promise<string> {
    const page = site.pages[name]!;
    const { away } = at(db);
    const metas = db === null ? {} : await metasOf(db);
    const meta = metas[name] ?? {};
    const path = meta.path ?? page.spec.path;
    const canonical = page.seo.url !== null && meta.path !== undefined ? page.seo.url.replace(/[^/]*\/\/[^/]+.*$/, (url) => new URL(meta.path!, url).href) : page.seo.url;
    const seo = { ...page.seo, title: meta.title ?? page.seo.title, url: canonical };
    // What shows a list that was put away is hidden with it, and comes back with it.
    const items = fitted(placed ?? page.spec.sections.map((s) => ({ ...s, content: page.contents[s.id] ?? {} })), db, person === null).filter((s) => !away.some((t) => t.name === s.content["table"]));
    const sections = await Promise.all(items.map(async (item, i) => ({ id: item.id, Section: site.designs?.[`${item.section}/${String(item.content["style"] ?? "")}`] ?? site.sections[item.section]!, top: i === 0, content: { ...(await fill(name, item, db, person)), turn: i } })));
    const open = Object.values(site.pages).filter((p) => p.spec.menu !== null && allowed(p.spec.access, person));
    // A site with one page has a menu too: the parts of that page.
    const parts = open.length !== 1 ? [] : anchorsOf(metas[open[0]!.spec.name]?.path ?? open[0]!.spec.path, open[0] === page ? items : open[0]!.spec.sections.map((s) => ({ ...s, content: open[0]!.contents[s.id] ?? {} })));
    const menu = parts.length > 0 ? parts : open.map((p) => ({ label: metas[p.spec.name]?.label ?? p.spec.menu!, to: metas[p.spec.name]?.path ?? p.spec.path, ...(p.spec.group === undefined ? {} : { group: p.spec.group }) }));
    const props = { page: { name, path, person, user: person, seo, sections, site: { lang: config.lang ?? "en", dir: directionOf(config.lang ?? "en"), name: site.brand.name, tagline: site.brand.tagline, email: site.brand.email, phone: phoneLink, address: site.brand.address, contact, header: config.header, footer: config.footer, background: config.background, legal: site.legal?.["links"] ?? [], cookies: site.legal?.["cookies"] ?? [], consent: preview || page.spec.access !== "guest" ? null : site.legal?.["consent"] ?? null, year: new Date().getFullYear(), logo: site.logo, menu, motion: preview ? "none" : config.motion, effects: Object.fromEntries(EFFECT_KINDS.map((k) => [`data-${k}`, preview ? "none" : config[k]]).concat(Object.entries(fieldsOf(config)).map(([k, v]) => [`data-${k}`, v]))), look: config.look, ground: colorsOf(config.palette, config.accent).ground, css: site.files.css, js: site.files.js, gtm: config.stage === "production" ? config.gtm : null, dev: config.stage === "development" && !preview } } };
    return `<!doctype html>${renderToStaticMarkup(createElement(page.view, props))}`;
  }

  const metasOf = async (db: Db): Promise<Record<string, PageMeta>> => {
    const row = (await db.select().from(own.settings).where(inArray(own.settings.key, ["pages"])))[0];
    return row === undefined ? {} : JSON.parse(row.value) as Record<string, PageMeta>;
  };
  /** Requests that were already sent on to the page's own address, so they are not sent back. */
  const moved = new WeakSet<Request>();

  const allowed = (layer: Layer, person: Person | null): boolean => LAYERS.indexOf(person?.role ?? "guest") >= LAYERS.indexOf(layer);
  const mayRead = (t: TableSpec, p: Person | null): boolean => mayReadAs(t, p?.role);
  const mayEdit = (t: TableSpec, p: Person | null): boolean => p?.role === "admin" || (p?.role === "employee" && t.employees === "edit");

  const outside = mayGoTo(sendingOf(config, site.brand));
  function server() {
    const app = new Hono<{ Bindings: Record<string, any>; Variables: { db: Db; person: Person | null; settings: Map<string, any> } }>();
    const settingsOf = async (db: Db, keys: string[]): Promise<Map<string, any>> => new Map((await db.select().from(own.settings).where(inArray(own.settings.key, keys))).map((row) => [row.key, JSON.parse(row.value)]));
    const keep = (db: Db, key: string, value: unknown) => { const text = JSON.stringify(value); return db.insert(own.settings).values({ key, value: text }).onConflictDoUpdate({ target: own.settings.key, set: { value: text } }); };
    const bodyOf = async (c: Context): Promise<Record<string, unknown>> => {
      const body: unknown = c.req.header("content-type")?.includes("json") ? await c.req.json().catch(() => null) : await c.req.parseBody();
      if (!isObject(body)) throw new Refused(400, "The request has no readable content.");
      return body;
    };

    /** A page with one thing to say and one way on. */
    const sign = (c: Context, status: 400 | 401 | 403 | 404 | 409 | 429 | 500, title: string, back: string, text = "") => c.html(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(title)}</title><link rel="stylesheet" href="${site.files.css}"><main class="flex min-h-svh flex-col items-center justify-center gap-4 p-8 text-center"><h1 class="text-h1">${escape(title)}</h1>${text === "" ? "" : `<p class="text-lead">${escape(text)}</p>`}<a class="underline" href="/">${escape(back)}</a></main></html>`, status);
    app.onError((error, c) => {
      // A person who opens a page gets a page; a program gets JSON.
      if (c.req.method === "GET" && c.req.header("accept")?.includes("text/html") && !/^\/(admin\/)?api\//.test(new URL(c.req.url).pathname) && !("getResponse" in error)) {
        if (error instanceof Refused) return error.status === 403 ? sign(c, 403, "This page is not open to you", "Back to the start", "Ask the admin of this site if you need it.") : sign(c, error.status, error.message, "Back to the start");
        console.error(error);
        return sign(c, 500, "Something went wrong here", "Back to the start", config.stage === "development" ? String(error.message) : "Please try again in a moment.");
      }
      if (error instanceof Refused) return c.json({ error: error.message, fields: error.fields }, error.status);
      if (error instanceof ScootError) return c.json({ error: `${error.problem.what} ${error.problem.fix}`, where: error.problem.where }, 400);
      if ("getResponse" in error) return (error as any).getResponse();
      console.error(error);
      return c.json({ error: config.stage === "development" ? String(error.message) : "Something went wrong here. Please try again." }, 500);
    });
    app.use(csrf());
    app.use(async (c, next) => {
      const { pathname, search } = new URL(c.req.url);
      const db = drizzle(c.env["DB"]) as unknown as Db;
      const [set] = await Promise.all([settingsOf(db, ["rules"]), now.look(db)]);
      const rules: Rules = { ...NO_RULES, ...set.get("rules") };
      const inside = pathname.startsWith("/admin");
      c.set("db", db);
      c.set("person", null);
      if (rules.blocked.includes(address(c))) return c.text("This address is blocked.", 403);
      const to = rules.redirects.find((r) => r.from === pathname)?.to;
      if (to !== undefined && !inside) return c.redirect(to + search, 301);
      // A page that was given a new address answers there, and its old one points to it.
      if (!inside && !moved.has(c.req.raw) && (c.req.method === "GET" || c.req.method === "HEAD")) {
        const all = Object.entries(await metasOf(db));
        const here = all.find(([, m]) => m.path === pathname)?.[0];
        if (here !== undefined && site.pages[here] !== undefined) {
          const inner = new Request(new URL(site.pages[here]!.spec.path + search, c.req.url), c.req.raw);
          moved.add(inner);
          return app.fetch(inner, c.env);
        }
        const gone = all.find(([n, m]) => m.path !== undefined && site.pages[n]?.spec.path === pathname)?.[1].path;
        if (gone !== undefined) return c.redirect(gone + search, 302);
      }
      const own = await site.before?.(c);
      if (own !== undefined) return own;
      const person = await whoIs(c, db, config);
      c.set("person", person);
      if (rules.maintenance && !inside && person?.role !== "admin") return c.html(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(site.brand.name)}</title><link rel="stylesheet" href="${site.files.css}"><main class="flex min-h-svh items-center justify-center p-8 text-center text-lead">${escape(rules.message)}</main>`, 503, { "retry-after": "3600" });
      await next();
      const gtm = !inside && config.gtm !== null;
      // A tag manager adds scripts of its own, so pages with one are more open. The admin panel never is.
      c.header("content-security-policy", `default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'${outside.form}; frame-ancestors 'self'; font-src 'self' data:; img-src 'self' data: blob:${gtm ? " https:" : ""}; style-src 'self' 'unsafe-inline'; script-src 'self'${gtm ? " 'unsafe-inline' https:" : ""}; connect-src 'self'${outside.connect}${gtm ? " https:" : ""}${gtm ? "; frame-src https:" : ""}`);
      c.header("x-content-type-options", "nosniff");
      c.header("referrer-policy", "strict-origin-when-cross-origin");
      c.header("permissions-policy", "camera=(), microphone=(), geolocation=()");
      if (new URL(c.req.url).protocol === "https:") c.header("strict-transport-security", "max-age=31536000");
      if (inside || person !== null) c.header("cache-control", "no-store");
    });

    // ---- the admin panel ----
    const api = new Hono<{ Bindings: Record<string, any>; Variables: { db: Db; person: Person | null } }>();
    const need = (c: Context, layer: Layer): Person => {
      const person = c.get("person") as Person | null;
      if (person === null) throw new Refused(401, "Sign in first.");
      if (person.mustChange) throw new Refused(403, "Choose a new password first.");
      if (!allowed(layer, person)) throw new Refused(403, "Only the admin can do this.");
      return person;
    };
    const goodPassword = (value: unknown): string => {
      const text = String(value ?? "");
      if (text.length < 10 || text.length > 200) throw new Refused(400, "Use at least 10 characters. A few words are easy to remember.", { password: "At least 10 characters." });
      return text;
    };
    api.get("/me", (c) => c.json({ person: c.get("person"), site: site.brand.name, stage: config.stage, messages: sendingOf(config, site.brand).to === "database" && Object.values(site.pages).some((p) => p.spec.sections.some((s) => s.section === "message" || s.section === "hero")), layers: config.layers, logo: site.logo }));
    api.post("/login", async (c) => {
      const body = await bodyOf(c);
      const email = String(body["email"] ?? ""), pass = String(body["password"] ?? "");
      if (email.length > 254 || pass.length > 200) return c.json({ error: "The email or the password is not right." }, 401);
      const problem = await signIn(c, c.get("db"), config, email, pass);
      return problem === null ? c.json({ ok: true }) : c.json({ error: problem }, 401);
    });
    api.post("/logout", async (c) => { await signOut(c, c.get("db"), config); return c.json({ ok: true }); });
    api.post("/password", async (c) => {
      const person = c.get("person");
      if (person === null) throw new Refused(401, "Sign in first.");
      const body = await bodyOf(c);
      const db = c.get("db");
      if (await tooMany(db, `password:${person.id}`, 8, 15)) throw new Refused(429, "Too many tries. Wait 15 minutes.");
      const old = String(body["old"] ?? "");
      if (old.length > 200 || !(await checkPassword(db, person.id, old))) throw new Refused(400, "The current password is not right.", { old: "Not right." });
      const password = goodPassword(body["password"]);
      if (password === body["old"]) throw new Refused(400, "Choose a different password.");
      await setPassword(c, db, config, person.id, password, false);
      if (config.auth === "better-auth") await signIn(c, db, config, person.email, password);
      return c.json({ ok: true });
    });
    api.get("/overview", async (c) => {
      const person = need(c, "employee");
      const db = c.get("db");
      const seen = at(db).specs.filter((t) => mayRead(t, person));
      const counts = await totals(c.env["DB"], seen.map((t) => t.name));
      const metas = await metasOf(db);
      return c.json({ tables: seen.map((t) => ({ ...t, total: counts[t.name] ?? 0, edit: mayEdit(t, person) })), pages: Object.values(site.pages).filter((x) => !isLegal(x.spec)).map(({ spec, seo }) => ({ name: spec.name, label: metas[spec.name]?.label ?? spec.menu ?? "", title: metas[spec.name]?.title ?? seo.title, path: metas[spec.name]?.path ?? spec.path, fixed: spec.path === "/", access: spec.access })) });
    });
    api.get("/docs", (c) => { need(c, "employee"); return c.json({ text: site.docs }); });

    api.get("/people", async (c) => { need(c, "admin"); return c.json((await c.get("db").select().from(own.user)).map(({ id, name, email, role, mustChange }) => ({ id, name, email, role, mustChange }))); });
    api.post("/people", async (c) => {
      need(c, "admin");
      const body = await bodyOf(c);
      const email = String(body["email"] ?? "").trim().toLowerCase();
      const name = String(body["name"] ?? "").trim();
      if (name === "" || name.length > 100) throw new Refused(400, "Write a name.", { name: "Needed." });
      if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) throw new Refused(400, "Write an email address.", { email: "Not an email address." });
      if ((await c.get("db").select().from(own.user).where(eq(own.user.email, email))).length > 0) throw new Refused(409, "Someone already uses this email.", { email: "Taken." });
      return c.json({ id: await addPerson(c.get("db"), config, { name, email, role: roleOf(body["role"]), password: goodPassword(body["password"]) }) }, 201);
    });
    const roleOf = (value: unknown): Person["role"] => (value === "employee" && config.layers === 3 ? "employee" : "admin");
    api.put("/people/:id", async (c) => {
      const me = need(c, "admin");
      const id = c.req.param("id");
      const db = c.get("db");
      const body = await bodyOf(c);
      const [row] = await db.select().from(own.user).where(eq(own.user.id, id));
      if (row === undefined) throw new Refused(404, "This person does not exist.");
      const password = body["password"] === undefined || body["password"] === "" ? null : goodPassword(body["password"]);
      const role = body["role"] === undefined ? (row.role as Person["role"]) : roleOf(body["role"]);
      if (role !== "admin" && row.role === "admin" && (await otherAdmins(db, id)) === 0) throw new Refused(409, "This is the only admin. Make someone else an admin first.");
      const name = String(body["name"] ?? row.name).trim();
      if (name === "" || name.length > 100) throw new Refused(400, "Write a name.", { name: "Needed." });
      const changedRole = role !== row.role;
      await db.update(own.user).set({ name, role, ...(changedRole ? { updatedAt: new Date() } : {}) }).where(eq(own.user.id, id));
      if (password !== null) await setPassword(c, db, config, id, password, id !== me.id);
      return c.json({ ok: true });
    });
    api.delete("/people/:id", async (c) => {
      const me = need(c, "admin");
      const id = c.req.param("id");
      if (id === me.id) throw new Refused(409, "You cannot remove yourself.");
      const db = c.get("db");
      await db.batch([db.delete(own.session).where(eq(own.session.userId, id)), db.delete(own.account).where(eq(own.account.userId, id)), db.delete(own.user).where(eq(own.user.id, id))]);
      return c.json({ ok: true });
    });

    // ---- pages: the content editor ----
    const placedOf = (db: Db, value: unknown, max = 20): Placed[] => {
      if (!Array.isArray(value) || value.length === 0 || value.length > max) throw new Refused(400, `A page needs 1 to ${max} sections.`);
      const ids = new Set<string>();
      return value.map((item) => {
        if (!isObject(item)) throw new Refused(400, "A section is missing.");
        const section = String(item["section"]);
        const id = String(item["id"]);
        if (!SECTION_NAMES.includes(section as SectionName)) throw new Refused(400, `There is no section "${section}".`);
        if (!/^[a-z][a-z0-9-]{0,39}$/.test(id) || ids.has(id)) throw new Refused(400, `The section name "${id}" cannot be used twice.`);
        ids.add(id);
        return { id, section, content: checkShape(item["content"], kindOf(section as SectionName).shape, id, known(db)) };
      });
    };
    const current = async (db: Db, name: string): Promise<Placed[] | null> => (await settingsOf(db, [`page:${name}`])).get(`page:${name}`) ?? null;
    const pageName = (c: Context): string => { const name = c.req.param("name") ?? ""; if (!Object.hasOwn(site.pages, name) || isLegal(site.pages[name]!.spec)) throw new Refused(404, "This page does not exist."); return name; };
    api.get("/pages/:name", async (c) => {
      need(c, "admin");
      const name = pageName(c);
      const page = site.pages[name]!;
      const changed = await current(c.get("db"), name);
      return c.json({ page: page.spec, changed: changed !== null, sections: fitted(changed ?? page.spec.sections.map(({ design, ...s }) => ({ ...s, content: { ...(design === undefined ? {} : { style: design }), ...page.contents[s.id] } })), c.get("db"), page.spec.access === "guest").filter((s) => !at(c.get("db")).away.some((t) => t.name === s.content["table"])), kinds: SECTIONS, images: Object.entries(site.images).map(([key, image]) => ({ name: key, src: image.src })), tables: known(c.get("db")).tables, labels: Object.fromEntries(at(c.get("db")).specs.map((t) => [t.name, { name: nameOf(t), columns: Object.fromEntries(columnsOf(t).map((x) => [x, columnName(t, x, at(c.get("db")).specs)])) }])), paths: known(c.get("db")).paths, snippets: (await settingsOf(c.get("db"), ["snippets"])).get("snippets") ?? [] });
    });
    api.post("/pages/:name/preview", async (c) => { const me = need(c, "admin"); const name = pageName(c); return c.html(await show(name, placedOf(c.get("db"), (await bodyOf(c))["sections"]), c.get("db"), me, true)); });
    api.put("/pages/:name/meta", async (c) => {
      need(c, "admin");
      const name = pageName(c), db = c.get("db"), body = await bodyOf(c), spec = site.pages[name]!.spec, all = await metasOf(db);
      const meta: PageMeta = { ...all[name] };
      for (const [key, most] of [["label", 40], ["title", 70]] as const) {
        if (body[key] === undefined) continue;
        const text = String(body[key]).trim();
        if (text.length > most) throw new Refused(400, `Keep it to ${most} characters.`, { [key]: "Too long." });
        if (text === "") delete meta[key]; else meta[key] = text;
      }
      if (body["path"] !== undefined) {
        const to = String(body["path"]).trim().toLowerCase();
        const no = (why: string) => new Refused(400, why, { path: why });
        if (to === "" || to === spec.path) delete meta.path;
        else {
          if (spec.path === "/") throw no("The home page stays at /.");
          if (!/^(\/[a-z0-9]+(-[a-z0-9]+)*)+$/.test(to) || /^\/(admin|api|images|assets)(\/|$)/.test(to)) throw no("Write it like /our-work: small letters, numbers and dashes.");
          if (Object.values(site.pages).some((p) => p.spec.name !== name && p.spec.path === to) || Object.entries(all).some(([n, m]) => n !== name && m.path === to) || (site.router?.routes ?? []).some((r) => r.path === to && to !== spec.path)) throw no("Something else already has this address.");
          const rules = (await db.select().from(own.settings).where(inArray(own.settings.key, ["rules"])))[0];
          if (rules !== undefined && (JSON.parse(rules.value) as Rules).redirects.some((r) => r.from === to)) throw no("This address is redirected under Rules. Remove that redirect first.");
          meta.path = to;
        }
      }
      const next = { ...all, [name]: meta };
      await db.insert(own.settings).values({ key: "pages", value: JSON.stringify(next) }).onConflictDoUpdate({ target: own.settings.key, set: { value: JSON.stringify(next) } });
      return c.json({ ok: true });
    });
    api.put("/pages/:name", async (c) => { need(c, "admin"); const name = pageName(c); await keep(c.get("db"), `page:${name}`, placedOf(c.get("db"), (await bodyOf(c))["sections"])); return c.json({ ok: true }); });
    api.delete("/pages/:name", async (c) => { need(c, "admin"); await c.get("db").delete(own.settings).where(eq(own.settings.key, `page:${pageName(c)}`)); return c.json({ ok: true }); });
    api.put("/snippets", async (c) => {
      need(c, "admin");
      const list = (await bodyOf(c))["snippets"];
      if (!Array.isArray(list) || list.length > 50) throw new Refused(400, "At most 50 snippets.");
      const names = list.map((s) => String(s?.name ?? "").trim().slice(0, 60));
      const checked = placedOf(c.get("db"), list.map((s, i) => ({ ...s, id: `s-${i}` })).concat(list.length === 0 ? [{ id: "x", section: "text", content: { title: "x", body: "x" } }] : []), 50);
      await keep(c.get("db"), "snippets", list.map((_, i) => ({ name: names[i] || "Snippet", section: checked[i]!.section, content: checked[i]!.content })));
      return c.json({ ok: true });
    });

    // ---- rules: middleware without code ----
    api.get("/rules", async (c) => { need(c, "admin"); return c.json({ ...NO_RULES, ...(await settingsOf(c.get("db"), ["rules"])).get("rules"), you: address(c) }); });
    api.put("/rules", async (c) => {
      need(c, "admin");
      const body = await bodyOf(c);
      const lines = (v: unknown): any[] => (Array.isArray(v) ? v.slice(0, 200) : []);
      const redirects = lines(body["redirects"]).map((r) => ({ from: String(r?.from ?? "").trim(), to: String(r?.to ?? "").trim() })).filter((r) => r.from !== "" || r.to !== "");
      for (const r of redirects) {
        if (!/^\/[\w\-/.]*$/.test(r.from) || r.from.startsWith("//") || r.from.startsWith("/admin")) throw new Refused(400, `"${r.from}" cannot be redirected. Write a path like /old-page.`);
        if (!/^(?:\/(?!\/)[\w\-/.#?=&]*|https:\/\/[^\s"<>]+)$/.test(r.to)) throw new Refused(400, `"${r.to}" is not a good address. Write /new-page or https://…`);
        if (redirects.some((x) => x.from === r.to)) throw new Refused(400, `${r.from} goes to ${r.to}, which is redirected again. Point it to the last address.`);
      }
      const blocked = lines(body["blocked"]).map((x) => String(x).trim()).filter(Boolean);
      const bad = blocked.find((x) => !/^[\da-fA-F.:]{3,45}$/.test(x));
      if (bad !== undefined) throw new Refused(400, `"${bad}" is not an IP address.`);
      if (blocked.includes(address(c))) throw new Refused(400, "This is your own address. You would lock yourself out.");
      await keep(c.get("db"), "rules", { maintenance: body["maintenance"] === true, message: String(body["message"] ?? "").trim().slice(0, 300) || NO_RULES.message, redirects, blocked } satisfies Rules);
      return c.json({ ok: true });
    });
    // ---- what visitors sent with the ready-made forms ----
    api.get("/messages", async (c) => { need(c, "employee"); return c.json((await c.get("db").select().from(own.messages).orderBy(desc(own.messages.at)).limit(200)).map((m) => ({ ...m, content: JSON.parse(m.content) }))); });
    const idParam = (c: Context): number => { const raw = c.req.param("id") ?? ""; const n = /^\d+$/.test(raw) ? Number(raw) : NaN; if (!Number.isSafeInteger(n) || n <= 0) throw new Refused(400, "That number is not valid."); return n; };
    api.put("/messages/:id", async (c) => { need(c, "employee"); await c.get("db").update(own.messages).set({ done: (await bodyOf(c))["done"] === true }).where(eq(own.messages.id, idParam(c))); return c.json({ ok: true }); });
    api.delete("/messages/:id", async (c) => { need(c, "admin"); await c.get("db").delete(own.messages).where(eq(own.messages.id, idParam(c))); return c.json({ ok: true }); });
    // ---- the tables themselves ----
    const addresses = new Set((site.router?.routes ?? []).filter((r) => !site.tables.some((t) => r.path === `/api/${t.name}` || r.path === `/api/${t.name}/:id`)).map((r) => /^\/api\/([^/]+)/.exec(r.path)?.[1]?.replaceAll("-", "_")));
    tableRoutes(api, { need, bodyOf, look: now.look, mayRead, team: config.layers === 3, busy: (name) => addresses.has(name), shown: async (db, table) => {
      const changed = await settingsOf(db, Object.keys(site.pages).map((n) => `page:${n}`));
      return Object.entries(site.pages).flatMap(([n, p]) => ((changed.get(`page:${n}`) as Placed[] | undefined) ?? p.spec.sections.map((s): Placed => ({ ...s, content: p.contents[s.id] ?? {} }))).filter((s) => s.content["table"] === table).map((s) => `"${String(s.content["title"] ?? label(s.id))}" on the page "${p.spec.title}"`));
    } });
    api.notFound((c) => c.json({ error: "There is nothing here." }, 404));
    app.route("/admin/api", api);
    const panel = (c: Context) => c.html(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escape(site.brand.name)} panel</title><link rel="icon" href="/images/brand/favicon.png"><link rel="stylesheet" href="${site.files.adminCss}"><script src="${site.files.adminJs}" type="module"></script></head><body><div id="root"></div></body></html>`);
    app.get("/admin", panel);
    app.get("/admin/*", panel);

    if (sendingOf(config, site.brand).to === "database") app.post("/api/form/:page/:id", async (c) => {
      const db = c.get("db"), page = c.req.param("page"), id = c.req.param("id");
      const spec = Object.hasOwn(site.pages, page) ? site.pages[page]! : null;
      const placed = spec === null ? undefined : ((await current(db, page)) ?? spec.spec.sections.map((s): Placed => ({ ...s, content: spec.contents[s.id] ?? {} }))).find((s) => s.id === id);
      const kind = placed?.section === "message" ? String(placed.content["form"]) : placed?.section === "hero" ? "callback" : null;
      if (spec === null || kind === null || !allowed(spec.spec.access, c.get("person"))) throw new Refused(404, "This form does not exist.");
      const body = await bodyOf(c);
      if (String(body["website_url"] ?? "") !== "") return c.json({ ok: true });
      const content: Record<string, string> = {}, wrong: Record<string, string> = {};
      for (const f of formOf(kind).fields) {
        const value = String(body[f.name] ?? "").trim();
        if (value === "") { if (f.required) wrong[f.name] = "Needed."; continue; }
        if (value.length > (f.type === "text" ? 2000 : 200) || (f.type === "email" && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(value)) || (f.type === "phone" && !/^\+?[\d ()-]{6,24}$/.test(value)) || (f.options !== undefined && !f.options.includes(value))) wrong[f.name] = "Please check this.";
        content[f.label] = value;
      }
      if (Object.keys(wrong).length > 0) throw new Refused(400, "Please check the marked fields.", wrong);
      if (await tooMany(db, `add:${address(c)}`, 10, 10)) throw new Refused(429, "That was a lot at once. Please wait ten minutes.");
      await db.insert(own.messages).values({ form: kind, page, content: JSON.stringify(content), at: new Date() });
      return c.req.header("content-type")?.includes("json") ? c.json({ ok: true }, 201) : c.redirect(`${spec.spec.path}?sent=1`, 303);
    });

    // ---- everything in routes.ts ----
    async function answer(c: Context, layer: Layer, isPage: boolean, run: (ctx: Ctx) => unknown, created = false): Promise<Response> {
      const person = c.get("person") as Person | null;
      const db = c.get("db") as Db;
      if (!allowed(layer, person)) {
        if (person === null && isPage) return c.redirect(`/admin/login?next=${encodeURIComponent(new URL(c.req.url).pathname)}`);
        throw new Refused(person === null ? 401 : 403, person === null ? "Sign in first." : "You are not allowed to do this.");
      }
      if (person?.mustChange) { if (isPage && layer !== "guest") return c.redirect("/admin"); if (!isPage) throw new Refused(403, "Choose a new password first."); }
      const adding = c.req.method !== "GET" && person === null;
      let body: Record<string, unknown> | null = null;
      if (adding) {
        body = await bodyOf(c);
        const trap = body["website_url"];
        delete body["website_url"];
        if (trap !== undefined && trap !== "") return c.json({ ok: true });
        if (await tooMany(db, `add:${address(c)}`, 10, 10)) throw new Refused(429, "That was a lot at once. Please wait ten minutes.");
      }
      const ctx: Ctx = { c, db, config, person, params: c.req.param() as Record<string, string>, body: async () => { const sent = body ?? await bodyOf(c); delete sent["website_url"]; return sent; }, page: async (name) => c.html(await show(name, await current(db, name), db, person)) };
      if (adding && created && body !== null && config.stage === "development") {
        const all = Object.fromEntries(Object.values(at(db).tables).map((t) => [t.spec.name, t.spec])), spec = all[new URL(c.req.url).pathname.replace("/api/", "")];
        const lost = spec === undefined ? [] : leftOut(spec, body, all);
        if (lost.length > 0) console.warn(`CAREFUL: a visitor sent ${lost.join(", ")} to /api/${spec!.name}. This is not kept: the list has no such field, or only the team fills it in.`);
      }
      const said = await run(ctx);
      if (said instanceof Response) return said;
      if (adding && !c.req.header("content-type")?.includes("json")) return c.redirect(`${new URL(c.req.header("referer") ?? "/", c.req.url).pathname}?sent=1`, 303);
      // Visitors who add something learn that it worked, not what is stored.
      return adding ? c.json({ ok: true }, 201) : c.json((said ?? { ok: true }) as any, created ? 201 : 200);
    }
    /** Who may do what with the records of a table. The same rules as in the routes that are written for the project. */
    const layerOf = (t: TableSpec, method: string): Layer => (method === "GET" ? (t.public === "read" ? "guest" : t.employees === "nothing" ? "admin" : "employee") : method === "POST" && t.public === "add" ? "guest" : t.employees === "edit" ? "employee" : "admin");
    for (const route of site.router?.routes ?? []) {
      const built = site.tables.find((t) => route.path === `/api/${t.name}` || route.path === `/api/${t.name}/:id`);
      // Rules that somebody wrote into the routes themselves stay as they are.
      const follows = built !== undefined && route.layer === layerOf(built, route.method);
      app.on(route.method, route.path, async (c) => {
        const t = follows ? at(c.get("db")).tables[built.name]?.spec : undefined;
        if (built !== undefined && at(c.get("db")).tables[built.name] === undefined) throw new Refused(404, "This list was put away.");
        return answer(c, t === undefined ? route.layer : layerOf(t, route.method), route.method === "GET" && !route.path.startsWith("/api/"), route.run, route.method === "POST" && site.tables.some((x) => route.path === `/api/${x.name}`));
      });
    }
    // Tables that were made in the panel after the site was built.
    const others = async (c: Context): Promise<Response> => {
      const name = c.req.param("table") ?? "", id = c.req.param("id"), { tables, cruds } = at(c.get("db")), { method } = c.req;
      const does = id === undefined ? { GET: "index", POST: "store" }[method] : { GET: "show", PUT: "update", DELETE: "destroy" }[method];
      if (!Object.hasOwn(tables, name) || site.tables.some((t) => t.name === name) || does === undefined) throw new Refused(404, "There is nothing here.");
      const one = cruds[name]!;
      return answer(c, layerOf(tables[name]!.spec, method), false, async ({ db, body, person }) => {
        const q = c.req.query();
        switch (does) {
          case "index": return one.list(db, { q: q["q"], sort: q["sort"], down: q["order"] !== "asc", page: Number(q["page"] ?? 1), size: Number(q["size"] ?? 50), may: (t) => mayRead(t, person) });
          case "show": return one.get(db, Number(id));
          case "store": return one.add(db, await body(), person === null);
          case "update": return one.edit(db, Number(id), await body());
          default: return one.remove(db, Number(id));
        }
      });
    };
    app.all("/api/:table", others);
    app.all("/api/:table/:id", others);
    app.notFound((c) => sign(c, 404, "This page took another road", "Back to the start"));
    return app;
  }
  return { show: (name: string) => show(name, null, null, null), names: Object.keys(site.pages), server, routes: site.router?.routes.map(({ method, path, name, layer }) => ({ method, path, name, layer })) ?? [] };
}
const escape = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export type { Table };
