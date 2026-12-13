import { normalizeFolderPath } from "./note-links";
import type { NoteLinkEntry } from "./note-links";

export type NoteFilterMatch = "all" | "any";
export type NoteFilterField = "folder" | "domain" | "note" | "link" | "status";
export type NoteFilterOp = "is" | "is_not" | "contains" | "not_contains" | "starts_with";

export interface NoteFilterRule {
  id: string;
  field: NoteFilterField;
  op: NoteFilterOp;
  value: string;
}

export interface NoteFilterGroup {
  match: NoteFilterMatch;
  rules: NoteFilterRule[];
}

export const EMPTY_NOTE_FILTER: NoteFilterGroup = {
  match: "any",
  rules: [],
};

export const FIELD_LABELS: Record<NoteFilterField, string> = {
  folder: "Folder",
  domain: "Domain",
  note: "Note",
  link: "Title / URL",
  status: "Status",
};

export const OP_LABELS: Record<NoteFilterOp, string> = {
  is: "is",
  is_not: "is not",
  contains: "contains",
  not_contains: "does not contain",
  starts_with: "starts with",
};

export function opsForField(field: NoteFilterField): NoteFilterOp[] {
  if (field === "status") return ["is", "is_not"];
  return ["is", "is_not", "contains", "not_contains", "starts_with"];
}

export function activeRuleCount(group: NoteFilterGroup): number {
  return group.rules.filter((r) => r.value.trim().length > 0).length;
}

export function folderOfNotePath(notePath: string): string {
  const clean = notePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const slash = clean.lastIndexOf("/");
  return slash === -1 ? "" : clean.slice(0, slash);
}

function folderEqualsOrInside(noteFolder: string, target: string): boolean {
  const nf = normalizeFolderPath(noteFolder).toLowerCase();
  const tf = normalizeFolderPath(target).toLowerCase();
  if (!tf) return nf === "";
  return nf === tf || nf.startsWith(`${tf}/`);
}

function matchString(candidates: string[], op: NoteFilterOp, rawTarget: string): boolean {
  const target = rawTarget.trim().toLowerCase();
  if (!target) return true;
  const norm = candidates.map((c) => c.toLowerCase());
  switch (op) {
    case "is":
      return norm.some((c) => c === target);
    case "is_not":
      return norm.every((c) => c !== target);
    case "contains":
      return norm.some((c) => c.includes(target));
    case "not_contains":
      return norm.every((c) => !c.includes(target));
    case "starts_with":
      return norm.some((c) => c.startsWith(target));
  }
}

function matchRule(entry: NoteLinkEntry, rule: NoteFilterRule): boolean {
  const target = rule.value.trim();
  if (!target) return true;

  switch (rule.field) {
    case "folder": {
      const folders = entry.occurrences.map((o) => folderOfNotePath(o.notePath));
      if (rule.op === "is") return folders.some((f) => folderEqualsOrInside(f, target));
      if (rule.op === "is_not") return folders.every((f) => !folderEqualsOrInside(f, target));
      return matchString(folders, rule.op, normalizeFolderPath(target));
    }
    case "domain":
      return matchString([entry.domain], rule.op, target.replace(/^www\./i, ""));
    case "note": {
      const notes = entry.occurrences.flatMap((o) => [o.noteTitle, o.notePath]);
      return matchString(notes, rule.op, target);
    }
    case "link":
      return matchString([entry.title, entry.url], rule.op, target);
    case "status": {
      const st = entry.savedPath ? "saved" : "unsaved";
      return matchString([st], rule.op, target);
    }
  }
}

/** Evaluates a Bases-style filter group (`all` = AND, `any` = OR) against a note link entry. */
export function matchesNoteFilter(entry: NoteLinkEntry, group: NoteFilterGroup): boolean {
  const active = group.rules.filter((r) => r.value.trim().length > 0);
  if (active.length === 0) return true;
  if (group.match === "all") {
    return active.every((rule) => matchRule(entry, rule));
  }
  return active.some((rule) => matchRule(entry, rule));
}

/** Filters an entire list of NoteLinkEntry rows using a Bases-style filter group. */
export function filterNoteLinks(entries: NoteLinkEntry[], group: NoteFilterGroup): NoteLinkEntry[] {
  if (activeRuleCount(group) === 0) return entries;
  return entries.filter((entry) => matchesNoteFilter(entry, group));
}

/** Migrates legacy folder list into an equivalent Bases-style filter group. */
export function filterFromLegacyFolders(folders: string[]): NoteFilterGroup {
  const clean = folders.map(normalizeFolderPath).filter(Boolean);
  if (clean.length === 0) return { match: "any", rules: [] };
  return {
    match: "any",
    rules: clean.map((f, i) => ({
      id: `folder-${i}`,
      field: "folder",
      op: "is",
      value: f,
    })),
  };
}
