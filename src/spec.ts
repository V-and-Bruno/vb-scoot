// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Consent, Use } from "../catalog/consent.ts";
import type { FormsTo } from "../catalog/forms.ts";

// What a table, a page and the settings look like. Shared by the command line and the running app.

export type Layer = "guest" | "employee" | "admin";
export const LAYERS: readonly Layer[] = ["guest", "employee", "admin"];
export const FIELD_TYPES = ["string", "text", "email", "phone", "integer", "decimal", "boolean", "date", "choice"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export interface TableField { name: string; type: FieldType; required: boolean; values?: string[] }
export interface TableSpec {
  name: string;
  /** one sentence: what a row is */
  says: string;
  fields: TableField[];
  /** each row belongs to one row of these tables, kept in the column <field> */
  belongsTo: { table: string; field: string }[];
  /** what visitors who are not signed in may do */
  public: "nothing" | "read" | "add";
  /** what employees may do */
  employees: "nothing" | "read" | "edit";
}
export interface PageSpec { name: string; path: string; title: string; description: string; access: Layer; menu: string | null; /** its place in the menu, as the user named the pages */ order?: number; /** the user wants this page to say little */ short?: boolean; brandOnly: boolean; sections: { id: string; section: string; /** the design of a hero */ design?: string }[] }
export interface Config {
  mode: "blank" | "static" | "web";
  stage: "development" | "production";
  url: string | null;
  /** cookies: how visitors are asked, for what, with which banner (null: what goes with the look). See catalog/consent.ts */
  consent: Consent; uses: Use[]; banner: string | null;
  /** the design of the privacy page and of the terms; null: the site has none. See src/legal.ts */
  privacy: string | null; terms: string | null;
  /** the language of the words, such as "en" or "ar" */ lang: string;
  look: string; palette: string; header: string; footer: string; background: string; motion: string;
  /** small animated touches, see catalog/effects.ts */
  titles: string; cards: string; buttons: string; photos: string; extras: string;
  /** how the fields of forms look, see catalog/fields.ts. null: what goes with the look */
  dropdowns: string | null; choices: string | null; checks: string | null;
  /** the exact colour of the brand, when there is one; else the palette decides */
  accent: string | null;
  forms: FormsTo | null;
  gtm: string | null;
  layers: 2 | 3;
  auth: "better-auth" | "jwt";
  hash: "scrypt" | "argon2id";
}
export interface Brand { name: string; tagline: string; description: string; email: string | null; phone: string | null; address: string | null }

export const label = (name: string): string => { const text = name.replace(/_id$/, "").replaceAll("_", " "); return text.charAt(0).toUpperCase() + text.slice(1); };
export const singular = (name: string): string => (name.endsWith("ies") ? `${name.slice(0, -3)}y` : /(?:ss|sh|ch|x)es$/.test(name) ? name.slice(0, -2) : name.endsWith("s") && !name.endsWith("ss") ? name.slice(0, -1) : name);
export const pascal = (name: string): string => name.split(/[_-]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("");
export const camel = (name: string): string => { const p = pascal(name); return p.charAt(0).toLowerCase() + p.slice(1); };
/** every column a person fills in */
export const columnsOf = (t: TableSpec): string[] => [...t.fields.map((f) => f.name), ...t.belongsTo.map((b) => b.field)];
/** Names that were sent and that this list does not have. What the framework fills in itself is fine to send back. */
export const strangers = (t: TableSpec, sent: Record<string, unknown>): string[] => Object.keys(sent).filter((k) => !["id", "created_at", "updated_at", "website_url", ...columnsOf(t)].includes(k));
/** the column that names a row best */
export const nameColumn = (t: TableSpec): string => (t.fields.find((f) => /^(?:full_)?name$|^title$/.test(f.name)) ?? t.fields.find((f) => f.type === "string") ?? t.fields[0]!).name;
export const snake = (text: unknown): string => String(text ?? "").trim().replace(/([a-z\d])([A-Z])/g, "$1_$2").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "n$1").slice(0, 40);
