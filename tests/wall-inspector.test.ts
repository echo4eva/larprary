import { describe, expect, it } from "vitest";
import type { Position } from "../src/core/layout";
import {
  buildWallBlobPath,
  hasNotesOrQuotes,
  planWallInspector,
  showsWallInlineInspector,
  WALL_DETAIL_DEFAULT_H,
  WALL_NOTES_DEFAULT_H,
  WALL_TILE_INSET,
  wallInspectorSpan,
} from "../src/core/wall-inspector";
import type { WallLaneInput, WallRect } from "../src/core/wall-inspector";

const W = 312;
const G = 6;
const STEP = W + G;

function threeColWall(col1H = 168, col2H = 167, col3H = 170): Position[] {
  return [
    { id: "r1c0", x: 0, y: 0, w: W, h: col1H },
    { id: "r1c1", x: STEP, y: 0, w: W, h: col2H },
    { id: "r1c2", x: STEP * 2, y: 0, w: W, h: col3H },
    { id: "r2c0", x: 0, y: col1H + G, w: W, h: 180 },
    { id: "r2c1", x: STEP, y: col2H + G, w: W, h: 180 },
    { id: "r2c2", x: STEP * 2, y: col3H + G, w: W, h: 180 },
  ];
}

function twoColWall(): Position[] {
  return [
    { id: "r1c0", x: 0, y: 0, w: W, h: 168 },
    { id: "r1c1", x: STEP, y: 0, w: W, h: 167 },
    { id: "r2c0", x: 0, y: 174, w: W, h: 180 },
    { id: "r2c1", x: STEP, y: 173, w: W, h: 180 },
  ];
}

function oneColWall(): Position[] {
  return [
    { id: "r1", x: 0, y: 0, w: W, h: 168 },
    { id: "r2", x: 0, y: 174, w: W, h: 180 },
    { id: "r3", x: 0, y: 360, w: W, h: 180 },
  ];
}

const withNotes = (detailH: number | null = null, notesH: number | null = null): WallLaneInput => ({
  hasNotes: true,
  detailH,
  notesH,
});
const noNotes = (detailH: number | null = null): WallLaneInput => ({
  hasNotes: false,
  detailH,
  notesH: null,
});

/** The visual top of a card, the edge the blob's gap is measured to. */
const visualTop = (p: Position): number => p.y + WALL_TILE_INSET;

/** Every point a path visits, so a test can check where its outer edges sit. */
function pathBounds(path: string): { minX: number; maxX: number; minY: number; maxY: number } {
  const tokens = path.split(/\s+/);
  const xs: number[] = [];
  const ys: number[] = [];
  let i = 0;
  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === "M" || cmd === "L") {
      xs.push(Number(tokens[i]));
      ys.push(Number(tokens[i + 1]));
      i += 2;
    } else if (cmd === "A") {
      xs.push(Number(tokens[i + 5]));
      ys.push(Number(tokens[i + 6]));
      i += 7;
    }
  }
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

describe("showsWallInlineInspector", () => {
  const base = {
    tier: "tablet" as const,
    wallShowing: true,
    selectionCount: 1,
    selectionMode: false,
    inspectorHidden: false,
    board: false,
    islands: false,
  };

  it("enables only for a single selected card on the tablet wall", () => {
    expect(showsWallInlineInspector(base)).toBe(true);
    expect(showsWallInlineInspector({ ...base, tier: "desktop" })).toBe(false);
    expect(showsWallInlineInspector({ ...base, tier: "phone" })).toBe(false);
    expect(showsWallInlineInspector({ ...base, wallShowing: false })).toBe(false);
    expect(showsWallInlineInspector({ ...base, selectionCount: 0 })).toBe(false);
    expect(showsWallInlineInspector({ ...base, selectionCount: 2 })).toBe(false);
    expect(showsWallInlineInspector({ ...base, selectionMode: true })).toBe(false);
    expect(showsWallInlineInspector({ ...base, inspectorHidden: true })).toBe(false);
    expect(showsWallInlineInspector({ ...base, board: true })).toBe(false);
    expect(showsWallInlineInspector({ ...base, islands: true })).toBe(false);
  });
});

