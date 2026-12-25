// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import { useState, type FormEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BookOpen, Database, ExternalLink, House, LogOut, Mail, PanelsTopLeft, Plus, Route as RouteIcon, Users } from "lucide-react";
import { Alert, AlertDescription } from "@/views/components/ui/alert";
import { Button } from "@/views/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/views/components/ui/card";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger } from "@/views/components/ui/sidebar";
import { Toaster } from "@/views/components/ui/sonner";
import { TooltipProvider } from "@/views/components/ui/tooltip";
import { nameOf } from "../../src/spec.ts";
import type { TableSpec } from "../../src/spec.ts";
import { call, go, link, useDo, useLoad, usePath } from "./api";
import { Field, Head, Refusal, Show } from "./parts";
import { Records } from "./records";
import { People } from "./people";
import { PageEditor } from "./editor";
import { Messages } from "./messages";
import { Rules } from "./rules";
import { Tables } from "./tables";

export interface Me { person: { id: string; name: string; email: string; role: "admin" | "employee"; mustChange: boolean } | null; site: string; stage: string; messages: boolean; layers: 2 | 3; logo: { src: string } | null }
export interface Overview { tables: (TableSpec & { total: number; edit: boolean })[]; pages: { name: string; title: string; path: string; access: string }[] }

function Door({ me, title, text, children }: { me: Me; title: string; text: string; children: ReactNode }) {
  return <main className="flex min-h-svh items-center justify-center p-4"><Card className="relative w-full max-w-sm overflow-hidden"><span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-blend" /><CardHeader>{me.logo && <img src={me.logo.src} alt="" className="mb-4 h-8 w-auto self-start" />}<CardTitle><h1 className="text-xl">{title}</h1></CardTitle><CardDescription>{text}</CardDescription></CardHeader><CardContent>{children}</CardContent></Card></main>;
}
function SignIn({ me, done }: { me: Me; done: () => void }) {
  const [form, set] = useState({ email: "", password: "" });
  const [state, run] = useDo();
  const submit = (e: FormEvent) => { e.preventDefault(); void run(async () => {
    await call("/admin/api/login", "POST", form);
    const next = new URLSearchParams(location.search).get("next") ?? "";
    if (/^\/(?![/\\])/.test(next)) location.href = next; else done();
  }); };
  return <Door me={me} title={me.site} text="Sign in to the panel."><form onSubmit={submit} className="grid gap-4">
    <Field field={{ name: "email", label: "Email", type: "email" }} value={form.email} set={(v) => set({ ...form, email: String(v) })} />
    <Field field={{ name: "password", label: "Password", type: "password" }} value={form.password} set={(v) => set({ ...form, password: String(v) })} />
    {state.is === "refused" && <Alert variant="destructive"><AlertDescription>{state.why}</AlertDescription></Alert>}
    <Button disabled={state.is === "busy"}>{state.is === "busy" ? "Signing in…" : "Sign in"}</Button>
    {me.stage === "development" && <p className="text-sm text-muted-foreground">First time here? Use <strong>admin@scoot.local</strong> and <strong>scoot</strong>. This hint is only shown during development.</p>}
  </form></Door>;
}
function NewPassword({ me, done }: { me: Me; done: () => void }) {
  const [form, set] = useState({ old: "", password: "" });
  const [state, run] = useDo();
  const wrong = state.is === "refused" ? state.fields : {};
  return <Door me={me} title="Choose your own password" text="The one you used is only for the first time."><form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void run(async () => { await call("/admin/api/password", "POST", form); done(); }); }}>
    <Field field={{ name: "old", label: "Current password", type: "password" }} value={form.old} set={(v) => set({ ...form, old: String(v) })} wrong={wrong["old"]} />
    <Field field={{ name: "password", label: "New password", type: "password", hint: "At least 10 characters. A few words are easy to remember." }} value={form.password} set={(v) => set({ ...form, password: String(v) })} wrong={wrong["password"]} />
    <Refusal state={state} /><Button disabled={state.is === "busy"}>Save my password</Button>
  </form></Door>;
}

