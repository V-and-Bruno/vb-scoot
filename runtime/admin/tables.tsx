// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  AlignLeft,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Coins,
  FileSpreadsheet,
  Hash,
  History,
  Link2,
  List,
  Mail,
  Pencil,
  Phone,
  Plus,
  Sparkles,
  ToggleLeft,
  Trash2,
  Type,
  Undo2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/views/components/ui/alert";
import { Badge } from "@/views/components/ui/badge";
import { Button } from "@/views/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/views/components/ui/card";
import { Checkbox } from "@/views/components/ui/checkbox";
import { Input } from "@/views/components/ui/input";
import { Label } from "@/views/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/views/components/ui/select";
import { Switch } from "@/views/components/ui/switch";
import { Textarea } from "@/views/components/ui/textarea";
import { fieldName, label, nameColumn, nameOf, oneOf, parentName, singular, type FieldType, type TableSpec } from "../../src/spec.ts";
import { KIND, MOST, some, type Action, type Draft, type DraftField, type DraftParent, type Fill, type Line } from "../../src/table-core.ts";
import { cellAs, decode, readCells, understand, type DateStyle, type Listed } from "../../src/lists.ts";
import type { Ask, Checked } from "../change.ts";
import { call, go, link, Problem, useDo, useLoad } from "./api";
import { Field, Head, Refusal, Show } from "./parts";
import { RecordFields } from "./records";

export interface TableSummary extends TableSpec { total: number }
export interface AwayTable { name: string; label: string; total: number }
export interface ChangeEntry { number: number; what: string; who: string; at: number; undo: boolean }
export interface TablesData { stamp: string; team: boolean; tables: TableSummary[]; away: AwayTable[]; changes: ChangeEntry[] }

export interface KindInfo { type: FieldType; label: string; example: string; icon: typeof Type }
export const KIND_INFO: readonly KindInfo[] = [
  { type: "string", label: KIND.string, example: "Maya Patel", icon: Type },
  { type: "text", label: KIND.text, example: "Notes over several lines", icon: AlignLeft },
  { type: "integer", label: KIND.integer, example: "42", icon: Hash },
  { type: "decimal", label: KIND.decimal, example: "19.50", icon: Coins },
  { type: "boolean", label: KIND.boolean, example: "Yes", icon: ToggleLeft },
  { type: "date", label: KIND.date, example: "2026-04-03", icon: Calendar },
  { type: "email", label: KIND.email, example: "maya@example.com", icon: Mail },
  { type: "phone", label: KIND.phone, example: "+44 20 7946 0958", icon: Phone },
  { type: "choice", label: KIND.choice, example: "New, In progress, Done", icon: List },
];
const kindByType = (type: FieldType): KindInfo => KIND_INFO.find((k) => k.type === type) ?? KIND_INFO[0]!;

export interface Idea { id: string; title: string; description: string; draft: Draft }
export const IDEAS: readonly Idea[] = [
  {
    id: "customers",
    title: "Customers",
    description: "People or businesses you work with.",
    draft: {
      name: null, label: "Customers", one: "Customer", says: "People or businesses you work with.",
      fields: [
        { name: null, label: "Name", type: "string", required: true },
        { name: null, label: "Email", type: "email", required: false },
        { name: null, label: "Phone", type: "phone", required: false },
        { name: null, label: "Company", type: "string", required: false },
        { name: null, label: "Notes", type: "text", required: false },
      ],
      belongsTo: [], both: [], public: "nothing", employees: "nothing",
    },
  },
  {
    id: "orders",
    title: "Orders to follow up",
    description: "Orders or requests to keep an eye on.",
    draft: {
      name: null, label: "Orders", one: "Order", says: "Orders or requests to keep an eye on.",
      fields: [
        { name: null, label: "Reference", type: "string", required: true },
        { name: null, label: "Customer", type: "string", required: true },
        { name: null, label: "Status", type: "choice", required: true, values: ["New", "In progress", "Waiting", "Done"] },
        { name: null, label: "Total", type: "decimal", required: false },
        { name: null, label: "Due date", type: "date", required: false },
        { name: null, label: "Notes", type: "text", required: false },
      ],
      belongsTo: [], both: [], public: "nothing", employees: "nothing",
    },
  },
  {
    id: "stock",
    title: "Stock",
    description: "What you have on hand and how many are left.",
    draft: {
      name: null, label: "Stock", one: "Item", says: "What you have on hand and how many are left.",
      fields: [
        { name: null, label: "Item name", type: "string", required: true },
        { name: null, label: "Code", type: "string", required: false },
        { name: null, label: "Quantity", type: "integer", required: true },
        { name: null, label: "Price", type: "decimal", required: false },
        { name: null, label: "Reorder needed", type: "boolean", required: false },
        { name: null, label: "Notes", type: "text", required: false },
      ],
      belongsTo: [], both: [], public: "nothing", employees: "nothing",
    },
  },
  {
    id: "tasks",
    title: "Tasks",
    description: "Work to do and who is looking after it.",
    draft: {
      name: null, label: "Tasks", one: "Task", says: "Work to do and who is looking after it.",
      fields: [
        { name: null, label: "Title", type: "string", required: true },
        { name: null, label: "Status", type: "choice", required: true, values: ["To do", "Doing", "Done"] },
        { name: null, label: "Owner", type: "string", required: false },
        { name: null, label: "Due date", type: "date", required: false },
        { name: null, label: "Details", type: "text", required: false },
      ],
      belongsTo: [], both: [], public: "nothing", employees: "nothing",
    },
  },
  {
    id: "events",
    title: "Events",
    description: "Dates, gatherings and classes.",
    draft: {
      name: null, label: "Events", one: "Event", says: "Dates, gatherings and classes.",
      fields: [
        { name: null, label: "Title", type: "string", required: true },
        { name: null, label: "Date", type: "date", required: true },
        { name: null, label: "Location", type: "string", required: false },
        { name: null, label: "Open", type: "boolean", required: false },
        { name: null, label: "Description", type: "text", required: false },
      ],
      belongsTo: [], both: [], public: "nothing", employees: "nothing",
    },
  },
  {
    id: "members",
    title: "Members",
    description: "People who belong to your group or club.",
    draft: {
      name: null, label: "Members", one: "Member", says: "People who belong to your group or club.",
      fields: [
        { name: null, label: "Full name", type: "string", required: true },
        { name: null, label: "Email", type: "email", required: true },
        { name: null, label: "Phone", type: "phone", required: false },
        { name: null, label: "Joined", type: "date", required: false },
        { name: null, label: "Active", type: "boolean", required: false },
      ],
      belongsTo: [], both: [], public: "nothing", employees: "nothing",
    },
  },
  {
    id: "documents",
    title: "Documents list",
    description: "Files, contracts and records to find again.",
    draft: {
      name: null, label: "Documents", one: "Document", says: "Files, contracts and records to find again.",
      fields: [
        { name: null, label: "Title", type: "string", required: true },
        { name: null, label: "Category", type: "choice", required: false, values: ["Contract", "Policy", "Guide", "Report"] },
        { name: null, label: "Updated", type: "date", required: false },
        { name: null, label: "Owner", type: "string", required: false },
        { name: null, label: "Summary", type: "text", required: false },
      ],
      belongsTo: [], both: [], public: "nothing", employees: "nothing",
    },
  },
  {
    id: "suppliers",
    title: "Suppliers",
    description: "Companies you buy from or work with.",
    draft: {
      name: null, label: "Suppliers", one: "Supplier", says: "Companies you buy from or work with.",
      fields: [
        { name: null, label: "Name", type: "string", required: true },
        { name: null, label: "Contact person", type: "string", required: false },
        { name: null, label: "Email", type: "email", required: false },
        { name: null, label: "Phone", type: "phone", required: false },
        { name: null, label: "Notes", type: "text", required: false },
      ],
      belongsTo: [], both: [], public: "nothing", employees: "nothing",
    },
  },
];

