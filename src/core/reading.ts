import { extensionOf } from "./formats";
import { pdfPathOf } from "./pdf";
import { domainOf } from "./scan";
import type { ClippingRecord } from "./scan";
import type { TileModel } from "./tile";

export type ReadingStatus = "none" | "unread" | "reading" | "seen" | "done" | "reference";

export type ItemKindCode = "web" | "pdf" | "epub" | "video" | "social" | "image" | "note";

export interface ProgressBadge {
  status: ReadingStatus;
  label: string;
  tone: "none" | "muted" | "amber" | "seen" | "green" | "ref";
  /** 0..100 when a progress bar should render; null for none/seen/reference items. */
  pct: number | null;
}

export interface ItemKindBadge {
  code: ItemKindCode;
  icon: string;
  short: string;
  label: string;
}

const VALID_STATUSES = new Set<ReadingStatus>(["unread", "reading", "seen", "done", "reference"]);

/** True when a status tracks reading progress with a bar/slider. */
export function hasProgressBar(status: ReadingStatus): boolean {
  return status === "unread" || status === "reading" || status === "done";
}
const SOCIAL_HOSTS = new Set(["x.com", "twitter.com", "threads.net", "instagram.com", "bsky.app", "mastodon.social"]);
const VIDEO_HOSTS = new Set(["youtube.com", "youtu.be", "vimeo.com", "twitch.tv"]);

/** True when a path or URL ends in `.epub`. */
export function isEpubPath(pathOrUrl: string): boolean {
  return extensionOf(pathOrUrl) === "epub";
}

/** First `.epub` vault path referenced by a clipping, or null if none. */
export function epubPathOf(record: ClippingRecord): string | null {
  for (const media of record.media) {
    if (isEpubPath(media.url)) return media.url;
  }
  for (const val of record.properties.epub ?? []) {
    if (val.trim()) return val.trim();
  }
  for (const val of record.properties.file ?? []) {
    if (isEpubPath(val)) return val.trim();
  }
  return null;
}

/**
 * Whether the clipping is a document to read in the vault, whatever link it
 * also carries: a PDF or an EPUB that is saved here.
 *
 * Asked of the files rather than of the tile alone, whose picture says so only
 * for a PDF, and only once its first page has been drawn.
 *
 * @param archived the file archived for a media key, or "" for none.
 */
export function readsInVault(model: TileModel, archived: (key: string) => string): boolean {
  if (model.isDocument) return true;
  const epub = epubPathOf(model.record);
  if (epub && !/^https?:\/\//i.test(epub)) return true;
  return pdfPathOf(model.record, archived) !== "";
}

/** Saved EPUB CFI location from frontmatter, or "". */
export function readEpubCfi(record: ClippingRecord): string {
  return (record.properties.epub_cfi?.[0] ?? "").trim();
}

/** Saved 1-based PDF page number from frontmatter, or 0 if unset. */
export function readPdfPage(record: ClippingRecord): number {
  const raw = Number((record.properties.pdf_page?.[0] ?? "").trim());
  return Number.isInteger(raw) && raw > 0 ? raw : 0;
}

/** Normalized status from a clipping's frontmatter. Defaults to "none" until set. */
export function readStatus(
  record: ClippingRecord,
  _modelKind?: TileModel["kind"],
  _isDocument?: boolean
): ReadingStatus {
  const raw = (record.properties.status?.[0] ?? "").trim().toLowerCase();
  if (raw === "ref") return "reference";
  if (raw === "in progress" || raw === "in-progress") return "reading";
  if (raw === "viewed" || raw === "watched") return "seen";
  if (raw === "read" || raw === "completed" || raw === "finished" || raw === "archived") return "done";
  if (VALID_STATUSES.has(raw as ReadingStatus)) return raw as ReadingStatus;

  const pct = rawProgress(record);
  if (pct !== null) {
    if (pct >= 100) return "done";
    if (pct > 0) return "reading";
  }

  return "none";
}

function rawProgress(record: ClippingRecord): number | null {
  const raw = (record.properties.progress?.[0] ?? "").trim().replace(/%$/, "");
  if (!raw) return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.min(100, Math.round(parsed)));
}

