// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Project } from "../project.ts";
import { singular, type FieldType, type TableSpec } from "../spec.ts";

// Rules about tables: their names, fields and the people they hold.

export const ALIAS: Record<string, FieldType> = { str: "string", varchar: "string", char: "string", name: "string", url: "string", address: "string", longtext: "text", textarea: "text", markdown: "text", description: "text", int: "integer", number: "integer", count: "integer", float: "decimal", double: "decimal", money: "decimal", price: "decimal", currency: "decimal", bool: "boolean", checkbox: "boolean", datetime: "date", timestamp: "date", time: "string", enum: "choice", select: "choice", status: "choice", tel: "phone", telephone: "phone", mail: "email" };
export const RESERVED = new Set(["user", "users", "session", "sessions", "account", "accounts", "verification", "settings", "admin", "api", "pages", "order", "orders_by", "group", "select", "table", "index", "values", "vbs_settings", "vbs_hits", "d1_migrations"]);
export const plural = (name: string): string => (singular(name) !== name || /(?:data|staff|news|equipment)$/.test(name) ? name : /[^aeiou]y$/.test(name) ? `${name.slice(0, -1)}ies` : /(?:s|sh|ch|x)$/.test(name) ? `${name}es` : `${name}s`);

/** Details of people and money are never shown to everyone by answering a question. Only a person can open them. */
export const isPrivate = (t: TableSpec): boolean => t.fields.some((f) => f.type === "email" || f.type === "phone" || /address|birth|salary|password|passport/.test(f.name)) || /payment|invoice|salar|loan|order|enquir|inquir|message|member|customer|client|patient|student|person|people|user|lead|request|application/.test(t.name);
/** Things that happen, and the people they happen to. A payment is of a member; a member is never of a payment. */
export const HAPPENS = /payment|invoice|order|enquir|inquir|message|visit|booking|loan|request|application|review|note|attendance|purchase|sale|ticket|lead|question|comment|report|donation|subscription/;
export const PEOPLE = /member|customer|client|patient|student|person|people|user|reader|coach|teacher|trainer|staff|guest|employee|visitor/;
export const FIRST_CONTACT = /enquir|inquir|lead|application/;
/** What only the team knows: never asked of a stranger. */
export const forTeam = (t: TableSpec, field: string): boolean => /status|(?:^|_)paid|payment|total|cost|_since$|^notes?$|^is_member|assigned/.test(field) || field === `${singular(t.name)}_date`;
export const inboxes = (p: Project): TableSpec[] => (p.config.mode === "web" ? p.tables.filter((t) => FIRST_CONTACT.test(t.name) || /message|question|request/.test(t.name)) : []);