export interface UiField extends DraftField {
  uid: string;
  choicesText: string;
  sourceColumn?: number | undefined;
}
export interface UiParent extends DraftParent { uid: string }
export interface UiDraft {
  name: string | null;
  label: string;
  one: string;
  oneEdited: boolean;
  says: string;
  fields: UiField[];
  belongsTo: UiParent[];
  both: string[];
  public: TableSpec["public"];
  employees: TableSpec["employees"];
}
export interface ImportedRows {
  rows: string[][];
  style: DateStyle;
  ambiguous: boolean;
  include: boolean;
}

let nextUid = 1;
const uid = (prefix: string): string => `${prefix}-${nextUid++}`;
const parseChoices = (text: string): string[] => [...new Set(text.split("\n").map((s) => s.trim()).filter(Boolean))];

export function draftFromTable(t: TableSpec): Draft {
  return {
    name: t.name,
    label: nameOf(t),
    one: oneOf(t),
    says: t.says,
    fields: t.fields.map((f) => ({
      name: f.name,
      label: fieldName(f),
      type: f.type,
      required: f.required,
      ...(f.values === undefined ? {} : { values: [...f.values] }),
    })),
    belongsTo: t.belongsTo.map((b) => ({
      field: b.field,
      table: b.table,
      required: b.optional !== true,
    })),
    both: [],
    public: t.public,
    employees: t.employees,
  };
}

export function emptyDraft(): Draft {
  return {
    name: null,
    label: "",
    one: "",
    says: "",
    fields: [{ name: null, label: "Name", type: "string", required: true }],
    belongsTo: [],
    both: [],
    public: "nothing",
    employees: "nothing",
  };
}

export function toUiDraft(draft: Draft, withSourceColumns = false): UiDraft {
  return {
    name: draft.name,
    label: draft.label,
    one: draft.one,
    oneEdited: draft.name !== null || draft.one !== "",
    says: draft.says,
    fields: draft.fields.map((f, i) => ({
      ...f,
      uid: uid("f"),
      choicesText: (f.values ?? []).join("\n"),
      ...(withSourceColumns ? { sourceColumn: i } : {}),
    })),
    belongsTo: draft.belongsTo.map((b) => ({ ...b, uid: uid("p") })),
    both: [...draft.both],
    public: draft.public,
    employees: draft.employees,
  };
}

export function fromUiDraft(ui: UiDraft): Draft {
  return {
    name: ui.name,
    label: ui.label,
    one: ui.one || singular(ui.label),
    says: ui.says,
    fields: ui.fields.map((f): DraftField => {
      const values = f.type === "choice" ? parseChoices(f.choicesText) : undefined;
      return {
        name: f.name,
        label: f.label,
        type: f.type,
        required: f.required,
        ...(values === undefined ? {} : { values }),
        ...(f.fill === undefined ? {} : { fill: f.fill }),
      };
    }),
    belongsTo: ui.belongsTo.map((b): DraftParent => ({
      field: b.field,
      table: b.table,
      required: b.required,
      ...(b.fill === undefined ? {} : { fill: b.fill }),
    })),
    both: [...ui.both],
    public: ui.public,
    employees: ui.employees,
  };
}

export function buildSaveAction(ui: UiDraft, imported: ImportedRows | null): Extract<Action, { do: "save" }> {
  const draft = fromUiDraft(ui);
  if (imported === null || !imported.include || imported.rows.length === 0) return { do: "save", draft };
  const rows = imported.rows.map((raw) =>
    ui.fields.map((f) => {
      const cell = f.sourceColumn === undefined ? "" : (raw[f.sourceColumn] ?? "");
      return cellAs(cell, f.type, imported.style, f.type === "choice" ? parseChoices(f.choicesText) : []);
    }),
  );
  return { do: "save", draft, rows };
}

type Stage =
  | { is: "list" }
  | { is: "new" }
  | { is: "edit"; draft: UiDraft; imported: ImportedRows | null }
  | { is: "check"; action: Action; checked: Checked; back: Stage; summaryTitle: string; uiDraft?: UiDraft | undefined; imported?: ImportedRows | null | undefined }
  | { is: "done"; title: string; lines: Line[]; tableName: string; tableLabel: string; canOpen: boolean };

function stageForTarget(target: string, tables: TableSummary[]): Stage {
  if (target === "new") return { is: "new" };
  if (target !== "") {
    const found = tables.find((t) => t.name === target);
    if (found !== undefined) return { is: "edit", draft: toUiDraft(draftFromTable(found)), imported: null };
  }
  return { is: "list" };
}

export function Tables({ target, onChanged }: { target: string; onChanged: () => void }) {
  const [state, again] = useLoad<TablesData>("/admin/api/tables");
  return <Show state={state} again={again}>{(data) => <TablesFlow data={data} target={target} reload={again} onChanged={onChanged} />}</Show>;
}

