/**
 * Pure geometry and rules for the tablet wall view's inline joined-blob
 * inspector.
 *
 * Unlike `computeLayout`, which packs shortest-column-first and would pull
 * unrelated cards sideways into the untouched column, `planWallInspector`
 * keeps every existing card in its assigned column and shifts only the cards
 * beneath the two spanned columns.
 */

import type { Position } from "./layout";
import type { LayoutTier } from "./tier";

export const WALL_TILE_INSET = 4;
export const WALL_BLOB_RADIUS = 10;
export const WALL_BLOB_STROKE = 3;
/** Minimum vertical space beneath a short card to move Open/More up into the pocket. */
export const WALL_POCKET_ACTIONS_MIN = 64;
/** Minimum vertical space beneath a short card to move Title up beside Open/More. */
export const WALL_POCKET_TITLE_MIN = 112;
/** Default lower-box heights measured on D4b before the DOM ResizeObserver reports. */
export const WALL_INSPECTOR_DEFAULT_EVEN_H = 295;
export const WALL_INSPECTOR_DEFAULT_UNEVEN_H = 239;

export interface WallRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WallSpan {
  startCol: number;
  endCol: number;
  count: number;
  tappedCol: number;
  side: "left" | "right" | "full";
}

export type WallPocketMode = "none" | "actions-only" | "actions-and-title";

export interface WallInspectorFacts {
  tier: LayoutTier;
  wallShowing: boolean;
  selectionCount: number;
  selectionMode: boolean;
  inspectorHidden: boolean;
  /** Free-placement whiteboards keep fixed coordinates and do not reflow. */
  board: boolean;
  /** Grouped island sections do not reflow around an inline wall blob. */
  islands: boolean;
}

export interface WallInspectorPlan {
  tappedId: string;
  span: WallSpan;
  tappedFrame: WallRect;
  inspectorFrame: WallRect;
  pocketMode: WallPocketMode;
  pocketHeight: number;
  blobPath: string;
  viewBox: WallRect;
  positions: Position[];
  totalHeight: number;
}

export function showsWallInlineInspector(facts: WallInspectorFacts): boolean {
  return (
    facts.tier === "tablet" &&
    facts.wallShowing &&
    !facts.selectionMode &&
    facts.selectionCount === 1 &&
    !facts.inspectorHidden &&
    !facts.board &&
    !facts.islands
  );
}

export function wallInspectorSpan(columns: number, tappedCol: number): WallSpan {
  const safeCols = Math.max(1, Math.floor(columns));
  const safeCol = Math.max(0, Math.min(safeCols - 1, Math.floor(tappedCol)));

  if (safeCols === 1) {
    return { startCol: 0, endCol: 0, count: 1, tappedCol: 0, side: "full" };
  }
  if (safeCols === 2) {
    return {
      startCol: 0,
      endCol: 1,
      count: 2,
      tappedCol: safeCol,
      side: safeCol === 0 ? "left" : "right",
    };
  }
  if (safeCol < safeCols - 1) {
    return {
      startCol: safeCol,
      endCol: safeCol + 1,
      count: 2,
      tappedCol: safeCol,
      side: "left",
    };
  }
  return {
    startCol: safeCol - 1,
    endCol: safeCol,
    count: 2,
    tappedCol: safeCol,
    side: "right",
  };
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");
}

function roundedRectPath(r: WallRect, radius: number): string {
  const rad = Math.max(0, Math.min(radius, r.w / 2, r.h / 2));
  const x1 = r.x;
  const y1 = r.y;
  const x2 = r.x + r.w;
  const y2 = r.y + r.h;
  return [
    `M ${fmt(x1 + rad)} ${fmt(y1)}`,
    `L ${fmt(x2 - rad)} ${fmt(y1)}`,
    `A ${fmt(rad)} ${fmt(rad)} 0 0 1 ${fmt(x2)} ${fmt(y1 + rad)}`,
    `L ${fmt(x2)} ${fmt(y2 - rad)}`,
    `A ${fmt(rad)} ${fmt(rad)} 0 0 1 ${fmt(x2 - rad)} ${fmt(y2)}`,
    `L ${fmt(x1 + rad)} ${fmt(y2)}`,
    `A ${fmt(rad)} ${fmt(rad)} 0 0 1 ${fmt(x1)} ${fmt(y2 - rad)}`,
    `L ${fmt(x1)} ${fmt(y1 + rad)}`,
    `A ${fmt(rad)} ${fmt(rad)} 0 0 1 ${fmt(x1 + rad)} ${fmt(y1)}`,
    "Z",
  ].join(" ");
}