describe("hasNotesOrQuotes", () => {
  it("is true for any note or quote, in entry or plain form", () => {
    expect(hasNotesOrQuotes({})).toBe(false);
    expect(hasNotesOrQuotes({ quoteEntries: [], quotes: [], itemNoteEntries: [], itemNotes: [] })).toBe(false);
    expect(hasNotesOrQuotes({ quoteEntries: [{ text: "a line" }] })).toBe(true);
    expect(hasNotesOrQuotes({ quotes: ["a line"] })).toBe(true);
    expect(hasNotesOrQuotes({ itemNoteEntries: [{ text: "a thought" }] })).toBe(true);
    expect(hasNotesOrQuotes({ itemNotes: ["a thought"] })).toBe(true);
  });
});

describe("wallInspectorSpan", () => {
  it("picks two adjacent columns and mirrors at the rightmost column", () => {
    expect(wallInspectorSpan(1, 0)).toEqual({
      startCol: 0,
      endCol: 0,
      count: 1,
      tappedCol: 0,
      side: "full",
    });
    expect(wallInspectorSpan(2, 0)).toEqual({
      startCol: 0,
      endCol: 1,
      count: 2,
      tappedCol: 0,
      side: "left",
    });
    expect(wallInspectorSpan(2, 1)).toEqual({
      startCol: 0,
      endCol: 1,
      count: 2,
      tappedCol: 1,
      side: "right",
    });
    expect(wallInspectorSpan(3, 0)).toEqual({
      startCol: 0,
      endCol: 1,
      count: 2,
      tappedCol: 0,
      side: "left",
    });
    expect(wallInspectorSpan(3, 1)).toEqual({
      startCol: 1,
      endCol: 2,
      count: 2,
      tappedCol: 1,
      side: "left",
    });
    expect(wallInspectorSpan(3, 2)).toEqual({
      startCol: 1,
      endCol: 2,
      count: 2,
      tappedCol: 2,
      side: "right",
    });
  });
});

