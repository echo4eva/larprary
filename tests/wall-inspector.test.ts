import { describe, expect, it } from "vitest";
import type { Position } from "../src/core/layout";
import {
  buildWallBlobPath,
  planWallInspector,
  showsWallInlineInspector,
  WALL_INSPECTOR_DEFAULT_EVEN_H,
  WALL_INSPECTOR_DEFAULT_UNEVEN_H,
  WALL_TILE_INSET,
  wallInspectorSpan,
} from "../src/core/wall-inspector";

function threeColWall(col1H = 168, col2H = 167, col3H = 170): Position[] {
  const w = 312;
  const g = 6;
  return [
    { id: "r1c0", x: 0, y: 0, w, h: col1H },
    { id: "r1c1", x: w + g, y: 0, w, h: col2H },
    { id: "r1c2", x: (w + g) * 2, y: 0, w, h: col3H },
    { id: "r2c0", x: 0, y: col1H + g, w, h: 180 },
    { id: "r2c1", x: w + g, y: col2H + g, w, h: 180 },
    { id: "r2c2", x: (w + g) * 2, y: col3H + g, w, h: 180 },
  ];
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

describe("planWallInspector", () => {
  it("shifts only columns 1 and 2 when tapping the middle card of a 3-col wall", () => {
    const positions = threeColWall();
    const plan = planWallInspector(positions, "r1c1", 3, 312, 6, null);
    expect(plan).not.toBeNull();
    if (!plan) return;

    expect(plan.span.startCol).toBe(1);
    expect(plan.span.endCol).toBe(2);
    expect(plan.pocketMode).toBe("none");
    expect(plan.inspectorFrame.h).toBe(WALL_INSPECTOR_DEFAULT_EVEN_H);

    const byId = new Map(plan.positions.map((p) => [p.id, p]));
    // Column 0 stays completely untouched.
    expect(byId.get("r1c0")).toEqual(positions[0]);
    expect(byId.get("r2c0")).toEqual(positions[3]);
    // Tapped card and row-1 neighbor stay put.
    expect(byId.get("r1c1")).toEqual(positions[1]);
    expect(byId.get("r1c2")).toEqual(positions[2]);
    // Row-2 cards in covered columns clear the inspector by exactly 6px visually.
    const expectedFirstVisualTop = plan.inspectorFrame.y + plan.inspectorFrame.h + 6;
    expect(byId.get("r2c1")!.y + WALL_TILE_INSET).toBe(expectedFirstVisualTop);
    expect(byId.get("r2c2")!.y + WALL_TILE_INSET).toBe(expectedFirstVisualTop);
  });

  it("shifts only columns 0 and 1 when tapping the left card", () => {
    const positions = threeColWall();
    const plan = planWallInspector(positions, "r1c0", 3, 312, 6, null);
    expect(plan).not.toBeNull();
    if (!plan) return;

    const byId = new Map(plan.positions.map((p) => [p.id, p]));
    expect(byId.get("r1c2")).toEqual(positions[2]);
    expect(byId.get("r2c2")).toEqual(positions[5]);
    expect(byId.get("r2c0")!.y).toBeGreaterThan(positions[3].y);
    expect(byId.get("r2c1")!.y).toBeGreaterThan(positions[4].y);
  });

  it("mirrors to columns 1 and 2 when tapping the rightmost card", () => {
    const positions = threeColWall();
    const plan = planWallInspector(positions, "r1c2", 3, 312, 6, null);
    expect(plan).not.toBeNull();
    if (!plan) return;

    expect(plan.span.side).toBe("right");
    const byId = new Map(plan.positions.map((p) => [p.id, p]));
    expect(byId.get("r1c0")).toEqual(positions[0]);
    expect(byId.get("r2c0")).toEqual(positions[3]);
    expect(byId.get("r2c1")!.y).toBeGreaterThan(positions[4].y);
    expect(byId.get("r2c2")!.y).toBeGreaterThan(positions[5].y);
  });

  it("switches to actions-and-title pocket when the neighbor card is much taller", () => {
    // Neighbor (r1c1) is 119px taller than tapped card (r1c0), matching W9d.
    const positions = threeColWall(167, 286, 167);
    const plan = planWallInspector(positions, "r1c0", 3, 312, 6, null);
    expect(plan).not.toBeNull();
    if (!plan) return;

    expect(plan.pocketMode).toBe("actions-and-title");
    expect(plan.pocketHeight).toBe(125);
    expect(plan.inspectorFrame.h).toBe(WALL_INSPECTOR_DEFAULT_UNEVEN_H);

    const byId = new Map(plan.positions.map((p) => [p.id, p]));
    // Anne (taller row-1 neighbor) stays fixed; col 2 stays untouched.
    expect(byId.get("r1c1")).toEqual(positions[1]);
    expect(byId.get("r2c2")).toEqual(positions[5]);
    // Inspector sits 6px below Anne's visual bottom edge.
    expect(plan.inspectorFrame.y).toBe(positions[1].y + positions[1].h - WALL_TILE_INSET + 6);
  });

  it("moves only Open and More into the pocket for medium neighbor height differences", () => {
    const positions = threeColWall(167, 240, 167);
    const plan = planWallInspector(positions, "r1c0", 3, 312, 6, null);
    expect(plan).not.toBeNull();
    if (!plan) return;

    expect(plan.pocketMode).toBe("actions-only");
    expect(plan.pocketHeight).toBe(79);
  });

  it("stays in none pocket mode when the neighbor is only slightly taller", () => {
    const positions = threeColWall(167, 190, 167);
    const plan = planWallInspector(positions, "r1c0", 3, 312, 6, null);
    expect(plan).not.toBeNull();
    if (!plan) return;

    expect(plan.pocketMode).toBe("none");
    expect(plan.pocketHeight).toBe(29);
  });

  it("propagates shift to an outside column when a multi-column card bridges into it", () => {
    const w = 312;
    const g = 6;
    const positions: Position[] = [
      { id: "r1c0", x: 0, y: 0, w, h: 168 },
      { id: "r1c1", x: w + g, y: 0, w, h: 168 },
      { id: "r1c2", x: (w + g) * 2, y: 0, w, h: 168 },
      // Multi-column card spanning cols 1 and 2 below row 1.
      { id: "bridge", x: w + g, y: 174, w: w * 2 + g, h: 160 },
      { id: "below_c2", x: (w + g) * 2, y: 340, w, h: 160 },
    ];
    const plan = planWallInspector(positions, "r1c0", 3, w, g, null);
    expect(plan).not.toBeNull();
    if (!plan) return;
    const byId = new Map(plan.positions.map((p) => [p.id, p]));
    expect(byId.get("below_c2")!.y).toBe(byId.get("bridge")!.y + 166);
  });

  it("honors a measured lower height from ResizeObserver", () => {
    const plan = planWallInspector(threeColWall(), "r1c1", 3, 312, 6, 340);
    expect(plan?.inspectorFrame.h).toBe(340);
  });

  it("builds closed SVG paths for left, right, and full-width shapes", () => {
    const tapped = { x: 4, y: 4, w: 304, h: 159 };
    const leftInspector = { x: 4, y: 170, w: 622, h: 295 };
    const rightTapped = { x: 322, y: 4, w: 304, h: 159 };
    const fullInspector = { x: 4, y: 170, w: 304, h: 295 };

    const leftPath = buildWallBlobPath(tapped, leftInspector, "left");
    const rightPath = buildWallBlobPath(rightTapped, leftInspector, "right");
    const fullPath = buildWallBlobPath(tapped, fullInspector, "full");

    for (const p of [leftPath, rightPath, fullPath]) {
      expect(p.startsWith("M ")).toBe(true);
      expect(p.endsWith(" Z")).toBe(true);
      expect(p.includes("NaN")).toBe(false);
    }
    // Left and right shapes include a concave arc (sweep 0).
    expect(leftPath).toContain(" 0 0 0 ");
    expect(rightPath).toContain(" 0 0 0 ");
  });
});
