// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
// "How it works": a guidebook for the panel, drawn with the site's own colours.
import { useState, type ReactNode } from "react";
import { BookOpen, Code2, Copy, Database, House, KeyRound, Mail, PanelsTopLeft, Plus, Printer, Rocket, Route as RouteIcon, ShieldCheck, Users, Wrench, type LucideIcon } from "lucide-react";
import { Button } from "@/views/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/views/components/ui/card";
import { nameOf, oneOf } from "../../src/spec.ts";
import { link, useLoad } from "./api";
import { Head, Show } from "./parts";
import type { Me, Overview } from "./main";

const HAND = { fontFamily: '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive' };
type Row = [LucideIcon, string];

/** A small copy of the menu, with the rows this part is about, and an arrow drawn by hand that says what they do. */
function Sketch({ rows, lit, note }: { rows: Row[]; lit: number[]; note: string }) {
  // The arrow sits level with the rows it is about: each row is 2.25rem high.
  const down = { marginTop: `${((lit[0]! + lit[lit.length - 1]!) / 2) * 2.25}rem` };
  return <figure className="flex items-start gap-1" aria-label={note}>
    <ul aria-hidden="true" className="grid w-44 shrink-0 gap-1 rounded-xl border bg-card p-2 text-sm shadow-sm">
      {rows.map(([Icon, name], i) => <li key={name} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${lit.includes(i) ? "bg-primary/15 font-semibold ring-2 ring-primary" : "opacity-45"}`}><Icon className="size-4 shrink-0" /><span className="truncate">{name}</span></li>)}
    </ul>
    <svg aria-hidden="true" viewBox="0 0 90 44" style={down} className="w-16 shrink-0 text-primary md:w-20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M86 9C70 4 58 10 52 19s-2 16 4 13-1-13-12-10S24 26 6 23" /><path d="M16 13C12 18 9 21 5 23c4 2 8 5 12 10" />
    </svg>
    <figcaption className="max-w-48 -rotate-2 text-base leading-snug text-primary" style={{ ...HAND, ...down }}>{note}</figcaption>
  </figure>;
}
function Part({ icon: Icon, title, children, sketch }: { icon: LucideIcon; title: string; children: ReactNode; sketch?: ReactNode }) {
  return <Card className="break-inside-avoid overflow-hidden">
    <CardHeader><CardTitle className="flex items-center gap-3 text-xl"><span className="grid size-10 shrink-0 -rotate-3 place-items-center rounded-xl bg-primary text-primary-foreground"><Icon className="size-5" /></span>{title}</CardTitle></CardHeader>
    <CardContent className="flex flex-wrap items-center justify-between gap-6"><div className="grid min-w-60 flex-1 gap-2 text-muted-foreground">{children}</div>{sketch}</CardContent>
  </Card>;
}
const Steps = ({ all }: { all: [string, string?][] }) => <ol className="grid gap-3">{all.map(([says, type], i) => <li key={says} className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-bold text-foreground">{i + 1}</span><span className="grid gap-1">{says}{type && <code className="w-fit rounded-md border bg-muted px-2 py-1 text-sm text-foreground">{type}</code>}</span></li>)}</ol>;
function Fold({ title, children }: { title: string; children: ReactNode }) {
  return <details className="rounded-xl border bg-card"><summary className="cursor-pointer p-4 font-semibold">{title}</summary><div className="grid gap-2 border-t p-4 text-muted-foreground">{children}</div></details>;
}

/** The addresses for programs, taken from the manual that is written at every build. */
const addressesIn = (text: string): string[][] => {
  const from = text.split("\n## ").find((part) => part.startsWith("Addresses")) ?? "";
  return from.split("\n").filter((l) => l.startsWith("|") && !/^\|[-| ]+\|$/.test(l)).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
};

export function Guide({ me, data }: { me: Me; data: Overview }) {
  const [state, again] = useLoad<{ text: string }>("/admin/api/docs");
  const [copied, set] = useState(false);
  const admin = me.person!.role === "admin";
  const everyday: Row[] = [[House, "Start"], ...(me.messages ? [[Mail, "Messages"] as Row] : [])];
  const records: Row[] = [...data.tables.map((t): Row => [Database, nameOf(t)]), ...(admin ? [[Plus, "Add or change"] as Row] : [])];
  const site: Row[] = [...(admin ? [[PanelsTopLeft, "Pages"], [Users, "People"], [RouteIcon, "Rules"]] as Row[] : []), [BookOpen, "How it works"]];
  const menu: Row[] = [...everyday, ...records, ...site];
  const lit = (rows: Row[]) => rows.map((r) => menu.findIndex((m) => m[1] === r[1]));
  const first = data.tables[0];
  return <div className="grid gap-6">
    <Head title="How it works" text="Your guidebook to this panel. Five minutes, and you know every corner." />
    <Show state={state} again={again}>{({ text }) => <>
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button onClick={() => void navigator.clipboard.writeText(`You are helping me look after my website. Here is its manual. Answer in plain language, one step at a time.\n\n${text}`).then(() => set(true))}><Copy /> {copied ? "Copied. Paste it to your assistant" : "Copy as a prompt"}</Button>
        <Button variant="outline" onClick={() => { document.querySelectorAll("details").forEach((d) => (d.open = true)); window.print(); }}><Printer /> Keep as a handbook</Button>
      </div>

      <Part icon={House} title="Your two front doors" sketch={<Sketch rows={menu} lit={lit(everyday)} note={me.messages ? "Look here first, every day" : "Everything begins here"} />}>
        <p><strong className="text-foreground">Start</strong> shows how much is in each list. Press a card to open it.</p>
        {me.messages && <p><strong className="text-foreground">Messages</strong> holds what visitors sent through your forms. Read them often: a quick answer wins.</p>}
      </Part>

      {records.length > 0 && <Part icon={Database} title="Records: your lists" sketch={<Sketch rows={menu} lit={lit(records)} note="One list for each kind of thing" />}>
        {first && <div className="mb-2 max-w-xs rotate-1 rounded-xl border-2 border-dashed border-primary/50 p-3">
          <p className="text-sm text-primary" style={HAND}>this is one {oneOf(first).toLowerCase()}</p>
          {first.fields.slice(0, 3).map((f) => <p key={f.name} className="mt-2 flex items-center gap-2 text-sm"><span className="w-24 truncate text-foreground">{f.name.replaceAll("_", " ")}</span><span className="h-2 flex-1 rounded-full bg-muted" /></p>)}
        </div>}
        <p>A <strong className="text-foreground">record</strong> is one filled card like this. A list is the stack of them. Press a list to read, search, add, change or remove.</p>
        <ul className="grid gap-2">{data.tables.map((t) => <li key={t.name}><a className="flex items-start gap-2 hover:text-foreground" href={`/admin/records/${t.name}`} onClick={link}><Database className="mt-1 size-4 shrink-0 text-primary" /><span><strong className="text-foreground">{nameOf(t)}.</strong> {t.says}</span></a></li>)}</ul>
        {admin && <p><Plus className="mr-1 inline size-4" />Need another list, or a new detail on one? Use <a className="text-primary underline" href="/admin/tables" onClick={link}>Add or change tables</a>.</p>}
      </Part>}

      {admin && <>
        <Part icon={PanelsTopLeft} title="Pages: say more" sketch={<Sketch rows={menu} lit={lit([[PanelsTopLeft, "Pages"]])} note="Make your pages richer here" />}>
          <p>A new site is often thin. Visitors trust pages that answer their questions.</p>
          <Steps all={[["Open Pages and pick one."], ["Press Add a section: questions, prices, photos, customer quotes and more."], ["Write in your own words. The preview shows it as you type."], ["Press Publish."]]} />
          <p>The three dots on a page's card change its title or its address. The old address keeps working.</p>
          <Button asChild className="w-fit print:hidden"><a href="/admin/pages" onClick={link}><Plus /> Add to a page</a></Button>
        </Part>
        <Part icon={Users} title="People: who may come in" sketch={<Sketch rows={menu} lit={lit([[Users, "People"]])} note="One sign-in for each person" />}>
          <p>Add the people who work with you. They get a first password and choose their own. Remove someone here and they can no longer sign in.</p>
        </Part>
        <Part icon={RouteIcon} title="Rules: addresses and closing time" sketch={<Sketch rows={menu} lit={lit([[RouteIcon, "Rules"]])} note="Signposts for your site" />}>
          <p>Send an old address to a new page, or close the site for a while for maintenance. You can still come in.</p>
        </Part>
        <Part icon={ShieldCheck} title="Your forms are protected">
          <p>A form takes at most 10 sends in 10 minutes from one visitor, and sign-in at most 8 tries in 15 minutes. A hidden trap field catches simple robots. You do not need to set anything up.</p>
        </Part>
        <Part icon={Rocket} title="Put it online with Cloudflare">
          <p>On the computer that holds your site, in its folder:</p>
          <Steps all={[["Look at it once more.", "vbs dev"], ["Make a free account at dash.cloudflare.com/sign-up."], ["Let this computer use it. A page opens; press Allow.", "npx wrangler login"], ["Say this is the real site now.", "vbs set stage production"], ["See if anything is missing, and do what it says.", "vbs doctor"], ["Put it online.", "vbs deploy"], ["Make your own sign-in for the live site.", "vbs admin you@your-mail.com"], ["For your own domain: in Cloudflare open Workers & Pages, your site, then Custom domains."]]} />
        </Part>
        <Part icon={KeyRound} title="Secret keys">
          <p>Some services give you a secret key, for example to send mail. Never write it in your site or in a chat.</p>
          <Steps all={[["Save it on your computer. You are asked for the value, and it stays hidden.", "vbs secret set MAIL_KEY"], ["See which names are saved. Values are never shown.", "vbs secret list"], ["Send your site online again. The keys go to Cloudflare with it.", "vbs deploy"]]} />
        </Part>

        <h2 className="mt-6 flex items-center gap-2 text-xl font-bold"><Code2 className="size-5 text-primary" /> For a technical audience</h2>
        <div className="grid gap-3">
          <Fold title="Addresses for programs">
            {addressesIn(text).map((cells, i) => <p key={i} className="grid grid-cols-3 gap-4 border-b pb-2 text-sm">{cells.map((c, j) => <span key={j}>{c}</span>)}</p>)}
          </Fold>
          <Fold title=".scoot files">
            <p>Pages, sections and layouts are <code>.scoot</code> files in <code>src/views</code>. A file starts with <code>---</code>, then imports and values, then <code>---</code>, then HTML with {"{values}"}. It runs on the server or at build time, never in the browser.</p>
          </Fold>
          <Fold title="Escape hatches">
            <p><Wrench className="mr-1 inline size-4" />Make a page your own: <code>vbs own src/views/pages/&lt;page&gt;.scoot</code>, then change that file. It is not written over again.</p>
            <p>Want the first version back: <code>vbs reset &lt;file&gt;</code>. A change you regret: <code>vbs undo</code>.</p>
          </Fold>
          <Fold title="Editing files yourself">
            <p>Words are in <code>src/data</code>, what you answered is in <code>context</code>. Files marked "Written by VB Scoot" are written again on every change, so make them your own first.</p>
          </Fold>
        </div>
      </>}
    </>}</Show>
  </div>;
}
