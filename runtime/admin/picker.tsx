// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
// "Add a section": sections in groups, each with a small drawing of how it looks.
import { useState, type ReactNode } from "react";
import { BadgeCheck, Images, ListChecks, MailQuestion, Megaphone, Plus, Sparkles, Text, type LucideIcon } from "lucide-react";
import { Button } from "@/views/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/views/components/ui/dialog";
import { designsOf } from "../../catalog/designs/index.ts";
import { HERO_NAMES } from "../../catalog/heroes.ts";

const GROUPS: [string, LucideIcon, string[]][] = [
  ["Openers and big moments", Sparkles, ["hero", "highlight", "banner", "cta"]],
  ["What you offer", ListChecks, ["features", "bento", "steps", "checklist", "compare", "pricing", "menu", "process", "specs"]],
  ["Why trust you", BadgeCheck, ["testimonials", "stats", "team", "partners", "timeline", "awards", "promise", "owner"]],
  ["Words and pictures", Text, ["split", "text", "posts", "download", "video", "audio"]],
  ["Pictures", Images, ["gallery", "beforeafter", "portfolio"]],
  ["Get in touch", MailQuestion, ["contact", "message", "faq", "hours", "places", "area", "bring", "amenities", "links"]],
  ["Your lists and forms", Megaphone, ["records", "form"]],
];

/** The shape of a section, drawn with a few blocks. */
type Block = [number, number, number, number, ("ink" | "soft" | "main")?];
const cards = (n: number, y = 12, h = 22): Block[] => Array.from({ length: n }, (_, i): Block => [4 + i * (72 / n), y, 72 / n - 3, h, "soft"]);
const rows = (n: number): Block[] => Array.from({ length: n }, (_, i): Block => [8, 6 + i * (32 / n), 64, 32 / n - 3, "soft"]);
const DRAWN: Record<string, Block[]> = {
  hero: [[6, 9, 34, 5, "ink"], [6, 17, 28, 3], [6, 25, 14, 6, "main"], [46, 6, 28, 30, "soft"]],
  split: [[4, 8, 32, 28, "soft"], [42, 10, 30, 5, "ink"], [42, 19, 34, 3], [42, 25, 34, 3]],
  features: [[22, 4, 36, 4, "ink"], ...cards(3)],
  steps: [[8, 8, 8, 8, "main"], [36, 8, 8, 8, "main"], [64, 8, 8, 8, "main"], [4, 22, 18, 3], [31, 22, 18, 3], [58, 22, 18, 3]],
  pricing: [[6, 8, 20, 30, "soft"], [30, 4, 20, 36, "main"], [54, 8, 20, 30, "soft"]],
  stats: [[6, 14, 14, 10, "main"], [33, 14, 14, 10, "main"], [60, 14, 14, 10, "main"], [6, 28, 14, 3], [33, 28, 14, 3], [60, 28, 14, 3]],
  testimonials: [[6, 8, 32, 28, "soft"], [42, 8, 32, 28, "soft"], [10, 13, 24, 3], [46, 13, 24, 3], [10, 27, 8, 5, "main"], [46, 27, 8, 5, "main"]],
  faq: rows(3),
  gallery: [[4, 6, 22, 15, "soft"], [29, 6, 22, 15, "main"], [54, 6, 22, 15, "soft"], [4, 24, 22, 15, "main"], [29, 24, 22, 15, "soft"], [54, 24, 22, 15, "main"]],
  text: [[10, 6, 36, 5, "ink"], [10, 16, 60, 3], [10, 22, 60, 3], [10, 28, 60, 3], [10, 34, 40, 3]],
  cta: [[4, 8, 72, 28, "main"], [22, 15, 36, 4, "soft"], [30, 24, 20, 6, "soft"]],
  contact: [[8, 8, 6, 6, "main"], [18, 9, 30, 4], [8, 19, 6, 6, "main"], [18, 20, 24, 4], [8, 30, 6, 6, "main"], [18, 31, 28, 4], [52, 8, 22, 28, "soft"]],
  message: [[14, 5, 52, 7, "soft"], [14, 15, 52, 7, "soft"], [14, 25, 52, 7, "soft"], [30, 35, 20, 5, "main"]],
  records: [[6, 6, 68, 7, "main"], ...rows(3).map(([x, y, w, h]): Block => [x - 2, y + 9, w + 4, h - 2, "soft"])],
  highlight: [[10, 14, 60, 7, "ink"], [20, 25, 40, 7, "ink"]],
  banner: [[0, 16, 80, 12, "main"], [20, 20, 40, 4, "soft"]],
};
const LIKE: Record<string, string> = { bento: "gallery", links: "features", team: "features", checklist: "faq", compare: "testimonials", timeline: "steps", process: "steps", menu: "faq", hours: "faq", specs: "records", form: "message", partners: "stats", beforeafter: "split", owner: "split", portfolio: "gallery", video: "hero", audio: "text", posts: "features", download: "faq", places: "contact", area: "contact", bring: "faq", amenities: "features", awards: "stats", promise: "cta" };
const FILL = { ink: "fill-foreground", soft: "fill-muted-foreground/30", main: "fill-primary" };
export const Sketch = ({ section }: { section: string }) => <svg aria-hidden="true" viewBox="0 0 80 44" className="h-14 w-24 shrink-0 rounded-md border bg-background">{(DRAWN[section] ?? DRAWN[LIKE[section] ?? "text"]!).map(([x, y, w, h, c], i) => <rect key={i} x={x} y={y} width={w} height={h} rx="1.5" className={c ? FILL[c] : "fill-muted-foreground/60"} />)}</svg>;

