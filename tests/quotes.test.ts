import { describe, expect, it } from "vitest";
import {
  appendQuoteToMarkdown,
  extractQuotesFromMarkdown,
  removeQuoteFromMarkdown,
} from "../src/core/quotes";

describe("quotes markdown parser and writer", () => {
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
});
