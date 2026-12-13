import { describe, expect, it } from "vitest";
import { computeVirtualWindow } from "../src/core/virtual-window";

describe("computeVirtualWindow", () => {
  it("returns an empty window when total is 0", () => {
    expect(computeVirtualWindow(0, 0, 700, 35, 10)).toEqual({
      start: 0,
      end: 0,
      topPad: 0,
      bottomPad: 0,
    });
  });

  it("mounts only the visible slice + overscan for 1,000 rows at top", () => {
    const win = computeVirtualWindow(1000, 0, 700, 35, 10);
    // 700 / 35 = 20 visible + 10 overscan = 30 rows mounted out of 1,000
    expect(win.start).toBe(0);
    expect(win.end).toBe(30);
    expect(win.topPad).toBe(0);
    expect(win.bottomPad).toBe(970 * 35);
  });

  it("shifts the window and spacer pads smoothly while scrolling mid-list", () => {
    const win = computeVirtualWindow(1000, 3500, 700, 35, 10);
    // firstVisible = 100, visibleCount = 20 => [90, 130)
    expect(win.start).toBe(90);
    expect(win.end).toBe(130);
    expect(win.topPad).toBe(90 * 35);
    expect(win.bottomPad).toBe(870 * 35);
  });

  it("clamps cleanly at the bottom of the list", () => {
    const win = computeVirtualWindow(1000, 40000, 700, 35, 10);
    expect(win.end).toBe(1000);
    expect(win.bottomPad).toBe(0);
  });

  it("renders all rows with zero spacers when list is smaller than viewport", () => {
    const win = computeVirtualWindow(12, 0, 700, 35, 10);
    expect(win).toEqual({ start: 0, end: 12, topPad: 0, bottomPad: 0 });
  });
});