/**
 * The percentage still written in a clipping's frontmatter, whatever its
 * status says, or 0 when there is none. Setting Seen, Reference or no status
 * removes the line, so this is what a later return to the progress scale can
 * pick up.
 */
export function savedProgress(record: ClippingRecord): number {
  return rawProgress(record) ?? 0;
}

/** 0..100 completion percentage reconciled with status. */
export function readProgress(record: ClippingRecord, status?: ReadingStatus): number {
  const st = status ?? readStatus(record);
  const raw = rawProgress(record);
  if (st === "done") return 100;
  if (!hasProgressBar(st)) return 0;
  if (raw !== null) return raw;
  return 0;
}

/** Cycles status in 1 click: none -> unread -> reading -> seen -> done -> reference -> none. */
export function nextStatus(current: ReadingStatus): ReadingStatus {
  switch (current) {
    case "none":
      return "unread";
    case "unread":
      return "reading";
    case "reading":
      return "seen";
    case "seen":
      return "done";
    case "done":
      return "reference";
    case "reference":
      return "none";
  }
}

/** What a status pill and progress bar display for an item. */
export function formatProgressBadge(status: ReadingStatus, progress: number): ProgressBadge {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  switch (status) {
    case "done":
      return { status, label: "Done", tone: "green", pct: 100 };
    case "reading":
      return {
        status,
        label: clamped > 0 ? `${clamped}%` : "Reading",
        tone: "amber",
        pct: clamped,
      };
    case "unread":
      return { status, label: "Unread", tone: "muted", pct: 0 };
    case "seen":
      return { status, label: "Seen", tone: "seen", pct: null };
    case "reference":
      return { status, label: "Reference", tone: "ref", pct: null };
    case "none":
    default:
      return { status: "none", label: "", tone: "none", pct: null };
  }
}

/** Computes updated status + progress after a scroll/page reading event. */
export function progressUpdate(
  currentStatus: ReadingStatus,
  fraction: number
): { status: ReadingStatus; progress: number } {
  const clamped = Math.max(0, Math.min(100, Math.round(fraction * 100)));
  if (!hasProgressBar(currentStatus)) {
    return { status: currentStatus, progress: 0 };
  }
  if (clamped >= 95) return { status: "done", progress: 100 };
  if (clamped >= 3) return { status: "reading", progress: clamped };
  return { status: currentStatus === "done" ? "done" : "unread", progress: clamped };
}

/** Classifies a tile into a crisp Zotero-style item type badge. */
export function itemKindBadge(model: TileModel): ItemKindBadge {
  if (epubPathOf(model.record) || isEpubPath(model.filePath)) {
    return { code: "epub", icon: "book-open", short: "EPUB", label: "EPUB book" };
  }
  if (
    model.isDocument ||
    [model.filePath, model.record.cover, ...model.record.media.map((m) => m.url)].some(
      (path) => extensionOf(path) === "pdf"
    )
  ) {
    return { code: "pdf", icon: "file-text", short: "PDF", label: "PDF document" };
  }
  const host = domainOf(model.record.source);
  if (model.kind === "video" || (host && VIDEO_HOSTS.has(host))) {
    return { code: "video", icon: "play-circle", short: "Video", label: "Video" };
  }
  if (host && SOCIAL_HOSTS.has(host)) {
    return { code: "social", icon: "message-square", short: "Post", label: "Social post" };
  }
  if (host) {
    return { code: "web", icon: "globe", short: "Web", label: "Web link" };
  }
  if (model.kind === "image") {
    return { code: "image", icon: "image", short: "Image", label: "Image" };
  }
  return { code: "note", icon: "sticky-note", short: "Note", label: "Note" };
}

/** Compact Source column text: bare domain for web items, or format for local files. */
export function sourceLabel(record: ClippingRecord, kind: ItemKindCode): string {
  const host = domainOf(record.source);
  if (host) return host;
  switch (kind) {
    case "epub":
      return "EPUB";
    case "pdf":
      return "PDF";
    case "image":
      return "Image";
    case "video":
      return "Video";
    default:
      return "Note";
  }
}
