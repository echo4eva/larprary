import { describe, expect, it } from "vitest";
import {
  activeBasesRuleCount,
  collectBasesFieldValues,
  createBasesRule,
  emptyBasesFilter,
  isBasesFilterEmpty,
  matchesBasesFilter,
  operatorsForField,
  type BasesFilterGroup,
} from "../src/core/bases-filter";
import type { ClippingRecord } from "../src/core/scan";
import type { TileModel } from "../src/core/tile";

function makeTile(partial: Partial<ClippingRecord> & { path: string }): TileModel {
  const record: ClippingRecord = {
    path: partial.path,
    title: partial.title ?? "Untitled",
    source: partial.source ?? "",
    description: partial.description ?? "",
    media: partial.media ?? [],
    categories: partial.categories ?? [],
    properties: partial.properties ?? {},
    grid: partial.grid ?? "",
    folder: partial.folder ?? "",
    created: partial.created ?? "",
    cover: partial.cover ?? "",
    excerpt: partial.excerpt ?? "",
    haystack: partial.haystack ?? "",
    quotes: partial.quotes,
    quoteEntries: partial.quoteEntries,
    itemNotes: partial.itemNotes,
  };
  return {
    id: record.path,
    record,
    posterPath: "",
    filePath: "",
    remote: false,
    kind: "note",
    animated: false,
    width: 4,
    height: 3,
    provisional: true,
    signature: record.path,
  };
}