describe("planWallInspector lanes", () => {
  it("hangs the detail lane from the tapped card and the notes lane from the neighbour", () => {
    const positions = threeColWall();
    const plan = planWallInspector(positions, "r1c0", 3, W, G, withNotes(300, 100));
    expect(plan).not.toBeNull();
    if (!plan) return;

    const tappedBottom = 4 + 168 - 8; // frame top 4, frame height 160
    expect(plan.tappedFrame).toEqual({ x: 4, y: 4, w: 304, h: 160 });
    expect(plan.notesPlacement).toBe("lane");
    expect(plan.detailFrame.x).toBe(plan.tappedFrame.x);
    expect(plan.detailFrame.w).toBe(plan.tappedFrame.w);
    expect(plan.detailFrame.y).toBe(tappedBottom);

    // The neighbour card (r1c1) ends at 163, so the notes lane starts one gap below it.
    const notesTop = 167 - 4 + G;
    expect(plan.notesFrame).toEqual({ x: STEP + 4, y: notesTop, w: 304, h: plan.blobBottom - notesTop });
    // The detail lane runs lower, so it fixes the bottom of the blob.
    expect(plan.blobBottom).toBe(tappedBottom + 300);
    expect(plan.detailFrame.h).toBe(300);
  });

  it("lines the notes lane up with the neighbour card when the column width is fractional", () => {
    // A 950 pt pane gives 312.67 pt columns, but computeLayout floors the cards
    // to 312, so a lane worked out from the column width alone would overhang.
    const positions = threeColWall();
    const step = 312.67 + G;
    const shifted = positions.map((p) => ({ ...p, x: Math.round(step * Math.round(p.x / STEP)) }));
    const plan = planWallInspector(shifted, "r1c0", 3, 312.67, G, withNotes(300, 100));
    const neighbour = shifted.find((p) => p.id === "r1c1");
    expect(plan?.notesFrame).not.toBeNull();
    if (!plan?.notesFrame || !neighbour) return;
    expect(plan.notesFrame.x).toBe(neighbour.x + WALL_TILE_INSET);
    expect(plan.notesFrame.w).toBe(neighbour.w - WALL_TILE_INSET * 2);
  });

  it("stretches the shorter lane to the lower one", () => {
    const positions = threeColWall();
    const tallNotes = planWallInspector(positions, "r1c0", 3, W, G, withNotes(50, 400));
    expect(tallNotes).not.toBeNull();
    if (!tallNotes?.notesFrame) return;
    expect(tallNotes.blobBottom).toBe(tallNotes.notesFrame.y + 400);
    expect(tallNotes.detailFrame.y + tallNotes.detailFrame.h).toBe(tallNotes.blobBottom);

    const tallDetail = planWallInspector(positions, "r1c0", 3, W, G, withNotes(400, 50));
    expect(tallDetail?.notesFrame).not.toBeNull();
    if (!tallDetail?.notesFrame) return;
    expect(tallDetail.notesFrame.y + tallDetail.notesFrame.h).toBe(tallDetail.blobBottom);
  });

  it("starts the notes lane under a taller neighbour on an uneven row", () => {
    // The neighbour (r1c1) runs 119 taller than the tapped card, as in the Penpot boards.
    const positions = threeColWall(167, 286, 167);
    const plan = planWallInspector(positions, "r1c0", 3, W, G, withNotes(200, 100));
    expect(plan?.notesFrame).not.toBeNull();
    if (!plan?.notesFrame) return;

    expect(plan.notesFrame.y).toBe(286 - WALL_TILE_INSET + G);
    // The notes lane sits lower than the detail content, so it sets the blob's bottom.
    expect(plan.blobBottom).toBe(plan.notesFrame.y + 100);
    expect(plan.detailFrame.h).toBe(plan.blobBottom - plan.detailFrame.y);
    // The taller neighbour itself never moves.
    const byId = new Map(plan.positions.map((p) => [p.id, p]));
    expect(byId.get("r1c1")).toEqual(positions[1]);
  });

  it("never lets the notes lane start above the tapped card's bottom edge", () => {
    // The tapped card is far taller than its neighbour.
    const positions = threeColWall(400, 100, 167);
    const plan = planWallInspector(positions, "r1c0", 3, W, G, withNotes(100, 50));
    expect(plan?.notesFrame).not.toBeNull();
    if (!plan?.notesFrame) return;
    expect(plan.notesFrame.y).toBe(plan.detailFrame.y);
  });

  it("pushes the cards under both lanes one gap below the blob", () => {
    const positions = threeColWall();
    const plan = planWallInspector(positions, "r1c0", 3, W, G, withNotes(300, 100));
    expect(plan).not.toBeNull();
    if (!plan) return;

    const byId = new Map(plan.positions.map((p) => [p.id, p]));
    expect(visualTop(byId.get("r2c0")!)).toBe(plan.blobBottom + G);
    expect(visualTop(byId.get("r2c1")!)).toBe(plan.blobBottom + G);
    // The third column is outside the span and never moves.
    expect(byId.get("r1c2")).toEqual(positions[2]);
    expect(byId.get("r2c2")).toEqual(positions[5]);
    expect(plan.totalHeight).toBeGreaterThanOrEqual(byId.get("r2c0")!.y + byId.get("r2c0")!.h);
  });

  it("mirrors to the left when the tapped card is in the last column", () => {
    const positions = threeColWall();
    const plan = planWallInspector(positions, "r1c2", 3, W, G, withNotes(300, 100));
    expect(plan).not.toBeNull();
    if (!plan?.notesFrame) return;

    expect(plan.span.side).toBe("right");
    expect(plan.detailFrame.x).toBe(plan.tappedFrame.x);
    expect(plan.notesFrame.x).toBe(STEP + 4);
    expect(plan.notesFrame.x + plan.notesFrame.w).toBeLessThan(plan.tappedFrame.x);
    const byId = new Map(plan.positions.map((p) => [p.id, p]));
    expect(byId.get("r1c0")).toEqual(positions[0]);
    expect(byId.get("r2c0")).toEqual(positions[3]);
    expect(visualTop(byId.get("r2c1")!)).toBe(plan.blobBottom + G);
    expect(visualTop(byId.get("r2c2")!)).toBe(plan.blobBottom + G);
  });

  it("spans two columns for a middle card and never moves the third", () => {
    const positions = threeColWall();
    const plan = planWallInspector(positions, "r1c1", 3, W, G, withNotes(300, 100));
    expect(plan).not.toBeNull();
    if (!plan?.notesFrame) return;

    expect(plan.span.startCol).toBe(1);
    expect(plan.span.endCol).toBe(2);
    expect(plan.notesFrame.x).toBe(STEP * 2 + 4);
    const byId = new Map(plan.positions.map((p) => [p.id, p]));
    expect(byId.get("r1c0")).toEqual(positions[0]);
    expect(byId.get("r2c0")).toEqual(positions[3]);
    expect(byId.get("r1c1")).toEqual(positions[1]);
    expect(byId.get("r1c2")).toEqual(positions[2]);
    expect(visualTop(byId.get("r2c1")!)).toBe(plan.blobBottom + G);
    expect(visualTop(byId.get("r2c2")!)).toBe(plan.blobBottom + G);
  });

  it("uses both columns of a two-column wall", () => {
    const positions = twoColWall();
    const left = planWallInspector(positions, "r1c0", 2, W, G, withNotes(300, 100));
    expect(left?.span.side).toBe("left");
    expect(left?.notesFrame?.x).toBe(STEP + 4);

    const right = planWallInspector(positions, "r1c1", 2, W, G, withNotes(300, 100));
    expect(right?.span.side).toBe("right");
    expect(right?.notesFrame?.x).toBe(4);
    const byId = new Map(right!.positions.map((p) => [p.id, p]));
    expect(visualTop(byId.get("r2c0")!)).toBe(right!.blobBottom + G);
    expect(visualTop(byId.get("r2c1")!)).toBe(right!.blobBottom + G);
  });

  it("keeps notes in the detail column on a one-column wall", () => {
    const positions = oneColWall();
    const plan = planWallInspector(positions, "r1", 1, W, G, withNotes(500, null));
    expect(plan).not.toBeNull();
    if (!plan) return;

    expect(plan.span.side).toBe("full");
    expect(plan.notesPlacement).toBe("below");
    expect(plan.notesFrame).toBeNull();
    expect(plan.blobBottom).toBe(plan.detailFrame.y + 500);
    const byId = new Map(plan.positions.map((p) => [p.id, p]));
    expect(visualTop(byId.get("r2")!)).toBe(plan.blobBottom + G);
    expect(byId.get("r3")!.y - byId.get("r2")!.y).toBe(positions[2].y - positions[1].y);
    // One rounded rectangle, one column wide.
    expect(plan.blobPath).not.toContain(" 0 0 0 ");
  });

  it("falls back to default lane heights until the DOM reports", () => {
    const plan = planWallInspector(threeColWall(), "r1c1", 3, W, G, withNotes(null, null));
    expect(plan?.detailFrame.h).toBe(WALL_DETAIL_DEFAULT_H);
    const notesTop = plan?.notesFrame?.y ?? 0;
    expect(plan?.blobBottom).toBe(
      Math.max(plan!.detailFrame.y + WALL_DETAIL_DEFAULT_H, notesTop + WALL_NOTES_DEFAULT_H)
    );
  });

  it("propagates a shift to an outside column when a multi-column card bridges into it", () => {
    const positions: Position[] = [
      { id: "r1c0", x: 0, y: 0, w: W, h: 168 },
      { id: "r1c1", x: STEP, y: 0, w: W, h: 168 },
      { id: "r1c2", x: STEP * 2, y: 0, w: W, h: 168 },
      // Multi-column card spanning cols 1 and 2 below row 1.
      { id: "bridge", x: STEP, y: 174, w: W * 2 + G, h: 160 },
      { id: "below_c2", x: STEP * 2, y: 340, w: W, h: 160 },
    ];
    const plan = planWallInspector(positions, "r1c0", 3, W, G, withNotes(300, 100));
    expect(plan).not.toBeNull();
    if (!plan) return;
    const byId = new Map(plan.positions.map((p) => [p.id, p]));
    expect(byId.get("bridge")!.y).toBeGreaterThan(174);
    expect(byId.get("below_c2")!.y).toBe(byId.get("bridge")!.y + 166);
  });

  it("refuses a tapped tile that spans columns", () => {
    const positions: Position[] = [{ id: "wide", x: 0, y: 0, w: W * 2 + G, h: 168 }];
    expect(planWallInspector(positions, "wide", 3, W, G, withNotes())).toBeNull();
  });
});

