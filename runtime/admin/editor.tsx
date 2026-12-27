// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/views/components/ui/button";
import { Checkbox } from "@/views/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/views/components/ui/dropdown-menu";
import { Label } from "@/views/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/views/components/ui/select";
import { DESIGNS, clash, designsOf, fitOf, suits } from "../../catalog/designs/index.ts";
import { HEROES, HERO_NAMES } from "../../catalog/heroes.ts";
import type { Field as Kind, Json, Shape } from "../../src/schema.ts";
import { label, type PageSpec } from "../../src/spec.ts";
import { call, go, useDo, useLoad } from "./api";
import { Field, Refusal, Show } from "./parts";
import { Sure } from "./sure";

interface Placed { id: string; section: string; content: Json }
interface Snippet { name: string; section: string; content: Json }
interface Data { page: PageSpec; changed: boolean; sections: Placed[]; kinds: Record<string, { says: string; shape: Shape }>; images: { name: string; src: string }[]; tables: Record<string, string[]>; paths: string[]; snippets: Snippet[] }

export function PageEditor({ name }: { name: string }) {
  const [state, again] = useLoad<Data>(`/admin/api/pages/${name}`);
  return <div className={state.is === "ready" ? "" : "p-8"}><Show state={state} again={again}>{(data) => <Editor data={data} again={again} />}</Show></div>;
}
const NAMES: Record<string, string> = { hero: "Top of the page", split: "Text and picture", faq: "Questions and answers", cta: "Last push", steps: "How it works", features: "Good points", stats: "Numbers", testimonials: "Customer quotes", records: "List of records", beforeafter: "Before and after", process: "How it is made", owner: "A word from the owner", promise: "Guarantee", places: "Branches", area: "Where you work", specs: "Table of sizes", posts: "News", download: "Files to download" };
/** What a new section starts with where "New text" would not work. */
const START: Record<string, string> = { price: "0", value: "0", day: `1 January ${new Date().getFullYear() + 1}`, video: "/video.mp4", file: "/file.pdf" };
/** Whether a section is nothing without a picture. */
const needsPicture = (shape: Shape): boolean => Object.values(shape).some((f) => !f.optional && (f.type === "image" || (f.type === "list" && needsPicture(f.of))));
const titleOf = (section: string): string => NAMES[section] ?? label(section);
const sample = (shape: Shape, d: Data): Json => Object.fromEntries(Object.entries(shape).filter(([, f]) => !f.optional).map(([k, f]) => [k, first(f, d, k)]));
function first(f: Kind, d: Data, name: string): unknown {
  switch (f.type) {
    case "list": return Array.from({ length: f.min }, () => sample(f.of, d));
    case "words": return Array.from({ length: f.min }, () => "New point");
    case "link": return { label: "Read more", to: d.paths[0] ?? "/" };
    case "choice": return f.of[0];
    case "image": return d.images[0]?.name ?? "";
    case "table": return Object.keys(d.tables)[0] ?? "";
    case "columns": return Object.values(d.tables)[0]?.slice(0, 2) ?? [];
    case "number": return 1;
    default: return START[name] ?? "New text";
  }
}

