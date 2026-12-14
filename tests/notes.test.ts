import { describe, expect, it } from "vitest";
import {
  appendNoteToMarkdown,
  extractNotesFromMarkdown,
  removeNoteFromMarkdown,
  updateNoteInMarkdown,
} from "../src/core/notes";
import {
  WEB_HIGHLIGHT_MSG_PREFIX,
  parseWebHighlightMessage,
} from "../src/core/web-highlights";

describe("standalone item notes markdown store", () => {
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
