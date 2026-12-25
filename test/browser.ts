// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

// A real browser for tests that measure. It is driven over its own debugging port, so nothing has to be installed.

export const BROWSER = [process.env["VBS_BROWSER"], "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((x) => x !== undefined && existsSync(x));
export interface Browser { size(width: number, height?: number): Promise<void>; open(url: string): Promise<void>; run<T>(script: string): Promise<T>; picture(): Promise<Buffer>; close(): Promise<void> }

export async function browser(): Promise<Browser> {
  const home = mkdtempSync(join(tmpdir(), "scoot-browser-"));
  const child = spawn(BROWSER!, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--force-prefers-reduced-motion", `--user-data-dir=${home}`, "--remote-debugging-port=0", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const gone = new Promise<void>((done) => child.once("exit", () => done()));
  const port = await new Promise<string>((done, fail) => { let text = ""; child.stderr.on("data", (x) => { text += x; const at = /ws:\/\/[^:]+:(\d+)\//.exec(text)?.[1]; if (at !== undefined) done(at); }); child.once("exit", () => fail(new Error(`The browser stopped: ${text.slice(0, 300)}`))); });
  const [page] = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() as { type: string; webSocketDebuggerUrl: string }[]).filter((x) => x.type === "page");
  const socket = new WebSocket(page!.webSocketDebuggerUrl);
  await new Promise((done) => { socket.onopen = done; });
  let id = 0, loaded = (): void => {};
  const waiting = new Map<number, { done: (x: any) => void; fail: (e: Error) => void }>();
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(String(data));
    if (m.method === "Page.loadEventFired") loaded();
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error !== undefined) w?.fail(new Error(m.error.message)); else w?.done(m.result);
  };
  const send = (method: string, params: unknown = {}): Promise<any> => new Promise((done, fail) => { id += 1; waiting.set(id, { done, fail }); socket.send(JSON.stringify({ id, method, params })); });
  await send("Page.enable");
  return {
    async size(width, height = 900) { await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }); },
    async open(url) { const done = new Promise<void>((ok) => { loaded = ok; }); await send("Page.navigate", { url }); await done; },
    async run(script) { const r = await send("Runtime.evaluate", { expression: script, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails !== undefined) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; },
    async picture() { return Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"); },
    async close() { socket.close(); child.kill(); await gone; rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); },
  };
}
const KINDS: Record<string, string> = { html: "text/html", css: "text/css", js: "text/javascript", png: "image/png", webp: "image/webp", woff2: "font/woff2", svg: "image/svg+xml" };
/** Show a built folder on this computer. */
export async function serve(folder: string): Promise<{ url: string; close: () => void }> {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url!, "http://x").pathname), file = join(folder, /\.\w+$/.test(path) ? path : join(path, "index.html"));
    if (!existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { "content-type": KINDS[file.split(".").at(-1)!] ?? "application/octet-stream" }).end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => { server.closeAllConnections(); server.close(); } };
}
