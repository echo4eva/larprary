/**
 * How wide the expanded row's block may be, and how its parts fit in that
 * width.
 *
 * The block stands in the table's scroll box, but the person reads it against
 * the visible pane: the table can be wider than the pane (saved column widths
 * are the common reason on a tablet), and a block sized to the table would
 * run off the right edge while the table is scrolled sideways. So its width
 * is the scroll pane's client width, less any horizontal padding the pane
 * carries.
 *
 * Pure, so the arithmetic is testable; the table reads the numbers and the
 * stylesheet lays out the parts from the mode this returns.
 */

export type InlineColumns = "two" | "one";

/**
 * Inner width down to which the picture and the details still share one row.
 * Narrower than this the parts stack in one column.
 */
export const INLINE_TWO_MIN = 440;

/** Between the block's two halves. It has to match `gap` on `goko-inline-row`. */
export const INLINE_HALF_GAP = 15;
/** How tall a picture may be where it stands above the details instead of beside them. */
export const INLINE_STACKED_COVER_H = 200;
/**
 * No picture is drawn narrower than this. A tall phone's screenshot is about 72
 * wide beside the details, so only a screenshot of a whole long page is thin
 * enough to reach it, and that one shows its top.
 */
export const INLINE_COVER_MIN_W = 64;
/** A player needs room for its own buttons, so an upright video stands between bars. */
export const INLINE_VIDEO_MIN_W = 160;

/** The visible pane width the block may occupy, with the pane's padding out. */
export function inlineBlockWidth(
  clientWidth: number,
  paddingLeft = 0,
  paddingRight = 0
): number {
  const width = clientWidth - Math.max(0, paddingLeft) - Math.max(0, paddingRight);
  if (!Number.isFinite(width)) return 0;
  return Math.max(0, Math.floor(width));
}

/**
 * Whether the picture stands beside the details or, in the narrowest split
 * panes, above them.
 */
export function inlineColumns(contentWidth: number): InlineColumns {
  return contentWidth >= INLINE_TWO_MIN ? "two" : "one";
}

/** Half the block, which is the most a picture takes and the least the details get. */
export function inlineHalf(contentWidth: number): number {
  return Math.max(0, Math.floor((contentWidth - INLINE_HALF_GAP) / 2));
}

/**
 * The picture's box: its own shape, as large as fits in half the block and no
 * taller than the details beside it, so nothing is cropped or stretched and
 * the two end level. `ratio` is width over height.
 */
export function coverBox(
  ratio: number,
  contentWidth: number,
  detailsHeight: number,
  minWidth = INLINE_COVER_MIN_W
): { width: number; height: number } {
  const stacked = inlineColumns(contentWidth) === "one";
  const maxW = stacked ? Math.max(0, contentWidth) : inlineHalf(contentWidth);
  const maxH = stacked ? INLINE_STACKED_COVER_H : Math.max(0, detailsHeight);
  const shape = Number.isFinite(ratio) && ratio > 0 ? ratio : 4 / 3;
  const width = Math.min(maxW, maxH * shape);
  return {
    width: Math.round(Math.max(width, Math.min(minWidth, maxW))),
    height: Math.round(width / shape),
  };
}
