import { describe, expect, it } from "vitest";
import {
  buildAnnotationStream,
  clampWebViewerSidebarWidth,
  editNoteInMarkdown,
  editQuoteInMarkdown,
  formatAnnotationTime,
  locateEntry,
} from "../src/core/annotations";
import {
  appendNoteToMarkdown,
  extractNoteEntriesFromMarkdown,
  extractNotesFromMarkdown,
  insertNoteInMarkdown,
  removeNoteFromMarkdown,
  updateNoteInMarkdown,
} from "../src/core/notes";
import {
  appendQuoteToMarkdown,
  extractQuoteEntriesFromMarkdown,
  insertQuoteInMarkdown,
  removeQuoteFromMarkdown,
} from "../src/core/quotes";
import {
  WEB_HIGHLIGHT_MSG_PREFIX,
  parseWebHighlightMessage,
} from "../src/core/web-highlights";

describe("standalone item notes markdown store", () => {
  it("puts a removed note back where it was, with its date", () => {
    let md = "---\ntitle: T\n---\n";
    ["One", "Two", "Three"].forEach((text, i) => {
      md = appendNoteToMarkdown(md, text, 1734158000000 + i);
    });
    const entry = extractNoteEntriesFromMarkdown(md)[1];
    expect(insertNoteInMarkdown(removeNoteFromMarkdown(md, 1), 1, entry)).toBe(md);
  });

  it("puts a note back at the end of a list that has become shorter, and into one that is gone", () => {
    const two = appendNoteToMarkdown("---\ntitle: T\n---\n", "Left");
    expect(extractNotesFromMarkdown(insertNoteInMarkdown(two, 5, { text: "Back" }))).toEqual([
      "Left",
      "Back",
    ]);
    const none = removeNoteFromMarkdown(two, 0);
    expect(extractNotesFromMarkdown(insertNoteInMarkdown(none, 0, { text: "Back" }))).toEqual(["Back"]);
  });

  it("appends, updates, and removes multiple notes under ## Notes without disturbing ## Quotes or offline copy", () => {
    const base = `---
title: Deep Reading
---

## Quotes

> Highlighted sentence.

<!-- library-offline-copy-start -->
## Offline copy

- Bullet inside article body
<!-- library-offline-copy-end -->
`;
    const n1 = appendNoteToMarkdown(base, "First thought about this piece.");
    const n2 = appendNoteToMarkdown(n1, "Follow up on the citation in section 3.");

    expect(extractNotesFromMarkdown(n2)).toEqual([
      "First thought about this piece.",
      "Follow up on the citation in section 3.",
    ]);
    expect(n2.indexOf("## Notes")).toBeLessThan(n2.indexOf("<!-- library-offline-copy-start -->"));

    const edited = updateNoteInMarkdown(n2, 0, "Updated first thought.");
    expect(extractNotesFromMarkdown(edited)).toEqual([
      "Updated first thought.",
      "Follow up on the citation in section 3.",
    ]);

    const afterOne = removeNoteFromMarkdown(edited, 1);
    expect(extractNotesFromMarkdown(afterOne)).toEqual(["Updated first thought."]);

    const empty = removeNoteFromMarkdown(afterOne, 0);
    expect(extractNotesFromMarkdown(empty)).toEqual([]);
    expect(empty).not.toContain("## Notes");
    expect(empty).toContain("## Quotes");
  });
});

describe("undoing a removal", () => {
  const saved = [
    { text: "First", createdAt: 1000 },
    { text: "Second\nline", createdAt: 2000 },
    { text: "Third", createdAt: 3000 },
  ];
  const note = saved.reduce(
    (md, entry, index) => insertNoteInMarkdown(md, index, entry),
    "---\ntitle: A\n---\n\nBody text.\n"
  );

  it.each([0, 1, 2])("puts note %i back where it was", (index) => {
    expect(insertNoteInMarkdown(removeNoteFromMarkdown(note, index), index, saved[index])).toBe(note);
  });

  it("puts the only note back after its section is gone", () => {
    const one = insertNoteInMarkdown("Body text.\n", 0, saved[0]);
    const back = insertNoteInMarkdown(removeNoteFromMarkdown(one, 0), 0, saved[0]);
    expect(extractNoteEntriesFromMarkdown(back)).toEqual([saved[0]]);
  });

  it("keeps a quote's colour, note and date", () => {
    const quote = { text: "Said", color: "green" as const, note: "Why", createdAt: 1000 };
    const md = appendQuoteToMarkdown(
      insertQuoteInMarkdown("Body text.\n", 0, quote),
      "Later",
      undefined,
      undefined,
      2000
    );
    const back = insertQuoteInMarkdown(removeQuoteFromMarkdown(md, 0), 0, quote);
    expect(back).toBe(md);
    expect(extractQuoteEntriesFromMarkdown(back)[0]).toMatchObject(quote);
  });
});