export function Start({ me, data }: { me: Me; data: Overview }) {
  const admin = me.person!.role === "admin";
  if (data.tables.length === 0) {
    return <>
      <Head title={`Hello, ${me.person!.name}`} text={admin ? "This site keeps no records yet. Start by choosing what you want to keep track of." : "This site keeps no records yet."} />
      {admin && (
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Add or change tables</CardTitle>
            <CardDescription>Bring in a spreadsheet, pick a ready-made idea, or start from scratch.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild><a href="/admin/tables/new" onClick={link}><Plus /> Keep something new</a></Button>
          </CardContent>
        </Card>
      )}
    </>;
  }
  return <><Head title={`Hello, ${me.person!.name}`} text="Pick what you want to work on." />
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {data.tables.map((t) => <li key={t.name}><a href={`/admin/records/${t.name}`} onClick={link}><Card className="h-full transition-colors hover:border-primary"><CardHeader><CardDescription>{nameOf(t)}</CardDescription><CardTitle className="text-3xl tabular-nums">{t.total}</CardTitle></CardHeader><CardContent className="text-muted-foreground">{t.says}</CardContent></Card></a></li>)}
      {admin && (
        <li>
          <a href="/admin/tables" onClick={link}>
            <Card className="h-full border-dashed transition-colors hover:border-primary">
              <CardHeader>
                <CardDescription>Tables</CardDescription>
                <CardTitle className="flex items-center gap-2 text-xl"><Plus className="size-5" /> Add or change tables</CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground">Add a new list, bring in a spreadsheet, or change fields.</CardContent>
            </Card>
          </a>
        </li>
      )}
    </ul></>;
}
function Docs() {
  const [state, again] = useLoad<{ text: string }>("/admin/api/docs");
  return <><Head title="How this site works" text="Written again every time the site is built." /><Show state={state} again={again}>{({ text }) => <article className="grid max-w-3xl gap-3">{text.split("\n").filter((l) => l.trim() !== "" && !l.startsWith("# ")).map((l, i) => l.startsWith("|") ? (/^\|[-|]+$/.test(l) ? null : <p key={i} className="grid grid-cols-3 gap-4 border-b pb-2 text-sm">{l.split("|").slice(1, -1).map((c, j) => <span key={j}>{c.trim()}</span>)}</p>) : l.startsWith("## ") ? <h2 key={i} className="mt-6 text-xl font-bold">{l.slice(3)}</h2> : l.startsWith("### ") ? <h3 key={i} className="mt-2 font-semibold">{l.slice(4)}</h3> : <p key={i} className={/^(?:-|\d+\.) /.test(l) ? "pl-4 text-muted-foreground" : "text-muted-foreground"}>{l.replace(/^- /, "").split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((x, j) => x.startsWith("**") ? <strong key={j} className="text-foreground">{x.slice(2, -2)}</strong> : x.startsWith("`") ? <code key={j}>{x.slice(1, -1)}</code> : x)}</p>)}</article>}</Show></>;
}
function Pages({ data }: { data: Overview }) {
  return <><Head title="Pages" text="Pick a page to change its words and sections." /><ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.pages.map((p) => <li key={p.name}><a href={`/admin/pages/${p.name}`} onClick={link}><Card className="transition-colors hover:border-primary"><CardHeader><CardTitle>{p.title}</CardTitle><CardDescription>{p.path}{p.access !== "guest" && ` · only for ${p.access === "admin" ? "admins" : "employees"}`}</CardDescription></CardHeader></Card></a></li>)}</ul></>;
}

