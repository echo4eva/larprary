/**
 * Pure bulk import parser (URL lists, browser Bookmarks HTML, CSV) and
 * Library exporters (Markdown reading list, CSV, BibTeX, CSL JSON).
 */

import { formatItemAnnotationsMarkdown } from "./export-annotations";
import type { AnnotationExportStyle } from "./export-annotations";
import { canonicalLinkKey } from "./note-links";
import { readProgress, readStatus } from "./reading";
import { domainOf } from "./scan";
import type { ClippingRecord } from "./scan";

export interface ExtractedImportUrl {
  url: string;
  key: string;
}

const HREF_RE = /href\s*=\s*["'](https?:\/\/[^"'\s<>]+)["']/gi;
const RAW_URL_RE = /https?:\/\/[^\s<>"'`)\]]+/gi;

function stripTrailingPunctuation(url: string): string {
  let clean = url.trim();
  while (clean.length > 0 && /[.,;:!?]$/.test(clean)) {
    clean = clean.slice(0, -1);
  }
  return clean;
}

/**
 * Extracts deduplicated http(s) URLs from pasted text, Markdown lists,
 * browser Bookmarks HTML, or CSV files (Pocket, Raindrop, Readwise).
 */
export function extractImportUrls(raw: string): ExtractedImportUrl[] {
  const seen = new Set<string>();
  const out: ExtractedImportUrl[] = [];

  const push = (candidate: string): void => {
    const cleaned = stripTrailingPunctuation(candidate.replace(/&amp;/gi, "&"));
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return;
    } catch {
      return;
    }
    const key = canonicalLinkKey(cleaned);
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push({ url: cleaned, key });
  };

  // Prefer explicit href="..." attributes first when HTML is pasted/uploaded
  let m: RegExpExecArray | null;
  HREF_RE.lastIndex = 0;
  while ((m = HREF_RE.exec(raw)) !== null) {
    push(m[1]);
  }

  RAW_URL_RE.lastIndex = 0;
  while ((m = RAW_URL_RE.exec(raw)) !== null) {
    push(m[0]);
  }

  return out;
}

function recordTags(record: ClippingRecord): string[] {
  const raw = [...(record.properties.tags ?? []), ...record.categories];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of raw) {
    const clean = t.trim().replace(/^#+/, "");
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function recordCategory(record: ClippingRecord, homeGridName: string): string {
  if (record.grid && record.folder) return `${record.grid} / ${record.folder}`;
  if (record.grid) return record.grid;
  if (record.folder) return record.folder;
  return homeGridName || "Inbox";
}

export interface MarkdownExportOptions {
  title?: string;
  homeGridName?: string;
  includeAnnotations?: boolean;
  annotationStyle?: AnnotationExportStyle;
}

/** Exports Library records as a clean Markdown reading list. */
export function exportLibraryAsMarkdown(
  records: readonly ClippingRecord[],
  opts: MarkdownExportOptions = {}
): string {
  const home = opts.homeGridName ?? "Inbox";
  const lines: string[] = [];
  if (opts.title) {
    lines.push(`# ${opts.title}`, "");
  }

  for (const r of records) {
    const title = (r.title || "Untitled").trim();
    const link = r.source ? `[${title}](${r.source})` : title;
    const status = readStatus(r);
    const meta: string[] = [];
    if (status !== "none") meta.push(status);
    const cat = recordCategory(r, home);
    if (cat) meta.push(cat);
    const tags = recordTags(r).map((t) => `#${t}`);
    const metaStr = meta.length > 0 ? ` — ${meta.join(" · ")}` : "";
    const tagStr = tags.length > 0 ? ` ${tags.join(" ")}` : "";
    lines.push(`- ${link}${metaStr}${tagStr}`);

    if (opts.includeAnnotations) {
      const quotes = r.quoteEntries ?? (r.quotes ?? []).map((text) => ({ text }));
      const notes = r.itemNoteEntries ?? (r.itemNotes ?? []).map((text) => ({ text }));
      if (quotes.length > 0 || notes.length > 0) {
        const md = formatItemAnnotationsMarkdown({
          title,
          source: r.source,
          quotes,
          notes,
          style: opts.annotationStyle ?? "blockquote",
          includeHeader: false,
        });
        if (md) {
          const indented = md
            .split("\n")
            .map((l) => (l ? `  ${l}` : ""))
            .join("\n");
          lines.push(indented);
        }
      }
    }
  }

  return lines.join("\n").trim() + "\n";
}

function csvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Exports Library records as an RFC-4180 CSV spreadsheet. */
export function exportLibraryAsCsv(
  records: readonly ClippingRecord[],
  homeGridName = "Inbox"
): string {
  const header = [
    "Title",
    "URL",
    "Domain",
    "Category",
    "Status",
    "Progress",
    "Tags",
    "Author",
    "Quotes",
    "Notes",
    "Added",
  ];
  const rows = [header.join(",")];
  for (const r of records) {
    const status = readStatus(r);
    const progress = readProgress(r, status);
    const quotesCount = (r.quoteEntries ?? r.quotes ?? []).length;
    const notesCount = (r.itemNoteEntries ?? r.itemNotes ?? []).length;
    const author = (r.properties.author ?? []).join("; ");
    rows.push(
      [
        r.title || "Untitled",
        r.source || "",
        domainOf(r.source),
        recordCategory(r, homeGridName),
        status === "none" ? "" : status,
        progress > 0 ? `${progress}%` : "",
        recordTags(r).join("; "),
        author,
        quotesCount,
        notesCount,
        r.created || "",
      ]
        .map(csvCell)
        .join(",")
    );
  }
  return rows.join("\n") + "\n";
}

function bibKey(record: ClippingRecord, used: Set<string>): string {
  const author = (record.properties.author?.[0] ?? domainOf(record.source) ?? "item")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 14);
  const yearMatch = (record.created || "").match(/\b(19|20)\d{2}\b/);
  const year = yearMatch ? yearMatch[0] : "nd";
  const word = (record.title || "clipping")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .find((w) => w.length > 2) ?? "ref";
  const base = `${author || "item"}${year}${word.slice(0, 12)}`;
  let key = base;
  let n = 2;
  while (used.has(key)) {
    key = `${base}${n++}`;
  }
  used.add(key);
  return key;
}

function bibEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/[{}]/g, (ch) => `\\${ch}`);
}

