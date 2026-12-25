// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/views/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/views/components/ui/card";
import { Input } from "@/views/components/ui/input";
import type { Rules as Values } from "../site";
import { call, useDo, useLoad } from "./api";
import { Field, Head, Refusal, Show } from "./parts";

export function Rules() {
  const [state, again] = useLoad<Values & { you: string }>("/admin/api/rules");
  return <><Head title="Rules" text="What happens before a page is shown. They work the moment you save." /><Show state={state} again={again}>{(data) => <Form start={data} />}</Show></>;
}
function Form({ start }: { start: Values & { you: string } }) {
  const [v, set] = useState(start);
  const [state, run] = useDo();
  const redirect = (i: number, change: Partial<Values["redirects"][number]>) => set({ ...v, redirects: v.redirects.map((r, j) => (i === j ? { ...r, ...change } : r)) });
  return <form className="grid max-w-3xl gap-4" onSubmit={(e) => { e.preventDefault(); void run(async () => { await call("/admin/api/rules", "PUT", v); toast.success("Saved"); }); }}>
    <Card><CardHeader><CardTitle>Close the site for now</CardTitle><CardDescription>Visitors see your message. Admins still see the site.</CardDescription></CardHeader><CardContent className="grid gap-4"><Field field={{ name: "maintenance", label: "Closed", type: "boolean" }} value={v.maintenance} set={(x) => set({ ...v, maintenance: x === true })} />{v.maintenance && <Field field={{ name: "message", label: "Message", type: "line" }} value={v.message} set={(x) => set({ ...v, message: String(x) })} />}</CardContent></Card>
    <Card><CardHeader><CardTitle>Send old addresses to new ones</CardTitle><CardDescription>So old links keep working.</CardDescription></CardHeader><CardContent className="grid gap-4">{v.redirects.map((r, i) => <div key={i} className="flex flex-wrap items-center gap-2"><Input aria-label="From" placeholder="/old-page" className="min-w-32 flex-1" value={r.from} onChange={(e) => redirect(i, { from: e.target.value })} /><span className="text-muted-foreground">to</span><Input aria-label="To" placeholder="/new-page" className="min-w-32 flex-1" value={r.to} onChange={(e) => redirect(i, { to: e.target.value })} /><Button type="button" variant="ghost" onClick={() => set({ ...v, redirects: v.redirects.filter((_, j) => j !== i) })}>Remove</Button></div>)}<div><Button type="button" variant="outline" onClick={() => set({ ...v, redirects: [...v.redirects, { from: "", to: "" }] })}>Add an address</Button></div></CardContent></Card>
    <Card><CardHeader><CardTitle>Block visitors</CardTitle><CardDescription>One IP address on each line. Yours is {v.you}.</CardDescription></CardHeader><CardContent><Field field={{ name: "blocked", label: "Blocked addresses", type: "text", required: false }} value={v.blocked.join("\n")} set={(x) => set({ ...v, blocked: String(x).split("\n") })} /></CardContent></Card>
    <Refusal state={state} /><div><Button disabled={state.is === "busy"}>Save the rules</Button></div>
  </form>;
}
