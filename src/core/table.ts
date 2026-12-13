import {
  formatProgressBadge,
  itemKindBadge,
  readProgress,
  readStatus,
  sourceLabel,
} from "./reading";
import type { ItemKindBadge, ProgressBadge, ReadingStatus } from "./reading";
import type { TileModel } from "./tile";

export type TableSortColumn = "title" | "source" | "tags" | "progress" | "created";
export type TableSortDirection = "asc" | "desc";
export type ReadingFilter = "all" | ReadingStatus;

export interface TableRowView {
  id: string;
  model: TileModel;
  title: string;
  kind: ItemKindBadge;
  source: string;
  tags: string[];
  status: ReadingStatus;
  progress: number;
  badge: ProgressBadge;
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
  const tags = model.record.categories.length > 0
    ? model.record.categories
    : (model.record.properties.tags ?? []);

  return {
    id: model.id,
    model,
    title: model.record.title || model.id,
    kind,
    source,
    tags,
    status,
    progress,
    badge,
    addedLabel: formatShortDate(model.record.created, nowYear),
    createdRaw: model.record.created,
  };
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
  done: 3,
  reference: 4,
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
      case "progress": {
        const sr = STATUS_RANK[a.status] - STATUS_RANK[b.status];
        cmp = sr !== 0 ? sr : a.progress - b.progress;
        break;
      }
      case "created":
      default:
        cmp = a.createdRaw.localeCompare(b.createdRaw);
        break;
    }
    if (cmp !== 0) return cmp * sign;
    return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
  });
}

/** Counts items by reading status for sidebar and toolbar badges. */
export function readingCounts(rows: TableRowView[]): Record<ReadingStatus, number> {
  const counts: Record<ReadingStatus, number> = {
    unread: 0,
    reading: 0,
    done: 0,
    reference: 0,
  };
  for (const row of rows) counts[row.status]++;
  return counts;
}
