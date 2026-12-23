import { describe, expect, it } from "vitest";
import {
  DEFAULT_COLUMN_ORDER,
  filterByReadingStatus,
  formatShortDate,
  normalizeColumnOrder,
  readingCounts,
  reorderColumn,
  sortTableRows,
  listRowFacts,
  toTableRow,
  visibleTableColumns,
} from "../src/core/table";
import type { ClippingRecord } from "../src/core/scan";
import type { TileModel } from "../src/core/tile";

function tile(id: string, rec: Partial<ClippingRecord>, kind: TileModel["kind"] = "note"): TileModel {
  const record: ClippingRecord = {
    path: id,
    title: id,
    source: "https://example.com",
    description: "",
    categories: [],
    created: "2026-12-12",
    cover: "",
    grid: "",
    folder: "",
    media: [],
    excerpt: "",
    haystack: "",
    properties: {},
    ...rec,
  };
  return {
    id,
    record,
    posterPath: "",
    filePath: "",
    remote: false,
    kind,
    animated: false,
    width: 300,
    height: 200,
    provisional: false,
    signature: "",
  };
}

describe("Zotero compact table helpers", () => {
  it("formats short dates cleanly for current and previous years", () => {
    expect(formatShortDate("2026-12-12", 2026)).toBe("Dec 12");
    expect(formatShortDate("2025-03-04", 2026)).toBe("Mar 4, 2025");
  });

  it("sorts by progress, title, and created date and filters by status", () => {
    const rows = [
      toTableRow(tile("a", { title: "Beta", created: "2026-12-10", properties: { status: ["done"] } }), 2026),
      toTableRow(tile("b", { title: "Alpha", created: "2026-12-12", properties: { status: ["reading"], progress: ["45"] } }), 2026),
      toTableRow(tile("c", { title: "Gamma", created: "2026-12-08", properties: { status: ["unread"] } }), 2026),
    ];

    expect(sortTableRows(rows, "title", "asc").map((r) => r.title)).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(sortTableRows(rows, "progress", "asc").map((r) => r.status)).toEqual(["reading", "unread", "done"]);
    expect(sortTableRows(rows, "created", "desc").map((r) => r.id)).toEqual(["b", "a", "c"]);
    expect(filterByReadingStatus(rows, "reading").map((r) => r.id)).toEqual(["b"]);
    expect(readingCounts(rows)).toEqual({ none: 0, unread: 1, reading: 1, seen: 0, done: 1, reference: 0 });
  });

  it("writes a list row's second line from the columns that are on, in their order", () => {
    const row = toTableRow(
      tile("a", { source: "https://example.com/a", properties: { tags: ["one", "#two"], author: ["Grace"] } }),
      2026
    );
    expect(listRowFacts(row, ["title", "author", "source", "tags", "note", "progress", "added"])).toEqual([
      "Grace",
      "example.com",
      "#one #two",
    ]);
    expect(listRowFacts(row, ["title", "category"])).toEqual(["Inbox"]);
  });

  it("projects and sorts optional note, category, and author columns", () => {
    const rows = [
      toTableRow(
        tile("a", {
          title: "One",
          grid: "Research",
          folder: "Papers",
          properties: { note: ["Zebra note"], author: ["Grace"] },
        }),
        2026
      ),
      toTableRow(
        tile("b", {
          title: "Two",
          grid: "Books",
          properties: { note: ["Alpha note"], author: ["Ada"] },
        }),
        2026
      ),
    ];

    expect(rows[0].note).toBe("Zebra note");
    expect(rows[0].category).toBe("Research / Papers");
    expect(rows[0].author).toBe("Grace");
    expect(sortTableRows(rows, "note", "asc").map((r) => r.id)).toEqual(["b", "a"]);
    expect(sortTableRows(rows, "category", "asc").map((r) => r.id)).toEqual(["b", "a"]);
    expect(sortTableRows(rows, "author", "asc").map((r) => r.id)).toEqual(["b", "a"]);
  });

  it("reorders and filters visible table columns cleanly", () => {
    const moved = reorderColumn(DEFAULT_COLUMN_ORDER, "progress", "title", "before");
    expect(moved[0]).toBe("progress");
    expect(moved[1]).toBe("title");

    const movedAfter = reorderColumn(moved, "added", "title", "after");
    expect(movedAfter.indexOf("added")).toBe(movedAfter.indexOf("title") + 1);

    const visible = visibleTableColumns(movedAfter, ["progress", "added", "note"]);
    expect(visible).toEqual(["progress", "title", "added", "note"]);

    expect(normalizeColumnOrder(["source", "unknown", "source"]).slice(0, 2)).toEqual([
      "source",
      "title",
    ]);
  });
});
