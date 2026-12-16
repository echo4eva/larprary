import { describe, expect, it } from "vitest";
import {
  BOARD_DRAG_SLOP,
  BOARD_MARGIN,
  BOARD_X_KEY,
  BOARD_Y_KEY,
  arrangeBoard,
  boardExtent,
  dragSpot,
  pastDragSlop,
  readBoardSpot,
  roundSpot,
  writeBoardSpot,
} from "../src/core/board";
import { computeLayout } from "../src/core/layout";
import type { LayoutItem, Position } from "../src/core/layout";

const at = (id: string, x: number, y: number, w = 100, h = 80): Position => ({ id, x, y, w, h });

describe("the keys", () => {
  it("are board-x and board-y", () => {
    expect(BOARD_X_KEY).toBe("board-x");
    expect(BOARD_Y_KEY).toBe("board-y");
  });
});

describe("readBoardSpot", () => {
  it("reads both keys as whole numbers", () => {
    expect(readBoardSpot({ "board-x": 120, "board-y": 48 })).toEqual({ x: 120, y: 48 });
  });

  it("reads zero, which is a position and not an absence", () => {
    expect(readBoardSpot({ "board-x": 0, "board-y": 0 })).toEqual({ x: 0, y: 0 });
  });

  it("reads numbers a hand typed as text", () => {
    expect(readBoardSpot({ "board-x": " 64 ", "board-y": "32" })).toEqual({ x: 64, y: 32 });
  });

  it("rounds a fraction to the pixel", () => {
    expect(readBoardSpot({ "board-x": 10.6, "board-y": 3.4 })).toEqual({ x: 11, y: 3 });
  });

  it("stops a negative at the canvas edge rather than hiding the card off it", () => {
    expect(readBoardSpot({ "board-x": -40, "board-y": 12 })).toEqual({ x: 0, y: 12 });
  });

  it("is null for a note that was never placed", () => {
    expect(readBoardSpot({})).toBeNull();
    expect(readBoardSpot({ title: "a", grid: "inspiration" })).toBeNull();
  });

  it("is null for half a position", () => {
    expect(readBoardSpot({ "board-x": 120 })).toBeNull();
    expect(readBoardSpot({ "board-y": 48 })).toBeNull();
  });

  it("is null for values that are not numbers", () => {
    expect(readBoardSpot({ "board-x": "left", "board-y": 4 })).toBeNull();
    expect(readBoardSpot({ "board-x": "", "board-y": 4 })).toBeNull();
    expect(readBoardSpot({ "board-x": null, "board-y": 4 })).toBeNull();
    expect(readBoardSpot({ "board-x": Number.NaN, "board-y": 4 })).toBeNull();
    expect(readBoardSpot({ "board-x": Infinity, "board-y": 4 })).toBeNull();
    expect(readBoardSpot({ "board-x": [1], "board-y": 4 })).toBeNull();
  });
});

describe("writeBoardSpot", () => {
  it("writes exactly the two integer keys", () => {
    const fm: Record<string, unknown> = { title: "a" };
    writeBoardSpot(fm, { x: 120.4, y: 47.6 });
    expect(fm).toEqual({ title: "a", "board-x": 120, "board-y": 48 });
  });

  it("never writes a negative or a fraction", () => {
    const fm: Record<string, unknown> = {};
    writeBoardSpot(fm, { x: -3, y: 0.2 });
    expect(fm).toEqual({ "board-x": 0, "board-y": 0 });
  });

  it("takes both keys out with null, and leaves the rest of the note alone", () => {
    const fm: Record<string, unknown> = { title: "a", grid: "inspiration", "board-x": 9, "board-y": 9 };
    writeBoardSpot(fm, null);
    expect(fm).toEqual({ title: "a", grid: "inspiration" });
  });

  it("round-trips through readBoardSpot", () => {
    const fm: Record<string, unknown> = {};
    writeBoardSpot(fm, { x: 305, y: 211 });
    expect(readBoardSpot(fm)).toEqual({ x: 305, y: 211 });
  });
});

describe("roundSpot", () => {
  it("does not produce negative zero", () => {
    const spot = roundSpot({ x: -0.2, y: -0 });
    expect(Object.is(spot.x, 0)).toBe(true);
    expect(Object.is(spot.y, 0)).toBe(true);
  });
});

