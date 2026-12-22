/**
 * Pure Obsidian Bases-style filter engine supporting All / Any / None
 * conjunctions across Tags, Category, Status, Title, Source, Author, Notes,
 * and Quotes for both Table and Wall views.
 */

import { readStatus } from "./reading";
import { NOTE_KEY, domainOf } from "./scan";
import type { TileModel } from "./tile";

export type BasesConjunction = "all" | "any" | "none";

export type BasesField =
  | "tags"
  | "category"
  | "status"
  | "title"
  | "source"
  | "author"
  | "notes"
  | "quotes";

export type BasesOperator =
  | "contains"
  | "not-contains"
  | "is"
  | "is-not"
  | "starts-with"
  | "ends-with"
  | "is-empty"
  | "is-not-empty";

export interface BasesFilterRule {
  id: string;
  field: BasesField;
  op: BasesOperator;
  value: string;
}

export interface BasesFilterGroup {
  match: BasesConjunction;
  rules: BasesFilterRule[];
}

/** A category by its key, which is "" for the inbox, and a subcategory or "". */
export interface ViewPlace {
  grid: string;
  folder: string;
}

export interface SavedBasesView {
  id: string;
  name: string;
  filter: BasesFilterGroup;
  /** The category the view was made in. Absent for the whole library. */
  place?: ViewPlace;
}

export const BASES_FIELD_DEFS: ReadonlyArray<{ id: BasesField; label: string }> = [
  { id: "tags", label: "Tags" },
  { id: "category", label: "Category" },
  { id: "status", label: "Status" },
  { id: "title", label: "Title" },
  { id: "source", label: "Source" },
  { id: "author", label: "Author" },
  { id: "notes", label: "Notes" },
  { id: "quotes", label: "Quotes" },
];

export const BASES_OPERATOR_LABELS: Record<BasesOperator, string> = {
  contains: "contains",
  "not-contains": "does not contain",
  is: "is",
  "is-not": "is not",
  "starts-with": "starts with",
  "ends-with": "ends with",
  "is-empty": "is empty",
  "is-not-empty": "is not empty",
};

export const BASES_CONJUNCTION_LABELS: Record<BasesConjunction, string> = {
  all: "All of the following are true",
  any: "Any of the following are true",
  none: "None of the following are true",
};

export const BASES_ROW_PREFIX: Record<BasesConjunction, string> = {
  all: "and",
  any: "or",
  none: "nor",
};

export const BASES_STATUS_CHOICES: ReadonlyArray<{ id: string; label: string }> = [
  { id: "none", label: "None" },
  { id: "unread", label: "Unread" },
  { id: "reading", label: "Reading" },
  { id: "seen", label: "Seen" },
  { id: "done", label: "Done" },
  { id: "reference", label: "Reference" },
];

let nextRuleSeq = 1;

export function createBasesRule(
  field: BasesField = "tags",
  op?: BasesOperator,
  value = ""
): BasesFilterRule {
  const validOps = operatorsForField(field);
  const chosenOp = op && validOps.includes(op) ? op : validOps[0];
  return { id: `bf-${nextRuleSeq++}`, field, op: chosenOp, value };
}

export function emptyBasesFilter(): BasesFilterGroup {
  return { match: "all", rules: [] };
}

export function operatorsForField(field: BasesField): BasesOperator[] {
  switch (field) {
    case "tags":
      return ["contains", "not-contains", "is-empty", "is-not-empty"];
    case "status":
      return ["is", "is-not", "is-empty", "is-not-empty"];
    case "category":
      return ["is", "is-not", "contains", "not-contains", "is-empty", "is-not-empty"];
    case "title":
    case "source":
    case "author":
    case "notes":
    case "quotes":
      return [
        "contains",
        "not-contains",
        "is",
        "is-not",
        "starts-with",
        "ends-with",
        "is-empty",
        "is-not-empty",
      ];
  }
}

export function operatorNeedsValue(op: BasesOperator): boolean {
  return op !== "is-empty" && op !== "is-not-empty";
}

export function isRuleActive(rule: BasesFilterRule): boolean {
  if (!operatorNeedsValue(rule.op)) return true;
  return rule.value.trim().length > 0;
}

export function activeBasesRuleCount(group: BasesFilterGroup): number {
  return group.rules.filter(isRuleActive).length;
}

export function isBasesFilterEmpty(group: BasesFilterGroup): boolean {
  return activeBasesRuleCount(group) === 0;
}

/** All a rule reads of a tile, so a count over the library needs no tiles. */
type Clipped = Pick<TileModel, "record">;

