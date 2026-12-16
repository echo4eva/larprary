import type { Position } from "./layout";

/**
 * The whiteboard: a category drawn as a freeform canvas, each card where it
 * was dropped.
 *
 * A position is two keys in the note's own frontmatter, because that is the
 * one per-card store that travels with the note through sync and edits. They
 * are absolute canvas coordinates in whole pixels, the origin being the
 * canvas's top-left corner. No width or height is stored: a card is as wide as
 * the view makes it, which is what lets the same note sit on a wall, in a
 * narrow pane and on a board without any of them disagreeing about its size.
 *
 * Pure, no DOM and no Obsidian.
 */

export const BOARD_X_KEY = "board-x";
export const BOARD_Y_KEY = "board-y";

/**
 * How far the canvas runs past the furthest card, so there is always room to
 * drop one beyond it and a card at the edge is not flush against the scroll
 * bar.
 */
export const BOARD_MARGIN = 96;

/** A drag shorter than this is a click that wobbled, and moves nothing. */
export const BOARD_DRAG_SLOP = 4;

export interface BoardSpot {
  x: number;
  y: number;
}

export interface BoardSize {
  width: number;
  height: number;
}

/** A coordinate as the board keeps it: whole pixels, never left of or above the canvas. */
function whole(value: number): number {
  return Math.max(0, Math.round(value)) || 0;
}

/** A spot as the board keeps it. */
export function roundSpot(spot: BoardSpot): BoardSpot {
  return { x: whole(spot.x), y: whole(spot.y) };
}

function coordinate(value: unknown): number | null {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : NaN;
  return Number.isFinite(number) ? whole(number) : null;
}

/**
 * Where a note says it sits, or null when it says nothing.
 *
 * Both keys or neither: one alone is half a position, and acting on it would
 * put the card on an edge it was never dragged to. Such a card falls back to
 * the computed arrangement like any other that was never placed. A hand-typed
 * value is read the way it was meant, so a fraction rounds and a negative
 * stops at the canvas edge rather than hiding the card off it.
 */
export function readBoardSpot(frontmatter: Readonly<Record<string, unknown>>): BoardSpot | null {
  const x = coordinate(frontmatter[BOARD_X_KEY]);
  const y = coordinate(frontmatter[BOARD_Y_KEY]);
  return x === null || y === null ? null : { x, y };
}

/**
 * Writes a spot into a frontmatter object, or takes it out with null.
 *
 * What processFrontMatter is handed, kept here so the key names and the
 * rounding are decided once and a card that was never dragged is the only
 * kind that has neither key.
 */
export function writeBoardSpot(frontmatter: Record<string, unknown>, spot: BoardSpot | null): void {
  if (!spot) {
    delete frontmatter[BOARD_X_KEY];
    delete frontmatter[BOARD_Y_KEY];
    return;
  }
  const kept = roundSpot(spot);
  frontmatter[BOARD_X_KEY] = kept.x;
  frontmatter[BOARD_Y_KEY] = kept.y;
}

/**
 * The computed arrangement with every placed card moved to where it was put.
 *
 * Only the corner is overridden. Width and height stay what the layout gave
 * the card, and a card nobody placed keeps the slot computeLayout found for
 * it, so a board that has never been dragged on is the wall exactly as it was.
 */
export function arrangeBoard(
  computed: readonly Position[],
  spots: ReadonlyMap<string, BoardSpot>
): Position[] {
  return computed.map((position) => {
    const spot = spots.get(position.id);
    return spot ? { ...position, x: spot.x, y: spot.y } : position;
  });
}

/**
 * How big the canvas is: enough for the furthest card and a margin past it,
 * and never less than the viewport, so a sparse board still fills the pane
 * and does not scroll.
 */
export function boardExtent(
  positions: readonly Position[],
  viewport: BoardSize,
  margin = BOARD_MARGIN
): BoardSize {
  let right = 0;
  let bottom = 0;
  for (const position of positions) {
    right = Math.max(right, position.x + position.w);
    bottom = Math.max(bottom, position.y + position.h);
  }
  return {
    width: Math.max(viewport.width, right + margin),
    height: Math.max(viewport.height, bottom + margin),
  };
}

/** What a drag is measured from, and what it is measured against. */
export interface BoardDrag {
  /** Where the card was when it was picked up, in canvas coordinates. */
  origin: BoardSpot;
  /** The pointer then and now, in client pixels. */
  pointerStart: BoardSpot;
  pointerNow: BoardSpot;
  /**
   * How far the canvas had been scrolled then and now. The pointer is on the
   * screen and the card is on the canvas; a canvas that moved under a held
   * card has carried the card with it, and the difference is part of the
   * distance travelled.
   */
  scrollStart: BoardSpot;
  scrollNow: BoardSpot;
  /** Screen pixels per canvas pixel. One until the board can zoom. */
  zoom?: number;
}

/**
 * Where a dragged card lands: its origin plus how far the pointer has gone
 * across the canvas, in whole pixels and never off its top-left corner.
 *
 * No snapping and no alignment: the card goes exactly where the hand does.
 */
export function dragSpot(drag: BoardDrag): BoardSpot {
  const zoom = drag.zoom && drag.zoom > 0 ? drag.zoom : 1;
  return roundSpot({
    x: drag.origin.x + (drag.pointerNow.x - drag.pointerStart.x + drag.scrollNow.x - drag.scrollStart.x) / zoom,
    y: drag.origin.y + (drag.pointerNow.y - drag.pointerStart.y + drag.scrollNow.y - drag.scrollStart.y) / zoom,
  });
}

/** Whether a pointer has travelled far enough from where it went down to be a drag. */
export function pastDragSlop(from: BoardSpot, to: BoardSpot): boolean {
  return Math.hypot(to.x - from.x, to.y - from.y) >= BOARD_DRAG_SLOP;
}