describe("arrangeBoard", () => {
  const items: LayoutItem[] = ["a", "b", "c", "d"].map((id) => ({ id, width: 100, height: 100 }));
  const computed = computeLayout(items, 416, 2, 16).positions;

  it("falls back to computeLayout when no card has a position", () => {
    expect(arrangeBoard(computed, new Map())).toEqual(computed);
  });

  it("moves a placed card's corner and keeps its size", () => {
    const placed = arrangeBoard(computed, new Map([["b", { x: 700, y: 55 }]]));
    const before = computed.find((p) => p.id === "b");
    const after = placed.find((p) => p.id === "b");
    expect(after).toEqual({ ...before, x: 700, y: 55 });
    expect(after?.w).toBe(before?.w);
    expect(after?.h).toBe(before?.h);
  });

  it("leaves every card nobody placed in the slot computeLayout found for it", () => {
    const placed = arrangeBoard(computed, new Map([["b", { x: 700, y: 55 }]]));
    for (const id of ["a", "c", "d"]) {
      expect(placed.find((p) => p.id === id)).toEqual(computed.find((p) => p.id === id));
    }
  });

  it("ignores a position for a card that is not on the board", () => {
    expect(arrangeBoard(computed, new Map([["gone", { x: 1, y: 1 }]]))).toEqual(computed);
  });

  it("keeps the order, so draw order does not follow the drop", () => {
    const placed = arrangeBoard(computed, new Map([["a", { x: 9, y: 9 }]]));
    expect(placed.map((p) => p.id)).toEqual(computed.map((p) => p.id));
  });

  it("does not edit the layout it was given", () => {
    const frozen = computed.map((p) => ({ ...p }));
    arrangeBoard(computed, new Map([["a", { x: 9, y: 9 }]]));
    expect(computed).toEqual(frozen);
  });
});

describe("boardExtent", () => {
  const viewport = { width: 1000, height: 700 };

  it("is the viewport for an empty board", () => {
    expect(boardExtent([], viewport)).toEqual(viewport);
  });

  it("is never smaller than the viewport", () => {
    expect(boardExtent([at("a", 10, 10)], viewport)).toEqual(viewport);
  });

  it("runs a margin past the furthest right edge and the furthest bottom edge, from different cards", () => {
    const extent = boardExtent([at("far-right", 1500, 20, 300, 200), at("far-down", 40, 1200, 200, 400)], viewport);
    expect(extent).toEqual({ width: 1800 + BOARD_MARGIN, height: 1600 + BOARD_MARGIN });
  });

  it("grows one axis without growing the other", () => {
    const extent = boardExtent([at("a", 1500, 20, 300, 200)], viewport);
    expect(extent.width).toBe(1800 + BOARD_MARGIN);
    expect(extent.height).toBe(700);
  });

  it("takes the margin as a parameter", () => {
    expect(boardExtent([at("a", 1500, 0, 300, 100)], viewport, 10).width).toBe(1810);
  });
});

describe("dragSpot", () => {
  const origin = { x: 200, y: 100 };
  const start = { x: 640, y: 380 };
  const still = { x: 0, y: 0 };

  it("moves the card by the pointer's travel", () => {
    expect(
      dragSpot({ origin, pointerStart: start, pointerNow: { x: 700, y: 350 }, scrollStart: still, scrollNow: still })
    ).toEqual({ x: 260, y: 70 });
  });

  it("is where it began when the pointer has not moved", () => {
    expect(dragSpot({ origin, pointerStart: start, pointerNow: start, scrollStart: still, scrollNow: still })).toEqual(origin);
  });

  it("adds how far the canvas scrolled under the held card", () => {
    expect(
      dragSpot({
        origin,
        pointerStart: start,
        pointerNow: { x: 640, y: 380 },
        scrollStart: { x: 0, y: 100 },
        scrollNow: { x: 50, y: 400 },
      })
    ).toEqual({ x: 250, y: 400 });
  });

  it("counts pointer travel and scroll together", () => {
    expect(
      dragSpot({
        origin,
        pointerStart: start,
        pointerNow: { x: 600, y: 400 },
        scrollStart: still,
        scrollNow: { x: 30, y: 30 },
      })
    ).toEqual({ x: 190, y: 150 });
  });

  it("rounds to the whole pixel with no snapping", () => {
    expect(
      dragSpot({ origin, pointerStart: start, pointerNow: { x: 640.4, y: 380.6 }, scrollStart: still, scrollNow: still })
    ).toEqual({ x: 200, y: 101 });
  });

  it("stops at the canvas's top-left corner", () => {
    expect(
      dragSpot({ origin, pointerStart: start, pointerNow: { x: 0, y: 0 }, scrollStart: still, scrollNow: still })
    ).toEqual({ x: 0, y: 0 });
  });

  it("divides screen travel by the zoom, which is one until there is a zoom", () => {
    const drag = { origin, pointerStart: start, pointerNow: { x: 740, y: 380 }, scrollStart: still, scrollNow: still };
    expect(dragSpot(drag)).toEqual({ x: 300, y: 100 });
    expect(dragSpot({ ...drag, zoom: 2 })).toEqual({ x: 250, y: 100 });
    expect(dragSpot({ ...drag, zoom: 0 })).toEqual({ x: 300, y: 100 });
  });
});

describe("pastDragSlop", () => {
  it("is false for a click that wobbled and true once it has travelled", () => {
    expect(pastDragSlop({ x: 10, y: 10 }, { x: 10, y: 10 })).toBe(false);
    expect(pastDragSlop({ x: 10, y: 10 }, { x: 12, y: 11 })).toBe(false);
    expect(pastDragSlop({ x: 10, y: 10 }, { x: 10 + BOARD_DRAG_SLOP, y: 10 })).toBe(true);
    expect(pastDragSlop({ x: 10, y: 10 }, { x: 13, y: 13 })).toBe(true);
  });
});