export function PanelShell({ me, path, overview, reloadOverview, changed }: { me: Me; path: string; overview: ReturnType<typeof useLoad<Overview>>[0]; reloadOverview: () => void; changed: () => void }) {
  const admin = me.person!.role === "admin";
  const [, , area = "", name = ""] = path.split("/");
  const Item = ({ to, icon: Icon, children }: { to: string; icon: typeof House; children: ReactNode }) => <SidebarMenuItem><SidebarMenuButton asChild isActive={to === "/admin" ? path === to : path.startsWith(to)}><a href={to} onClick={link}><Icon /><span>{children}</span></a></SidebarMenuButton></SidebarMenuItem>;
  const editing = area === "pages" && name !== "";
  return <SidebarProvider><Sidebar><SidebarHeader className="p-4 font-semibold">{me.site}</SidebarHeader>
    <SidebarContent>
      <SidebarGroup><SidebarGroupContent><SidebarMenu><Item to="/admin" icon={House}>Start</Item>{me.messages && <Item to="/admin/messages" icon={Mail}>Messages</Item>}</SidebarMenu></SidebarGroupContent></SidebarGroup>
      {overview.is === "ready" && (overview.data.tables.length > 0 || admin) && <SidebarGroup><SidebarGroupLabel>Records</SidebarGroupLabel><SidebarGroupContent><SidebarMenu>{overview.data.tables.map((t) => <Item key={t.name} to={`/admin/records/${t.name}`} icon={Database}>{nameOf(t)}</Item>)}{admin && <Item to="/admin/tables" icon={Plus}>Add or change tables</Item>}</SidebarMenu></SidebarGroupContent></SidebarGroup>}
      <SidebarGroup><SidebarGroupLabel>Site</SidebarGroupLabel><SidebarGroupContent><SidebarMenu>{admin && <><Item to="/admin/pages" icon={PanelsTopLeft}>Pages</Item><Item to="/admin/people" icon={Users}>People</Item><Item to="/admin/rules" icon={RouteIcon}>Rules</Item></>}<Item to="/admin/docs" icon={BookOpen}>How it works</Item></SidebarMenu></SidebarGroupContent></SidebarGroup>
    </SidebarContent>
    <SidebarFooter><SidebarMenu><SidebarMenuItem><SidebarMenuButton asChild><a href="/" target="_blank" rel="noreferrer"><ExternalLink /><span>Open the site</span></a></SidebarMenuButton></SidebarMenuItem><SidebarMenuItem><SidebarMenuButton onClick={async () => { await call("/admin/api/logout", "POST", {}); go("/admin"); changed(); }}><LogOut /><span>Sign out</span></SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarFooter>
  </Sidebar><SidebarInset className="min-w-0"><div className="border-b p-2 md:hidden"><SidebarTrigger /></div><div className={editing ? "" : "mx-auto w-full max-w-6xl p-4 md:p-8"}>
    {area === "docs" ? <Docs /> : area === "messages" ? <Messages admin={admin} /> : area === "people" && admin ? <People me={me} /> : area === "rules" && admin ? <Rules /> : area === "tables" && admin ? <Tables target={name} onChanged={reloadOverview} /> : <Show state={overview} again={reloadOverview}>{(data) => {
      const table = data.tables.find((t) => t.name === name);
      if (area === "records" && table !== undefined) return <Records key={name} table={table} tables={data.tables} changed={reloadOverview} admin={admin} />;
      if (area === "pages" && admin) return name === "" ? <Pages data={data} /> : <PageEditor key={name} name={name} />;
      return <Start me={me} data={data} />;
    }}</Show>}
  </div></SidebarInset></SidebarProvider>;
}

function Panel({ me, changed }: { me: Me; changed: () => void }) {
  const path = usePath();
  const [overview, again] = useLoad<Overview>("/admin/api/overview");
  return <PanelShell me={me} path={path} overview={overview} reloadOverview={again} changed={changed} />;
}
function App() {
  const [me, again] = useLoad<Me>("/admin/api/me");
  if (me.is !== "ready") return <main className="mx-auto max-w-sm p-8"><Show state={me} again={again}>{() => null}</Show></main>;
  // Exactly one of three rooms, decided by the server's answer alone.
  if (me.data.person === null) return <SignIn me={me.data} done={again} />;
  if (me.data.person.mustChange) return <NewPassword me={me.data} done={again} />;
  return <Panel me={me.data} changed={again} />;
}
if (typeof document !== "undefined") {
  const root = document.getElementById("root");
  if (root !== null) {
    document.documentElement.classList.add("dark");
    createRoot(root).render(<TooltipProvider><App /><Toaster theme="dark" /></TooltipProvider>);
  }
}
