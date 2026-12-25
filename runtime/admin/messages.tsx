// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import { toast } from "sonner";
import { Badge } from "@/views/components/ui/badge";
import { Button } from "@/views/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/views/components/ui/card";
import { label } from "../../src/spec.ts";
import { call, useLoad } from "./api";
import { Head, Show } from "./parts";
import { Sure } from "./sure";

interface Message { id: number; form: string; page: string; content: Record<string, string>; at: string; done: boolean }
/** What visitors sent with the ready-made forms. New ones come first. */
export function Messages({ admin }: { admin: boolean }) {
  const [state, again] = useLoad<Message[]>("/admin/api/messages");
  const mark = async (m: Message) => { try { await call(`/admin/api/messages/${m.id}`, "PUT", { done: !m.done }); again(); } catch (e) { toast.error((e as Error).message); } };
  return <><Head title="Messages" text="What visitors sent you from the site." /><Show state={state} again={again}>{(all) => all.length === 0
    ? <p className="text-muted-foreground">No messages yet. They appear here as soon as someone sends a form.</p>
    : <ul className="grid gap-4">{all.map((m) => <li key={m.id}><Card className={m.done ? "opacity-70" : "border-primary"}><CardHeader><CardTitle className="flex flex-wrap items-center gap-2">{label(m.form)} {!m.done && <Badge>New</Badge>}<span className="ml-auto text-sm font-normal text-muted-foreground">{new Date(m.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span></CardTitle></CardHeader>
      <CardContent><dl className="grid gap-3 sm:grid-cols-2">{Object.entries(m.content).map(([k, v]) => <div key={k} className={v.length > 60 ? "sm:col-span-2" : ""}><dt className="text-sm text-muted-foreground">{k}</dt><dd className="break-words whitespace-pre-wrap">{k === "Email" ? <a className="underline" href={`mailto:${v}`}>{v}</a> : k === "Phone" ? <a className="underline" href={`tel:${v.replace(/[^+\d]/g, "")}`}>{v}</a> : v}</dd></div>)}</dl></CardContent>
      <CardFooter className="gap-2"><Button variant={m.done ? "outline" : "default"} onClick={() => void mark(m)}>{m.done ? "Mark as new" : "Done"}</Button>{admin && <Sure ask="Remove this message?" text="It cannot be brought back." yes="Remove it" run={async () => { await call(`/admin/api/messages/${m.id}`, "DELETE"); again(); }}><Button variant="ghost">Remove</Button></Sure>}</CardFooter></Card></li>)}</ul>}</Show></>;
}
