/**
 * Pure geometry and rules for the tablet wall view's inline joined-blob
 * inspector.
 *
 * The blob is two lanes under the picked card: the detail lane hangs from the
 * card itself, and the notes lane hangs from the card beside it. Unlike
 * `computeLayout`, which packs shortest-column-first and would pull unrelated
 * cards sideways into an untouched column, `planWallInspector` keeps every
 * existing card in its assigned column and only pushes the cards beneath the
 * lanes down.
 */

import type { Position } from "./layout";
import type { LayoutTier } from "./tier";

export const WALL_TILE_INSET = 4;
export const WALL_BLOB_RADIUS = 10;
export const WALL_BLOB_STROKE = 3;
/** Natural lane heights assumed until the DOM reports the real ones. */
export const WALL_DETAIL_DEFAULT_H = 337;
export const WALL_NOTES_DEFAULT_H = 160;
/**
 * A tapped card narrower than this (frame width, in pt) has no room for a lane
 * of its own. Extra small's 119 pt cards are under it; Small's 251 pt are not.
 */
export const WALL_FOOT_MAX_W = 160;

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

/**
 * Where the open Notes or Quotes are drawn: in their own lane under the
 * neighbour card and on under the details, all below the detail content when the
 * wall is one column wide or the tapped card gets a foot, or not at all while
 * neither is open (the blob then stays one column wide, or just the foot).
 */
export type WallNotesPlacement = "lane" | "below" | "none";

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

/** What the lanes hold, as the DOM measured it. A null height is not measured yet. */
export interface WallLaneInput {
  /** The card's notes or quotes are open, so the notes lane exists. */
  hasNotes: boolean;
  /** Natural height of the detail lane's content. */
  detailH: number | null;
  /** Natural height of the notes lane's content. */
  notesH: number | null;
}