describe("planWallInspector collapse", () => {
  it("is one column wide with no notes lane when there are no notes or quotes", () => {
    const positions = threeColWall();
    const plan = planWallInspector(positions, "r1c0", 3, W, G, noNotes(300));
    expect(plan).not.toBeNull();
    if (!plan) return;

    expect(plan.notesPlacement).toBe("none");
    expect(plan.notesFrame).toBeNull();
    expect(plan.blobBottom).toBe(plan.detailFrame.y + 300);
    expect(plan.viewBox.x).toBe(plan.tappedFrame.x);
    expect(plan.viewBox.w).toBe(plan.tappedFrame.w);
    // A plain rounded rectangle: no concave fillet.
    expect(plan.blobPath).not.toContain(" 0 0 0 ");
  });

  it("leaves the neighbour column exactly where it was", () => {
    const positions = threeColWall();
    const plan = planWallInspector(positions, "r1c0", 3, W, G, noNotes(300));
    expect(plan).not.toBeNull();
    if (!plan) return;

    const byId = new Map(plan.positions.map((p) => [p.id, p]));
    expect(byId.get("r1c1")).toEqual(positions[1]);
    expect(byId.get("r2c1")).toEqual(positions[4]);
    expect(byId.get("r1c2")).toEqual(positions[2]);
    expect(byId.get("r2c2")).toEqual(positions[5]);
    expect(visualTop(byId.get("r2c0")!)).toBe(plan.blobBottom + G);
  });

  it("does the same for the last column", () => {
    const positions = threeColWall();
    const plan = planWallInspector(positions, "r1c2", 3, W, G, noNotes(300));
    expect(plan).not.toBeNull();
    if (!plan) return;
    const byId = new Map(plan.positions.map((p) => [p.id, p]));
    expect(byId.get("r2c0")).toEqual(positions[3]);
    expect(byId.get("r2c1")).toEqual(positions[4]);
    expect(visualTop(byId.get("r2c2")!)).toBe(plan.blobBottom + G);
  });

  it("still moves a card that bridges the tapped column and the neighbour", () => {
    const positions: Position[] = [
      { id: "r1c0", x: 0, y: 0, w: W, h: 168 },
      { id: "r1c1", x: STEP, y: 0, w: W, h: 168 },
      { id: "mid_c1", x: STEP, y: 174, w: W, h: 100 },
      { id: "bridge", x: 0, y: 280, w: W * 2 + G, h: 100 },
      { id: "after_c1", x: STEP, y: 386, w: W, h: 100 },
    ];
    const plan = planWallInspector(positions, "r1c0", 2, W, G, noNotes(300));
    expect(plan).not.toBeNull();
    if (!plan) return;
    const byId = new Map(plan.positions.map((p) => [p.id, p]));
    // Above the bridge the neighbour column stays put; below it, it follows the bridge.
    expect(byId.get("mid_c1")).toEqual(positions[2]);
    const shift = byId.get("bridge")!.y - 280;
    expect(shift).toBeGreaterThan(0);
    expect(byId.get("after_c1")!.y).toBe(386 + shift);
  });
});

