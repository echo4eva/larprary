import type { ReadingStatus } from "./reading";
import type { LayoutTier } from "./tier";

/** Selected row height in pixels on a tablet when expanded. */
export const TABLET_OPEN_ROW_HEIGHT = 52;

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

/**
 * Whether the selected row carries the tablet Open button and More button.
 *
 * Moves Open and More onto the selected row in the tablet table so the
 * expanded block beneath it stays details-only.
 */
export function showsTabletRowBar(facts: InlineBlockFacts): boolean {
  return showsInlineBlock(facts);
}

/**
 * Whether the inline Status section displays the progress bar under the pills.
 *
 * Only shown while status is Reading; hidden for Unread, Seen, Done, Reference,
 * and unset statuses.
 */
export function showsInlineReadingBar(status: ReadingStatus): boolean {
  return status === "reading";
}

export interface QuoteSlice<T> {
  visible: T[];
  hiddenCount: number;
  toggleLabel: string;
}

/**
 * Limits inline quotes to the first card until expanded when more than one
 * quote exists.
 */
export function sliceInlineQuotes<T>(entries: readonly T[], expanded: boolean): QuoteSlice<T> {
  if (entries.length <= 1 || expanded) {
    return {
      visible: [...entries],
      hiddenCount: 0,
      toggleLabel: entries.length > 1 ? "Show less" : "",
    };
  }
  return {
    visible: [entries[0]],
    hiddenCount: entries.length - 1,
    toggleLabel: `Show all ${entries.length}`,
  };
}

export interface RowCell {
  /** The cell's column class, e.g. "hub-col-added". */
  key: string;
  /** Right edge of the cell, in the same coordinates as `buttonsLeft`. */
  right: number;
}

/** Columns the row bar never hides: the checkbox and the title name the row. */
const NEVER_COVERED = new Set(["hub-col-check", "hub-col-title"]);

/**
 * The columns whose contents the row bar's Open and More buttons sit on.
 *
 * The buttons run from `buttonsLeft` to the pane's right edge, so any cell
 * that reaches past `buttonsLeft` is under them. Its contents are hidden
 * whole rather than left half-visible beside a button.
 */
export function coveredCells(cells: readonly RowCell[], buttonsLeft: number): string[] {
  return cells
    .filter((cell) => !NEVER_COVERED.has(cell.key) && cell.right > buttonsLeft)
    .map((cell) => cell.key);
}
