/**
 * How wide the expanded row's block may be, and how its three parts fit in
 * that width.
 *
 * The block stands in the table's scroll box, but the person reads it against
 * the visible pane: the table can be wider than the pane (saved column widths
 * are the common reason on a tablet), and a block sized to the table would
 * run off the right edge while the table is scrolled sideways. So its width
 * is the scroll pane's client width, less any horizontal padding the pane
 * carries.
 *
 * Pure, so the arithmetic is testable; the table reads the numbers and the
 * stylesheet lays out the three parts from the mode this returns.
 */

export type InlineColumns = "three" | "two" | "one";

/**
 * Inner width at which the three-column board layout fits.
 *
 * The columns need a 190px preview card, a 200px action column (Delete and
 * More each keep a full label at 44pt touch targets) and 278px for the
 * metadata column, plus two 16px gaps: 190 + 200 + 278 + 32 = 700. Below this
 * the three parts reflow instead of clipping.
 */
export const INLINE_THREE_MIN = 700;

/**
 * Inner width down to which the preview card and the actions share one row
 * with the metadata spanning below them. Their own minimums are 190 + 200 +
 * 16 = 406; 440 leaves room for the card to read as a card and the buttons to
 * stay comfortable. Narrower than this the parts stack in one column.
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
 * `three` is the board's preview card / button column / metadata column.
 * `two` keeps the preview card and buttons side by side and drops the
 * metadata below them at full width, where its pills and fields have room.
 * `one` stacks all three for the narrowest split panes.
 */
export function inlineColumns(contentWidth: number): InlineColumns {
  if (!Number.isFinite(contentWidth)) return "one";
  if (contentWidth >= INLINE_THREE_MIN) return "three";
  if (contentWidth >= INLINE_TWO_MIN) return "two";
  return "one";
}
