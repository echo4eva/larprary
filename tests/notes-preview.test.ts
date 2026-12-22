import { describe, expect, it } from "vitest";
import { dealColumns, fitPreview } from "../src/core/notes-preview";
import type { PreviewCard, PreviewInput } from "../src/core/notes-preview";

const card = (lines: number): PreviewCard => ({ chrome: 40, lines });

// Two headings, the gaps and the padding: 90. A one-line note is 58.
const input = (over: Partial<PreviewInput>): PreviewInput => {
  const notes = over.notes ?? [card(1)];
  const quotes = over.quotes ?? [card(6)];
  return {
    available: 260,
    fixed: 90,
    toggle: 30,
    cardGap: 7,
    lineHeight: 18,
    notes,
    quotes,
    totalNotes: notes.length,
    totalQuotes: quotes.length,
    ...over,
  };
};

describe("fitPreview", () => {
  it("shows one note and as many lines of the first quote as fit", () => {
    // 260 - 90 - 30 - 58 - 40 = 42: two lines.
    const fit = fitPreview(input({ totalNotes: 3, totalQuotes: 8 }));
    expect(fit).toEqual({ notes: 1, quotes: 1, quoteLines: 2, more: true });
  });

  it("keeps two lines of the quote when the neighbour leaves less room than that", () => {
    const fit = fitPreview(input({ available: 60, totalNotes: 3, totalQuotes: 8 }));
    expect(fit).toEqual({ notes: 1, quotes: 1, quoteLines: 2, more: true });
  });

  it("has nothing to show more of when everything fits", () => {
    const fit = fitPreview(input({ notes: [], quotes: [card(3)] }));
    expect(fit).toEqual({ notes: 0, quotes: 1, quoteLines: null, more: false });
  });

  it("runs a little past the details rather than hide a single line", () => {
    // 90 + 58 + 40 + 4 * 18 = 260 whole.
    const whole = { notes: [card(1)], quotes: [card(4)] };
    expect(fitPreview(input({ ...whole, available: 236 })).more).toBe(false);
    expect(fitPreview(input({ ...whole, available: 235 })).more).toBe(true);
  });

  it("adds a second note, then more quotes, once the first quote is whole", () => {
    const many = { notes: [card(1), card(1), card(1)], quotes: [card(2), card(9)], totalQuotes: 8 };
    // 90 + 30 + 58 + 76 = 254 for the first of each; a note more is 65.
    expect(fitPreview(input({ ...many, available: 318 })).notes).toBe(1);
    expect(fitPreview(input({ ...many, available: 319 })).notes).toBe(2);
    // Both extra notes (130), then 47 of the next quote and three of its lines.
    const fit = fitPreview(input({ ...many, available: 254 + 130 + 47 + 60 }));
    expect(fit).toEqual({ notes: 3, quotes: 2, quoteLines: 3, more: true });
  });

  it("offers more when a shown note is cut, with nothing else hidden", () => {
    const fit = fitPreview(input({ notes: [card(9)], quotes: [], available: 900 }));
    expect(fit).toEqual({ notes: 1, quotes: 0, quoteLines: null, more: true });
  });

  it("cuts to a fixed size where no details stand beside it", () => {
    expect(fitPreview(input({ available: null, totalNotes: 3, totalQuotes: 8 }))).toEqual({
      notes: 1,
      quotes: 1,
      quoteLines: 4,
      more: true,
    });
    expect(fitPreview(input({ available: null, quotes: [card(4)] })).more).toBe(false);
  });
});

describe("dealColumns", () => {
  it("starts across the top and then fills the shorter column", () => {
    expect(dealColumns([10, 50, 10, 10, 10])).toEqual([
      [0, 2, 3, 4],
      [1],
    ]);
  });

  it("puts a single card on the left", () => {
    expect(dealColumns([30])).toEqual([[0], []]);
    expect(dealColumns([])).toEqual([[], []]);
  });
});
