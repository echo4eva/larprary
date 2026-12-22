import { describe, expect, it } from "vitest";
import {
  INLINE_COVER_MIN_W,
  INLINE_STACKED_COVER_H,
  INLINE_TWO_MIN,
  INLINE_VIDEO_MIN_W,
  coverBox,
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
  it("puts the picture beside the details down to 440px", () => {
    expect(INLINE_TWO_MIN).toBe(440);
    expect(inlineColumns(440)).toBe("two");
    expect(inlineColumns(1072)).toBe("two");
  });

  it("stacks the parts at the narrowest split panes", () => {
    expect(inlineColumns(439)).toBe("one");
    expect(inlineColumns(0)).toBe("one");
    expect(inlineColumns(Number.NaN)).toBe("one");
  });
});

describe("coverBox", () => {
  // An upright iPad's block: 587 inside, so halves of 286, beside details 158 high.
  const at = (ratio: number, details = 158) => coverBox(ratio, 587, details);

  it("keeps every shape whole and inside its half", () => {
    for (const ratio of [3, 1.92, 4 / 3, 1, 9 / 16, 9 / 19.5]) {
      const box = at(ratio);
      expect(box.width).toBeLessThanOrEqual(286);
      expect(box.height).toBeLessThanOrEqual(158);
      expect(box.width / box.height).toBeCloseTo(ratio, 1);
    }
  });

  it("ends level with the details unless the picture is too wide for that", () => {
    expect(at(1)).toEqual({ width: 158, height: 158 });
    expect(at(1.92)).toEqual({ width: 286, height: 149 });
    expect(at(3).width).toBe(286);
  });

  it("grows with taller details", () => {
    expect(at(1, 234)).toEqual({ width: 234, height: 234 });
  });

  it("holds a whole-page screenshot to a width that can be seen", () => {
    expect(at(0.1)).toEqual({ width: INLINE_COVER_MIN_W, height: 158 });
  });

  it("gives an upright video room for its controls without growing the block", () => {
    expect(coverBox(9 / 16, 587, 158, INLINE_VIDEO_MIN_W)).toEqual({ width: 160, height: 158 });
    expect(coverBox(16 / 9, 587, 158, INLINE_VIDEO_MIN_W)).toEqual(at(16 / 9));
  });

  it("takes the full width above the details in a narrow pane", () => {
    expect(coverBox(3, 400, 158)).toEqual({ width: 400, height: 133 });
    expect(coverBox(1, 400, 158).height).toBe(INLINE_STACKED_COVER_H);
  });

  it("falls back to a photo's shape while the real one is not known", () => {
    expect(at(Number.NaN)).toEqual(at(4 / 3));
    expect(at(0)).toEqual(at(4 / 3));
  });
});
