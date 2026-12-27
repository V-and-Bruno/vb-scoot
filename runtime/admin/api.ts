// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import { useCallback, useEffect, useState } from "react";

export class Problem extends Error {
  readonly fields: Record<string, string>;
  readonly status: number;
  constructor(message: string, fields: Record<string, string>, status: number) { super(message); this.fields = fields; this.status = status; }
}
export async function call<T = any>(path: string, method = "GET", body?: unknown): Promise<T> {
  let answer: Response;
  try {
    answer = await fetch(path, { method, ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });
  } catch { throw new Problem("There is no connection. Check the internet and try again.", {}, 0); }
  if (answer.headers.get("content-type")?.includes("html")) return (await answer.text()) as T;
  const data = await answer.json().catch(() => ({})) as { error?: string; fields?: Record<string, string> };
  if (!answer.ok) throw new Problem(data.error ?? "Something went wrong. Please try again.", data.fields ?? {}, answer.status);
  return data as T;
}
/** Loading is always exactly one of these three. No loose "loading" and "error" flags that can disagree. */
export type Loaded<T> = { is: "loading" } | { is: "failed"; why: string } | { is: "ready"; data: T };
export function useLoad<T>(path: string): [Loaded<T>, () => void] {
  const [state, set] = useState<Loaded<T> & { path?: string }>({ is: "loading" });
  const [turn, again] = useState(0);
  useEffect(() => {
    let here = true;
    call<T>(path).then((data) => here && set({ is: "ready", data, path }), (e: Error) => here && set({ is: "failed", why: e.message, path }));
    return () => { here = false; };
  }, [path, turn]);
  // An answer to an earlier question is not shown for this one.
  return [state.path === path ? state : { is: "loading" }, useCallback(() => again((n) => n + 1), [])];
}
/** Doing something is one of these three too. */
export type Doing = { is: "idle" } | { is: "busy" } | { is: "refused"; why: string; fields: Record<string, string> };
export function useDo(): [Doing, (work: () => Promise<void>) => Promise<void>] {
  const [state, set] = useState<Doing>({ is: "idle" });
  return [state, async (work) => {
    set({ is: "busy" });
    try { await work(); set({ is: "idle" }); } catch (e) { set({ is: "refused", why: (e as Error).message, fields: e instanceof Problem ? e.fields : {} }); }
  }];
}
export const go = (to: string): void => { history.pushState(null, "", to); dispatchEvent(new PopStateEvent("popstate")); };
export const link = (e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; preventDefault(): void; currentTarget: { pathname: string } }): void => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  go(e.currentTarget.pathname);
};
export function usePath(): string {
  const [path, set] = useState(typeof location === "undefined" ? "/admin" : location.pathname);
  useEffect(() => { const on = () => set(location.pathname); addEventListener("popstate", on); return () => removeEventListener("popstate", on); }, []);
  return path;
}
