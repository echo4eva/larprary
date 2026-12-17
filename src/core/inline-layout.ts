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

export type InlineColumns = "three" | "two" | "one";

/**
 * Inner width at which the tablet's two-column block gets the wider preview
 * share (a 220px minimum for the thumbnail, notes and quotes, plus the
 * metadata column beside it and one 16px gap). The mode names predate the
 * two-column block; above this line the preview takes 30%, below it 34%.
 */
export const INLINE_THREE_MIN = 700;

/**
 * Inner width down to which the preview and metadata still share one row:
 * at the narrowest, the 200px preview minimum, the 16px gap and the metadata
 * between them. Narrower than this the parts stack in one column.
 */
export const INLINE_TWO_MIN = 440;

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
 * Which grid the block uses for its inner content width.
 *
 * `three` and `two` are both the tablet's two-column block, thumbnail (with
 * notes and quotes) beside the details; `three` gives the preview 30% from
 * 700px of inner width up and `two` gives it 34% down to 440px. `one` stacks
 * the parts for the narrowest split panes.
 */
export function inlineColumns(contentWidth: number): InlineColumns {
  if (!Number.isFinite(contentWidth)) return "one";
  if (contentWidth >= INLINE_THREE_MIN) return "three";
  if (contentWidth >= INLINE_TWO_MIN) return "two";
  return "one";
}
