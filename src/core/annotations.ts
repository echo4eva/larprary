/**
 * Unified chronological stream (stack) combining highlights/quotes and
 * standalone notes for the Web Viewer sidebar.
 */

import type { NoteEntry } from "./notes";
import type { QuoteColor, QuoteEntry } from "./quotes";

export type AnnotationOrder = "newest" | "oldest";
export type AnnotationFilter = "all" | "quotes" | "notes" | "with-notes";

export type StreamItem =
  | { kind: "quote"; idx: number; entry: QuoteEntry; sortKey: number }
  | { kind: "note"; idx: number; entry: NoteEntry; sortKey: number };

export interface AnnotationStreamOptions {
  order: AnnotationOrder;
  filter: AnnotationFilter;
  colorFilter: QuoteColor | "all";
  query: string;
}

/**
 * Merges quote entries and standalone note entries into one unified stack,
 * ordered by recency (`newest` = newest on top, `oldest` = oldest on top)
 * and filtered by type, highlight color, and search text.
 */
export function buildAnnotationStream(
  quotes: readonly QuoteEntry[],
  notes: readonly NoteEntry[],
  options: AnnotationStreamOptions
): StreamItem[] {
  const items: StreamItem[] = [];

  quotes.forEach((entry, idx) => {
    items.push({
      kind: "quote",
      idx,
      entry,
      // Fallback order keeps legacy entries (no ts) in their saved order behind timestamped ones.
      sortKey: entry.createdAt ?? idx + 1,
    });
  });

  notes.forEach((entry, idx) => {
    items.push({
      kind: "note",
      idx,
      entry,
      sortKey: entry.createdAt ?? idx + 1.5,
    });
  });

  items.sort((a, b) => {
    const diff = a.sortKey - b.sortKey;
    if (diff !== 0) return options.order === "newest" ? -diff : diff;
    return options.order === "newest" ? b.idx - a.idx : a.idx - b.idx;
  });

  const q = options.query.trim().toLowerCase();
  return items.filter((item) => {
    if (options.filter === "quotes" && item.kind !== "quote") return false;
    if (options.filter === "notes" && item.kind !== "note") return false;
    if (options.filter === "with-notes") {
      if (item.kind !== "quote" || !item.entry.note) return false;
    }
    if (options.colorFilter !== "all") {
      if (item.kind !== "quote") return false;
      if ((item.entry.color ?? "accent") !== options.colorFilter) return false;
    }
    if (q) {
      const hay =
        item.kind === "quote"
          ? `${item.entry.text} ${item.entry.note ?? ""}`.toLowerCase()
          : item.entry.text.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