export interface WallInspectorPlan {
  tappedId: string;
  span: WallSpan;
  tappedFrame: WallRect;
  /**
   * Under the tapped card, from its bottom edge to the lower lane's end. In foot
   * mode it is the one wide lane across the tapped column and its neighbour,
   * from `footTop` to `blobBottom`.
   */
  detailFrame: WallRect;
  /** Under the neighbour card, from `notesTop` to the lower lane's end; null without a notes lane or in foot mode. */
  notesFrame: WallRect | null;
  notesPlacement: WallNotesPlacement;
  /**
   * The tapped card is too narrow for lanes of its own: its details and its
   * notes share one wide foot, and `span.side` says where the neighbour is.
   */
  foot: boolean;
  blobBottom: number;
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
 * Builds one closed SVG outline whose outer edges sit exactly on the tapped
 * card and the lanes, so callers can clip a double-width stroke to it and get
 * a 3px accent border drawn strictly inward.
 *
 * Without a notes lane (`notes` is null) the outline is one rounded rectangle
 * from the tapped card's top to `blobBottom`. With one, the tapped column's
 * edge runs straight down to a concave fillet that turns out under the
 * neighbour card, and the gutter between the lanes is filled below that point
 * so the lanes read as one piece. The shape is mirrored when the notes lane is
 * on the left.
 *
 * `notes` is the part of the outline under the neighbour column: the notes lane,
 * or the foot's reach past the tapped column. Either way the outline is the
 * same, and it ends on the same `blobBottom`.
 */
export function buildWallBlobPath(
  tapped: WallRect,
  notes: WallRect | null,
  blobBottom: number,
  side: WallSpan["side"],
  radius = WALL_BLOB_RADIUS
): string {
  const tx1 = tapped.x;
  const ty1 = tapped.y;
  const tx2 = tapped.x + tapped.w;
  const bottom = blobBottom;

  if (!notes || side === "full") {
    return roundedRectPath({ x: tx1, y: ty1, w: tapped.w, h: bottom - ty1 }, radius);
  }

  const ny = notes.y;
  const nx1 = notes.x;
  const nx2 = notes.x + notes.w;
  const r = Math.max(0, Math.min(radius, tapped.w / 2, (bottom - ty1) / 2));
  const nr0 = Math.max(0, Math.min(radius, (bottom - ny) / 2));
  // The notes lane's own bottom corner: a short lane must fit its top and
  // bottom corners, so it cannot borrow the tapped column's radius.
  const nb = Math.max(0, Math.min(nr0, notes.w / 2));

  if (side === "left") {
    const ext = Math.max(0, nx2 - tx2);
    const fillet = Math.max(0, Math.min(r, ext / 2, ny - ty1 - r));
    const nr = Math.max(0, Math.min(nr0, ext - fillet));
    return [
      `M ${fmt(tx1 + r)} ${fmt(ty1)}`,
      `L ${fmt(tx2 - r)} ${fmt(ty1)}`,
      `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(tx2)} ${fmt(ty1 + r)}`,
      `L ${fmt(tx2)} ${fmt(ny - fillet)}`,
      fillet > 0
        ? `A ${fmt(fillet)} ${fmt(fillet)} 0 0 0 ${fmt(tx2 + fillet)} ${fmt(ny)}`
        : `L ${fmt(tx2)} ${fmt(ny)}`,
      `L ${fmt(nx2 - nr)} ${fmt(ny)}`,
      `A ${fmt(nr)} ${fmt(nr)} 0 0 1 ${fmt(nx2)} ${fmt(ny + nr)}`,
      `L ${fmt(nx2)} ${fmt(bottom - nb)}`,
      `A ${fmt(nb)} ${fmt(nb)} 0 0 1 ${fmt(nx2 - nb)} ${fmt(bottom)}`,
      `L ${fmt(tx1 + r)} ${fmt(bottom)}`,
      `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(tx1)} ${fmt(bottom - r)}`,
      `L ${fmt(tx1)} ${fmt(ty1 + r)}`,
      `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(tx1 + r)} ${fmt(ty1)}`,
      "Z",
    ].join(" ");
  }

  // Tapped card in the last column: the notes lane is on the left.
  const ext = Math.max(0, tx1 - nx1);
  const fillet = Math.max(0, Math.min(r, ext / 2, ny - ty1 - r));
  const nr = Math.max(0, Math.min(nr0, ext - fillet));
  return [
    `M ${fmt(nx1 + nr)} ${fmt(ny)}`,
    `L ${fmt(tx1 - fillet)} ${fmt(ny)}`,
    fillet > 0
      ? `A ${fmt(fillet)} ${fmt(fillet)} 0 0 0 ${fmt(tx1)} ${fmt(ny - fillet)}`
      : `L ${fmt(tx1)} ${fmt(ny)}`,
    `L ${fmt(tx1)} ${fmt(ty1 + r)}`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(tx1 + r)} ${fmt(ty1)}`,
    `L ${fmt(tx1 + tapped.w - r)} ${fmt(ty1)}`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(tx2)} ${fmt(ty1 + r)}`,
    `L ${fmt(tx2)} ${fmt(bottom - r)}`,
    `A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(tx2 - r)} ${fmt(bottom)}`,
    `L ${fmt(nx1 + nb)} ${fmt(bottom)}`,
    `A ${fmt(nb)} ${fmt(nb)} 0 0 1 ${fmt(nx1)} ${fmt(bottom - nb)}`,
    `L ${fmt(nx1)} ${fmt(ny + nr)}`,
    `A ${fmt(nr)} ${fmt(nr)} 0 0 1 ${fmt(nx1 + nr)} ${fmt(ny)}`,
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

/**
 * Places the two lanes under the tapped card and pushes the cards beneath
 * them down, leaving every other column where it was.
 *
 * All coordinates are frame coordinates, inside each tile's `inset`.
 * `notesTop` is the lower of the neighbour card the notes lane hangs under
 * and the tapped card's own bottom edge. The lanes and the blob end at whichever
 * runs lower. The neighbour column only moves when a notes lane exists.
 *
 * A tapped card under `WALL_FOOT_MAX_W` wide has no room for a lane of its own
 * (Extra small). It gets one wide foot instead, across its own column and the
 * neighbour on the side with the shorter stem: the neighbour whose anchor card
 * ends higher, the right one on a tie. The foot starts where a notes lane
 * would (`notesTop`) and ends at its measured height; the outline is the same
 * shape as the two lanes', with the foot as the part under the neighbour. Only
 * the two spanned columns move.
 *
 * Beside a taller neighbour the foot starts below the tapped card, which would
 * leave an empty stem between the picture and the Open button. So the card comes
 * down to the foot, and the cards above it in its column come down with it: the
 * space ends up at the top of the column, usually off screen, not around the
 * card being read.
 */
export function planWallInspector(
  positions: readonly Position[],
  tappedId: string,
  columns: number,
  columnWidth: number,
  gap: number,
  lanes: WallLaneInput,
  inset = WALL_TILE_INSET
): WallInspectorPlan | null {
  if (columns < 1 || columnWidth <= 0) return null;
  const tapped = positions.find((p) => p.id === tappedId);
  if (!tapped) return null;

  const [tappedStart, tappedEnd] = columnRangeFor(tapped, columnWidth, gap, columns);
  // A tile that spans columns has no single column to hang a lane from.
  if (tappedEnd !== tappedStart) return null;

  const step = columnWidth + gap;

  const tappedFrame: WallRect = {
    x: tapped.x + inset,
    y: tapped.y + inset,
    w: Math.max(0, tapped.w - inset * 2),
    h: Math.max(0, tapped.h - inset * 2),
  };
  const tappedBottom = tappedFrame.y + tappedFrame.h;

  // Cards that start above the tapped card's bottom edge stay where they are:
  // what hangs below the tapped card hangs under them.
  const fixed: Position[] = [];
  for (const p of positions) {
    if (p.id === tappedId) continue;
    if (p.y + inset >= tappedBottom) continue;
    fixed.push(p);
  }
  const fixedIds = new Set(fixed.map((p) => p.id));

  // The card in `col` that the lane under it hangs from: of the fixed cards
  // covering that column, the one that starts lowest.
  const anchorIn = (col: number): { bottom: number; frame: { x: number; w: number } | null } => {
    let top = Number.NEGATIVE_INFINITY;
    let bottom = tappedBottom - gap;
    // The anchor's own edges, when it sits in the column alone: the lane then
    // lines up with the card above it to the pixel, which a width worked out
    // from the column step would miss by the layout's rounding.
    let frame: { x: number; w: number } | null = null;
    for (const p of fixed) {
      const [pStart, pEnd] = columnRangeFor(p, columnWidth, gap, columns);
      if (col < pStart || col > pEnd) continue;
      const frameTop = p.y + inset;
      if (frameTop > top) {
        top = frameTop;
        bottom = p.y + p.h - inset;
        frame =
          pStart === pEnd && pStart === col
            ? { x: p.x + inset, w: Math.max(0, p.w - inset * 2) }
            : null;
      }
    }
    return { bottom, frame };
  };

  // A tapped card too narrow for a lane of its own gets one foot across itself
  // and a neighbour, on whichever side leaves the shorter stem.
  const foot = columns >= 2 && tappedFrame.w < WALL_FOOT_MAX_W;
  let span = wallInspectorSpan(columns, tappedStart);
  if (foot) {
    const right = tappedStart + 1 < columns ? tappedStart + 1 : null;
    const left = tappedStart > 0 ? tappedStart - 1 : null;
    const pick =
      right === null
        ? (left as number)
        : left === null
          ? right
          : anchorIn(left).bottom < anchorIn(right).bottom
            ? left
            : right;
    span = {
      startCol: Math.min(tappedStart, pick),
      endCol: Math.max(tappedStart, pick),
      count: 2,
      tappedCol: tappedStart,
      side: pick > tappedStart ? "left" : "right",
    };
  }
  const neighbourCol =
    span.count === 2 ? (span.tappedCol === span.startCol ? span.endCol : span.startCol) : null;

  const notesPlacement: WallNotesPlacement = !lanes.hasNotes
    ? "none"
    : neighbourCol === null || foot
      ? "below"
      : "lane";

  const anchor = neighbourCol === null ? null : anchorIn(neighbourCol);
  // Where the lane under the neighbour column starts, which is where the foot
  // starts too.
  const notesTop = Math.round(Math.max((anchor?.bottom ?? tappedBottom - gap) + gap, tappedBottom));

  const detailH = Math.max(
    0,
    Math.round(lanes.detailH !== null && lanes.detailH > 0 ? lanes.detailH : WALL_DETAIL_DEFAULT_H)
  );
  const notesH =
    notesPlacement === "lane"
      ? Math.max(
          0,
          Math.round(lanes.notesH !== null && lanes.notesH > 0 ? lanes.notesH : WALL_NOTES_DEFAULT_H)
        )
      : 0;
  // The foot's content is one flow starting at `notesTop`; the lanes' detail
  // content starts at the tapped card's bottom edge.
  const blobBottom = Math.round(
    foot
      ? notesTop + detailH
      : Math.max(tappedBottom + detailH, notesPlacement === "lane" ? notesTop + notesH : 0)
  );

  // How far the card comes down to stand on its foot.
  const drop = foot ? notesTop - tappedBottom : 0;
  tappedFrame.y += drop;
  const dropped = new Set<string>();
  if (drop > 0) {
    dropped.add(tappedId);
    const over = fixed.filter((p) => {
      const [pStart, pEnd] = columnRangeFor(p, columnWidth, gap, columns);
      return p.y < tapped.y && pStart <= tappedStart && tappedStart <= pEnd;
    });
    // A card across several columns stays, and so does all that is above it.
    const held = over
      .filter((p) => p.w > tapped.w + gap)
      .reduce((low, p) => Math.max(low, p.y + p.h), Number.NEGATIVE_INFINITY);
    for (const p of over) if (p.y >= held) dropped.add(p.id);
  }

  // The part of the outline under the neighbour column: its notes lane, or the
  // foot's reach beyond the tapped column.
  const neighbourPart: WallRect | null =
    (notesPlacement === "lane" || foot) && neighbourCol !== null
      ? {
          x: anchor?.frame?.x ?? Math.round(neighbourCol * step) + inset,
          y: notesTop,
          // computeLayout floors a one-column card's width, so the fallback does too.
          w: anchor?.frame?.w ?? Math.max(0, Math.floor(columnWidth) - inset * 2),
          h: blobBottom - notesTop,
        }
      : null;
  const notesFrame: WallRect | null = foot ? null : neighbourPart;
  let detailFrame: WallRect = {
    x: tappedFrame.x,
    y: tappedBottom + drop,
    w: tappedFrame.w,
    h: blobBottom - tappedBottom - drop,
  };
  if (foot && neighbourPart) {
    const footLeft = Math.min(tappedFrame.x, neighbourPart.x);
    const footRight = Math.max(tappedFrame.x + tappedFrame.w, neighbourPart.x + neighbourPart.w);
    detailFrame = { x: footLeft, y: notesTop, w: footRight - footLeft, h: blobBottom - notesTop };
  }

  // Seed the columns the lanes cover: the first card below them lands one gap
  // under the blob. A card that spans columns carries its shift into every
  // column it covers, so nothing it sits above is overlapped.
  const seedY = blobBottom + gap - inset;
  const seeded = new Set<number>([span.tappedCol]);
  if (neighbourPart && neighbourCol !== null) seeded.add(neighbourCol);

  const below = positions
    .filter((p) => p.id !== tappedId && !fixedIds.has(p.id))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const colDelta = new Map<number, number>();
  const deltaById = new Map<string, number>();
  for (const p of below) {
    const [pStart, pEnd] = columnRangeFor(p, columnWidth, gap, columns);
    let delta = 0;
    for (let c = pStart; c <= pEnd; c++) {
      if (!colDelta.has(c) && seeded.has(c)) colDelta.set(c, Math.max(0, seedY - p.y));
      delta = Math.max(delta, colDelta.get(c) ?? 0);
    }
    if (delta > 0) {
      for (let c = pStart; c <= pEnd; c++) colDelta.set(c, delta);
      deltaById.set(p.id, delta);
    }
  }

  const baseMax = positions.reduce((m, p) => Math.max(m, p.y + p.h), 0);
  let totalHeight = Math.max(baseMax, blobBottom + inset);
  const shiftedPositions = positions.map((p) => {
    const delta = dropped.has(p.id) ? drop : (deltaById.get(p.id) ?? 0);
    const next: Position = delta > 0 ? { ...p, y: Math.round(p.y + delta) } : p;
    totalHeight = Math.max(totalHeight, next.y + next.h);
    return next;
  });

  const left = neighbourPart ? Math.min(tappedFrame.x, neighbourPart.x) : tappedFrame.x;
  const right = neighbourPart
    ? Math.max(tappedFrame.x + tappedFrame.w, neighbourPart.x + neighbourPart.w)
    : tappedFrame.x + tappedFrame.w;
  const viewBox: WallRect = {
    x: left,
    y: tappedFrame.y,
    w: right - left,
    h: blobBottom - tappedFrame.y,
  };

  return {
    tappedId,
    span,
    tappedFrame,
    detailFrame,
    notesFrame,
    notesPlacement,
    foot,
    blobBottom,
    blobPath: buildWallBlobPath(tappedFrame, neighbourPart, blobBottom, span.side),
    viewBox,
    positions: shiftedPositions,
    totalHeight,
  };
}
