import { createdKey } from "./dates";
import {
  formatProgressBadge,
  itemKindBadge,
  readProgress,
  readStatus,
  sourceLabel,
} from "./reading";
import type { ItemKindBadge, ProgressBadge, ReadingStatus } from "./reading";
import { NOTE_KEY } from "./scan";
import type { TileModel } from "./tile";

export type TableOptionalColumn =
  | "source"
  | "tags"
  | "note"
  | "category"
  | "author"
  | "progress"
  | "added";

export type TableColumnId = "title" | TableOptionalColumn;

export const DEFAULT_TABLE_COLUMNS: TableOptionalColumn[] = [
  "source",
  "tags",
  "progress",
  "added",
];

export const DEFAULT_COLUMN_ORDER: TableColumnId[] = [
  "title",
  "source",
  "tags",
  "progress",
  "added",
  "note",
  "category",
  "author",
];

export const ALL_TABLE_COLUMN_DEFS: ReadonlyArray<{
  id: TableColumnId;
  label: string;
  sortKey: TableSortColumn;
  cls: string;
  pinned?: boolean;
}> = [
  { id: "title", label: "Title", sortKey: "title", cls: "hub-col-title", pinned: true },
  { id: "source", label: "Source", sortKey: "source", cls: "hub-col-source" },
  { id: "tags", label: "Tags", sortKey: "tags", cls: "hub-col-tags" },
  { id: "note", label: "Note", sortKey: "note", cls: "hub-col-note-prop" },
  { id: "category", label: "Category", sortKey: "category", cls: "hub-col-category" },
  { id: "author", label: "Author", sortKey: "author", cls: "hub-col-author" },
  { id: "progress", label: "Status", sortKey: "progress", cls: "hub-col-progress" },
  { id: "added", label: "Added", sortKey: "created", cls: "hub-col-added" },
];

export const TABLE_COLUMN_DEFS: ReadonlyArray<{
  id: TableOptionalColumn;
  label: string;
  sortKey: TableSortColumn;
  cls: string;
}> = ALL_TABLE_COLUMN_DEFS.filter(
  (d): d is { id: TableOptionalColumn; label: string; sortKey: TableSortColumn; cls: string } =>
    d.id !== "title"
);