describe("finding an entry again after the list changed", () => {
  const a = { text: "A", createdAt: 1 };
  const b = { text: "B", createdAt: 2 };

  it("follows an entry that moved", () => {
    expect(locateEntry([a, b], b, 0)).toBe(1);
  });

  it("answers -1 for one that is gone, never its neighbour", () => {
    expect(locateEntry([a], b, 0)).toBe(-1);
  });

  it("keeps to the place shown when two are the same", () => {
    expect(locateEntry([a, a], a, 1)).toBe(1);
  });

  it("rewrites the note a card holds, not the one now in its place", () => {
    const md = "## Notes\n\n- From elsewhere <!-- ts:3 -->\n\n- Mine <!-- ts:4 -->\n";
    const out = editNoteInMarkdown(md, { text: "Mine", createdAt: 4, index: 0 }, "Mine, longer", 9);
    expect(extractNoteEntriesFromMarkdown(out)).toEqual([
      { text: "From elsewhere", createdAt: 3 },
      { text: "Mine, longer", createdAt: 4 },
    ]);
  });

  it("keeps the words of a note that went as a new one", () => {
    const md = "## Notes\n\n- From elsewhere <!-- ts:3 -->\n";
    const out = editNoteInMarkdown(md, { text: "Mine", createdAt: 4, index: 0 }, "Mine, longer", 9);
    expect(extractNoteEntriesFromMarkdown(out)).toEqual([
      { text: "From elsewhere", createdAt: 3 },
      { text: "Mine, longer", createdAt: 9 },
    ]);
  });

  it("leaves the other quotes alone when the one a card holds is gone", () => {
    const md = "## Quotes\n\n> Another <!-- ts:3 -->\n";
    const gone = { text: "Gone", createdAt: 4, index: 0 };
    expect(editQuoteInMarkdown(md, gone, { color: "red" }, 9)).toBe(md);
    const out = editQuoteInMarkdown(md, gone, { note: "About it" }, 9);
    expect(extractQuoteEntriesFromMarkdown(out)).toEqual([{ text: "Another", createdAt: 3 }]);
    expect(extractNoteEntriesFromMarkdown(out)).toEqual([{ text: "About it", createdAt: 9 }]);
  });
});

describe("web highlight guest-to-host message parsing", () => {
  it("parses highlight, update, remove, and copy payloads cleanly and ignores unrelated logs", () => {
    expect(parseWebHighlightMessage("normal console log")).toBeNull();
    expect(
      parseWebHighlightMessage(
        `${WEB_HIGHLIGHT_MSG_PREFIX}${JSON.stringify({
          type: "highlight",
          text: "Selected quote",
          color: "yellow",
          note: "Great point",
        })}`
      )
    ).toEqual({
      type: "highlight",
      text: "Selected quote",
      color: "yellow",
      note: "Great point",
    });
    expect(
      parseWebHighlightMessage(
        `${WEB_HIGHLIGHT_MSG_PREFIX}${JSON.stringify({
          type: "update",
          idx: 2,
          color: "green",
        })}`
      )
    ).toEqual({ type: "update", idx: 2, color: "green", note: undefined });
    expect(
      parseWebHighlightMessage(
        `${WEB_HIGHLIGHT_MSG_PREFIX}${JSON.stringify({ type: "remove", idx: 1 })}`
      )
    ).toEqual({ type: "remove", idx: 1 });
  });
});

describe("unified chronological annotation stack", () => {
  it("interleaves quotes and notes by recency and flips cleanly between newest-first and oldest-first", () => {
    let md = "---\ntitle: Stack\n---\n";
    md = appendQuoteToMarkdown(md, "First highlight", "yellow", "Quote note", 1000);
    md = appendNoteToMarkdown(md, "Middle reflection", 2000);
    md = appendQuoteToMarkdown(md, "Latest highlight", "green", "", 3000);

    const quotes = extractQuoteEntriesFromMarkdown(md);
    const notes = extractNoteEntriesFromMarkdown(md);

    const newest = buildAnnotationStream(quotes, notes, {
      order: "newest",
      filter: "all",
      colorFilter: "all",
      query: "",
    });
    expect(newest.map((x) => x.entry.text)).toEqual([
      "Latest highlight",
      "Middle reflection",
      "First highlight",
    ]);

    const oldest = buildAnnotationStream(quotes, notes, {
      order: "oldest",
      filter: "all",
      colorFilter: "all",
      query: "",
    });
    expect(oldest.map((x) => x.entry.text)).toEqual([
      "First highlight",
      "Middle reflection",
      "Latest highlight",
    ]);

    expect(
      buildAnnotationStream(quotes, notes, {
        order: "newest",
        filter: "quotes",
        colorFilter: "all",
        query: "",
      }).map((x) => x.entry.text)
    ).toEqual(["Latest highlight", "First highlight"]);

    expect(
      buildAnnotationStream(quotes, notes, {
        order: "newest",
        filter: "notes",
        colorFilter: "all",
        query: "",
      }).map((x) => x.entry.text)
    ).toEqual(["Middle reflection"]);

    expect(
      buildAnnotationStream(quotes, notes, {
        order: "newest",
        filter: "with-notes",
        colorFilter: "all",
        query: "",
      }).map((x) => x.entry.text)
    ).toEqual(["First highlight"]);
  });

  it("formats annotation timestamps and clamps Web Viewer sidebar width", () => {
    const now = new Date(2026, 11, 13, 22, 40, 0).getTime();
    expect(formatAnnotationTime(undefined, now)).toBeNull();
    expect(formatAnnotationTime(now - 20_000, now)?.short).toBe("Just now");
    expect(formatAnnotationTime(now - 10 * 60_000, now)?.short).toBe("10m ago");
    expect(formatAnnotationTime(new Date(2026, 11, 13, 14, 5, 0).getTime(), now)?.short).toBe(
      "2:05 PM"
    );
    expect(clampWebViewerSidebarWidth(100)).toBe(256);
    expect(clampWebViewerSidebarWidth(900)).toBe(520);
    expect(clampWebViewerSidebarWidth(340)).toBe(340);
  });
});
