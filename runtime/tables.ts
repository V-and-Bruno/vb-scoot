// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
// The framework's own tables. The first four are the ones Better Auth uses; the JWT login uses `user` and `account` too.
const when = (name: string) => integer(name, { mode: "timestamp_ms" });
export const user = sqliteTable("user", {
  id: text("id").primaryKey(), name: text("name").notNull(), email: text("email").notNull().unique(), emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false), image: text("image"),
  createdAt: when("created_at").notNull(), updatedAt: when("updated_at").notNull(), role: text("role").notNull().default("employee"), mustChange: integer("must_change", { mode: "boolean" }).notNull().default(false),
});
export const session = sqliteTable("session", { id: text("id").primaryKey(), expiresAt: when("expires_at").notNull(), token: text("token").notNull().unique(), createdAt: when("created_at").notNull(), updatedAt: when("updated_at").notNull(), ipAddress: text("ip_address"), userAgent: text("user_agent"), userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }) }, (t) => [index("session_user").on(t.userId)]);
export const account = sqliteTable("account", { id: text("id").primaryKey(), accountId: text("account_id").notNull(), providerId: text("provider_id").notNull(), userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }), accessToken: text("access_token"), refreshToken: text("refresh_token"), idToken: text("id_token"), accessTokenExpiresAt: when("access_token_expires_at"), refreshTokenExpiresAt: when("refresh_token_expires_at"), scope: text("scope"), password: text("password"), createdAt: when("created_at").notNull(), updatedAt: when("updated_at").notNull() }, (t) => [index("account_user").on(t.userId)]);
export const verification = sqliteTable("verification", { id: text("id").primaryKey(), identifier: text("identifier").notNull(), value: text("value").notNull(), expiresAt: when("expires_at").notNull(), createdAt: when("created_at"), updatedAt: when("updated_at") });
export const messages = sqliteTable("vbs_messages", { id: integer("id").primaryKey({ autoIncrement: true }), form: text("form").notNull(), page: text("page").notNull(), content: text("content").notNull(), at: when("at").notNull(), done: integer("done", { mode: "boolean" }).notNull().default(false) });
export const settings = sqliteTable("vbs_settings", { key: text("key").primaryKey(), value: text("value").notNull() });
export const hits = sqliteTable("vbs_hits", { key: text("key").notNull(), at: integer("at").notNull() }, (t) => [index("vbs_hits_key").on(t.key, t.at)]);
/** what admins changed about the tables in the panel; before and after are the whole description */
export const changes = sqliteTable("vbs_changes", { number: integer("number").primaryKey(), name: text("name").notNull().unique(), what: text("what").notNull(), sql: text("sql").notNull(), before: text("before").notNull(), after: text("after").notNull(), who: text("who").notNull(), at: when("at").notNull() });
