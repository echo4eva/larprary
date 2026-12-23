/**
 * Unified chronological stream (stack) combining highlights/quotes and
 * standalone notes for the Web Viewer sidebar.
 */

import { appendNoteToMarkdown, extractNoteEntriesFromMarkdown, updateNoteInMarkdown } from "./notes";
import type { NoteEntry } from "./notes";
import { extractQuoteEntriesFromMarkdown, updateQuoteInMarkdown } from "./quotes";
import type { QuoteColor, QuoteEntry } from "./quotes";

/**
 * Where a quote or a note that was painted a while ago is now, or -1 once it is
 * gone.
 *
 * Both are written by their place in the note, and that place moves when
 * another device adds or removes one while a card is still being edited.
 * Trusting the old number would write the edit over somebody else's words.
 */
export function locateEntry(
  entries: ReadonlyArray<{ text: string; createdAt?: number }>,
  held: { text: string; createdAt?: number },
  index: number
): number {
  const same = (entry: { text: string; createdAt?: number } | undefined): boolean =>
    entry?.text === held.text && entry.createdAt === held.createdAt;
  return same(entries[index]) ? index : entries.findIndex(same);
}

/** A quote or a note as a card holds it: what it said, and where it was then. */
export interface HeldEntry {
  text: string;
  createdAt?: number;
  index: number;
}

/** Which quote or note is meant: as a card holds it, or its place where that was just looked up. */
export type EntryPlace = HeldEntry | number;

/** Where that entry is in the list as it is now, or -1 once it is gone. */
export function entryAt(
  entries: ReadonlyArray<{ text: string; createdAt?: number }>,
  place: EntryPlace
): number {
  return typeof place === "number" ? place : locateEntry(entries, place, place.index);
}

/** Rewrites a note. One that is gone by now keeps its new words, as a new note. */
export function editNoteInMarkdown(
  markdown: string,
  place: EntryPlace,
  note: string,
  now: number
): string {
  const at = entryAt(extractNoteEntriesFromMarkdown(markdown), place);
  return at < 0 ? appendNoteToMarkdown(markdown, note, now) : updateNoteInMarkdown(markdown, at, note);
}

/** Changes a quote's color or note. What was written about one that is gone is kept as a note. */
export function editQuoteInMarkdown(
  markdown: string,
  place: EntryPlace,
  patch: { color?: QuoteColor; note?: string },
  now: number
): string {
  const at = entryAt(extractQuoteEntriesFromMarkdown(markdown), place);
  return at < 0 && patch.note
    ? appendNoteToMarkdown(markdown, patch.note, now)
    : updateQuoteInMarkdown(markdown, at, patch);
}

export const WEBVIEW_SIDEBAR_MIN = 256;
export const WEBVIEW_SIDEBAR_MAX = 520;
export const WEBVIEW_SIDEBAR_DEFAULT = 284;

export function clampWebViewerSidebarWidth(width: number): number {
  if (!Number.isFinite(width)) return WEBVIEW_SIDEBAR_DEFAULT;
  return Math.min(WEBVIEW_SIDEBAR_MAX, Math.max(WEBVIEW_SIDEBAR_MIN, Math.round(width)));
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Formats an annotation timestamp cleanly ("Just now", "5m ago", "10:34 PM", "Dec 12") + full tooltip. */
export function formatAnnotationTime(
  ts?: number,
  nowMs = Date.now()
): { short: string; full: string } | null {
  if (typeof ts !== "number" || !Number.isFinite(ts) || ts <= 0) return null;
  const d = new Date(ts);
  const now = new Date(nowMs);
  const diffSec = Math.floor((nowMs - ts) / 1000);
  const hour24 = d.getHours();
  const ampm = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 || 12;
  const mins = String(d.getMinutes()).padStart(2, "0");
  const timeStr = `${hour12}:${mins} ${ampm}`;
  const dateStr = `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`;
  const full = `${dateStr}, ${d.getFullYear()} at ${timeStr}`;

  if (diffSec >= 0 && diffSec < 60) return { short: "Just now", full };
  if (diffSec >= 60 && diffSec < 3600) return { short: `${Math.floor(diffSec / 60)}m ago`, full };
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return { short: timeStr, full };
  if (d.getFullYear() === now.getFullYear()) return { short: `${dateStr}, ${timeStr}`, full };
  return { short: `${dateStr}, ${d.getFullYear()}`, full };
}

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
