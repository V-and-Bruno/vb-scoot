// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import { useState, type ReactNode } from "react";
import { Button } from "@/views/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/views/components/ui/dialog";
import { useDo } from "./api";
import { Refusal } from "./parts";
/** Ask once before something that cannot be undone. */
export function Sure({ ask, text, yes, run, children }: { ask: string; text: string; yes: string; run: () => Promise<void>; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [state, work] = useDo();
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild>{children}</DialogTrigger><DialogContent><DialogHeader><DialogTitle>{ask}</DialogTitle><DialogDescription>{text}</DialogDescription></DialogHeader><Refusal state={state} /><DialogFooter><DialogClose asChild><Button variant="outline">Keep it</Button></DialogClose><Button variant="destructive" disabled={state.is === "busy"} onClick={() => void work(async () => { await run(); setOpen(false); })}>{yes}</Button></DialogFooter></DialogContent></Dialog>;
}
