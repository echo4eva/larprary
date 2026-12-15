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
