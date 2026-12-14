/**
 * Pure Markdown parser and writer for saved quotes stored under `## Quotes`
 * inside a Library clipping note.
 *
 * Each quote is stored as a standard Markdown blockquote (`> ...`) separated
 * by a blank line under `## Quotes`, so quotes remain 100% readable in plain
 * Obsidian Markdown and sync seamlessly via Obsidian Sync.
 */

const QUOTES_HEADING_RE = /^##\s+Quotes\s*$/im;
const NEXT_SECTION_RE = /^(?:##\s+|<!--\s*library-offline-copy-start\s*-->)/i;
const OFFLINE_MARKER = "<!-- library-offline-copy-start -->";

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

/** Extracts all saved quotes from the `## Quotes` section of a Markdown note. */
export function extractQuotesFromMarkdown(markdown: string): string[] {
  if (!markdown) return [];
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const range = findQuotesRange(lines);
  if (!range) return [];

  const quotes: string[] = [];
  let current: string[] = [];
  const flush = (): void => {
    if (current.length === 0) return;
    const text = current.join(" ").replace(/\s+/g, " ").trim();
    if (text) quotes.push(text);
    current = [];
  };

  for (let i = range.headingLine + 1; i < range.endLine; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (trimmed.startsWith(">")) {
      const piece = trimmed.replace(/^>\s?/, "").trim();
      if (piece) current.push(piece);
    } else {
      flush();
    }
  }
  flush();
  return quotes;
}

/** Normalizes a quote string before saving. Returns empty string if blank. */
export function normalizeQuoteText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

/**
 * Appends a quote cleanly under `## Quotes`, creating the section if absent
 * and placing it ahead of any `<!-- library-offline-copy-start -->` block.
 */
export function appendQuoteToMarkdown(markdown: string, rawQuote: string): string {
  const quote = normalizeQuoteText(rawQuote);
  if (!quote) return markdown;

  const normalized = markdown.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const range = findQuotesRange(lines);
  const quoteLine = `> ${quote}`;

  if (range) {
    // Trim trailing blank lines inside the existing Quotes section
    let insertAt = range.endLine;
    while (insertAt > range.headingLine + 1 && lines[insertAt - 1].trim() === "") {
      insertAt--;
    }
    const before = lines.slice(0, insertAt);
    const after = lines.slice(range.endLine);
    const glue = before[before.length - 1]?.trim() === "" ? [] : [""];
    const tail = after.length > 0 ? ["", ...after] : [""];
    return [...before, ...glue, quoteLine, ...tail].join("\n").replace(/\n{3,}/g, "\n\n");
  }

  // No Quotes section yet: insert before offline copy marker if present, else append
  const markerIdx = normalized.indexOf(OFFLINE_MARKER);
  if (markerIdx !== -1) {
    const head = normalized.slice(0, markerIdx).trimEnd();
    const tail = normalized.slice(markerIdx);
    return `${head}\n\n## Quotes\n\n${quoteLine}\n\n${tail}`;
  }
  return `${normalized.trimEnd()}\n\n## Quotes\n\n${quoteLine}\n`;
}

/**
 * Removes the quote at `index` (0-based) from `## Quotes`. Removes the empty
 * `## Quotes` heading automatically when the last quote is deleted.
 */
export function removeQuoteFromMarkdown(markdown: string, index: number): string {
  if (index < 0) return markdown;
  const normalized = markdown.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const range = findQuotesRange(lines);
  if (!range) return markdown;

  // Locate each blockquote block's [startLine, endLineExclusive]
  const blocks: Array<{ start: number; end: number; text: string }> = [];
  let blockStart = -1;
  let current: string[] = [];
  const flush = (endIdx: number): void => {
    if (blockStart === -1) return;
    const text = current.join(" ").replace(/\s+/g, " ").trim();
    if (text) blocks.push({ start: blockStart, end: endIdx, text });
    blockStart = -1;
    current = [];
  };

  for (let i = range.headingLine + 1; i < range.endLine; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith(">")) {
      if (blockStart === -1) blockStart = i;
      const piece = trimmed.replace(/^>\s?/, "").trim();
      if (piece) current.push(piece);
    } else {
      flush(i);
    }
  }
  flush(range.endLine);

  if (index >= blocks.length) return markdown;
  const remaining = blocks.filter((_, idx) => idx !== index);

  const beforeHeading = lines.slice(0, range.headingLine);
  const afterSection = lines.slice(range.endLine);

  if (remaining.length === 0) {
    // Drop the entire empty Quotes section cleanly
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
  for (let i = 0; i < remaining.length; i++) {
    rebuiltSection.push(`> ${remaining[i].text}`);
    if (i < remaining.length - 1) rebuiltSection.push("");
  }

  const out = [
    ...beforeHeading,
    ...rebuiltSection,
    ...(afterSection.length > 0 ? ["", ...afterSection] : [""]),
  ].join("\n");
  return out.replace(/\n{3,}/g, "\n\n");
}