/**
 * Builds one closed SVG outline whose outer edges sit exactly on `tappedFrame`
 * and `inspectorFrame`, joined by a tangent-continuous concave inner fillet.
 * Callers clip a double-width stroke to this path so the 3px accent border
 * draws strictly inward with no seam or bleed outside the card bounds.
 */
export function buildWallBlobPath(
  tapped: WallRect,
  inspector: WallRect,
  side: WallSpan["side"],
  radius = WALL_BLOB_RADIUS
): string {
  const tx1 = tapped.x;
  const ty1 = tapped.y;
  const tx2 = tapped.x + tapped.w;
  const ty2 = tapped.y + tapped.h;
  const ix1 = inspector.x;
  const iy = inspector.y;
  const ix2 = inspector.x + inspector.w;
  const iy2 = inspector.y + inspector.h;

  if (side === "full" || Math.abs(inspector.w - tapped.w) < 0.5) {
    return roundedRectPath({ x: ix1, y: ty1, w: ix2 - ix1, h: iy2 - ty1 }, radius);
  }

  const r = Math.max(0, Math.min(radius, tapped.w / 2, tapped.h / 2, inspector.h / 2));

  if (side === "left") {
    const ext = Math.max(0, ix2 - tx2);
    const gapY = Math.max(0, iy - ty2);
    const fillet = Math.max(0, Math.min(r, ext / 2, gapY));
    const topRightR = Math.max(0, Math.min(r, ext - fillet, inspector.h / 2));
    return [
      `M ${fmt(tx1 + r)} ${fmt(ty1)}`,
      `L ${fmt(tx2 - r)} ${fmt(ty1)}`,
      `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(tx2)} ${fmt(ty1 + r)}`,
      `L ${fmt(tx2)} ${fmt(iy - fillet)}`,
      fillet > 0
        ? `A ${fmt(fillet)} ${fmt(fillet)} 0 0 0 ${fmt(tx2 + fillet)} ${fmt(iy)}`
        : `L ${fmt(tx2)} ${fmt(iy)}`,
      `L ${fmt(ix2 - topRightR)} ${fmt(iy)}`,
      `A ${fmt(topRightR)} ${fmt(topRightR)} 0 0 1 ${fmt(ix2)} ${fmt(iy + topRightR)}`,
      `L ${fmt(ix2)} ${fmt(iy2 - r)}`,
      `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(ix2 - r)} ${fmt(iy2)}`,
      `L ${fmt(ix1 + r)} ${fmt(iy2)}`,
      `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(ix1)} ${fmt(iy2 - r)}`,
      `L ${fmt(tx1)} ${fmt(ty1 + r)}`,
      `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(tx1 + r)} ${fmt(ty1)}`,
      "Z",
    ].join(" ");
  }

  // Rightmost card mirrored: straight shared right edge, concave fillet on the left.
  const ext = Math.max(0, tx1 - ix1);
  const gapY = Math.max(0, iy - ty2);
  const fillet = Math.max(0, Math.min(r, ext / 2, gapY));
  const topLeftR = Math.max(0, Math.min(r, ext - fillet, inspector.h / 2));
  return [
    `M ${fmt(tx1 + r)} ${fmt(ty1)}`,
    `L ${fmt(tx2 - r)} ${fmt(ty1)}`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(tx2)} ${fmt(ty1 + r)}`,
    `L ${fmt(ix2)} ${fmt(iy2 - r)}`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(ix2 - r)} ${fmt(iy2)}`,
    `L ${fmt(ix1 + r)} ${fmt(iy2)}`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(ix1)} ${fmt(iy2 - r)}`,
    `L ${fmt(ix1)} ${fmt(iy + topLeftR)}`,
    `A ${fmt(topLeftR)} ${fmt(topLeftR)} 0 0 1 ${fmt(ix1 + topLeftR)} ${fmt(iy)}`,
    `L ${fmt(tx1 - fillet)} ${fmt(iy)}`,
    fillet > 0
      ? `A ${fmt(fillet)} ${fmt(fillet)} 0 0 0 ${fmt(tx1)} ${fmt(iy - fillet)}`
      : `L ${fmt(tx1)} ${fmt(iy)}`,
    `L ${fmt(tx1)} ${fmt(ty1 + r)}`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(tx1 + r)} ${fmt(ty1)}`,
    "Z",
  ].join(" ");
}