function tileTags(tile: Clipped): string[] {
  const raw = [...(tile.record.properties.tags ?? []), ...tile.record.categories];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const t of raw) {
    const clean = t.trim().replace(/^#/, "");
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function tileCategoryPath(tile: Clipped, homeGridName: string): string {
  const g = tile.record.grid || "";
  const f = tile.record.folder || "";
  if (g && f) return `${g} / ${f}`;
  if (g) return g;
  if (f) return f;
  return homeGridName || "";
}

function tileNotesText(tile: Clipped): string[] {
  const out: string[] = [];
  for (const n of tile.record.itemNotes ?? []) {
    if (n.trim()) out.push(n.trim());
  }
  const legacy = (tile.record.properties[NOTE_KEY] ?? []).join(" ").trim();
  if (legacy) out.push(legacy);
  return out;
}

function tileQuotesText(tile: Clipped): string[] {
  const out: string[] = [];
  const entries: ReadonlyArray<{ text: string; note?: string }> =
    tile.record.quoteEntries ?? (tile.record.quotes ?? []).map((text) => ({ text }));
  for (const q of entries) {
    if (q.text.trim()) out.push(q.text.trim());
    if (q.note && q.note.trim()) out.push(q.note.trim());
  }
  return out;
}

function matchesRule(tile: Clipped, rule: BasesFilterRule, homeGridName: string): boolean {
  const needle = rule.value.trim().replace(/^#/, "").toLowerCase();

  switch (rule.field) {
    case "tags": {
      const tags = tileTags(tile);
      if (rule.op === "is-empty") return tags.length === 0;
      if (rule.op === "is-not-empty") return tags.length > 0;
      if (!needle) return true;
      const has = tags.some((t) => {
        const lower = t.toLowerCase();
        return lower === needle || lower.includes(needle);
      });
      return rule.op === "contains" ? has : !has;
    }

    case "status": {
      const st = readStatus(tile.record);
      if (rule.op === "is-empty") return st === "none";
      if (rule.op === "is-not-empty") return st !== "none";
      if (!needle) return true;
      const eq = st.toLowerCase() === needle;
      return rule.op === "is" ? eq : !eq;
    }

    case "category": {
      const hasExplicit = Boolean(tile.record.grid || tile.record.folder);
      const cat = tileCategoryPath(tile, homeGridName);
      if (rule.op === "is-empty") return !hasExplicit;
      if (rule.op === "is-not-empty") return hasExplicit;
      if (!needle) return true;
      const lower = cat.toLowerCase();
      const rootLower = (tile.record.grid || homeGridName || "").toLowerCase();
      if (rule.op === "is") return lower === needle || rootLower === needle;
      if (rule.op === "is-not") return lower !== needle && rootLower !== needle;
      if (rule.op === "contains") return lower.includes(needle);
      if (rule.op === "not-contains") return !lower.includes(needle);
      return true;
    }

    case "title":
    case "source":
    case "author":
    case "notes":
    case "quotes": {
      let values: string[];
      if (rule.field === "title") {
        values = tile.record.title ? [tile.record.title] : [];
      } else if (rule.field === "source") {
        const dom = domainOf(tile.record.source);
        values = [dom, tile.record.source].filter(Boolean);
      } else if (rule.field === "author") {
        values = (tile.record.properties.author ?? []).map((a) => a.trim()).filter(Boolean);
      } else if (rule.field === "notes") {
        values = tileNotesText(tile);
      } else {
        values = tileQuotesText(tile);
      }

      if (rule.op === "is-empty") return values.length === 0;
      if (rule.op === "is-not-empty") return values.length > 0;
      if (!needle) return true;

      const lowered = values.map((v) => v.toLowerCase());
      switch (rule.op) {
        case "contains":
          return lowered.some((v) => v.includes(needle));
        case "not-contains":
          return lowered.every((v) => !v.includes(needle));
        case "is":
          return lowered.some((v) => v === needle);
        case "is-not":
          return lowered.every((v) => v !== needle);
        case "starts-with":
          return lowered.some((v) => v.startsWith(needle));
        case "ends-with":
          return lowered.some((v) => v.endsWith(needle));
      }
    }
  }
}

/** Evaluates a BasesFilterGroup against one clipping tile. */
export function matchesBasesFilter(
  tile: Clipped,
  group: BasesFilterGroup,
  homeGridName = "Inbox"
): boolean {
  const active = group.rules.filter(isRuleActive);
  if (active.length === 0) return true;
  if (group.match === "all") {
    return active.every((rule) => matchesRule(tile, rule, homeGridName));
  }
  if (group.match === "any") {
    return active.some((rule) => matchesRule(tile, rule, homeGridName));
  }
  // "none": true when none of the active rules match.
  return active.every((rule) => !matchesRule(tile, rule, homeGridName));
}

/** Collects sorted unique suggestions for a Bases filter field from the current library tiles. */
export function collectBasesFieldValues(
  tiles: readonly TileModel[],
  field: BasesField,
  homeGridName = "Inbox",
  extraCategories: readonly string[] = []
): string[] {
  const seen = new Map<string, string>();
  const add = (raw: string): void => {
    const clean = raw.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) seen.set(key, clean);
  };

  if (field === "category") {
    for (const c of extraCategories) add(c);
  }

  for (const tile of tiles) {
    if (field === "tags") {
      for (const t of tileTags(tile)) add(t);
    } else if (field === "category") {
      const cat = tileCategoryPath(tile, homeGridName);
      if (cat) add(cat);
      if (tile.record.grid) add(tile.record.grid);
    } else if (field === "source") {
      const dom = domainOf(tile.record.source);
      if (dom) add(dom);
    } else if (field === "author") {
      for (const a of tile.record.properties.author ?? []) add(a);
    }
  }

  return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}