/** Returns a complete, deduplicated column order containing every known column ID. */
export function normalizeColumnOrder(order?: readonly string[]): TableColumnId[] {
  const valid = new Set<string>(DEFAULT_COLUMN_ORDER);
  const out: TableColumnId[] = [];
  if (order) {
    for (const id of order) {
      if (valid.has(id) && !out.includes(id as TableColumnId)) {
        out.push(id as TableColumnId);
      }
    }
  }
  for (const id of DEFAULT_COLUMN_ORDER) {
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

/** Moves `fromId` immediately before or after `toId` inside the column order. */
export function reorderColumn(
  order: readonly TableColumnId[],
  fromId: TableColumnId,
  toId: TableColumnId,
  place: "before" | "after"
): TableColumnId[] {
  const normalized = normalizeColumnOrder(order);
  if (fromId === toId) return normalized;
  const without = normalized.filter((id) => id !== fromId);
  const targetIndex = without.indexOf(toId);
  if (targetIndex === -1) return normalized;
  const insertAt = place === "before" ? targetIndex : targetIndex + 1;
  without.splice(insertAt, 0, fromId);
  return without;
}

/** Returns visible columns in the user's chosen left-to-right order (Title always visible). */
export function visibleTableColumns(
  order: readonly TableColumnId[],
  enabled: readonly TableOptionalColumn[]
): TableColumnId[] {
  const enabledSet = new Set<string>(enabled);
  return normalizeColumnOrder(order).filter((id) => id === "title" || enabledSet.has(id));
}

export type TableSortColumn =
  | "title"
  | "source"
  | "tags"
  | "note"
  | "category"
  | "author"
  | "progress"
  | "created";
export type TableSortDirection = "asc" | "desc";
export type ReadingFilter = "all" | ReadingStatus;

export interface TableRowView {
  id: string;
  model: TileModel;
  title: string;
  kind: ItemKindBadge;
  source: string;
  tags: string[];
  note: string;
  category: string;
  author: string;
  status: ReadingStatus;
  progress: number;
  badge: ProgressBadge;
  quoteCount: number;
  firstQuote: string;
  noteCount: number;
  firstNote: string;
  addedLabel: string;
  createdRaw: string;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Short Zotero-style date ("Dec 12" or "Dec 12, 2025" for prior years). */
export function formatShortDate(raw: string, nowYear = new Date().getFullYear()): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
  if (!m) return raw.trim().slice(0, 10);
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return raw.trim().slice(0, 10);
  const base = `${MONTHS[month]} ${day}`;
  return year === nowYear ? base : `${base}, ${year}`;
}

/** Projects a TileModel into a compact Zotero table row. */
export function toTableRow(model: TileModel, nowYear?: number): TableRowView {
  const kind = itemKindBadge(model);
  const status = readStatus(model.record, model.kind, model.isDocument);
  const progress = readProgress(model.record, status);
  const badge = formatProgressBadge(status, progress);
  const source = sourceLabel(model.record, kind.code);
  const tags = [
    ...new Set([...(model.record.properties.tags ?? []), ...model.record.categories]),
  ];
  const itemNotes = model.record.itemNotes ?? [];
  const legacyNote = (model.record.properties[NOTE_KEY] ?? []).join(" ").trim();
  const note = itemNotes[itemNotes.length - 1] || legacyNote;
  const noteCount = itemNotes.length > 0 ? itemNotes.length : legacyNote ? 1 : 0;
  const firstNote = note;
  const category = model.record.grid
    ? model.record.folder
      ? `${model.record.grid} / ${model.record.folder}`
      : model.record.grid
    : model.record.folder || "";
  const author = (model.record.properties.author ?? []).join(", ").trim();
  const quotes = model.record.quotes ?? [];

  return {
    id: model.id,
    model,
    title: model.record.title || model.id,
    kind,
    source,
    tags,
    note,
    category,
    author,
    status,
    progress,
    badge,
    quoteCount: quotes.length,
    firstQuote: quotes[0] ?? "",
    noteCount,
    firstNote,
    addedLabel: formatShortDate(model.record.created, nowYear),
    createdRaw: model.record.created,
  };
}

/**
 * The words of a list row's second line: the columns that are switched on, in
 * their order, leaving out the empty ones. The title, the status and the date
 * have places of their own in the row.
 */
export function listRowFacts(row: TableRowView, columns: readonly TableColumnId[]): string[] {
  const facts: string[] = [];
  for (const id of columns) {
    if (id === "source") facts.push(row.source);
    else if (id === "category") facts.push(row.category || "Inbox");
    else if (id === "author") facts.push(row.author);
    else if (id === "note") facts.push(row.note);
    else if (id === "tags") facts.push(row.tags.map((tag) => `#${tag.replace(/^#/, "")}`).join(" "));
  }
  return facts.filter((fact) => fact.trim().length > 0);
}

/** Filters rows by the quick reading status filter bar. */
export function filterByReadingStatus(
  rows: TableRowView[],
  filter: ReadingFilter
): TableRowView[] {
  if (filter === "all") return rows;
  return rows.filter((r) => r.status === filter);
}

const STATUS_RANK: Record<ReadingStatus, number> = {
  reading: 1,
  unread: 2,
  seen: 3,
  done: 4,
  reference: 5,
  none: 6,
};

/** Sorts projected table rows by any Zotero column. */
export function sortTableRows(
  rows: TableRowView[],
  column: TableSortColumn,
  direction: TableSortDirection
): TableRowView[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    let cmp = 0;
    switch (column) {
      case "title":
        cmp = a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
        break;
      case "source":
        cmp = a.source.localeCompare(b.source, undefined, { sensitivity: "base" });
        break;
      case "tags":
        cmp = (a.tags[0] ?? "").localeCompare(b.tags[0] ?? "", undefined, { sensitivity: "base" });
        break;
      case "note":
        cmp = a.note.localeCompare(b.note, undefined, { sensitivity: "base" });
        break;
      case "category":
        cmp = a.category.localeCompare(b.category, undefined, { sensitivity: "base" });
        break;
      case "author":
        cmp = a.author.localeCompare(b.author, undefined, { sensitivity: "base" });
        break;
      case "progress": {
        const sr = STATUS_RANK[a.status] - STATUS_RANK[b.status];
        cmp = sr !== 0 ? sr : a.progress - b.progress;
        break;
      }
      case "created":
      default: {
        const left = createdKey(a.createdRaw);
        const right = createdKey(b.createdRaw);
        cmp = left === right ? 0 : left < right ? -1 : 1;
        break;
      }
    }
    if (cmp !== 0) return cmp * sign;
    return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
  });
}

/** Counts items by reading status for sidebar and toolbar badges. */
export function readingCounts(rows: ReadonlyArray<Pick<TableRowView, "status">>): Record<ReadingStatus, number> {
  const counts: Record<ReadingStatus, number> = {
    none: 0,
    unread: 0,
    reading: 0,
    seen: 0,
    done: 0,
    reference: 0,
  };
  for (const row of rows) counts[row.status]++;
  return counts;
}