/** Every design a section can have, in plain words, and what speaks against it where the section stands now. */
function designsAt(sections: Placed[], i: number, pictures: boolean): { name: string; says: string; why: string | null }[] {
  const { section, content } = sections[i]!, above = sections[i - 1], below = sections[i + 1];
  const fit = (s: Placed) => fitOf(s.section, s.content["style"]);
  return (section === "hero" ? HERO_NAMES : designsOf(section)).map((name) => {
    const own = fitOf(section, name), up = above && clash(fit(above), own), down = below && clash(own, fit(below));
    const suited = section === "hero" ? pictures || !("photo" in HEROES[name as keyof typeof HEROES]) : suits(DESIGNS[section]![name]!, content, pictures);
    return { name, says: section === "hero" ? HEROES[name as keyof typeof HEROES].says : DESIGNS[section]![name]!.says, why: up ? `Clashes with "${titleOf(above!.section)}" above: ${up}` : down ? `Clashes with "${titleOf(below!.section)}" below: ${down}` : suited ? null : "Made for real pictures or another number of items" };
  });
}
function Design({ sections, id, data, set }: { sections: Placed[]; id: string; data: Data; set: (name: string) => void }) {
  const i = sections.findIndex((s) => s.id === id), all = designsAt(sections, i, data.images.length > 0);
  if (all.length < 2) return null;
  const { section, content } = sections[i]!, now = all.find((d) => d.name === content["style"]) ?? (section === "hero" ? undefined : all[0]);
  const good = all.filter((d) => d.why === null), rest = all.filter((d) => d.why !== null);
  const item = (d: (typeof all)[number]) => <SelectItem key={d.name} value={d.name} textValue={label(d.name)}><span className="grid"><span className="font-medium">{label(d.name)}</span><span className="text-muted-foreground">{d.why ?? d.says}</span></span></SelectItem>;
  return <div className="mb-6 grid gap-2 border-b pb-6"><Label htmlFor="f-design">Design</Label>
    <Select value={now?.name ?? ""} onValueChange={set}><SelectTrigger id="f-design" aria-describedby="f-design-says" className="w-full"><SelectValue placeholder="Choose">{now && label(now.name)}</SelectValue></SelectTrigger>
      <SelectContent position="popper" className="max-h-96 w-(--radix-select-trigger-width)">{good.length > 0 && <SelectGroup><SelectLabel>Goes well here</SelectLabel>{good.map(item)}</SelectGroup>}{rest.length > 0 && <SelectGroup><SelectLabel>Does not fit here</SelectLabel>{rest.map(item)}</SelectGroup>}</SelectContent></Select>
    <p id="f-design-says" className="text-sm text-muted-foreground">{now ? `${now.says.charAt(0).toUpperCase()}${now.says.slice(1)}. ` : ""}Your words stay the same.</p>{now?.why && <p role="status" className="text-sm text-destructive">{now.why}.</p>}</div>;
}
/** The design has a place of its own, so it is not asked for again among the words. */
const wordsOf = (section: string, shape: Shape): Shape => { if (section !== "hero" && designsOf(section).length === 0) return shape; const { style: _, ...words } = shape; return words; };

