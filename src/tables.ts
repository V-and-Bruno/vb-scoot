// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { ScootError } from "./errors.ts";
import { placeRows } from "./guide/rows.ts";
import { legalPages } from "./legal.ts";
import type { Project } from "./project.ts";
import { camel, columnsOf, label, pascal, singular, snake, type FieldType, type TableSpec } from "./spec.ts";

const SQL: Record<FieldType, string> = { string: "TEXT", text: "TEXT", email: "TEXT", phone: "TEXT", integer: "INTEGER", decimal: "REAL", boolean: "INTEGER", date: "TEXT", choice: "TEXT" };
const TS: Record<FieldType, string> = { string: "string", text: "string", email: "string", phone: "string", integer: "number", decimal: "number", boolean: "boolean", date: "string", choice: "string" };
type Shot = Record<string, Record<string, string>>;
const shotOf = (tables: TableSpec[]): Shot => Object.fromEntries(tables.map((t) => [t.name, Object.fromEntries([...t.fields.map((f) => [f.name, SQL[f.type]]), ...t.belongsTo.map((b) => [b.field, `INTEGER REFERENCES ${b.table}(id)`])])]));

/** parents before children */
export function inOrder(tables: TableSpec[]): TableSpec[] {
  const out: TableSpec[] = [];
  const visit = (t: TableSpec, path: string[]): void => {
    if (out.includes(t)) return;
    if (path.includes(t.name)) throw new ScootError("table.circle", `These tables belong to each other in a circle: ${[...path, t.name].join(", ")}.`, "Remove one belongsTo.", { where: `context/db/${t.name}.json` });
    for (const b of t.belongsTo) {
      if (b.table === t.name) continue;
      const parent = tables.find((x) => x.name === b.table);
      if (parent === undefined) throw new ScootError("table.parent", `"${t.name}" belongs to "${b.table}", but there is no such table.`, `Describe the table "${b.table}", or remove the belongsTo.`, { where: `context/db/${t.name}.json`, run: `vbs go table:${t.name}` });
      visit(parent, [...path, t.name]);
    }
    out.push(t);
  };
  tables.forEach((t) => visit(t, []));
  return out;
}

/** Compare the tables with the last migration and write the next one. Nothing is ever dropped: old columns just stay. @returns its file, or null */
export function migrate(p: Project, coreSql: string): string | null {
  const now = shotOf(inOrder(p.tables));
  const before = p.json<Shot | null>("context/db/_migrated.json", null);
  const sql: string[] = before === null ? [coreSql.trim()] : [];
  for (const [name, columns] of Object.entries(now)) {
    const old = before?.[name];
    if (old === undefined) {
      sql.push(`CREATE TABLE ${name} (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n${Object.entries(columns).map(([c, type]) => `  ${c} ${type},\n`).join("")}  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP\n);`);
      for (const [c, type] of Object.entries(columns)) if (type.includes("REFERENCES")) sql.push(`CREATE INDEX ${name}_${c} ON ${name} (${c});`);
      continue;
    }
    for (const [c, type] of Object.entries(columns)) {
      if (old[c] === undefined) sql.push(`ALTER TABLE ${name} ADD COLUMN ${c} ${type};`);
      else if (old[c] !== type) throw new ScootError("table.type", `The field "${c}" of "${name}" would change from ${old[c]} to ${type}.`, `Give the changed field a new name, such as "${c}_new". The old values stay safe.`, { where: `context/db/${name}.json`, why: "Changing the kind of a field that already holds data can destroy it.", run: `vbs go table:${name}` });
    }
  }
  sql.push(...placeRows(p, inOrder(p.tables)));
  if (sql.length === 0) return null;
  const number = p.files("src/db/migrations").length + 1;
  const file = `src/db/migrations/${String(number).padStart(4, "0")}_${before === null ? "start" : "change"}.sql`;
  p.write(file, `${sql.join("\n")}\n`);
  // Tables and columns that went away stay in the picture, because they stay in the database.
  const merged: Shot = { ...before };
  for (const [name, columns] of Object.entries(now)) merged[name] = { ...merged[name], ...columns };
  p.save("context/db/_migrated.json", merged);
  return file;
}

const NOTE = "Written by VB Scoot from context/. To change it, use the commands. To keep your own version: vbs own <this file>.";

