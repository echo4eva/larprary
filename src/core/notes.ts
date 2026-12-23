/**
 * Pure Markdown parser and writer for multiple standalone notes stored under
 * `## Notes` inside a Library clipping note.
 *
 * Each note is stored as a Markdown bullet item (`- ...`) with an optional
 * invisible timestamp comment (`<!-- ts:1734158000000 -->`) so standalone
 * notes and highlights interleave accurately in recency order.
 */

export interface NoteEntry {
  text: string;
  createdAt?: number;
}

const TS_COMMENT_RE = /\s*<!--\s*ts:(\d+)\s*-->\s*$/i;
const NOTES_HEADING_RE = /^##\s+Notes\s*$/im;
const NEXT_SECTION_RE = /^(?:##\s+|<!--\s*library-offline-copy-start\s*-->)/i;
const OFFLINE_MARKER = "<!-- library-offline-copy-start -->";

function findNotesRange(lines: string[]): { headingLine: number; endLine: number } | null {
  let headingLine = -1;
  for (let i = 0; i < lines.length; i++) {
    if (NOTES_HEADING_RE.test(lines[i])) {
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

/** Normalizes a standalone note entry (preserves single-paragraph readability). */
export function normalizeItemNote(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function formatNoteLine(entry: NoteEntry): string {
  const clean = normalizeItemNote(entry.text);
  const tsTag =
    typeof entry.createdAt === "number" && Number.isFinite(entry.createdAt) && entry.createdAt > 0
      ? ` <!-- ts:${Math.round(entry.createdAt)} -->`
      : "";
  return `- ${clean}${tsTag}`;
}

/** Extracts all standalone note entries (text + optional createdAt) from `## Notes`. */
export function extractNoteEntriesFromMarkdown(markdown: string): NoteEntry[] {
  if (!markdown) return [];
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const range = findNotesRange(lines);
  if (!range) return [];

  const notes: NoteEntry[] = [];
  let current: string[] = [];
  const flush = (): void => {
    if (current.length === 0) return;
    let joined = current.join(" ").replace(/\s+/g, " ").trim();
    let createdAt: number | undefined;
    const match = TS_COMMENT_RE.exec(joined);
    if (match) {
      const num = Number(match[1]);
      if (Number.isFinite(num) && num > 0) createdAt = Math.round(num);
      joined = joined.slice(0, match.index).trim();
    }
    if (joined) {
      const entry: NoteEntry = { text: joined };
      if (createdAt !== undefined) entry.createdAt = createdAt;
      notes.push(entry);
    }
    current = [];
  };

  for (let i = range.headingLine + 1; i < range.endLine; i++) {
    const trimmed = lines[i].trim();
    if (trimmed === "") {
      flush();
    } else if (/^[-*]\s+/.test(trimmed)) {
      flush();
      const piece = trimmed.replace(/^[-*]\s+/, "").trim();
      if (piece) current.push(piece);
    } else {
      current.push(trimmed);
    }
  }
  flush();
  return notes;
}

/** Extracts plain standalone note texts from the `## Notes` section of a Markdown note. */
export function extractNotesFromMarkdown(markdown: string): string[] {
  return extractNoteEntriesFromMarkdown(markdown).map((entry) => entry.text);
}

function writeNotesSection(markdown: string, entries: NoteEntry[]): string {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const range = findNotesRange(lines);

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

  const rebuiltSection: string[] = ["## Notes", ""];
  for (let i = 0; i < entries.length; i++) {
    rebuiltSection.push(formatNoteLine(entries[i]));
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

/** Appends a standalone note under `## Notes`, creating the section if absent. */
export function appendNoteToMarkdown(markdown: string, rawNote: string, createdAt?: number): string {
  const clean = normalizeItemNote(rawNote);
  if (!clean) return markdown;
  const entries = extractNoteEntriesFromMarkdown(markdown);
  const next: NoteEntry = { text: clean };
  if (typeof createdAt === "number" && Number.isFinite(createdAt) && createdAt > 0) {
    next.createdAt = Math.round(createdAt);
  }
  entries.push(next);
  return writeNotesSection(markdown, entries);
}

/** Updates the standalone note at `index` (0-based), preserving its timestamp. Empty text removes it. */
export function updateNoteInMarkdown(markdown: string, index: number, rawNote: string): string {
  if (index < 0) return markdown;
  const entries = extractNoteEntriesFromMarkdown(markdown);
  if (index >= entries.length) return markdown;
  const clean = normalizeItemNote(rawNote);
  if (!clean) {
    return writeNotesSection(
      markdown,
      entries.filter((_, idx) => idx !== index)
    );
  }
  entries[index] = { ...entries[index], text: clean };
  return writeNotesSection(markdown, entries);
}

/** Puts a removed note back at `index`, or last where the list is shorter now. */
export function insertNoteInMarkdown(markdown: string, index: number, entry: NoteEntry): string {
  const entries = extractNoteEntriesFromMarkdown(markdown);
  entries.splice(index, 0, entry);
  return writeNotesSection(markdown, entries);
}

/** Removes the standalone note at `index` (0-based) and cleans up empty `## Notes`. */
export function removeNoteFromMarkdown(markdown: string, index: number): string {
  if (index < 0) return markdown;
  const entries = extractNoteEntriesFromMarkdown(markdown);
  if (index >= entries.length) return markdown;
  return writeNotesSection(
    markdown,
    entries.filter((_, idx) => idx !== index)
  );
}
