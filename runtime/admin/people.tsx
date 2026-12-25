// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/views/components/ui/badge";
import { Button } from "@/views/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/views/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/views/components/ui/table";
import { call, useDo, useLoad } from "./api";
import { Field, Head, Refusal, Show } from "./parts";
import { Sure } from "./sure";
import type { Me } from "./main";

interface Person { id: string; name: string; email: string; role: string; mustChange: boolean }
type Open = { is: "nothing" } | { is: "new" } | { is: "old"; person: Person };
export function People({ me }: { me: Me }) {
  const [state, again] = useLoad<Person[]>("/admin/api/people");
  const [open, setOpen] = useState<Open>({ is: "nothing" });
  const saved = (what: string) => { setOpen({ is: "nothing" }); again(); toast.success(what); };
  return <><Head title="People" text="Who can sign in to this panel."><Button onClick={() => setOpen({ is: "new" })}>Add a person</Button></Head>
    <Show state={state} again={again}>{(people) => <div className="overflow-hidden rounded-lg border"><Table><TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Can do</TableHead></TableRow></TableHeader><TableBody>{people.map((p) => <TableRow key={p.id}><TableCell><button className="cursor-pointer font-medium underline-offset-4 hover:underline" onClick={() => setOpen({ is: "old", person: p })}>{p.name}</button>{p.id === me.person!.id && <span className="text-muted-foreground"> (you)</span>}</TableCell><TableCell>{p.email}</TableCell><TableCell><Badge variant={p.role === "admin" ? "default" : "secondary"}>{p.role === "admin" ? "Everything" : "Records"}</Badge></TableCell></TableRow>)}</TableBody></Table></div>}</Show>
    <Sheet open={open.is !== "nothing"} onOpenChange={(v) => !v && setOpen({ is: "nothing" })}><SheetContent>{open.is !== "nothing" && <Editor key={open.is === "old" ? open.person.id : "new"} me={me} person={open.is === "old" ? open.person : null} saved={saved} />}</SheetContent></Sheet></>;
}
function Editor({ me, person, saved }: { me: Me; person: Person | null; saved: (what: string) => void }) {
  const [form, set] = useState<Record<string, unknown>>({ name: person?.name ?? "", email: person?.email ?? "", role: person?.role ?? (me.layers === 3 ? "employee" : "admin"), password: "" });
  const [state, run] = useDo();
  const wrong = state.is === "refused" ? state.fields : {};
  const put = (name: string) => (v: unknown) => set((old) => ({ ...old, [name]: v }));
  return <><SheetHeader><SheetTitle>{person === null ? "Add a person" : person.name}</SheetTitle><SheetDescription>{person === null ? "Tell them the password yourself. They choose their own the first time they sign in." : person.email}</SheetDescription></SheetHeader>
    <form id="person" className="grid gap-6 px-4" onSubmit={(e) => { e.preventDefault(); void run(async () => { await call(person === null ? "/admin/api/people" : `/admin/api/people/${person.id}`, person === null ? "POST" : "PUT", form); saved(person === null ? "Added" : "Saved"); }); }}>
      <Field field={{ name: "name", label: "Name", type: "line" }} value={form["name"]} set={put("name")} wrong={wrong["name"]} />
      {person === null && <Field field={{ name: "email", label: "Email", type: "email" }} value={form["email"]} set={put("email")} wrong={wrong["email"]} />}
      {me.layers === 3 && <Field field={{ name: "role", label: "Can do", type: "choice", options: [{ value: "employee", label: "Work with records" }, { value: "admin", label: "Everything" }] }} value={form["role"]} set={put("role")} />}
      <Field field={{ name: "password", label: person === null ? "First password" : "New password", type: "password", hint: person === null ? "At least 10 characters." : "Leave it empty to keep the old one.", required: person === null }} value={form["password"]} set={put("password")} wrong={wrong["password"]} />
      <Refusal state={state} />
    </form>
    <SheetFooter><Button form="person" disabled={state.is === "busy"}>Save</Button>{person !== null && person.id !== me.person!.id && <Sure ask={`Remove ${person.name}?`} text="They can no longer sign in." yes="Remove" run={async () => { await call(`/admin/api/people/${person.id}`, "DELETE"); saved("Removed"); }}><Button type="button" variant="ghost">Remove</Button></Sure>}</SheetFooter></>;
}