export function schemaFile(tables: TableSpec[]): string {
  const column = (f: { name: string; type: FieldType; values?: string[] }): string => `  ${f.name}: ${f.type === "decimal" ? `real("${f.name}")` : f.type === "integer" ? `integer("${f.name}")` : f.type === "boolean" ? `integer("${f.name}", { mode: "boolean" })` : `text("${f.name}")`},`;
  return `// ${NOTE}
import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

${inOrder(tables).map((t) => `/** ${t.says} */
export const ${t.name} = sqliteTable("${t.name}", {
  id: integer("id").primaryKey({ autoIncrement: true }),
${[...t.fields.map(column), ...t.belongsTo.map((b) => `  ${b.field}: integer("${b.field}")${b.table === t.name ? "" : `.references(() => ${b.table}.id)`},`)].join("\n")}
  created_at: text("created_at").notNull().default(sql\`CURRENT_TIMESTAMP\`),
});`).join("\n\n")}
void real;
`;
}
export const typesFile = (t: TableSpec): string => `// ${NOTE}
/** ${t.says} */
export interface ${pascal(singular(t.name))} {
  id: number;
${t.fields.map((f) => `  ${f.name}: ${f.type === "choice" ? f.values!.map((v) => JSON.stringify(v)).join(" | ") : TS[f.type]}${f.required ? "" : " | null"};`).join("\n")}
${t.belongsTo.map((b) => `  /** the id of one of the ${b.table} */\n  ${b.field}: number | null;\n`).join("")}  created_at: string;
}
export type New${pascal(singular(t.name))} = Omit<${pascal(singular(t.name))}, "id" | "created_at">;
`;

export function functionsOf(t: TableSpec): { name: string; does: string }[] {
  const one = pascal(singular(t.name)), many = pascal(t.name), o = label(singular(t.name)).toLowerCase(), m = label(t.name).toLowerCase();
  return [{ name: `list${many}`, does: `the ${m}, newest first; can search and sort` }, { name: `get${one}`, does: `one ${o}` }, { name: `add${one}`, does: `add one ${o}` }, { name: `add${many === one ? `Many${many}` : many}`, does: `add several ${m}: all or none` }, { name: `edit${one}`, does: `change some fields of one ${o}` }, { name: `delete${one}`, does: `remove one ${o}, unless something belongs to it` }];
}
export function functionsFile(t: TableSpec): string {
  const [list, get, add, addMany, edit, remove] = functionsOf(t);
  const one = pascal(singular(t.name));
  return `// ${NOTE}
import { crud } from "vb-scoot/http";
import type { Db } from "vb-scoot/auth";
import * as schema from "@/db/schema";
import tables from "@/db/tables.json";
import type { New${one} } from "@/helpers/types/${t.name}";

const all = () => Object.fromEntries(tables.map((spec: any) => [spec.name, { spec, table: (schema as any)[spec.name], all }])) as any;
const ${camel(t.name)} = crud(all().${t.name});

/** ${list!.does} */
export const ${list!.name} = (db: Db, ask = {}) => ${camel(t.name)}.list(db, ask);
/** ${get!.does} */
export const ${get!.name} = (db: Db, id: number) => ${camel(t.name)}.get(db, id);
/** ${add!.does} */
export const ${add!.name} = (db: Db, values: New${one} | Record<string, unknown>, visitor = false) => ${camel(t.name)}.add(db, values as Record<string, unknown>, visitor);
/** ${addMany!.does} */
export const ${addMany!.name} = (db: Db, values: (New${one} | Record<string, unknown>)[]) => ${camel(t.name)}.addMany(db, values as Record<string, unknown>[]);
/** ${edit!.does} */
export const ${edit!.name} = (db: Db, id: number, values: Partial<New${one}> | Record<string, unknown>) => ${camel(t.name)}.edit(db, id, values as Record<string, unknown>);
/** ${remove!.does} */
export const ${remove!.name} = (db: Db, id: number) => ${camel(t.name)}.remove(db, id);
`;
}
export function controllerFile(t: TableSpec): string {
  const [list, get, add, , edit, remove] = functionsOf(t).map((f) => f.name);
  return `// ${NOTE}
import { mayRead, type Ctx } from "vb-scoot/http";
import { ${[list, get, add, edit, remove].join(", ")} } from "@/helpers/functions/server/${t.name}";

export default class ${pascal(t.name)}Controller {
  index({ db, c, person }: Ctx) { const q = c.req.query(); return ${list}(db, { q: q["q"], sort: q["sort"], down: q["order"] !== "asc", page: Number(q["page"] ?? 1), size: Number(q["size"] ?? 50), may: (t: any) => mayRead(t, person?.role) }); }
  show({ db, params }: Ctx) { return ${get}(db, Number(params["id"])); }
  async store({ db, body, person }: Ctx) { return ${add}(db, await body(), person === null); }
  async update({ db, params, body }: Ctx) { return ${edit}(db, Number(params["id"]), await body()); }
  destroy({ db, params }: Ctx) { return ${remove}(db, Number(params["id"])); }
}
`;
}
export function routesFile(p: Project): string {
  const tables = p.tables, pages = [...p.pages, ...legalPages(p)];
  const name = (t: TableSpec): string => `${pascal(t.name)}Controller`;
  return `// ${NOTE}
// Your own routes belong in src/routes.custom.ts.
import { Router } from "vb-scoot/http";
import custom from "@/routes.custom";

const PagesController = () => import("@/controllers/pages_controller");
${tables.map((t) => `const ${name(t)} = () => import("@/controllers/${t.name}_controller");\n`).join("")}
const router = new Router();
custom(router);

${pages.map((x) => `router.get("${x.path}", [PagesController, "${camel(x.name)}"]).as("${x.name}").access("${x.access}");`).join("\n")}
${tables.map((t) => {
    const read = t.public === "read" ? "guest" : t.employees === "nothing" ? "admin" : "employee";
    const write = t.employees === "edit" ? "employee" : "admin";
    const C = name(t);
    return `
router.get("/api/${t.name}", [${C}, "index"]).as("${t.name}.index").access("${read}");
router.get("/api/${t.name}/:id", [${C}, "show"]).as("${t.name}.show").access("${read}");
router.post("/api/${t.name}", [${C}, "store"]).as("${t.name}.store").access("${t.public === "add" ? "guest" : write}");
router.put("/api/${t.name}/:id", [${C}, "update"]).as("${t.name}.update").access("${write}");
router.delete("/api/${t.name}/:id", [${C}, "destroy"]).as("${t.name}.destroy").access("${write}");`;
  }).join("\n")}

export default router;
`;
}
export const pagesController = (p: Project): string => `// ${NOTE}
import type { Ctx } from "vb-scoot/http";

export default class PagesController {
${[...p.pages, ...legalPages(p)].map((x) => `  ${camel(x.name)}({ page }: Ctx) { return page("${x.name}"); }`).join("\n")}
}
`;
export function pageFile(page: { name: string; title: string; access: string; brandOnly: boolean }): string {
  const layout = page.access === "admin" ? "AdminLayout" : page.access === "employee" ? "EmployeeLayout" : page.brandOnly ? "PublicLayoutBrandOnly" : "PublicLayout";
  return `---
// ${NOTE}
// The sections and their order: src/data/${page.name}/page.json. Their words: src/data/${page.name}/<section>.json.
import ${layout} from "@/views/layouts/${layout}.scoot";
const { page } = props;
---
<${layout} page={page}>
  {page.sections.map(({ id, Section, top, content }) => <Section key={id} id={id} top={top} {...content} />)}
</${layout}>
`;
}
export const columnNames = columnsOf;
export { NOTE };

/** A controller of your own, imported and with a route from the start. */
export function controller(p: Project, said: string): { file: string; address: string; layer: string } {
  const name = snake(said).replace(/_controller$/, "");
  if (!/^[a-z][a-z0-9_]{1,30}$/.test(name)) throw new ScootError("name.wrong", `${JSON.stringify(said)} is not a name for a controller.`, "Use one or two words with letters, such as hours.", { run: "vbs make controller hours" });
  if (p.config.mode !== "web") throw new ScootError("mode.web", "Controllers need a web app; this site only has pages.", "Change the kind of site first.", { run: "vbs go mode" });
  const file = `src/controllers/${name}_controller.ts`;
  if (p.has(file)) throw new ScootError("file.there", `${file} already exists.`, "Open that file, or use another name.", { where: file });
  const type = `${pascal(name)}Controller`, address = `/api/${name.replaceAll("_", "-")}`, routes = "src/routes.custom.ts";
  if (p.tables.some((t) => `/api/${t.name}` === address)) throw new ScootError("route.taken", `${address} already belongs to the table "${name}".`, "Use another name.");
  // Closed until somebody opens it: what a route sends could be anything.
  const layer = p.config.layers === 3 ? "employee" : "admin";
  const before = p.text(routes);
  // The empty function that every new project starts with gets a body the first time.
  const open = before.replace(/export default function routes\(_router: Router\): void \{\}/, "export default function routes(router: Router): void {\n}");
  const at = open.lastIndexOf("}");
  if (!/function routes\(router: Router\)/.test(open) || at < 0) throw new ScootError("route.shape", `${routes} was changed a lot, so the route cannot be added by itself.`, `Add this line yourself: router.get("${address}", [() => import("@/controllers/${name}_controller"), "index"]).as("${name}").access("${layer}");`, { where: routes });
  p.write(file, `import type { Ctx } from "vb-scoot/http";

export default class ${type} {
  /** GET ${address}. What this returns is sent as JSON. */
  async index({ params }: Ctx) {
    return { hello: "${name}", params };
  }
}
`);
  p.write(routes, `${open.slice(0, at)}  router.get("${address}", [() => import("@/controllers/${name}_controller"), "index"]).as("${name}").access("${layer}");\n${open.slice(at)}`);
  return { file, address, layer };
}