function Editor({ data, again }: { data: Data; again: () => void }) {
  const [sections, setSections] = useState(data.sections);
  const [saved, setSaved] = useState(data.sections);
  const [snippets, setSnippets] = useState(data.snippets);
  const [picked, pick] = useState<string | null>(null);
  const [state, run] = useDo();
  // Whether something is unsaved is worked out, never remembered.
  const dirty = sections !== saved;
  const at = `/admin/api/pages/${data.page.name}`;
  const current = sections.find((s) => s.id === picked);
  const change = (id: string, content: Json) => setSections((all) => all.map((s) => (s.id === id ? { ...s, content } : s)));
  const move = (i: number, by: number) => setSections((all) => { const next = [...all]; const [x] = next.splice(i, 1); next.splice(i + by, 0, x!); return next; });
  const add = (section: string, content: Json) => { let id = section; for (let n = 2; sections.some((s) => s.id === id); n += 1) id = `${section}-${n}`; setSections([...sections, { id, section, content }]); pick(id); };
  useEffect(() => { if (!dirty) return; const stay = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener("beforeunload", stay); return () => removeEventListener("beforeunload", stay); }, [dirty]);
  return <div className="grid min-h-svh lg:h-svh lg:grid-cols-[22rem_1fr]">
    <aside className="flex min-h-0 flex-col border-r"><div className="flex items-center gap-2 border-b p-4"><Button variant="ghost" size="icon" aria-label={current ? "Back to the sections" : "Back to the pages"} onClick={() => (current ? pick(null) : go("/admin/pages"))}><ArrowLeft /></Button><h1 className="truncate font-semibold">{current ? titleOf(current.section) : data.page.title}</h1></div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {current === undefined ? <><ol className="grid grid-cols-1 gap-2">{sections.map((s, i) => <li key={s.id} className="flex items-center gap-1 rounded-md border bg-card p-1"><button className="min-w-0 flex-1 cursor-pointer truncate p-2 text-left" onClick={() => pick(s.id)}><span className="block font-medium">{titleOf(s.section)}</span><span className="block truncate text-sm text-muted-foreground">{String(s.content["title"] ?? "")}</span></button><Button variant="ghost" size="icon" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button><Button variant="ghost" size="icon" aria-label="Move down" disabled={i === sections.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button></li>)}</ol>
          <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" className="mt-4 w-full"><Plus /> Add a section</Button></DropdownMenuTrigger><DropdownMenuContent className="max-h-96 w-80">{snippets.length > 0 && <><DropdownMenuLabel>Your snippets</DropdownMenuLabel>{snippets.map((s, i) => <DropdownMenuItem key={i} onSelect={() => add(s.section, s.content)}>{s.name}</DropdownMenuItem>)}<DropdownMenuLabel>Sections</DropdownMenuLabel></>}{Object.entries(data.kinds).filter(([k, x]) => (!needsPicture(x.shape) || data.images.length > 0) && (!["records", "form"].includes(k) || Object.keys(data.tables).length > 0)).map(([k, x]) => <DropdownMenuItem key={k} onSelect={() => add(k, sample(x.shape, data))}><span><span className="block font-medium">{titleOf(k)}</span><span className="block text-sm text-muted-foreground">{x.says}</span></span></DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
          {data.changed && <Sure ask="Go back to the first version?" text="Changes made here in the panel are removed from this page." yes="Go back" run={async () => { await call(at, "DELETE"); again(); }}><Button variant="ghost" className="mt-2 w-full">Go back to the first version</Button></Sure>}</>
        : <><Design sections={sections} id={current.id} data={data} set={(style) => change(current.id, { ...current.content, style })} /><Form shape={wordsOf(current.section, data.kinds[current.section]!.shape)} value={current.content} set={(v) => change(current.id, v)} data={data} path={current.id} />
          <div className="mt-8 grid gap-2 border-t pt-4"><Button variant="outline" onClick={() => void run(async () => { const next = [...snippets, { name: String(current.content["title"] ?? titleOf(current.section)), section: current.section, content: current.content }]; await call("/admin/api/snippets", "PUT", { snippets: next }); setSnippets(next); toast.success("Saved as a snippet"); })}>Save as a snippet</Button><Button variant="ghost" disabled={sections.length === 1} onClick={() => { setSections(sections.filter((s) => s.id !== current.id)); pick(null); }}><Trash2 /> Remove this section</Button></div></>}
      </div>
      <div className="grid gap-2 border-t p-4"><Refusal state={state} /><Button disabled={!dirty || state.is === "busy"} onClick={() => void run(async () => { await call(at, "PUT", { sections }); setSaved(sections); toast.success("The page is live"); })}>{dirty ? "Publish" : "Everything is live"}</Button>{dirty && <Button variant="ghost" onClick={() => setSections(saved)}>Throw away my changes</Button>}</div>
    </aside><Preview at={at} sections={sections} picked={picked} /></div>;
}
function Preview({ at, sections, picked }: { at: string; sections: Placed[]; picked: string | null }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [shown, set] = useState<{ html: string; why: string | null }>({ html: "", why: null });
  useEffect(() => {
    let here = true;
    const timer = setTimeout(() => call<string>(`${at}/preview`, "POST", { sections }).then((html) => here && set({ html, why: null }), (e: Error) => here && set((old) => ({ ...old, why: e.message }))), 350);
    return () => { here = false; clearTimeout(timer); };
  }, [at, sections]);
  const scrollPicked = () => { if (picked) frame.current?.contentDocument?.getElementById(picked)?.scrollIntoView({ block: "center" }); };
  const onFrameLoad = () => {
    const doc = frame.current?.contentDocument;
    doc?.addEventListener("click", (e) => { if ((e.target as Element | null)?.closest("a")) e.preventDefault(); });
    scrollPicked();
  };
  useEffect(scrollPicked, [picked]);
  return <section aria-label="Preview" className="relative min-h-96 bg-white">{shown.why && <p role="status" className="absolute inset-x-4 top-4 z-10 rounded-md border bg-card p-4 text-card-foreground shadow-lg">{shown.why}</p>}<iframe ref={frame} title="Preview" sandbox="allow-same-origin" className="size-full" srcDoc={shown.html} onLoad={onFrameLoad} /></section>;
}

function Form({ shape, value, set, data, path }: { shape: Shape; value: Json; set: (v: Json) => void; data: Data; path: string }) {
  return <div className="grid gap-6">{Object.entries(shape).map(([name, f]) => <Part key={name} name={name} field={f} value={value[name]} parent={value} data={data} path={`${path}-${name}`} set={(v) => { const next = { ...value }; if (v === undefined || v === "") delete next[name]; else next[name] = v; set(next); }} />)}</div>;
}
function Part({ name, field: f, value, parent, set, data, path }: { name: string; field: Kind; value: unknown; parent: Json; set: (v: unknown) => void; data: Data; path: string }) {
  const base = { name: path, label: name === "style" ? "Design" : label(name), required: !f.optional, hint: f.hint };
  const pickOf = (all: readonly string[]) => all.map((x) => ({ value: x, label: label(x) }));
  switch (f.type) {
    case "text": case "long": return <Field field={{ ...base, type: f.type === "long" ? "long" : f.max > 80 ? "text" : "line", hint: String(value ?? "").length > f.max * 0.8 ? `${String(value).length} of ${f.max} characters` : f.hint }} value={value} set={set} />;
    case "number": return <Field field={{ ...base, type: "number" }} value={value} set={(v) => set(v === "" ? undefined : Number(v))} />;
    case "choice": return <Field field={{ ...base, type: "choice", options: pickOf(f.of) }} value={value} set={set} />;
    case "image": return <Field field={{ ...base, type: "choice", options: pickOf(data.images.map((i) => i.name)) }} value={value} set={set} />;
    case "table": return <Field field={{ ...base, type: "choice", options: pickOf(Object.keys(data.tables)) }} value={value} set={set} />;
    case "link": { const link = (value ?? { label: "", to: "" }) as { label: string; to: string }; const put = (next: typeof link) => set(next.label === "" && next.to === "" && f.optional ? undefined : next); return <fieldset className="grid gap-4 rounded-md border p-4"><legend className="px-1 text-sm font-medium">{label(name)}{f.optional && <span className="font-normal text-muted-foreground"> optional</span>}</legend><Field field={{ name: `${path}-label`, label: "Words", type: "line" }} value={link.label} set={(v) => put({ ...link, label: String(v) })} /><Field field={{ name: `${path}-to`, label: "Goes to", type: "line", hint: `A page such as ${data.paths.slice(0, 3).join(", ")}, or https://…` }} value={link.to} set={(v) => put({ ...link, to: String(v) })} /></fieldset>; }
    case "columns": { const all = data.tables[String(parent["table"])] ?? []; const on = (value as string[] | undefined) ?? []; return <fieldset className="grid gap-2"><legend className="mb-2 text-sm font-medium">{label(name)}</legend>{all.map((c) => <label key={c} className="flex items-center gap-2"><Checkbox checked={on.includes(c)} onCheckedChange={(v) => set(v === true ? [...on, c] : on.filter((x) => x !== c))} />{label(c)}</label>)}</fieldset>; }
    case "words": return <Field field={{ ...base, type: "long", hint: "One on each line" }} value={((value as string[] | undefined) ?? []).join("\n")} set={(v) => set(String(v) === "" ? undefined : String(v).split("\n"))} />;
    case "list": { const items = (value as Json[] | undefined) ?? []; return <fieldset className="grid gap-4"><legend className="mb-2 text-sm font-medium">{label(name)}</legend>{items.map((item, i) => <details key={i} className="rounded-md border"><summary className="cursor-pointer truncate p-4 font-medium">{String(Object.values(item).find((v) => typeof v === "string" && v.length > 6) ?? `${label(name)} ${i + 1}`)}</summary><div className="grid gap-4 border-t p-4"><Form shape={f.of} value={item} data={data} path={`${path}-${i}`} set={(v) => set(items.map((x, j) => (j === i ? v : x)))} /><Button type="button" variant="ghost" disabled={items.length <= f.min} onClick={() => set(items.filter((_, j) => j !== i))}>Remove</Button></div></details>)}<Button type="button" variant="outline" disabled={items.length >= f.max} onClick={() => set([...items, sample(f.of, data)])}><Plus /> Add one</Button></fieldset>; }
  }
}
