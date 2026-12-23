import { describe, expect, it } from "vitest";
import {
  blockPinnedTop,
  blockSlotTop,
  computeVirtualWindow,
  contentRowsHeight,
  rowOffsetOf,
} from "../src/core/virtual-window";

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

describe("computeVirtualWindow with the inline inspector open", () => {
  const ROW = 35;
  const HEIGHT = 300;
  const block = { index: 10, height: HEIGHT, pinTop: 30 };

  it("leaves the rows above the block exactly where they were", () => {
    for (let index = 0; index <= block.index; index++) {
      expect(rowOffsetOf(index, ROW, block)).toBe(index * ROW);
    }
    expect(blockSlotTop(block.index, ROW)).toBe((block.index + 1) * ROW);
  });

  it("starts every row below the block one block height lower", () => {
    expect(rowOffsetOf(11, ROW, block)).toBe(11 * ROW + HEIGHT);
    expect(rowOffsetOf(40, ROW, block)).toBe(40 * ROW + HEIGHT);
    expect(contentRowsHeight(200, ROW, block)).toBe(200 * ROW + HEIGHT);
  });

  it("makes room in the spacers so the list is exactly as tall as it says", () => {
    // The slot is mounted with the rows around it, so its height has to be
    // carried by the spacer below rather than counted twice.
    const win = computeVirtualWindow(200, 300, 700, ROW, 0, block);
    expect(win.start).toBe(8);
    expect(win.end).toBe(28);
    expect(win.topPad).toBe(8 * ROW);
    const mounted = win.end - win.start;
    expect(win.topPad + mounted * ROW + HEIGHT + win.bottomPad).toBe(
      contentRowsHeight(200, ROW, block)
    );
  });

  it("carries the block in the top spacer once the slice starts below it", () => {
    const win = computeVirtualWindow(200, 2000, 700, ROW, 0, block);
    expect(win.start).toBe(58);
    expect(win.topPad).toBe(58 * ROW + HEIGHT);
    expect(win.topPad + (win.end - win.start) * ROW + win.bottomPad).toBe(
      contentRowsHeight(200, ROW, block)
    );
  });

  it("mounts the row right under the pinned block, not the ones behind it", () => {
    const win = computeVirtualWindow(200, 2000, 700, ROW, 0, block);
    // Pinned at 30, the block covers to 330: the first row anyone can see is
    // the one starting at content 2330, which is row 58.
    const firstUnderBlock = Math.ceil((2000 + block.pinTop) / ROW);
    expect(win.start).toBe(firstUnderBlock);
    expect(rowOffsetOf(firstUnderBlock, ROW, block)).toBe(2000 + block.pinTop + HEIGHT);
  });

  it("mounts the rows a block that does not pin has scrolled past", () => {
    // Nothing is hidden behind a block that stays in its row, so the slice
    // follows the rows down the list even though every one of them below the
    // block starts a block's height lower than its number says.
    const loose = { index: 10, height: HEIGHT, pinTop: 0 };
    const win = computeVirtualWindow(200, 2000, 700, ROW, 0, loose);
    const firstInView = Math.floor((2000 - HEIGHT - ROW) / ROW) + 1;
    expect(win.start).toBe(firstInView);
    expect(rowOffsetOf(firstInView, ROW, loose)).toBeLessThanOrEqual(2000);
    expect(rowOffsetOf(firstInView + 1, ROW, loose)).toBeGreaterThan(2000);
  });

  it("never leaves a visible row unmounted when the block stays in its row", () => {
    const total = 200;
    const viewport = 700;
    const loose = { index: 77, height: 420, pinTop: 0 };
    const end = contentRowsHeight(total, ROW, loose);
    for (let scroll = 0; scroll <= end; scroll += 17) {
      const win = computeVirtualWindow(total, scroll, viewport, ROW, 2, loose);
      for (let index = 0; index < total; index++) {
        const top = rowOffsetOf(index, ROW, loose);
        if (top + ROW <= scroll || top >= scroll + viewport) continue;
        expect(index).toBeGreaterThanOrEqual(win.start);
        expect(index).toBeLessThan(win.end);
      }
    }
  });

  it("never leaves a visible row unmounted, wherever the list is scrolled", () => {
    const total = 200;
    const viewport = 700;
    const tall = { index: 77, height: 420, pinTop: 34 };
    const slotTop = blockSlotTop(tall.index, ROW);
    const end = contentRowsHeight(total, ROW, tall);
    for (let scroll = 0; scroll <= end; scroll += 17) {
      const win = computeVirtualWindow(total, scroll, viewport, ROW, 2, tall);
      // The header covers the top of the viewport and the block covers
      // wherever its pinned rect falls; neither is a place a row can be seen.
      const blockTop = blockPinnedTop(scroll, slotTop, tall.pinTop);
      const blockBottom = blockTop + tall.height;
      // What is left of the viewport is the band between the header and the
      // block, and the band below the block. A row in either one is on screen.
      const between = { top: scroll + tall.pinTop, bottom: Math.min(blockTop, scroll + viewport) };
      const below = { top: blockBottom, bottom: scroll + viewport };
      for (let index = 0; index < total; index++) {
        const top = rowOffsetOf(index, ROW, tall);
        const hits = (band: { top: number; bottom: number }): boolean =>
          band.bottom > band.top && top + ROW > band.top && top < band.bottom;
        if (!hits(between) && !hits(below)) continue;
        expect(index).toBeGreaterThanOrEqual(win.start);
        expect(index).toBeLessThan(win.end);
      }
    }
  });

  it("is the window it always was when no block is open", () => {
    expect(computeVirtualWindow(1000, 3500, 700, ROW, 10, { index: 4, height: 0, pinTop: 0 })).toEqual(
      computeVirtualWindow(1000, 3500, 700, ROW, 10)
    );
  });

  it("accounts for a taller selected tablet row via rowExtra", () => {
    const extra = 17; // 52pt selected row - 35pt normal rows
    const tabletBlock = { index: 10, height: 386, pinTop: 0, rowExtra: extra };
    expect(blockSlotTop(tabletBlock.index, ROW, extra)).toBe((tabletBlock.index + 1) * ROW + extra);
    expect(rowOffsetOf(10, ROW, tabletBlock)).toBe(10 * ROW);
    expect(rowOffsetOf(11, ROW, tabletBlock)).toBe(11 * ROW + tabletBlock.height + extra);
    expect(contentRowsHeight(200, ROW, tabletBlock)).toBe(200 * ROW + tabletBlock.height + extra);

    const total = 200;
    const viewport = 700;
    const end = contentRowsHeight(total, ROW, tabletBlock);
    for (let scroll = 0; scroll <= end; scroll += 19) {
      const win = computeVirtualWindow(total, scroll, viewport, ROW, 2, tabletBlock);
      for (let index = 0; index < total; index++) {
        const top = rowOffsetOf(index, ROW, tabletBlock);
        const h = index === tabletBlock.index ? ROW + extra : ROW;
        if (top + h <= scroll || top >= scroll + viewport) continue;
        expect(index).toBeGreaterThanOrEqual(win.start);
        expect(index).toBeLessThan(win.end);
      }
    }
  });

  it("starts the pinned window at the first row poking out under the block, rowExtra and all", () => {
    const extra = 17;
    const tabletBlock = { index: 10, height: 386, pinTop: 30, rowExtra: extra };
    // The selected row's extra height shifts the rows under the block down,
    // so one of them pokes out under the block's bottom edge and must be in
    // the window even though its own number would put it behind the block.
    const expected = Math.floor((2000 + tabletBlock.pinTop - extra) / ROW);
    const win = computeVirtualWindow(200, 2000, 700, ROW, 0, tabletBlock);
    expect(win.start).toBe(expected);
    const blockBottom = 2000 + tabletBlock.pinTop + tabletBlock.height;
    const top = rowOffsetOf(expected, ROW, tabletBlock);
    expect(top).toBeLessThan(blockBottom);
    expect(top + ROW).toBeGreaterThan(blockBottom);
    const above = rowOffsetOf(expected - 1, ROW, tabletBlock);
    expect(above + ROW).toBeLessThanOrEqual(blockBottom);
  });
});

describe("blockPinnedTop", () => {
  it("stands in its slot until the slot reaches the top", () => {
    // Slot at 385, pinned line at 30: scrolling to 300 leaves it at 385.
    expect(blockPinnedTop(300, 385, 30)).toBe(385);
    expect(blockPinnedTop(355, 385, 30)).toBe(385);
  });

  it("pins under the header once it is scrolled past", () => {
    expect(blockPinnedTop(356, 385, 30)).toBe(386);
    expect(blockPinnedTop(4000, 385, 30)).toBe(4030);
  });

  it("cannot be scrolled above the top of the list", () => {
    expect(blockPinnedTop(-90, 70, 30)).toBe(70);
    expect(blockPinnedTop(0, 0, 30)).toBe(30);
  });

  it("stays in its slot when it does not pin", () => {
    // A block with nothing to pin under keeps the flow's position however far
    // the person scrolls: the flow is what moves it.
    expect(blockPinnedTop(356, 385, 0)).toBe(385);
    expect(blockPinnedTop(4000, 385, 0)).toBe(385);
  });
});
