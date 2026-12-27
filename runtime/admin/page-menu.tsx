// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import { useState, type FormEvent } from "react";
import { EllipsisVertical, Link2, Type } from "lucide-react";
import { Button } from "@/views/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/views/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/views/components/ui/dropdown-menu";
import { call, useDo } from "./api";
import { Field, Refusal } from "./parts";
import type { Overview } from "./main";

/** The three dots on a page's card: change its name or its address without opening the editor. */
export function PageMenu({ page, changed }: { page: Overview["pages"][number]; changed: () => void }) {
  const [open, setOpen] = useState<"title" | "address" | null>(null);
  const [value, set] = useState({ label: "", title: "", path: "" });
  const [state, run] = useDo();
  const wrong = state.is === "refused" ? state.fields : {};
  const show = (what: "title" | "address") => { set({ label: page.label, title: page.title, path: page.path }); setOpen(what); };
  const save = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await call(`/admin/api/pages/${page.name}/meta`, "PUT", open === "title" ? { label: value.label, title: value.title } : { path: value.path });
      setOpen(null);
      changed();
    });
  };
  return <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="absolute right-2 bottom-4 z-10" aria-label={`Change the ${page.name} page`}><EllipsisVertical /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => show("title")}><Type />Change title</DropdownMenuItem>
        {!page.fixed && <DropdownMenuItem onSelect={() => show("address")}><Link2 />Change address</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
    <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
      <DialogContent>
        <DialogHeader><DialogTitle>{open === "address" ? "Change address" : "Change title"}</DialogTitle><DialogDescription>{open === "address" ? "The old address keeps working: it sends visitors to the new one." : "Leave a box empty to go back to what it was."}</DialogDescription></DialogHeader>
        <form onSubmit={save} className="grid gap-4">
          <Refusal state={state} />
          {open === "address"
            ? <Field field={{ name: "path", label: "Address", type: "string", hint: "Like /our-work" }} value={value.path} set={(v) => set({ ...value, path: String(v) })} wrong={wrong["path"]} />
            : <><Field field={{ name: "label", label: "Name in the menu", type: "string" }} value={value.label} set={(v) => set({ ...value, label: String(v) })} wrong={wrong["label"]} /><Field field={{ name: "title", label: "Title in the browser tab and in search", type: "string" }} value={value.title} set={(v) => set({ ...value, title: String(v) })} wrong={wrong["title"]} /></>}
          <Button type="submit" disabled={state.is === "busy"}>Save</Button>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}
