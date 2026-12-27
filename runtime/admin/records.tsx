// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import { useDeferredValue, useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/views/components/ui/badge";
import { Button } from "@/views/components/ui/button";
import { Input } from "@/views/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/views/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/views/components/ui/table";
import { columnName, columnsOf, fieldName, label, nameColumn, nameOf, oneOf, parentName, type TableSpec } from "../../src/spec.ts";
import { titleOf } from "../../src/guide/tables.ts";
import { call, link, useDo, useLoad } from "./api";
import { Field, Head, Refusal, Show, type Input_ } from "./parts";
import { Sure } from "./sure";

type Row = Record<string, unknown> & { id: number };
interface List { rows: Row[]; total: number; names: Record<string, Record<number, string>> }
/** What is open on top of the list: nothing, or one record. */
type Open = { is: "nothing" } | { is: "new" } | { is: "old"; row: Row };
const SIZE = 50;

export function Records({ table, tables, changed, admin = false }: { table: TableSpec & { edit: boolean }; tables: TableSpec[]; changed: () => void; admin?: boolean }) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Open>({ is: "nothing" });
  const search = useDeferredValue(q);
  const [state, again] = useLoad<List>(`/api/${table.name}?size=${SIZE}&page=${page}&q=${encodeURIComponent(search)}`);
  const title = nameOf(table);
  const one = oneOf(table).toLowerCase();
  const columns = columnsOf(table).slice(0, 6);
  const show = (row: Row, c: string, names: List["names"]) => {
    const v = row[c];
    if (v === null || v === undefined || v === "") return <span className="text-muted-foreground">–</span>;
    const f = table.fields.find((x) => x.name === c);
    if (names[c]) return names[c][v as number] ?? String(v);
    if (f?.type === "boolean") return v ? "Yes" : "No";
    if (f?.type === "choice") return <Badge variant="secondary">{label(String(v))}</Badge>;
    return <span className="line-clamp-2">{String(v)}</span>;
  };
  const saved = (what: string) => { setOpen({ is: "nothing" }); again(); changed(); toast.success(what); };
  return <><Head
      title={title}
      text={table.says}
      beside={admin && <a href={`/admin/tables/${table.name}`} onClick={link} className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">Change this table</a>}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" asChild><a href={`/admin/api/tables/${table.name}/csv`} download><Download /> Download CSV</a></Button>
        {table.edit && <Button onClick={() => setOpen({ is: "new" })}>Add a {one}</Button>}
      </div>
    </Head>
    <Input type="search" aria-label={`Search ${title}`} placeholder="Search" className="mb-4 max-w-xs" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
    <Show state={state} again={again}>{({ rows, total, names }) => rows.length === 0 ? <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">{search === "" ? `There are none yet.${table.edit ? ` Add the first ${one}.` : ""}` : `Nothing matches "${search}".`}</p> : <>
      <div className="overflow-hidden rounded-lg border"><Table><TableHeader><TableRow>{columns.map((c) => <TableHead key={c}>{columnName(table, c, tables)}</TableHead>)}</TableRow></TableHeader><TableBody>{rows.map((row) => <TableRow key={row.id}>{columns.map((c, i) => <TableCell key={c} className="whitespace-normal">{i === 0 ? <button className="cursor-pointer text-left font-medium underline-offset-4 hover:underline" onClick={() => setOpen({ is: "old", row })}>{show(row, c, names)}</button> : show(row, c, names)}</TableCell>)}</TableRow>)}</TableBody></Table></div>
      {total > SIZE && <nav className="mt-4 flex items-center justify-end gap-4"><span className="text-muted-foreground">{(page - 1) * SIZE + 1} to {Math.min(total, page * SIZE)} of {total}</span><Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Back</Button><Button variant="outline" disabled={page * SIZE >= total} onClick={() => setPage(page + 1)}>Next</Button></nav>}
    </>}</Show>
    <Sheet open={open.is !== "nothing"} onOpenChange={(v) => !v && setOpen({ is: "nothing" })}><SheetContent className="overflow-y-auto">{open.is !== "nothing" && <RecordEditor key={open.is === "old" ? open.row.id : "new"} table={table} tables={tables} row={open.is === "old" ? open.row : null} names={state.is === "ready" ? state.data.names : {}} one={one} admin={admin} close={() => setOpen({ is: "nothing" })} saved={saved} />}</SheetContent></Sheet></>;
}

