import { describe, expect, it } from "vitest";
import {
  INLINE_THREE_MIN,
  INLINE_TWO_MIN,
  inlineBlockWidth,
  inlineColumns,
} from "../src/core/inline-layout";

describe("inlineBlockWidth", () => {
  it("sizes the block to the visible pane, not the table inside it", () => {
    expect(inlineBlockWidth(760)).toBe(760);
    expect(inlineBlockWidth(1100)).toBe(1100);
  });

  it("takes the scroll pane's own horizontal padding out", () => {
    expect(inlineBlockWidth(760, 12, 8)).toBe(740);
    expect(inlineBlockWidth(400, 10, 10)).toBe(380);
  });

  it("never goes negative when the pane has not been laid out", () => {
    expect(inlineBlockWidth(0)).toBe(0);
    expect(inlineBlockWidth(20, 16, 16)).toBe(0);
    expect(inlineBlockWidth(Number.NaN)).toBe(0);
  });
});

describe("inlineColumns", () => {
  it("uses the board's three columns from the width that fits all three", () => {
    expect(INLINE_THREE_MIN).toBe(700);
    expect(inlineColumns(700)).toBe("three");
    expect(inlineColumns(732)).toBe("three");
    expect(inlineColumns(1072)).toBe("three");
  });

  it("reflows to two columns with the metadata below when three do not fit", () => {
    expect(inlineColumns(699)).toBe("two");
    expect(INLINE_TWO_MIN).toBe(440);
    expect(inlineColumns(440)).toBe("two");
    expect(inlineColumns(612)).toBe("two");
  });

  it("stacks all three parts at the narrowest split panes", () => {
    expect(inlineColumns(439)).toBe("one");
    expect(inlineColumns(0)).toBe("one");
    expect(inlineColumns(Number.NaN)).toBe("one");
  });
});
