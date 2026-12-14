/**
 * Pure Markdown parser and writer for multiple standalone notes stored under
 * `## Notes` inside a Library clipping note.
 *
 * Each note is stored as a Markdown bullet item (`- ...`) separated by a blank
 * line so notes stay clean, human-readable Markdown and sync seamlessly via
 * Obsidian Sync without colliding with frontmatter `note:` or `## Quotes`.
 */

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

/** Extracts all standalone notes from the `## Notes` section of a Markdown note. */
export function extractNotesFromMarkdown(markdown: string): string[] {
  if (!markdown) return [];
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const range = findNotesRange(lines);
  if (!range) return [];

  const notes: string[] = [];
  let current: string[] = [];
  const flush = (): void => {
    if (current.length === 0) return;
    const text = current.join(" ").replace(/\s+/g, " ").trim();
    if (text) notes.push(text);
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

function writeNotesSection(markdown: string, notes: string[]): string {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const range = findNotesRange(lines);

  if (notes.length === 0) {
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
  for (let i = 0; i < notes.length; i++) {
    rebuiltSection.push(`- ${normalizeItemNote(notes[i])}`);
    if (i < notes.length - 1) rebuiltSection.push("");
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
export function appendNoteToMarkdown(markdown: string, rawNote: string): string {
  const clean = normalizeItemNote(rawNote);
  if (!clean) return markdown;
  const notes = extractNotesFromMarkdown(markdown);
  notes.push(clean);
  return writeNotesSection(markdown, notes);
}

/** Updates the standalone note at `index` (0-based). Empty text removes it. */
export function updateNoteInMarkdown(markdown: string, index: number, rawNote: string): string {
  if (index < 0) return markdown;
  const notes = extractNotesFromMarkdown(markdown);
  if (index >= notes.length) return markdown;
  const clean = normalizeItemNote(rawNote);
  if (!clean) {
    return writeNotesSection(
      markdown,
      notes.filter((_, idx) => idx !== index)
    );
  }
  notes[index] = clean;
  return writeNotesSection(markdown, notes);
}

/** Removes the standalone note at `index` (0-based) and cleans up empty `## Notes`. */
export function removeNoteFromMarkdown(markdown: string, index: number): string {
  if (index < 0) return markdown;
  const notes = extractNotesFromMarkdown(markdown);
  if (index >= notes.length) return markdown;
  return writeNotesSection(
    markdown,
    notes.filter((_, idx) => idx !== index)
  );
}
