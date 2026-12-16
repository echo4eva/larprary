import type { LayoutTier } from "./tier";

/**
 * Whether the table carries the inspector in the row it belongs to.
 *
 * On a tablet the 320pt column costs the table a third of its width to
 * describe one row that is on screen anyway, so the block opens under that
 * row instead and the column stands aside. A desktop keeps its column and a
 * phone its sheet; the block belongs to the tier that has the width for a
 * table but cannot spare a column for a panel.
 *
 * Pure, so the answer is testable: the table asks this and paints no block
 * when it says no. Every fact it needs is one the caller already holds.
 */
export interface InlineBlockFacts {
  tier: LayoutTier;
  /** The table is the surface on screen, not the wall and not From Notes. */
  tableShowing: boolean;
  /** How many rows are picked. The block describes one. */
  selectionCount: number;
  /** Picking a set is the selection bar's business, not the block's. */
  selectionMode: boolean;
  /** The Inspector is switched off in the view's menu. */
  inspectorHidden: boolean;
}

export function showsInlineBlock(facts: InlineBlockFacts): boolean {
  return (
    facts.tier === "tablet" &&
    facts.tableShowing &&
    !facts.selectionMode &&
    facts.selectionCount === 1 &&
    !facts.inspectorHidden
  );
}

/**
 * Whether the block stays put under the header while the rows scroll behind
 * it, or rides along with the row it belongs to.
 *
 * The block is the tablet's inspector (`showsInlineBlock`), and on a tablet it
 * must not pin: a thumb dragging the list expects the piece it opened to travel
 * with the row underneath it, and a block that holds its place fights the drag.
 * A desktop asking for one keeps the pinned block the column's stand-in was
 * drawn as.
 *
 * A tier of "tablet" is already the touch answer: `layoutTier` says "desktop"
 * for anything the platform does not report as mobile, so nothing pointed at
 * with a mouse reaches this branch.
 */
export function pinsInlineBlock(tier: LayoutTier): boolean {
  return tier !== "tablet";
}
