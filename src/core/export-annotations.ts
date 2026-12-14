/**
 * Pure Markdown formatter for exporting a clipping's quotes and standalone notes.
 * Supports both classic Markdown blockquotes and Obsidian callouts.
 */

import type { NoteEntry } from "./notes";
import type { QuoteEntry } from "./quotes";

export type AnnotationExportStyle = "blockquote" | "callout";

export interface ExportAnnotationsInput {
  title: string;
  source?: string;
  quotes: readonly QuoteEntry[];
  notes: readonly NoteEntry[];
  style?: AnnotationExportStyle;
  includeHeader?: boolean;
}

function indentBlockquote(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join("\n");
}

/** Formats quotes and notes from a single Library item as clean Markdown. */
export function formatItemAnnotationsMarkdown(input: ExportAnnotationsInput): string {
  const style: AnnotationExportStyle = input.style ?? "blockquote";
  const parts: string[] = [];

  if (input.includeHeader !== false) {
    const title = input.title.trim() || "Untitled";
    if (input.source && input.source.trim()) {
      parts.push(`## [${title}](${input.source.trim()})`);
    } else {
      parts.push(`## ${title}`);
    }
  }

  if (input.quotes.length > 0) {
    parts.push("### Quotes");
    for (const q of input.quotes) {
      const text = q.text.trim();
      if (!text) continue;
      if (style === "callout") {
        parts.push(`> [!quote]\n${indentBlockquote(text)}`);
      } else {
        parts.push(indentBlockquote(text));
      }
      if (q.note && q.note.trim()) {
        parts.push(`- ${q.note.trim()}`);
      }
    }
  }

  if (input.notes.length > 0) {
    parts.push("### Notes");
    for (const n of input.notes) {
      const text = n.text.trim();
      if (!text) continue;
      parts.push(`- ${text}`);
    }
  }

  return parts.join("\n\n").trim();
}