describe("bases-filter", () => {
  const essay = makeTile({
    path: "Clippings/essay.md",
    title: "Writing to Think",
    source: "https://paulgraham.com/writing.html",
    grid: "Essays",
    folder: "Craft",
    properties: {
      tags: ["writing", "thinking"],
      author: ["Paul Graham"],
      status: ["reading"],
      progress: ["40"],
    },
    quoteEntries: [{ text: "I write to know.", note: "Core thesis" }],
    itemNotes: ["Revisit before drafting"],
  });

  const tweet = makeTile({
    path: "Clippings/tweet.md",
    title: "Quick UI detail",
    source: "https://x.com/designer/status/123",
    grid: "Design",
    properties: {
      tags: ["ui"],
      status: ["seen"],
    },
  });

  const unfiled = makeTile({
    path: "Clippings/raw.md",
    title: "Untagged note",
    source: "https://example.org/raw",
    properties: {},
  });

  it("treats empty or blank-value filters as matching everything", () => {
    const empty = emptyBasesFilter();
    expect(isBasesFilterEmpty(empty)).toBe(true);
    expect(matchesBasesFilter(essay, empty)).toBe(true);

    const draft: BasesFilterGroup = {
      match: "all",
      rules: [createBasesRule("tags", "contains", "   ")],
    };
    expect(activeBasesRuleCount(draft)).toBe(0);
    expect(matchesBasesFilter(unfiled, draft)).toBe(true);
  });

  it("filters by tags with or without leading # and supports is-empty / is-not-empty", () => {
    const withHash: BasesFilterGroup = {
      match: "all",
      rules: [createBasesRule("tags", "contains", "#writing")],
    };
    expect(matchesBasesFilter(essay, withHash)).toBe(true);
    expect(matchesBasesFilter(tweet, withHash)).toBe(false);

    const notTag: BasesFilterGroup = {
      match: "all",
      rules: [createBasesRule("tags", "not-contains", "ui")],
    };
    expect(matchesBasesFilter(essay, notTag)).toBe(true);
    expect(matchesBasesFilter(tweet, notTag)).toBe(false);

    const noTags: BasesFilterGroup = {
      match: "all",
      rules: [createBasesRule("tags", "is-empty")],
    };
    expect(activeBasesRuleCount(noTags)).toBe(1);
    expect(matchesBasesFilter(unfiled, noTags)).toBe(true);
    expect(matchesBasesFilter(essay, noTags)).toBe(false);
  });

  it("filters by category (root and nested) and status", () => {
    const byRoot: BasesFilterGroup = {
      match: "all",
      rules: [createBasesRule("category", "is", "Essays")],
    };
    expect(matchesBasesFilter(essay, byRoot, "Inbox")).toBe(true);
    expect(matchesBasesFilter(tweet, byRoot, "Inbox")).toBe(false);

    const byNested: BasesFilterGroup = {
      match: "all",
      rules: [createBasesRule("category", "is", "Essays / Craft")],
    };
    expect(matchesBasesFilter(essay, byNested, "Inbox")).toBe(true);
    expect(matchesBasesFilter(unfiled, byNested, "Inbox")).toBe(false);

    const byStatus: BasesFilterGroup = {
      match: "all",
      rules: [createBasesRule("status", "is", "seen")],
    };
    expect(matchesBasesFilter(tweet, byStatus)).toBe(true);
    expect(matchesBasesFilter(essay, byStatus)).toBe(false);

    const noStatus: BasesFilterGroup = {
      match: "all",
      rules: [createBasesRule("status", "is-empty")],
    };
    expect(matchesBasesFilter(unfiled, noStatus)).toBe(true);
    expect(matchesBasesFilter(tweet, noStatus)).toBe(false);
  });

  it("supports All, Any, and None conjunctions across multiple rules", () => {
    const allGroup: BasesFilterGroup = {
      match: "all",
      rules: [
        createBasesRule("tags", "contains", "writing"),
        createBasesRule("category", "is", "Essays"),
      ],
    };
    expect(matchesBasesFilter(essay, allGroup)).toBe(true);
    expect(matchesBasesFilter(tweet, allGroup)).toBe(false);

    const anyGroup: BasesFilterGroup = {
      match: "any",
      rules: [
        createBasesRule("tags", "contains", "writing"),
        createBasesRule("status", "is", "seen"),
      ],
    };
    expect(matchesBasesFilter(essay, anyGroup)).toBe(true);
    expect(matchesBasesFilter(tweet, anyGroup)).toBe(true);
    expect(matchesBasesFilter(unfiled, anyGroup)).toBe(false);

    const noneGroup: BasesFilterGroup = {
      match: "none",
      rules: [
        createBasesRule("tags", "contains", "writing"),
        createBasesRule("status", "is", "seen"),
      ],
    };
    expect(matchesBasesFilter(essay, noneGroup)).toBe(false);
    expect(matchesBasesFilter(tweet, noneGroup)).toBe(false);
    expect(matchesBasesFilter(unfiled, noneGroup)).toBe(true);
  });

  it("filters by quotes, notes, source domain, and author", () => {
    expect(
      matchesBasesFilter(essay, {
        match: "all",
        rules: [createBasesRule("quotes", "contains", "thesis")],
      })
    ).toBe(true);
    expect(
      matchesBasesFilter(essay, {
        match: "all",
        rules: [createBasesRule("notes", "contains", "revisit")],
      })
    ).toBe(true);
    expect(
      matchesBasesFilter(tweet, {
        match: "all",
        rules: [createBasesRule("quotes", "is-empty")],
      })
    ).toBe(true);
    expect(
      matchesBasesFilter(essay, {
        match: "all",
        rules: [createBasesRule("source", "contains", "paulgraham.com")],
      })
    ).toBe(true);
    expect(
      matchesBasesFilter(essay, {
        match: "all",
        rules: [createBasesRule("author", "is", "Paul Graham")],
      })
    ).toBe(true);
  });

  it("collects sorted unique suggestions for tags, categories, source, and author", () => {
    const tiles = [essay, tweet, unfiled];
    expect(collectBasesFieldValues(tiles, "tags")).toEqual(["thinking", "ui", "writing"]);
    expect(collectBasesFieldValues(tiles, "category", "Inbox", ["Archive"])).toEqual([
      "Archive",
      "Design",
      "Essays",
      "Essays / Craft",
      "Inbox",
    ]);
    expect(collectBasesFieldValues(tiles, "source")).toEqual([
      "example.org",
      "paulgraham.com",
      "x.com",
    ]);
    expect(collectBasesFieldValues(tiles, "author")).toEqual(["Paul Graham"]);
    expect(operatorsForField("tags")).toContain("contains");
  });
});
