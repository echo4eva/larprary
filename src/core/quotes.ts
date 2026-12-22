/**
 * Pure Markdown parser and writer for saved highlights/quotes stored under
 * `## Quotes` inside a Library clipping note.
 *
 * Each quote is stored as a standard Markdown blockquote (`> ...`) with an
 * optional invisible metadata comment (`<!-- hl:yellow ts:1734158000000 -->`)
 * and an optional personal note on the line directly underneath it.
 */

export const QUOTE_COLORS = [
  "accent",
  "yellow",
  "green",
  "blue",
  "purple",
  "pink",
  "orange",
  "red",
] as const;

export type QuoteColor = (typeof QUOTE_COLORS)[number];

export interface QuoteEntry {
  text: string;
  color?: QuoteColor;
  note?: string;
  createdAt?: number;
}

const VALID_QUOTE_COLORS = new Set<string>(QUOTE_COLORS);
const META_COMMENT_RE = /\s*<!--\s*((?:(?:hl:[a-z]+|ts:\d+)\s*)+)-->\s*$/i;
const QUOTES_HEADING_RE = /^##\s+Quotes\s*$/im;
const NEXT_SECTION_RE = /^(?:##\s+|<!--\s*library-offline-copy-start\s*-->)/i;
const OFFLINE_MARKER = "<!-- library-offline-copy-start -->";

export function isQuoteColor(value: unknown): value is QuoteColor {
  return typeof value === "string" && VALID_QUOTE_COLORS.has(value.toLowerCase());
}

/** CSS variable for a quote's highlight color (defaults to the user's Obsidian accent). */
export function quoteColorCssVar(color?: QuoteColor): string {
  if (!color || color === "accent") return "var(--interactive-accent)";
  return VALID_QUOTE_COLORS.has(color) ? `var(--color-${color})` : "var(--interactive-accent)";
}

/** Display label for a quote highlight color. */
export function quoteColorLabel(color?: QuoteColor): string {
  if (!color || color === "accent") return "Accent";
  return color.charAt(0).toUpperCase() + color.slice(1);
}

function findQuotesRange(lines: string[]): { headingLine: number; endLine: number } | null {
  let headingLine = -1;
  for (let i = 0; i < lines.length; i++) {
    if (QUOTES_HEADING_RE.test(lines[i])) {
      headingLine = i;
      break;
    }
  }
  if (headingLine === -1) return null;
  let endLine = lines.length;
  for (let i = headingLine + 1; i < lines.length; i++) {
    if (NEXT_SECTION_RE.test(lines[i].trim())) {
      endLine = i;
      break;
    }
  }
  return { headingLine, endLine };
}

/** Normalizes a quote string before saving. Returns empty string if blank. */
export function normalizeQuoteText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

/** Normalizes a quote note before saving (single paragraph, trimmed). */
export function normalizeQuoteNote(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function formatQuoteBlock(entry: QuoteEntry): string[] {
  const text = normalizeQuoteText(entry.text);
  const metaParts: string[] = [];
  if (entry.color && entry.color !== "accent" && isQuoteColor(entry.color)) {
    metaParts.push(`hl:${entry.color}`);
  }
  if (typeof entry.createdAt === "number" && Number.isFinite(entry.createdAt) && entry.createdAt > 0) {
    metaParts.push(`ts:${Math.round(entry.createdAt)}`);
  }
  const metaTag = metaParts.length > 0 ? ` <!-- ${metaParts.join(" ")} -->` : "";
  const lines = [`> ${text}${metaTag}`];
  const note = entry.note ? normalizeQuoteNote(entry.note) : "";
  if (note) lines.push(note);
  return lines;
}

/**
 * Extracts all saved quote entries (text, optional color, optional note,
 * optional createdAt) from the `## Quotes` section of a Markdown note.
 */
export function extractQuoteEntriesFromMarkdown(markdown: string): QuoteEntry[] {
  if (!markdown) return [];
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const range = findQuotesRange(lines);
  if (!range) return [];

  const entries: QuoteEntry[] = [];
  let quoteLines: string[] = [];
  let noteLines: string[] = [];
  let inNote = false;

  const flush = (): void => {
    if (quoteLines.length === 0) {
      noteLines = [];
      inNote = false;
      return;
    }
    let joined = quoteLines.join(" ").replace(/\s+/g, " ").trim();
    let color: QuoteColor | undefined;
    let createdAt: number | undefined;
    const match = META_COMMENT_RE.exec(joined);
    if (match) {
      const tokens = match[1].trim().split(/\s+/);
      for (const tok of tokens) {
        if (tok.toLowerCase().startsWith("hl:")) {
          const candidate = tok.slice(3).toLowerCase();
          if (isQuoteColor(candidate) && candidate !== "accent") {
            color = candidate;
          }
        } else if (tok.toLowerCase().startsWith("ts:")) {
          const num = Number(tok.slice(3));
          if (Number.isFinite(num) && num > 0) createdAt = Math.round(num);
        }
      }
      joined = joined.slice(0, match.index).trim();
    }
    const note = noteLines.join(" ").replace(/\s+/g, " ").trim();
    if (joined) {
      const entry: QuoteEntry = { text: joined };
      if (color) entry.color = color;
      if (note) entry.note = note;
      if (createdAt !== undefined) entry.createdAt = createdAt;
      entries.push(entry);
    }
    quoteLines = [];
    noteLines = [];
    inNote = false;
  };

  for (let i = range.headingLine + 1; i < range.endLine; i++) {
    const trimmed = lines[i].trim();
    if (trimmed === "") {
      flush();
    } else if (trimmed.startsWith(">")) {
      if (inNote) flush();
      const piece = trimmed.replace(/^>\s?/, "").trim();
      if (piece) quoteLines.push(piece);
    } else if (quoteLines.length > 0) {
      inNote = true;
      noteLines.push(trimmed);
    }
  }
  flush();
  return entries;
}

/** Extracts plain quote texts from the `## Quotes` section of a Markdown note. */
export function extractQuotesFromMarkdown(markdown: string): string[] {
  return extractQuoteEntriesFromMarkdown(markdown).map((entry) => entry.text);
}

function writeQuotesSection(markdown: string, entries: QuoteEntry[]): string {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const range = findQuotesRange(lines);

  if (entries.length === 0) {
    if (!range) return markdown;
    const beforeHeading = lines.slice(0, range.headingLine);
    const afterSection = lines.slice(range.endLine);
    while (beforeHeading.length > 0 && beforeHeading[beforeHeading.length - 1].trim() === "") {
      beforeHeading.pop();
    }
    while (afterSection.length > 0 && afterSection[0].trim() === "") {
      afterSection.shift();
    }
    if (afterSection.length === 0) return `${beforeHeading.join("\n")}\n`;
    return `${beforeHeading.join("\n")}\n\n${afterSection.join("\n")}\n`.replace(/\n{3,}/g, "\n\n");
  }

  const rebuiltSection: string[] = ["## Quotes", ""];
  for (let i = 0; i < entries.length; i++) {
    rebuiltSection.push(...formatQuoteBlock(entries[i]));
    if (i < entries.length - 1) rebuiltSection.push("");
  }

  if (range) {
    const beforeHeading = lines.slice(0, range.headingLine);
    const afterSection = lines.slice(range.endLine);
    const out = [
      ...beforeHeading,
      ...rebuiltSection,
      ...(afterSection.length > 0 ? ["", ...afterSection] : [""]),
    ].join("\n");
    return out.replace(/\n{3,}/g, "\n\n");
  }

  const markerIdx = normalized.indexOf(OFFLINE_MARKER);
  if (markerIdx !== -1) {
    const head = normalized.slice(0, markerIdx).trimEnd();
    const tail = normalized.slice(markerIdx);
    return `${head}\n\n${rebuiltSection.join("\n")}\n\n${tail}`;
  }
  return `${normalized.trimEnd()}\n\n${rebuiltSection.join("\n")}\n`;
}

/**
 * Appends a quote (with optional highlight color, note, and timestamp) cleanly
 * under `## Quotes`, creating the section if absent.
 */
export function appendQuoteToMarkdown(
  markdown: string,
  rawQuote: string,
  color?: QuoteColor,
  rawNote?: string,
  createdAt?: number
): string {
  const text = normalizeQuoteText(rawQuote);
  if (!text) return markdown;
  const entries = extractQuoteEntriesFromMarkdown(markdown);
  const next: QuoteEntry = { text };
  if (color && color !== "accent" && isQuoteColor(color)) next.color = color;
  const note = rawNote ? normalizeQuoteNote(rawNote) : "";
  if (note) next.note = note;
  if (typeof createdAt === "number" && Number.isFinite(createdAt) && createdAt > 0) {
    next.createdAt = Math.round(createdAt);
  }
  entries.push(next);
  return writeQuotesSection(markdown, entries);
}

/**
 * Updates the highlight color and/or note of the quote at `index` (0-based).
 */
export function updateQuoteInMarkdown(
  markdown: string,
  index: number,
  patch: { color?: QuoteColor; note?: string }
): string {
  if (index < 0) return markdown;
  const entries = extractQuoteEntriesFromMarkdown(markdown);
  if (index >= entries.length) return markdown;

  const target: QuoteEntry = { ...entries[index] };
  if ("color" in patch) {
    if (patch.color && patch.color !== "accent" && isQuoteColor(patch.color)) {
      target.color = patch.color;
    } else {
      delete target.color;
    }
  }
  if ("note" in patch) {
    const clean = patch.note ? normalizeQuoteNote(patch.note) : "";
    if (clean) target.note = clean;
    else delete target.note;
  }
  entries[index] = target;
  return writeQuotesSection(markdown, entries);
}

/** Puts a removed quote back at `index`, or last where the list is shorter now. */
export function insertQuoteInMarkdown(markdown: string, index: number, entry: QuoteEntry): string {
  const entries = extractQuoteEntriesFromMarkdown(markdown);
  entries.splice(index, 0, entry);
  return writeQuotesSection(markdown, entries);
}

/**
 * Removes the quote at `index` (0-based) from `## Quotes`. Removes the empty
 * `## Quotes` heading automatically when the last quote is deleted.
 */
export function removeQuoteFromMarkdown(markdown: string, index: number): string {
  if (index < 0) return markdown;
  const entries = extractQuoteEntriesFromMarkdown(markdown);
  if (index >= entries.length) return markdown;
  const remaining = entries.filter((_, idx) => idx !== index);
  return writeQuotesSection(markdown, remaining);
}
