import { describe, expect, it } from "vitest";
import {
  SEARCH_PLACEHOLDER_FULL,
  SEARCH_PLACEHOLDER_MIN,
  SEARCH_PLACEHOLDER_SHORT,
  pickSearchPlaceholder,
} from "../src/core/search-field";

const widths = { full: 198, short: 136, min: 51 };

describe("pickSearchPlaceholder", () => {
  it("keeps the full hint when the field is wide enough for it", () => {
    expect(pickSearchPlaceholder(198, widths)).toBe(SEARCH_PLACEHOLDER_FULL);
    expect(pickSearchPlaceholder(242, widths)).toBe(SEARCH_PLACEHOLDER_FULL);
  });

  it("drops to the shorter hint rather than clipping mid-word", () => {
    expect(pickSearchPlaceholder(197, widths)).toBe(SEARCH_PLACEHOLDER_SHORT);
    expect(pickSearchPlaceholder(136, widths)).toBe(SEARCH_PLACEHOLDER_SHORT);
  });

  it("keeps a readable hint even in the smallest field", () => {
    expect(pickSearchPlaceholder(135, widths)).toBe(SEARCH_PLACEHOLDER_MIN);
    expect(pickSearchPlaceholder(0, widths)).toBe(SEARCH_PLACEHOLDER_MIN);
  });
});
