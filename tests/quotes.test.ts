import { describe, expect, it } from "vitest";
import {
  appendQuoteToMarkdown,
  extractQuoteEntriesFromMarkdown,
  extractQuotesFromMarkdown,
  insertQuoteInMarkdown,
  removeQuoteFromMarkdown,
  updateQuoteInMarkdown,
} from "../src/core/quotes";
import {
  buildWebviewHighlightsScript,
  highlightTintsFromCssColor,
} from "../src/core/web-highlights";

describe("quotes markdown parser and writer", () => {
  it("puts a removed quote back where it was, with its color, note and date", () => {
    let md = appendQuoteToMarkdown("---\ntitle: T\n---\n", "One");
    md = appendQuoteToMarkdown(md, "Two", "yellow", "Why it matters", 1734158000000);
    md = appendQuoteToMarkdown(md, "Three");
    const entry = extractQuoteEntriesFromMarkdown(md)[1];
    expect(insertQuoteInMarkdown(removeQuoteFromMarkdown(md, 1), 1, entry)).toBe(md);
  });

  it("extracts multiple quotes under ## Quotes and ignores blockquotes outside it", () => {
    const md = `---
title: Calm Tools
---

> Intro blockquote outside Quotes section

## Quotes

> Good tools stay quiet until you reach for them.

> Capture should be one gesture
> and retrieval under a second.

<!-- library-offline-copy-start -->
## Offline copy

> Quote inside offline article body
`;
    expect(extractQuotesFromMarkdown(md)).toEqual([
      "Good tools stay quiet until you reach for them.",
      "Capture should be one gesture and retrieval under a second.",
    ]);
  });

  it("appends quotes before an existing offline copy section", () => {
    const md = `---
title: Calm Tools
---

<!-- library-offline-copy-start -->
## Offline copy

Article body here.
<!-- library-offline-copy-end -->
`;
    const first = appendQuoteToMarkdown(md, "First saved quote.");
    expect(extractQuotesFromMarkdown(first)).toEqual(["First saved quote."]);
    expect(first.indexOf("## Quotes")).toBeLessThan(first.indexOf("<!-- library-offline-copy-start -->"));

    const second = appendQuoteToMarkdown(first, "Second saved quote.");
    expect(extractQuotesFromMarkdown(second)).toEqual([
      "First saved quote.",
      "Second saved quote.",
    ]);
  });

  it("removes a quote by index and cleans up the heading when none remain", () => {
    const start = appendQuoteToMarkdown(
      appendQuoteToMarkdown("---\ntitle: Test\n---\n", "One"),
      "Two"
    );
    const afterFirst = removeQuoteFromMarkdown(start, 0);
    expect(extractQuotesFromMarkdown(afterFirst)).toEqual(["Two"]);
    expect(afterFirst).toContain("## Quotes");

    const afterLast = removeQuoteFromMarkdown(afterFirst, 0);
    expect(extractQuotesFromMarkdown(afterLast)).toEqual([]);
    expect(afterLast).not.toContain("## Quotes");
  });

  it("round-trips highlight colors and per-quote notes cleanly in Markdown", () => {
    let md = "---\ntitle: Essay\n---\n";
    md = appendQuoteToMarkdown(md, "Default accent quote", "accent");
    md = appendQuoteToMarkdown(md, "Yellow highlighted line", "yellow", "Key takeaway for chapter 2");

    expect(md).not.toContain("<!-- hl:accent -->");
    expect(md).toContain("<!-- hl:yellow -->");
    expect(extractQuotesFromMarkdown(md)).toEqual([
      "Default accent quote",
      "Yellow highlighted line",
    ]);
    expect(extractQuoteEntriesFromMarkdown(md)).toEqual([
      { text: "Default accent quote" },
      { text: "Yellow highlighted line", color: "yellow", note: "Key takeaway for chapter 2" },
    ]);

    const updated = updateQuoteInMarkdown(md, 0, { color: "green", note: "Compare with Zotero" });
    expect(extractQuoteEntriesFromMarkdown(updated)).toEqual([
      { text: "Default accent quote", color: "green", note: "Compare with Zotero" },
      { text: "Yellow highlighted line", color: "yellow", note: "Key takeaway for chapter 2" },
    ]);

    const reset = updateQuoteInMarkdown(updated, 1, { color: "accent", note: "" });
    expect(extractQuoteEntriesFromMarkdown(reset)).toEqual([
      { text: "Default accent quote", color: "green", note: "Compare with Zotero" },
      { text: "Yellow highlighted line" },
    ]);
  });

  it("parses CSS colors into highlight tints and produces valid guest highlight script", () => {
    expect(highlightTintsFromCssColor("rgb(236, 72, 153)")).toEqual({
      bg: "rgba(236, 72, 153, 0.28)",
      ring: "rgba(236, 72, 153, 0.82)",
    });
    expect(highlightTintsFromCssColor("#eab308")).toEqual({
      bg: "rgba(234, 179, 8, 0.28)",
      ring: "rgba(234, 179, 8, 0.82)",
    });
    const script = buildWebviewHighlightsScript([
      {
        idx: 0,
        text: "Hello world",
        color: "accent",
        note: "",
        bg: "rgba(236, 72, 153, 0.28)",
        ring: "rgba(236, 72, 153, 0.82)",
      },
    ]);
    expect(script).toContain("mark.hub-hl");
    expect(script).toContain("Hello world");
  });
});