function TablesFlow({ data, target, reload, onChanged }: { data: TablesData; target: string; reload: () => void; onChanged: () => void }) {
  const [stage, setStage] = useState<Stage>(() => stageForTarget(target, data.tables));
  const [checkState, runCheck] = useDo();
  const prevTarget = useRef(target);

  useEffect(() => {
    if (prevTarget.current !== target) {
      prevTarget.current = target;
      setStage(stageForTarget(target, data.tables));
    }
  }, [target, data.tables]);

  const openList = () => {
    setStage({ is: "list" });
    if (target !== "") go("/admin/tables");
  };

  const inspectAction = async (
    action: Action,
    summaryTitle: string,
    back: Stage,
    uiDraft?: UiDraft,
    imported?: ImportedRows | null,
  ) => {
    await runCheck(async () => {
      const checked = await call<Checked>("/admin/api/tables/check", "POST", { stamp: data.stamp, action });
      setStage({ is: "check", action, checked, back, summaryTitle, uiDraft, imported });
    });
  };

  if (stage.is === "list") {
    return (
      <TablesList
        data={data}
        busy={checkState.is === "busy"}
        refusal={checkState}
        onNew={() => { setStage({ is: "new" }); go("/admin/tables/new"); }}
        onEdit={(t) => { setStage({ is: "edit", draft: toUiDraft(draftFromTable(t)), imported: null }); go(`/admin/tables/${t.name}`); }}
        onAway={(t) => void inspectAction({ do: "away", table: t.name }, `Put away "${nameOf(t)}"`, { is: "list" })}
        onBack={(a) => void inspectAction({ do: "back", table: a.name }, `Bring back "${a.label}"`, { is: "list" })}
        onUndo={() => void inspectAction({ do: "undo" }, "Undo the newest change", { is: "list" })}
      />
    );
  }

  if (stage.is === "new") {
    return (
      <NewTablePicker
        onBack={openList}
        onPick={(draft, imported = null) => setStage({ is: "edit", draft, imported })}
      />
    );
  }

  if (stage.is === "edit") {
    const existing = stage.draft.name === null ? undefined : data.tables.find((t) => t.name === stage.draft.name);
    return (
      <TableEditor
        data={data}
        existing={existing}
        draft={stage.draft}
        imported={stage.imported}
        checkState={checkState}
        onChange={(next) => setStage({ ...stage, draft: next })}
        onChangeImported={(next) => setStage({ ...stage, imported: next })}
        onBack={openList}
        onAway={existing === undefined ? undefined : () => void inspectAction({ do: "away", table: existing.name }, `Put away "${nameOf(existing)}"`, stage)}
        onCheck={() => {
          const action = buildSaveAction(stage.draft, stage.imported);
          const title = stage.draft.name === null ? `Add "${stage.draft.label || "new list"}"` : `Change "${stage.draft.label || nameOf(existing!)}"`;
          void inspectAction(action, title, stage, stage.draft, stage.imported);
        }}
      />
    );
  }

  if (stage.is === "check") {
    return (
      <CheckView
        data={data}
        title={stage.summaryTitle}
        action={stage.action}
        checked={stage.checked}
        uiDraft={stage.uiDraft}
        recheckState={checkState}
        onBack={() => setStage(stage.back)}
        onReload={() => { reload(); openList(); }}
        onRecheck={(fills) => {
          if (stage.uiDraft === undefined) return;
          const nextDraft: UiDraft = {
            ...stage.uiDraft,
            fields: stage.uiDraft.fields.map((f, i) => {
              const found = fills[`fields:${i}`];
              return found === undefined ? f : { ...f, fill: found };
            }),
            belongsTo: stage.uiDraft.belongsTo.map((b, i) => {
              const found = fills[`belongsTo:${i}`];
              return found === undefined ? b : { ...b, fill: found };
            }),
          };
          const nextAction = buildSaveAction(nextDraft, stage.imported ?? null);
          const nextBack: Stage = stage.back.is === "edit" ? { ...stage.back, draft: nextDraft } : stage.back;
          void inspectAction(nextAction, stage.summaryTitle, nextBack, nextDraft, stage.imported);
        }}
        onDone={(result) => {
          onChanged();
          reload();
          toast.success(stage.action.do === "undo" ? "Change undone" : "Changes saved");
          const act = stage.action;
          const canOpen = act.do === "save" || act.do === "back";
          const labelOut = act.do === "save"
            ? act.draft.label
            : act.do === "back"
              ? data.away.find((a) => a.name === act.table)?.label ?? label(result.name)
              : "";
          setStage({
            is: "done",
            title: stage.action.do === "undo" ? "Undone" : "All done",
            lines: stage.checked.lines,
            tableName: result.name,
            tableLabel: labelOut,
            canOpen: canOpen && result.name !== "",
          });
        }}
      />
    );
  }

  return (
    <DoneView
      title={stage.title}
      lines={stage.lines}
      tableName={stage.tableName}
      tableLabel={stage.tableLabel}
      canOpen={stage.canOpen}
      onList={() => { reload(); openList(); }}
    />
  );
}

// ---- 1. List view ----