/** Exports Library records as BibTeX entries (`@misc`). */
export function exportLibraryAsBibtex(records: readonly ClippingRecord[]): string {
  const used = new Set<string>();
  const entries: string[] = [];
  for (const r of records) {
    const key = bibKey(r, used);
    const fields: string[] = [];
    fields.push(`  title = {${bibEscape(r.title || "Untitled")}}`);
    const authors = (r.properties.author ?? []).map((a) => a.trim()).filter(Boolean);
    if (authors.length > 0) {
      fields.push(`  author = {${bibEscape(authors.join(" and "))}}`);
    }
    const yearMatch = (r.created || "").match(/\b((?:19|20)\d{2})\b/);
    if (yearMatch) {
      fields.push(`  year = {${yearMatch[1]}}`);
    }
    if (r.source) {
      fields.push(`  url = {${r.source}}`);
    }
    const tags = recordTags(r);
    if (tags.length > 0) {
      fields.push(`  keywords = {${bibEscape(tags.join(", "))}}`);
    }
    entries.push(`@misc{${key},\n${fields.join(",\n")}\n}`);
  }
  return entries.join("\n\n") + (entries.length > 0 ? "\n" : "");
}

/** Exports Library records as a CSL JSON array (Zotero / Pandoc compatible). */
export function exportLibraryAsCslJson(records: readonly ClippingRecord[]): string {
  const used = new Set<string>();
  const items = records.map((r) => {
    const id = bibKey(r, used);
    const authors = (r.properties.author ?? [])
      .map((a) => a.trim())
      .filter(Boolean)
      .map((literal) => ({ literal }));
    const dateMatch = (r.created || "").match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/);
    const issued = dateMatch
      ? {
          "date-parts": [
            [
              Number(dateMatch[1]),
              ...(dateMatch[2] ? [Number(dateMatch[2])] : []),
              ...(dateMatch[3] ? [Number(dateMatch[3])] : []),
            ],
          ],
        }
      : undefined;
    return {
      id,
      type: "webpage",
      title: r.title || "Untitled",
      ...(authors.length > 0 ? { author: authors } : {}),
      ...(r.source ? { URL: r.source } : {}),
      ...(issued ? { issued } : {}),
      ...(recordTags(r).length > 0 ? { keyword: recordTags(r).join(", ") } : {}),
    };
  });
  return JSON.stringify(items, null, 2) + "\n";
}
