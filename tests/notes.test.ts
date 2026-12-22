import { describe, expect, it } from "vitest";
import {
  buildAnnotationStream,
  clampWebViewerSidebarWidth,
  formatAnnotationTime,
} from "../src/core/annotations";
import {
  appendNoteToMarkdown,
  extractNoteEntriesFromMarkdown,
  extractNotesFromMarkdown,
  insertNoteInMarkdown,
  removeNoteFromMarkdown,
  updateNoteInMarkdown,
} from "../src/core/notes";
import { appendQuoteToMarkdown, extractQuoteEntriesFromMarkdown } from "../src/core/quotes";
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