export interface Choice { section: string; title: string; says: string; add: () => void }
export function Picker({ choices, snippets }: { choices: Choice[]; snippets: Choice[] }) {
  const [open, set] = useState(false);
  const grouped = new Set(GROUPS.flatMap((g) => g[2]));
  const groups: [string, ReactNode, Choice[]][] = [
    ["Your snippets", <Plus className="size-4" />, snippets],
    ...GROUPS.map(([name, Icon, all]): [string, ReactNode, Choice[]] => [name, <Icon className="size-4" />, choices.filter((c) => all.includes(c.section))]),
    ["More", <Plus className="size-4" />, choices.filter((c) => !grouped.has(c.section))],
  ];
  const looks = (s: string): number => (s === "hero" ? HERO_NAMES.length : designsOf(s as never).length);
  return <Dialog open={open} onOpenChange={set}>
    <DialogTrigger asChild><Button variant="outline" className="mt-4 w-full"><Plus /> Add a section</Button></DialogTrigger>
    <DialogContent className="max-h-[85svh] overflow-y-auto sm:max-w-4xl">
      <DialogHeader><DialogTitle>Add a section</DialogTitle><DialogDescription>The drawing shows its shape. It takes your site's colours, and you can change its design afterwards.</DialogDescription></DialogHeader>
      {groups.filter((g) => g[2].length > 0).map(([name, icon, all]) => <section key={name} className="grid gap-2">
        <h3 className="flex items-center gap-2 font-semibold text-primary">{icon} {name}</h3>
        <ul className="grid gap-2 sm:grid-cols-2">{all.map((c, i) => <li key={i}><button type="button" className="flex h-full w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:border-primary focus-visible:border-primary" onClick={() => { c.add(); set(false); }}>
          <Sketch section={c.section} />
          <span className="grid gap-0.5"><span className="font-medium">{c.title}</span><span className="text-sm text-muted-foreground">{c.says}</span>{looks(c.section) > 1 && <span className="text-xs text-primary">{looks(c.section)} designs</span>}</span>
        </button></li>)}</ul>
      </section>)}
    </DialogContent>
  </Dialog>;
}