function columnRangeFor(pos: Position, columnWidth: number, gap: number, columns: number): [number, number] {
  const step = columnWidth + gap;
  if (step <= 0) return [0, 0];
  const start = Math.max(0, Math.min(columns - 1, Math.round(pos.x / step)));
  const spanCount = Math.max(1, Math.round((pos.w + gap) / step));
  const end = Math.max(start, Math.min(columns - 1, start + spanCount - 1));
  return [start, end];
}

export function planWallInspector(
  positions: readonly Position[],
  tappedId: string,
  columns: number,
  columnWidth: number,
  gap: number,
  measuredLowerHeight: number | null,
  inset = WALL_TILE_INSET
): WallInspectorPlan | null {
  if (columns < 1 || columnWidth <= 0) return null;
  const tapped = positions.find((p) => p.id === tappedId);
  if (!tapped) return null;

  const [tappedStart, tappedEnd] = columnRangeFor(tapped, columnWidth, gap, columns);
  // Multi-column folder tiles cannot host the 2-column clipping inspector.
  if (tappedEnd !== tappedStart) return null;

  const span = wallInspectorSpan(columns, tappedStart);
  const step = columnWidth + gap;

  const tappedFrame: WallRect = {
    x: tapped.x + inset,
    y: tapped.y + inset,
    w: Math.max(0, tapped.w - inset * 2),
    h: Math.max(0, tapped.h - inset * 2),
  };
  const tappedFrameBottom = tappedFrame.y + tappedFrame.h;

  // Row-1 neighbor(s) overlapping the other spanned column whose top starts
  // above the tapped card's bottom edge fix the floor above the inspector.
  let neighborFrameBottom = tappedFrameBottom;
  const fixedNeighborIds = new Set<string>();
  for (const p of positions) {
    if (p.id === tappedId) continue;
    const [pStart, pEnd] = columnRangeFor(p, columnWidth, gap, columns);
    const overlapsSpan = pEnd >= span.startCol && pStart <= span.endCol;
    if (!overlapsSpan) continue;
    // Skip cards already strictly below the tapped card in the tapped column.
    if (pStart <= span.tappedCol && pEnd >= span.tappedCol && p.y >= tapped.y + tapped.h - 1) {
      continue;
    }
    const pFrameTop = p.y + inset;
    const pFrameBottom = p.y + p.h - inset;
    if (pFrameTop < tappedFrameBottom) {
      fixedNeighborIds.add(p.id);
      if (pFrameBottom > neighborFrameBottom) neighborFrameBottom = pFrameBottom;
    }
  }

  const inspectorLeft = Math.round(span.startCol * step);
  const inspectorOuterW = Math.round(columnWidth * span.count + gap * (span.count - 1));
  const inspectorFrameTop = Math.round(neighborFrameBottom + gap);
  const pocketHeight = Math.max(0, inspectorFrameTop - tappedFrameBottom);
  const pocketMode: WallPocketMode =
    span.count >= 2 && pocketHeight >= WALL_POCKET_TITLE_MIN
      ? "actions-and-title"
      : span.count >= 2 && pocketHeight >= WALL_POCKET_ACTIONS_MIN
        ? "actions-only"
        : "none";

  const lowerHeight =
    measuredLowerHeight !== null && measuredLowerHeight > 0
      ? Math.round(measuredLowerHeight)
      : pocketMode === "actions-and-title"
        ? WALL_INSPECTOR_DEFAULT_UNEVEN_H
        : WALL_INSPECTOR_DEFAULT_EVEN_H;

  const inspectorFrame: WallRect = {
    x: inspectorLeft + inset,
    y: inspectorFrameTop,
    w: Math.max(0, inspectorOuterW - inset * 2),
    h: lowerHeight,
  };

  const shiftedFirstVisualTop = inspectorFrame.y + inspectorFrame.h + gap;

  // Compute one shift delta per covered column from the earliest card that
  // sits below the tapped/neighbor row in that column. If a spanning card
  // bridges into an outside column, carry its shift down that column too so
  // it never overlaps cards below it.
  const firstBelowTopByCol = new Map<number, number>();
  for (const p of positions) {
    if (p.id === tappedId || fixedNeighborIds.has(p.id)) continue;
    const [pStart, pEnd] = columnRangeFor(p, columnWidth, gap, columns);
    if (pEnd < span.startCol || pStart > span.endCol) continue;
    const visualTop = p.y + inset;
    for (let c = Math.max(pStart, span.startCol); c <= Math.min(pEnd, span.endCol); c++) {
      const prev = firstBelowTopByCol.get(c);
      if (prev === undefined || visualTop < prev) firstBelowTopByCol.set(c, visualTop);
    }
  }

  const shiftByCol = new Map<number, number>();
  for (const [c, firstTop] of firstBelowTopByCol) {
    shiftByCol.set(c, Math.max(0, shiftedFirstVisualTop - firstTop));
  }

  let propagated = true;
  while (propagated) {
    propagated = false;
    for (const p of positions) {
      if (p.id === tappedId || fixedNeighborIds.has(p.id)) continue;
      const [pStart, pEnd] = columnRangeFor(p, columnWidth, gap, columns);
      if (pStart === pEnd) continue;
      let maxDelta = 0;
      for (let c = pStart; c <= pEnd; c++) maxDelta = Math.max(maxDelta, shiftByCol.get(c) ?? 0);
      if (maxDelta <= 0) continue;
      for (let c = pStart; c <= pEnd; c++) {
        if ((shiftByCol.get(c) ?? 0) < maxDelta) {
          shiftByCol.set(c, maxDelta);
          propagated = true;
        }
      }
    }
  }

  const baseMax = positions.reduce((m, p) => Math.max(m, p.y + p.h), 0);
  let totalHeight = Math.max(baseMax, inspectorFrame.y + inspectorFrame.h + inset);
  const shiftedPositions = positions.map((p) => {
    if (p.id === tappedId || fixedNeighborIds.has(p.id)) {
      totalHeight = Math.max(totalHeight, p.y + p.h);
      return p;
    }
    const [pStart, pEnd] = columnRangeFor(p, columnWidth, gap, columns);
    let delta = 0;
    for (let c = pStart; c <= pEnd; c++) {
      delta = Math.max(delta, shiftByCol.get(c) ?? 0);
    }
    const next: Position = delta > 0 ? { ...p, y: Math.round(p.y + delta) } : p;
    totalHeight = Math.max(totalHeight, next.y + next.h);
    return next;
  });

  const viewBox: WallRect = {
    x: Math.min(tappedFrame.x, inspectorFrame.x),
    y: tappedFrame.y,
    w: Math.max(tappedFrame.x + tappedFrame.w, inspectorFrame.x + inspectorFrame.w) - Math.min(tappedFrame.x, inspectorFrame.x),
    h: inspectorFrame.y + inspectorFrame.h - tappedFrame.y,
  };

  return {
    tappedId,
    span,
    tappedFrame,
    inspectorFrame,
    pocketMode,
    pocketHeight,
    blobPath: buildWallBlobPath(tappedFrame, inspectorFrame, span.side),
    viewBox,
    positions: shiftedPositions,
    totalHeight,
  };
}
