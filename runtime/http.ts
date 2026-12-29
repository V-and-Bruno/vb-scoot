// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Context } from "hono";
import type { Db, Person } from "./auth.ts";
import type { Config, Layer } from "../src/spec.ts";

/** What a controller gets. */
export interface Ctx {
  c: Context; db: Db; config: Config; person: Person | null;
  /** from the address, such as :id */
  params: Record<string, string>;
  /** the sent fields, from JSON or from a form */
  body(): Promise<Record<string, unknown>>;
  /** show a page from src/views/pages */
  page(name: string): Promise<Response>;
}
type Action = (ctx: Ctx) => unknown;
type Controller = new () => object;
type Lazy = () => Promise<{ default: Controller }>;
export interface Route { method: string; path: string; name: string; layer: Layer; run: Action }

/** routes.ts, the Adonis way: router.get("/members", [MembersController, "index"]).as("members.index").access("employee") */
export class Router {
  readonly routes: Route[] = [];
  #add(method: string, path: string, [controller, action]: readonly [Lazy, string]) {
    // Nobody but the admin gets in until .access() says otherwise.
    const route: Route = { method, path, name: `${method} ${path}`, layer: "admin", run: async (ctx) => {
      const made = new (await controller()).default() as Record<string, Action | undefined>;
      const run = made[action];
      if (run === undefined) throw new Error(`routes.ts names the action "${action}" for ${method} ${path}, but the controller has no such method.`);
      return run.call(made, ctx);
    } };
    this.routes.push(route);
    const chain = { as(name: string) { route.name = name; return chain; }, access(layer: Layer) { route.layer = layer; return chain; } };
    return chain;
  }
  get(path: string, to: readonly [Lazy, string]) { return this.#add("GET", path, to); }
  post(path: string, to: readonly [Lazy, string]) { return this.#add("POST", path, to); }
  put(path: string, to: readonly [Lazy, string]) { return this.#add("PUT", path, to); }
  delete(path: string, to: readonly [Lazy, string]) { return this.#add("DELETE", path, to); }
  /** the address of a named route */
  url(name: string, params: Record<string, string | number> = {}): string {
    const route = this.routes.find((r) => r.name === name);
    if (route === undefined) throw new Error(`There is no route named "${name}".`);
    return route.path.replace(/:(\w+)/g, (_, key: string) => {
      const value = params[key];
      if (value === undefined) throw new Error(`Route "${name}" needs parameter "${key}".`);
      return encodeURIComponent(String(value));
    });
  }
}
export { mayRead } from "../src/guide/tables.ts";
export { Refused, crud, type Crud, type Row } from "./data.ts";
