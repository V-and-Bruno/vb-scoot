// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/views/components/ui/alert";
import { Button } from "@/views/components/ui/button";
import { Input } from "@/views/components/ui/input";
import { Label } from "@/views/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/views/components/ui/select";
import { Skeleton } from "@/views/components/ui/skeleton";
import { Switch } from "@/views/components/ui/switch";
import { Textarea } from "@/views/components/ui/textarea";
import type { Doing, Loaded } from "./api";

export function Head({ title, text, beside, children }: { title: string; text?: string | undefined; beside?: ReactNode; children?: ReactNode }) {
  return <header className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><div className="flex flex-wrap items-baseline gap-3"><h1 className="text-2xl font-bold tracking-tight">{title}</h1>{beside}</div>{text && <p className="mt-1 max-w-xl text-muted-foreground">{text}</p>}</div>{children}</header>;
}
export function Show<T>({ state, again, children }: { state: Loaded<T>; again: () => void; children: (data: T) => ReactNode }) {
  if (state.is === "loading") return <div className="grid gap-4" aria-busy="true" aria-label="Loading"><Skeleton className="h-10 w-64" /><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-16" /></div>;
  if (state.is === "failed") return <Alert variant="destructive"><AlertTitle>This did not load</AlertTitle><AlertDescription><p>{state.why}</p><Button className="mt-2" variant="outline" onClick={again}>Try again</Button></AlertDescription></Alert>;
  return <>{children(state.data)}</>;
}
export const Refusal = ({ state }: { state: Doing }) => state.is === "refused" ? <Alert variant="destructive"><AlertTitle>Not saved</AlertTitle><AlertDescription>{state.why}</AlertDescription></Alert> : null;
export interface Input_ { name: string; label: string; type: string; required?: boolean; options?: { value: string; label: string }[] | undefined; hint?: string | undefined; max?: number | undefined }
const KIND: Record<string, string> = { integer: "number", decimal: "number", number: "number", date: "date", email: "email", phone: "tel", password: "password" };
/** One field with its name, its hint and its mistake. */
export function Field({ field: f, value, set, wrong }: { field: Input_; value: unknown; set: (v: unknown) => void; wrong?: string | undefined }) {
  const id = `f-${f.name}`;
  const said = wrong !== undefined || f.hint !== undefined ? `${id}-says` : undefined;
  const same = { id, "aria-invalid": wrong !== undefined, "aria-describedby": said };
  const text = String(value ?? "");
  return <div className="grid gap-2">
    <Label htmlFor={id}>{f.label}{f.required === false && <span className="font-normal text-muted-foreground"> optional</span>}</Label>
    {f.type === "boolean" ? <Switch {...same} checked={value === true} onCheckedChange={set} />
      : f.options ? <Select value={text} onValueChange={(v) => set(v === "-" ? "" : v)}><SelectTrigger {...same} className="w-full"><SelectValue placeholder="Choose" /></SelectTrigger><SelectContent>{f.required === false && <SelectItem value="-">None</SelectItem>}{f.options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select>
      : f.type === "text" || f.type === "long" ? <Textarea {...same} rows={f.type === "long" ? 6 : 3} value={text} onChange={(e) => set(e.target.value)} />
      : <Input {...same} type={KIND[f.type] ?? "text"} step={f.type === "decimal" ? "any" : undefined} autoComplete={f.type === "password" ? "new-password" : undefined} value={text} onChange={(e) => set(e.target.value)} />}
    {said && <p id={said} className={`text-sm ${wrong ? "text-destructive" : "text-muted-foreground"}`}>{wrong ?? f.hint}</p>}
  </div>;
}