/** The fields of one record, shared between the live form and the table editor preview. */
export function RecordFields({ table, tables, values, set, wrong = {}, preview = false }: {
  table: Pick<TableSpec, "fields" | "belongsTo">;
  tables: TableSpec[];
  values: Record<string, unknown>;
  set: (name: string, value: unknown) => void;
  wrong?: Record<string, string>;
  preview?: boolean;
}) {
  return <>
    {table.belongsTo.map((b) => {
      const spec = tables.find((t) => t.name === b.table);
      const field: Input_ = { name: b.field, label: parentName(b, spec), type: "choice", required: b.optional !== true };
      if (preview) {
        const sample = spec ? oneOf(spec) : label(b.field);
        return <Field key={b.field} field={{ ...field, options: [{ value: "1", label: `Example ${sample.toLowerCase()}` }] }} value={values[b.field]} set={(v) => set(b.field, v)} wrong={wrong[b.field]} />;
      }
      return <Parent key={b.field} spec={spec} field={field} value={values[b.field]} set={(v) => set(b.field, v)} wrong={wrong[b.field]} />;
    })}
    {table.fields.map((f) => (
      <Field
        key={f.name}
        field={{
          name: f.name,
          label: fieldName(f),
          type: f.type === "string" ? "line" : f.type,
          required: f.required,
          options: f.values?.map((v) => ({ value: v, label: label(v) })),
        }}
        value={values[f.name]}
        set={(v) => set(f.name, v)}
        wrong={wrong[f.name]}
      />
    ))}
  </>;
}

export function RecordEditor({ table, tables, row, names = {}, one, admin = false, close, saved }: { table: TableSpec & { edit: boolean }; tables: TableSpec[]; row: Row | null; names?: List["names"]; one: string; admin?: boolean; close: () => void; saved: (what: string) => void }) {
  const [values, set] = useState<Record<string, unknown>>(row ?? {});
  const [state, run] = useDo();
  const wrong = state.is === "refused" ? state.fields : {};
  const at = `/api/${table.name}${row === null ? "" : `/${row.id}`}`;
  const put = (name: string, v: unknown) => set((old) => ({ ...old, [name]: v }));
  return <><SheetHeader><SheetTitle>{row === null ? `Add a ${one}` : titleOf(table, row, names)}</SheetTitle><SheetDescription>{table.says}</SheetDescription></SheetHeader>
    <form id="record" className="grid gap-6 px-4" onSubmit={(e) => { e.preventDefault(); void run(async () => { await call(at, row === null ? "POST" : "PUT", Object.fromEntries(columnsOf(table).map((c) => [c, values[c] ?? null]))); saved(row === null ? "Added" : "Saved"); }); }}>
      <RecordFields table={table} tables={tables} values={values} set={put} wrong={wrong} />
      <Refusal state={state} />
      {admin && <p className="border-t pt-4 text-sm text-muted-foreground">Something missing? <a href={`/admin/tables/${table.name}`} onClick={(e) => { link(e); close(); }} className="text-foreground underline underline-offset-4 hover:text-primary">Add a field</a></p>}
    </form>
    {table.edit && <SheetFooter><Button form="record" disabled={state.is === "busy"}>{state.is === "busy" ? "Saving…" : "Save"}</Button>{row !== null && <Sure ask={`Remove this ${one}?`} text="This cannot be undone." yes="Remove" run={async () => { await call(at, "DELETE"); saved("Removed"); }}><Button variant="ghost" type="button">Remove</Button></Sure>}</SheetFooter>}</>;
}
function Parent({ spec, field, value, set, wrong }: { spec: TableSpec | undefined; field: Input_; value: unknown; set: (v: unknown) => void; wrong: string | undefined }) {
  const [state] = useLoad<List>(`/api/${spec?.name ?? "none"}?size=100`);
  const options = state.is === "ready" && spec !== undefined ? state.data.rows.map((r) => ({ value: String(r.id), label: titleOf(spec, r, state.data.names) })) : [];
  return <Field field={{ ...field, options, hint: state.is === "ready" && options.length === 0 ? `Add one under ${spec ? nameOf(spec) : ""} first.` : undefined }} value={value} set={set} wrong={wrong} />;
}