describe("buildWallBlobPath", () => {
  const tapped: WallRect = { x: 4, y: 4, w: 304, h: 160 };
  const notesRight: WallRect = { x: 322, y: 169, w: 304, h: 300 };
  const tappedRight: WallRect = { x: 322, y: 4, w: 304, h: 160 };
  const notesLeft: WallRect = { x: 4, y: 169, w: 304, h: 300 };

  function expectClosed(path: string): void {
    expect(path.startsWith("M ")).toBe(true);
    expect(path.endsWith(" Z")).toBe(true);
    expect(path.includes("NaN")).toBe(false);
  }

  it("tapped left with notes: outer edges sit on the card and the lane, with a concave fillet", () => {
    const path = buildWallBlobPath(tapped, notesRight, 469, "left");
    expectClosed(path);
    expect(path).toContain(" 0 0 0 ");
    expect(pathBounds(path)).toEqual({ minX: 4, maxX: 626, minY: 4, maxY: 469 });
  });

  it("tapped right with notes: the mirror of the left shape", () => {
    const path = buildWallBlobPath(tappedRight, notesLeft, 469, "right");
    expectClosed(path);
    expect(path).toContain(" 0 0 0 ");
    expect(pathBounds(path)).toEqual({ minX: 4, maxX: 626, minY: 4, maxY: 469 });
  });

  it("collapsed: one rounded rectangle one column wide", () => {
    const path = buildWallBlobPath(tapped, null, 464, "left");
    expectClosed(path);
    expect(path).not.toContain(" 0 0 0 ");
    expect(pathBounds(path)).toEqual({ minX: 4, maxX: 308, minY: 4, maxY: 464 });
  });

  it("one column: a rounded rectangle even with a side of full", () => {
    const path = buildWallBlobPath(tapped, null, 600, "full");
    expectClosed(path);
    expect(path).not.toContain(" 0 0 0 ");
    expect(pathBounds(path)).toEqual({ minX: 4, maxX: 308, minY: 4, maxY: 600 });
  });

  it("rounds a short notes lane's bottom corner by the lane's own height, not the card's", () => {
    // A 14 pt lane fits two 7 pt corners. Borrowing the tapped column's 10 pt
    // radius would run the edge back up and cross the outline.
    const short: WallRect = { x: 322, y: 450, w: 304, h: 14 };
    const left = buildWallBlobPath(tapped, short, 464, "left");
    expectClosed(left);
    expect(left).toContain("L 626 457 A 7 7 0 0 1 619 464");

    const shortLeft: WallRect = { x: 4, y: 450, w: 304, h: 14 };
    const right = buildWallBlobPath(tappedRight, shortLeft, 464, "right");
    expectClosed(right);
    expect(right).toContain("L 11 464 A 7 7 0 0 1 4 457");
  });

  it("runs the tapped card's edge straight down to the fillet, enclosing the gutter", () => {
    // The outline leaves the card's right edge only at the fillet, one radius
    // above the notes lane's top, so the gutter below that point is inside it.
    const path = buildWallBlobPath(tapped, notesRight, 469, "left");
    expect(path).toContain(`L 308 ${169 - 10}`);
    expect(path).toContain(`A 10 10 0 0 0 318 169`);
  });
});

describe("plan outline", () => {
  it("is closed and bounded by the card and the lanes for every span", () => {
    const positions = threeColWall();
    for (const id of ["r1c0", "r1c1", "r1c2"]) {
      const plan = planWallInspector(positions, id, 3, W, G, withNotes(300, 100));
      expect(plan).not.toBeNull();
      if (!plan) continue;
      const b = pathBounds(plan.blobPath);
      expect(b.minY).toBe(plan.tappedFrame.y);
      expect(b.maxY).toBe(plan.blobBottom);
      expect(b.minX).toBe(plan.viewBox.x);
      expect(b.maxX).toBe(plan.viewBox.x + plan.viewBox.w);
    }
  });
});