export function TablesList({
  data,
  busy = false,
  refusal = { is: "idle" },
  onNew,
  onEdit,
  onAway,
  onBack,
  onUndo,
}: {
  data: TablesData;
  busy?: boolean;
  refusal?: { is: "idle" } | { is: "busy" } | { is: "refused"; why: string; fields: Record<string, string> };
  onNew: () => void;
  onEdit: (t: TableSummary) => void;
  onAway: (t: TableSummary) => void;
  onBack: (a: AwayTable) => void;
  onUndo: () => void;
}) {
  const childrenOf = (name: string): TableSummary[] => data.tables.filter((other) => other.name !== name && other.belongsTo.some((b) => b.table === name));

  return (
    <div className="grid gap-10">
      <div>
        <Head
          title="Tables"
          text="What this site keeps track of. Nothing is ever lost — anything you put away can be brought back."
        >
          <Button onClick={onNew} disabled={busy}><Plus /> Keep something new</Button>
        </Head>
        <div className="mb-4"><Refusal state={refusal} /></div>
        {data.tables.length === 0 ? (
          <Card className="border-dashed text-center">
            <CardHeader>
              <CardTitle>This site keeps no records yet</CardTitle>
              <CardDescription>Bring in a spreadsheet, pick a ready-made idea, or start from scratch.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={onNew}><Plus /> Keep something new</Button>
            </CardContent>
          </Card>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.tables.map((t) => {
              const kids = childrenOf(t.name);
              return (
                <li key={t.name}>
                  <Card className="flex h-full flex-col transition-colors hover:border-primary/60">
                    <CardHeader>
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-lg">{nameOf(t)}</CardTitle>
                        <Badge variant="secondary" className="tabular-nums">{some(t.total, "record")}</Badge>
                      </div>
                      {t.says && <CardDescription>{t.says}</CardDescription>}
                    </CardHeader>
                    <CardContent className="grid flex-1 gap-2 text-sm text-muted-foreground">
                      <p>{some(t.fields.length, "field")}</p>
                      {t.belongsTo.map((b) => {
                        const parent = data.tables.find((x) => x.name === b.table);
                        return <p key={b.field}>Each {oneOf(t).toLowerCase()} belongs to one {parentName(b, parent).toLowerCase()}.</p>;
                      })}
                      {kids.length > 0 && <p>A {oneOf(t).toLowerCase()} has many {kids.map((k) => nameOf(k).toLowerCase()).join(", ")}.</p>}
                      {t.public === "read" && <Badge variant="outline" className="w-fit">Open to visitors</Badge>}
                      {t.public === "add" && <Badge variant="outline" className="w-fit">Visitors can add</Badge>}
                    </CardContent>
                    <CardFooter className="flex flex-wrap gap-2 border-t pt-4">
                      <Button size="sm" onClick={() => onEdit(t)} disabled={busy}><Pencil /> Change</Button>
                      <Button size="sm" variant="outline" asChild><a href={`/admin/records/${t.name}`} onClick={link}>Records</a></Button>
                      <Button size="sm" variant="ghost" className="ml-auto text-muted-foreground" disabled={busy} onClick={() => onAway(t)}><Archive /> Put away</Button>
                    </CardFooter>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {data.away.length > 0 && (
        <section aria-labelledby="away-heading" className="grid gap-4">
          <div>
            <h2 id="away-heading" className="text-lg font-semibold">Put away</h2>
            <p className="text-sm text-muted-foreground">Hidden everywhere, but their records are still safe.</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.away.map((a) => (
              <li key={a.name}>
                <Card className="border-dashed opacity-85">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base">{a.label}</CardTitle>
                      <Badge variant="outline" className="tabular-nums">{some(a.total, "record")}</Badge>
                    </div>
                  </CardHeader>
                  <CardFooter>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => onBack(a)}><ArchiveRestore /> Bring back</Button>
                  </CardFooter>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.changes.length > 0 && (
        <section aria-labelledby="changes-heading" className="grid gap-4">
          <div className="flex items-center gap-2">
            <History className="size-5 text-muted-foreground" />
            <h2 id="changes-heading" className="text-lg font-semibold">Changes</h2>
          </div>
          <ol className="grid gap-3">
            {data.changes.map((c) => (
              <li key={c.number} className="flex flex-wrap items-start justify-between gap-4 rounded-lg border bg-card p-4">
                <div className="grid gap-1">
                  <p className="text-sm">{c.what}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.who} · {new Date(c.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                </div>
                {c.undo && (
                  <Button size="sm" variant="outline" disabled={busy} onClick={onUndo}>
                    <Undo2 /> Undo
                  </Button>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

// ---- 2. Keep something new (list / ready-made ideas / empty) ----

export function NewTablePicker({
  onBack,
  onPick,
}: {
  onBack: () => void;
  onPick: (draft: UiDraft, imported?: ImportedRows | null) => void;
}) {
  const [sourceText, setSourceText] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [namedOverride, setNamedOverride] = useState<boolean | undefined>(undefined);
  const [dateStyle, setDateStyle] = useState<DateStyle>("day");
  const [includeRows, setIncludeRows] = useState(true);

  const cells = sourceText.trim() === "" ? [] : readCells(sourceText);
  const listed: Listed | null = cells.length > 0 ? understand(cells, namedOverride) : null;
  const effectiveStyle: DateStyle = listed === null ? "day" : listed.style === "both" ? dateStyle : listed.style;
  const tooManyRows = listed !== null && listed.rows.length > MOST.rows;
  const tooManyFields = listed !== null && listed.columns.length > MOST.fields;

  const readFile = async (file: File | undefined) => {
    setFileError(null);
    if (file === undefined) return;
    if (file.size > MOST.bytes) {
      setFileError("This file is too large. At most 2 MB can be brought in at once.");
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    setSourceText(decode(bytes));
    setFileName(file.name.replace(/\.[^.]+$/, ""));
    setNamedOverride(undefined);
  };

  const continueFromList = () => {
    if (listed === null) return;
    const baseName = fileName ? label(fileName.replace(/[^a-zA-Z0-9 ]+/g, " ").trim()) : "";
    const draft: Draft = {
      name: null,
      label: baseName,
      one: baseName ? singular(baseName) : "",
      says: "",
      fields: listed.columns.map((c) => ({
        name: null,
        label: c.label,
        type: c.type,
        required: c.required,
        ...(c.values === undefined ? {} : { values: c.values }),
      })),
      belongsTo: [],
      both: [],
      public: "nothing",
      employees: "nothing",
    };
    onPick(toUiDraft(draft, true), {
      rows: listed.rows,
      style: effectiveStyle,
      ambiguous: listed.style === "both",
      include: includeRows && listed.rows.length > 0,
    });
  };

  return (
    <div className="grid gap-8">
      <Head title="Keep something new" text="Start from a spreadsheet you already have, pick a ready-made idea, or begin empty.">
        <Button variant="outline" onClick={onBack}><ArrowLeft /> Back to tables</Button>
      </Head>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileSpreadsheet className="size-5" /> From a list you have</CardTitle>
          <CardDescription>Paste from Excel or Google Sheets, or choose a CSV file. Field names and kinds are worked out automatically and you can adjust them next.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Label htmlFor="csv-upload" className="cursor-pointer">
              <span className="inline-flex h-9 items-center gap-2 rounded-md border bg-background px-4 text-sm font-medium hover:bg-accent">
                <Upload className="size-4" /> Choose a CSV file
              </span>
            </Label>
            <input
              id="csv-upload"
              type="file"
              accept=".csv,.tsv,.txt,text/csv"
              className="sr-only"
              onChange={(e) => void readFile(e.target.files?.[0])}
            />
            {fileName && <span className="text-sm text-muted-foreground">Loaded: {fileName}</span>}
          </div>
          {fileError && <Alert variant="destructive"><AlertDescription>{fileError}</AlertDescription></Alert>}
          <div className="grid gap-2">
            <Label htmlFor="paste-list">Or paste rows here</Label>
            <Textarea
              id="paste-list"
              rows={5}
              placeholder={"Name, Email, Phone\nMaya Patel, maya@example.com, +44 20 7946 0958"}
              value={sourceText}
              onChange={(e) => { setSourceText(e.target.value); setNamedOverride(undefined); }}
            />
          </div>

          {listed !== null && (
            <div className="grid gap-4 rounded-lg border bg-muted/30 p-4">
              <div className="flex flex-wrap items-center gap-6">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={listed.named} onCheckedChange={(v) => setNamedOverride(v === true)} />
                  First row has the field names
                </label>
                {listed.rows.length > 0 && (
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={includeRows} onCheckedChange={(v) => setIncludeRows(v === true)} />
                    Bring in {some(listed.rows.length, "record")} right away
                  </label>
                )}
              </div>

              {listed.style === "both" && (
                <div className="grid max-w-sm gap-2">
                  <Label htmlFor="date-style">How are dates with slashes written?</Label>
                  <Select value={dateStyle} onValueChange={(v) => setDateStyle(v as DateStyle)}>
                    <SelectTrigger id="date-style"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="day">Day first (03/04/2026 = 3 April)</SelectItem>
                      <SelectItem value="month">Month first (03/04/2026 = 4 March)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {listed.columns.map((c, i) => (
                  <Badge key={i} variant="secondary">{c.label} · {KIND[c.type]}</Badge>
                ))}
              </div>

              {listed.rows.length > 0 && (
                <div className="overflow-x-auto rounded-md border bg-background text-xs">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b bg-muted/40">
                        {listed.columns.map((c, i) => <th key={i} className="px-2 py-1.5 font-medium">{c.label}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {listed.rows.slice(0, 3).map((r, ri) => (
                        <tr key={ri} className="border-b last:border-b-0">
                          {listed.columns.map((_, ci) => <td key={ci} className="max-w-40 truncate px-2 py-1.5 text-muted-foreground">{r[ci] || "–"}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {tooManyRows && (
                <Alert variant="destructive">
                  <AlertDescription>At most {MOST.rows.toLocaleString("en")} records can be brought in at once. This list has {listed.rows.length.toLocaleString("en")}.</AlertDescription>
                </Alert>
              )}
              {tooManyFields && (
                <Alert variant="destructive">
                  <AlertDescription>A list can have at most {MOST.fields} fields. This one has {listed.columns.length}.</AlertDescription>
                </Alert>
              )}

              <div>
                <Button onClick={continueFromList} disabled={tooManyFields || (includeRows && tooManyRows)}>
                  Review fields and kinds
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <section aria-labelledby="ideas-heading" className="grid gap-4">
        <div className="flex items-center gap-2">
          <Sparkles className="size-5 text-muted-foreground" />
          <h2 id="ideas-heading" className="text-lg font-semibold">From a ready-made idea</h2>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {IDEAS.map((idea) => (
            <li key={idea.id}>
              <button
                type="button"
                onClick={() => onPick(toUiDraft(idea.draft))}
                className="w-full cursor-pointer text-left"
              >
                <Card className="h-full transition-colors hover:border-primary">
                  <CardHeader>
                    <CardTitle className="text-base">{idea.title}</CardTitle>
                    <CardDescription>{idea.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="text-xs text-muted-foreground">
                    {idea.draft.fields.map((f) => f.label).join(", ")}
                  </CardContent>
                </Card>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <Card className="border-dashed">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
          <div>
            <CardTitle className="text-base">Start empty</CardTitle>
            <CardDescription>Choose your own name and add fields one by one.</CardDescription>
          </div>
          <Button variant="outline" onClick={() => onPick(toUiDraft(emptyDraft()))}><Plus /> Start empty</Button>
        </CardHeader>
      </Card>
    </div>
  );
}

// ---- 3. Single-table editor ----

export function TableEditor({
  data,
  existing,
  draft,
  imported,
  checkState,
  onChange,
  onChangeImported,
  onBack,
  onAway,
  onCheck,
}: {
  data: TablesData;
  existing: TableSummary | undefined;
  draft: UiDraft;
  imported: ImportedRows | null;
  checkState: { is: "idle" } | { is: "busy" } | { is: "refused"; why: string; fields: Record<string, string> };
  onChange: (next: UiDraft) => void;
  onChangeImported: (next: ImportedRows | null) => void;
  onBack: () => void;
  onAway?: (() => void) | undefined;
  onCheck: () => void;
}) {
  const [previewValues, setPreviewValues] = useState<Record<string, unknown>>({});
  const [linkTable, setLinkTable] = useState("");
  const [linkMode, setLinkMode] = useState<"belongsTo" | "both">("belongsTo");

  const wrong = checkState.is === "refused" ? checkState.fields : {};
  const otherTables = data.tables.filter((t) => t.name !== draft.name);
  const reverseChildren = existing === undefined ? [] : data.tables.filter((t) => t.name !== existing.name && t.belongsTo.some((b) => b.table === existing.name));
  const awayFields = (existing?.away?.fields ?? []).filter((f) => !draft.fields.some((x) => x.name === f.name));
  const awayParents = (existing?.away?.belongsTo ?? []).filter((b) => data.tables.some((t) => t.name === b.table) && !draft.belongsTo.some((x) => x.field === b.field));

  const updateField = (i: number, patch: Partial<UiField>) =>
    onChange({ ...draft, fields: draft.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const moveField = (i: number, by: number) => {
    const next = [...draft.fields];
    const [moved] = next.splice(i, 1);
    if (moved === undefined) return;
    next.splice(i + by, 0, moved);
    onChange({ ...draft, fields: next });
  };
  const removeField = (i: number) =>
    onChange({ ...draft, fields: draft.fields.filter((_, j) => j !== i) });
  const addField = () =>
    onChange({
      ...draft,
      fields: [...draft.fields, { uid: uid("f"), name: null, label: "", type: "string", required: false, choicesText: "" }],
    });

  const addRelation = () => {
    if (linkTable === "") return;
    if (linkMode === "belongsTo") {
      onChange({ ...draft, belongsTo: [...draft.belongsTo, { uid: uid("p"), field: null, table: linkTable, required: false }] });
    } else if (!draft.both.includes(linkTable)) {
      onChange({ ...draft, both: [...draft.both, linkTable] });
    }
    setLinkTable("");
  };

  // Live preview spec matching how runtime/admin/records.tsx renders a record form.
  const previewSpec: Pick<TableSpec, "fields" | "belongsTo"> = {
    fields: draft.fields.map((f, i) => ({
      name: f.name ?? `preview_${i}`,
      label: f.label || `Field ${i + 1}`,
      type: f.type,
      required: f.required,
      ...(f.type === "choice" ? { values: parseChoices(f.choicesText) } : {}),
    })),
    belongsTo: draft.belongsTo.map((b, i) => ({
      table: b.table,
      field: b.field ?? `parent_${i}`,
      ...(b.required ? {} : { optional: true as const }),
    })),
  };

  const singleWord = (draft.one || singular(draft.label) || "record").toLowerCase();
  const hasPersonal = draft.fields.some((f) => f.type === "email" || f.type === "phone");

  const previewCard = (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">How staff will see the form</CardTitle>
        <CardDescription>Updates as you edit fields on the left.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {previewSpec.fields.length === 0 && previewSpec.belongsTo.length === 0 ? (
          <p className="text-sm text-muted-foreground">Add a field to preview the form.</p>
        ) : (
          <RecordFields
            table={previewSpec}
            tables={data.tables}
            values={previewValues}
            set={(k, v) => setPreviewValues((old) => ({ ...old, [k]: v }))}
            preview
          />
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="grid gap-6">
      <Head
        title={existing === undefined ? (draft.label || "New table") : nameOf(existing)}
        text={existing === undefined ? "Define the fields and connections, then check before saving." : `${some(existing.total, "record")} stored.`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={onBack}><ArrowLeft /> Back to tables</Button>
          {onAway && <Button variant="ghost" onClick={onAway}><Archive /> Put away</Button>}
        </div>
      </Head>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Name and description</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="table-label">List name</Label>
                <Input
                  id="table-label"
                  placeholder="Customers"
                  value={draft.label}
                  aria-invalid={wrong["label"] !== undefined}
                  onChange={(e) => {
                    const nextLabel = e.target.value;
                    onChange({
                      ...draft,
                      label: nextLabel,
                      ...(draft.oneEdited ? {} : { one: singular(nextLabel) }),
                    });
                  }}
                />
                {wrong["label"] && <p className="text-sm text-destructive">{wrong["label"]}</p>}
              </div>
              <div className="grid gap-2">
                <Label htmlFor="table-one">What one record is called</Label>
                <Input
                  id="table-one"
                  placeholder="Customer"
                  value={draft.one}
                  onChange={(e) => onChange({ ...draft, one: e.target.value, oneEdited: true })}
                />
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="table-says">Short description <span className="font-normal text-muted-foreground">optional</span></Label>
                <Input
                  id="table-says"
                  placeholder="People or businesses you work with."
                  value={draft.says}
                  onChange={(e) => onChange({ ...draft, says: e.target.value })}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <div>
                <CardTitle className="text-base">Fields</CardTitle>
                <CardDescription>Choose a plain-language kind for each piece of information.</CardDescription>
              </div>
              <Button type="button" variant="outline" size="sm" disabled={draft.fields.length >= MOST.fields} onClick={addField}>
                <Plus /> Add a field
              </Button>
            </CardHeader>
            <CardContent className="grid gap-4">
              {wrong["fields"] && <p className="text-sm text-destructive">{wrong["fields"]}</p>}
              {draft.fields.map((f, i) => {
                const info = kindByType(f.type);
                const Icon = info.icon;
                const fieldErr = wrong[`field-${i}`];
                const valuesErr = wrong[`values-${i}`];
                return (
                  <div key={f.uid} className="grid gap-3 rounded-lg border bg-muted/20 p-4">
                    <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
                      <div className="grid gap-1.5">
                        <Label htmlFor={`field-label-${f.uid}`}>Field name</Label>
                        <Input
                          id={`field-label-${f.uid}`}
                          placeholder="e.g. Phone"
                          value={f.label}
                          aria-invalid={fieldErr !== undefined}
                          onChange={(e) => updateField(i, { label: e.target.value })}
                        />
                        {fieldErr && <p className="text-sm text-destructive">{fieldErr}</p>}
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor={`field-kind-${f.uid}`}>Kind</Label>
                        <Select value={f.type} onValueChange={(v) => updateField(i, { type: v as FieldType })}>
                          <SelectTrigger id={`field-kind-${f.uid}`} className="w-full">
                            <span className="flex items-center gap-2 truncate"><Icon className="size-4 shrink-0" /><span>{info.label}</span></span>
                          </SelectTrigger>
                          <SelectContent>
                            {KIND_INFO.map((k) => {
                              const KindIcon = k.icon;
                              return (
                                <SelectItem key={k.type} value={k.type}>
                                  <span className="flex items-center gap-2">
                                    <KindIcon className="size-4 shrink-0" />
                                    <span>{k.label}</span>
                                    <span className="text-xs text-muted-foreground">({k.example})</span>
                                  </span>
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">Example: {info.example}</p>
                      </div>
                    </div>

                    {f.type === "choice" && (
                      <div className="grid gap-1.5">
                        <Label htmlFor={`field-choices-${f.uid}`}>Answers to choose from (one on each line)</Label>
                        <Textarea
                          id={`field-choices-${f.uid}`}
                          rows={3}
                          placeholder={"New\nIn progress\nDone"}
                          value={f.choicesText}
                          aria-invalid={valuesErr !== undefined}
                          onChange={(e) => updateField(i, { choicesText: e.target.value })}
                        />
                        {valuesErr && <p className="text-sm text-destructive">{valuesErr}</p>}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                      <label className="flex items-center gap-2 text-sm">
                        <Switch checked={f.required} onCheckedChange={(v) => updateField(i, { required: v })} />
                        Must be filled in
                      </label>
                      <div className="flex items-center gap-1">
                        <Button type="button" variant="ghost" size="icon-sm" aria-label="Move field up" disabled={i === 0} onClick={() => moveField(i, -1)}>
                          <ArrowUp />
                        </Button>
                        <Button type="button" variant="ghost" size="icon-sm" aria-label="Move field down" disabled={i === draft.fields.length - 1} onClick={() => moveField(i, 1)}>
                          <ArrowDown />
                        </Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => removeField(i)}>
                          <Trash2 /> {f.name === null ? "Remove" : "Put away"}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {awayFields.length > 0 && (
                <div className="grid gap-2 border-t pt-4">
                  <p className="text-sm font-medium text-muted-foreground">Put-away fields (values are still kept)</p>
                  <div className="flex flex-wrap gap-2">
                    {awayFields.map((f) => (
                      <Button
                        key={f.name}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          onChange({
                            ...draft,
                            fields: [
                              ...draft.fields,
                              {
                                uid: uid("f"),
                                name: f.name,
                                label: fieldName(f),
                                type: f.type,
                                required: f.required,
                                ...(f.values === undefined ? {} : { values: [...f.values] }),
                                choicesText: (f.values ?? []).join("\n"),
                              },
                            ],
                          })
                        }
                      >
                        <ArchiveRestore /> Bring back {fieldName(f)}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base"><Link2 className="size-4" /> Connections to other lists</CardTitle>
              <CardDescription>Describe how records belong to one another in plain sentences.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              {wrong["belongsTo"] && <p className="text-sm text-destructive">{wrong["belongsTo"]}</p>}

              {draft.belongsTo.map((b, i) => {
                const parent = data.tables.find((t) => t.name === b.table);
                const parentWord = parent ? oneOf(parent).toLowerCase() : label(b.table).toLowerCase();
                return (
                  <div key={b.uid} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/20 p-3">
                    <p className="text-sm">
                      Each <strong>{singleWord}</strong> belongs to one <strong>{parentWord}</strong>.
                    </p>
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-2 text-sm">
                        <Switch
                          checked={b.required}
                          onCheckedChange={(v) =>
                            onChange({ ...draft, belongsTo: draft.belongsTo.map((x, j) => (j === i ? { ...x, required: v } : x)) })
                          }
                        />
                        Must be chosen
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onChange({ ...draft, belongsTo: draft.belongsTo.filter((_, j) => j !== i) })}
                      >
                        <Trash2 /> {b.field === null ? "Remove" : "Put away"}
                      </Button>
                    </div>
                  </div>
                );
              })}

              {draft.both.map((otherName) => {
                const other = data.tables.find((t) => t.name === otherName);
                return (
                  <div key={otherName} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/20 p-3">
                    <p className="text-sm">
                      Both <strong>{draft.label || "this list"}</strong> and <strong>{other ? nameOf(other) : otherName}</strong> can have many of each other.
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onChange({ ...draft, both: draft.both.filter((x) => x !== otherName) })}
                    >
                      <Trash2 /> Remove
                    </Button>
                  </div>
                );
              })}

              {reverseChildren.length > 0 && (
                <div className="grid gap-1 text-sm text-muted-foreground">
                  {reverseChildren.map((child) => (
                    <p key={child.name}>A {singleWord} has many {nameOf(child).toLowerCase()}.</p>
                  ))}
                </div>
              )}

              {awayParents.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {awayParents.map((b) => {
                    const parent = data.tables.find((t) => t.name === b.table);
                    return (
                      <Button
                        key={b.field}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          onChange({
                            ...draft,
                            belongsTo: [...draft.belongsTo, { uid: uid("p"), field: b.field, table: b.table, required: b.optional !== true }],
                          })
                        }
                      >
                        <ArchiveRestore /> Bring back {parentName(b, parent)}
                      </Button>
                    );
                  })}
                </div>
              )}

              {otherTables.length === 0 ? (
                <p className="text-sm text-muted-foreground">Once you have another list, you can connect records to it here.</p>
              ) : (
                <div className="grid gap-3 border-t pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <div className="grid gap-1.5">
                    <Label htmlFor="link-mode">How they connect</Label>
                    <Select value={linkMode} onValueChange={(v) => setLinkMode(v as "belongsTo" | "both")}>
                      <SelectTrigger id="link-mode" className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="belongsTo">Each {singleWord} belongs to one…</SelectItem>
                        <SelectItem value="both">Both can have many of each other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="link-target">Other list</Label>
                    <Select value={linkTable} onValueChange={setLinkTable}>
                      <SelectTrigger id="link-target" className="w-full"><SelectValue placeholder="Choose a list" /></SelectTrigger>
                      <SelectContent>
                        {otherTables.map((t) => (
                          <SelectItem key={t.name} value={t.name}>{nameOf(t)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="button" variant="outline" disabled={linkTable === ""} onClick={addRelation}>
                    <Plus /> Add
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Who may do what</CardTitle>
              <CardDescription>Admins can always see and change everything.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="access-public">Visitors (not signed in)</Label>
                <Select value={draft.public} onValueChange={(v) => onChange({ ...draft, public: v as TableSpec["public"] })}>
                  <SelectTrigger id="access-public" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nothing">Nothing</SelectItem>
                    <SelectItem value="read">See every record</SelectItem>
                    <SelectItem value="add">Send in new records only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {data.team && (
                <div className="grid gap-2">
                  <Label htmlFor="access-employees">Staff</Label>
                  <Select value={draft.employees} onValueChange={(v) => onChange({ ...draft, employees: v as TableSpec["employees"] })}>
                    <SelectTrigger id="access-employees" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="nothing">Nothing (admins only)</SelectItem>
                      <SelectItem value="read">See, not change</SelectItem>
                      <SelectItem value="edit">See and change</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              {draft.public === "read" && (
                <Alert className="border-amber-500/50 sm:col-span-2">
                  <AlertTriangle className="size-4 text-amber-400" />
                  <AlertTitle>Open to the whole internet</AlertTitle>
                  <AlertDescription>
                    Everyone on the internet will be able to see every record in this list without signing in{hasPersonal ? ", including email or phone fields" : ""}.
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>

          {imported !== null && imported.rows.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Records from your list</CardTitle>
                <CardDescription>
                  {imported.include ? `${some(imported.rows.length, "record")} will be brought in when you save.` : "Only the fields will be created; the rows will not be brought in."}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={imported.include}
                    onCheckedChange={(v) => onChangeImported({ ...imported, include: v === true })}
                  />
                  Bring in these {some(imported.rows.length, "record")}
                </label>
                {imported.ambiguous && imported.include && (
                  <Select value={imported.style} onValueChange={(v) => onChangeImported({ ...imported, style: v as DateStyle })}>
                    <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="day">Dates: day first (03/04 = 3 Apr)</SelectItem>
                      <SelectItem value="month">Dates: month first (03/04 = 4 Mar)</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </CardContent>
            </Card>
          )}

          <Refusal state={checkState} />

          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" disabled={checkState.is === "busy"} onClick={onCheck}>
              {checkState.is === "busy" ? "Checking…" : "Check changes"}
            </Button>
            <Button type="button" variant="ghost" onClick={onBack}>Cancel</Button>
          </div>
        </div>

        <aside className="hidden lg:sticky lg:top-6 lg:block">{previewCard}</aside>
        <details className="rounded-xl border bg-card p-4 lg:hidden">
          <summary className="cursor-pointer font-medium">Preview how staff will see the form</summary>
          <div className="mt-4">{previewCard}</div>
        </details>
      </div>
    </div>
  );
}

// ---- 4. Check -> Confirm view ----

export function CheckView({
  data,
  title,
  action,
  checked,
  uiDraft,
  recheckState = { is: "idle" },
  onBack,
  onReload,
  onRecheck,
  onDone,
}: {
  data: TablesData;
  title: string;
  action: Action;
  checked: Checked;
  uiDraft?: UiDraft | undefined;
  recheckState?: { is: "idle" } | { is: "busy" } | { is: "refused"; why: string; fields: Record<string, string> };
  onBack: () => void;
  onReload: () => void;
  onRecheck: (fills: Record<string, Fill>) => void;
  onDone: (result: { ok: true; name: string; number: number }) => void;
}) {
  const [saveState, runSave] = useDo();
  const [answers, setAnswers] = useState<Record<string, { mode: "value" | "empty"; value: unknown }>>(() =>
    Object.fromEntries(checked.asks.map((a) => {
      const key = `${a.place.list}:${a.place.at}`;
      const field = a.place.list === "fields" ? uiDraft?.fields[a.place.at] : undefined;
      return [key, { mode: "value" as const, value: field?.type === "boolean" ? false : "" }];
    })),
  );

  const blocked = checked.stops.length > 0 || checked.asks.length > 0 || checked.wrongTotal > 0 || checked.lines.length === 0;
  const stale = saveState.is === "refused" && /meantime|changed in this moment/i.test(saveState.why);

  const applyFills = () => {
    const fills: Record<string, Fill> = {};
    for (const ask of checked.asks) {
      const key = `${ask.place.list}:${ask.place.at}`;
      const picked = answers[key];
      fills[key] = picked?.mode === "empty" ? { empty: true } : { value: picked?.value ?? "" };
    }
    onRecheck(fills);
  };

  const confirm = () => {
    void runSave(async () => {
      const result = await call<{ ok: true; name: string; number: number }>("/admin/api/tables/change", "POST", {
        stamp: data.stamp,
        action,
      });
      onDone(result);
    });
  };

  return (
    <div className="grid max-w-3xl gap-6">
      <Head title={`Check: ${title}`} text="Review what will happen before anything is changed.">
        <Button variant="outline" onClick={onBack}><ArrowLeft /> Go back</Button>
      </Head>

      {checked.lines.length === 0 && checked.stops.length === 0 && checked.asks.length === 0 && checked.wrongTotal === 0 && (
        <Alert>
          <AlertTitle>Nothing is different</AlertTitle>
          <AlertDescription>No changes were made to this list.</AlertDescription>
        </Alert>
      )}

      {checked.lines.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">What will change</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-3">
              {checked.lines.map((line, i) => (
                <li
                  key={i}
                  className={`flex items-start gap-2 rounded-md border p-3 text-sm ${line.care ? "border-amber-500/60 bg-amber-500/10" : "bg-muted/20"}`}
                >
                  {line.care && <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-400" />}
                  <span>{line.text}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {checked.stops.length > 0 && (
        <div className="grid gap-3">
          {checked.stops.map((stop, i) => (
            <Alert key={i} variant="destructive">
              <AlertTriangle className="size-4" />
              <AlertTitle>{stop.label} cannot change yet</AlertTitle>
              <AlertDescription className="grid gap-2">
                <p>{stop.text}</p>
                {stop.examples.length > 0 && (
                  <p className="text-xs">Examples: {stop.examples.map((ex) => `"${ex}"`).join(", ")}</p>
                )}
              </AlertDescription>
            </Alert>
          ))}
        </div>
      )}

      {checked.wrongTotal > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>{some(checked.wrongTotal, "row")} cannot be brought in yet</AlertTitle>
          <AlertDescription className="grid gap-2">
            <p>All rows are brought in together or none at all. Go back to fix the field kinds or the file.</p>
            <ul className="grid gap-1 text-xs">
              {checked.wrongRows.map((r, i) => (
                <li key={i}>Row {r.row + 1}: {r.text}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {checked.asks.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">What should existing records get?</CardTitle>
            <CardDescription>Some records already stored have nothing in these required fields.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            {checked.asks.map((ask) => {
              const key = `${ask.place.list}:${ask.place.at}`;
              const current = answers[key] ?? { mode: "value" as const, value: "" };
              const setOne = (next: { mode: "value" | "empty"; value: unknown }) =>
                setAnswers((old) => ({ ...old, [key]: next }));
              return (
                <AskBox
                  key={key}
                  ask={ask}
                  data={data}
                  uiDraft={uiDraft}
                  answer={current}
                  setAnswer={setOne}
                />
              );
            })}
            <Refusal state={recheckState} />
            <div>
              <Button type="button" disabled={recheckState.is === "busy"} onClick={applyFills}>
                {recheckState.is === "busy" ? "Checking…" : "Check again with these answers"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {checked.sql.trim() !== "" && (
        <details className="rounded-lg border bg-card p-4">
          <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground">Show the SQL</summary>
          <pre className="mt-3 overflow-x-auto rounded-md bg-muted p-3 text-xs leading-relaxed"><code>{checked.sql}</code></pre>
        </details>
      )}

      <Refusal state={saveState} />

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" disabled={blocked || saveState.is === "busy"} onClick={confirm}>
          {saveState.is === "busy" ? "Saving…" : action.do === "undo" ? "Undo this change" : "Make these changes"}
        </Button>
        <Button type="button" variant="outline" onClick={onBack}>Go back</Button>
        {stale && (
          <Button type="button" variant="secondary" onClick={onReload}>Reload latest tables</Button>
        )}
      </div>
    </div>
  );
}

function AskBox({
  ask,
  data,
  uiDraft,
  answer,
  setAnswer,
}: {
  ask: Ask;
  data: TablesData;
  uiDraft?: UiDraft | undefined;
  answer: { mode: "value" | "empty"; value: unknown };
  setAnswer: (next: { mode: "value" | "empty"; value: unknown }) => void;
}) {
  const field = ask.place.list === "fields" ? uiDraft?.fields[ask.place.at] : undefined;
  const parentLink = ask.place.list === "belongsTo" ? uiDraft?.belongsTo[ask.place.at] : undefined;
  const parentSpec = parentLink === undefined ? undefined : data.tables.find((t) => t.name === parentLink.table);

  return (
    <div className="grid gap-3 rounded-lg border bg-muted/20 p-4">
      <p className="text-sm font-medium">
        {some(ask.records, "existing record")} {ask.records === 1 ? "has" : "have"} nothing for "{ask.label}".
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={answer.mode === "value" ? "default" : "outline"}
          onClick={() => setAnswer({ ...answer, mode: "value" })}
        >
          Give them one value
        </Button>
        <Button
          type="button"
          size="sm"
          variant={answer.mode === "empty" ? "default" : "outline"}
          onClick={() => setAnswer({ ...answer, mode: "empty" })}
        >
          Leave empty until edited
        </Button>
      </div>
      {answer.mode === "value" && field !== undefined && (
        <Field
          field={{
            name: `ask-${ask.column}`,
            label: `Value for "${ask.label}"`,
            type: field.type === "string" ? "line" : field.type,
            required: true,
            options: field.type === "choice" ? parseChoices(field.choicesText).map((v) => ({ value: v, label: label(v) })) : undefined,
          }}
          value={answer.value}
          set={(v) => setAnswer({ mode: "value", value: v })}
        />
      )}
      {answer.mode === "value" && parentSpec !== undefined && (
        <AskParentPicker
          spec={parentSpec}
          labelText={`Choose ${oneOf(parentSpec).toLowerCase()} for existing records`}
          value={answer.value}
          set={(v) => setAnswer({ mode: "value", value: v })}
        />
      )}
    </div>
  );
}

function AskParentPicker({ spec, labelText, value, set }: { spec: TableSpec; labelText: string; value: unknown; set: (v: unknown) => void }) {
  const [state] = useLoad<{ rows: (Record<string, unknown> & { id: number })[] }>(`/api/${spec.name}?size=100`);
  const options = state.is === "ready"
    ? state.data.rows.map((r) => ({ value: String(r.id), label: String(r[nameColumn(spec)] ?? r.id) }))
    : [];
  return (
    <Field
      field={{
        name: `ask-parent-${spec.name}`,
        label: labelText,
        type: "choice",
        required: true,
        options,
        hint: state.is === "ready" && options.length === 0 ? `Add one under ${nameOf(spec)} first, or choose "Leave empty until edited".` : undefined,
      }}
      value={value}
      set={set}
    />
  );
}

// ---- 5. Done view ----

export function DoneView({
  title,
  lines,
  tableName,
  tableLabel,
  canOpen,
  onList,
}: {
  title: string;
  lines: Line[];
  tableName: string;
  tableLabel: string;
  canOpen: boolean;
  onList: () => void;
}) {
  return (
    <div className="grid max-w-2xl gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <CheckCircle2 className="size-6 text-emerald-400" /> {title}
          </CardTitle>
          <CardDescription>Your changes are live right away.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2 text-sm text-muted-foreground">
            {lines.map((l, i) => <li key={i}>• {l.text}</li>)}
          </ul>
        </CardContent>
        <CardFooter className="flex flex-wrap gap-3">
          {canOpen && (
            <Button asChild>
              <a href={`/admin/records/${tableName}`} onClick={link}>Open {tableLabel || label(tableName)}</a>
            </Button>
          )}
          <Button variant={canOpen ? "outline" : "default"} onClick={onList}>Back to tables</Button>
        </CardFooter>
      </Card>
    </div>
  );
}

export { Problem };
