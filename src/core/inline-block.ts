import { hasProgressBar } from "./reading";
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
 * Whether a row carries its own More button.
 *
 * On a tablet only the picked row does: a three-dot button on every row was
 * noise the finger had to read past, and the picked row is the one the menu
 * is about. Elsewhere every row keeps it.
 */
export function showsRowMore(tier: LayoutTier, selected: boolean): boolean {
  return tier !== "tablet" || selected;
}

/** A second tap this soon after the one that opened a row is half of a double-tap. */
export const RETAP_GUARD_MS = 450;

export interface RetapFacts {
  /** The row's block and bar are open: the tablet's picked row. */
  rowOpen: boolean;
  /** The tapped row is the open one. */
  tappedOpenRow: boolean;
  /** A shift, command, control or alt key rode the tap. */
  modified: boolean;
  /** Milliseconds since this row was opened by a tap. */
  sinceOpened: number;
}

/**
 * Whether tapping the open row shuts it again.
 *
 * Not within a double-tap's reach of the tap that opened it: a double-tap
 * opens the item, and its first half must not close what its second half
 * is about to use.
 */
export function retapClosesRow(facts: RetapFacts): boolean {
  return (
    facts.rowOpen &&
    facts.tappedOpenRow &&
    !facts.modified &&
    facts.sinceOpened >= RETAP_GUARD_MS
  );
}

/**
 * Whether the inline Status section displays the progress bar under the pills.
 *
 * The bar belongs to the progress pill, so it shows whenever that pill is lit:
 * Unread, Reading and Done. Seen, Reference and an unset status have no bar.
 */
export function showsInlineReadingBar(status: ReadingStatus): boolean {
  return hasProgressBar(status);
}

/**
 * What the middle pill of the Status row says.
 *
 * It follows the progress and not the status: nothing read is `Unread`, a
 * finished item is `Done`, and anything between is `Reading` with its
 * percentage. A status with no progress (Seen, Reference, unset) rests on
 * `Unread`, which is what tapping the pill would set.
 */
export function progressPillLabel(
  progress: number,
  laneWidth?: number | null,
  narrowBelow: number = NARROW_LANE_WIDTH
): string {
  const pct = Math.max(0, Math.min(100, Math.round(progress)));
  if (pct >= 100) return "Done";
  if (pct <= 0) return "Unread";
  // In a narrow lane the pill is too small for the word, and the number says as
  // much: it sits on the Reading scale between Unread and Done.
  return isNarrowLane(laneWidth, narrowBelow) ? `${pct}%` : `Reading ${pct}%`;
}

/**
 * A lane narrower than this (in pt) writes `Ref.` for `Reference` and a bare
 * percentage for `Reading 45%`. It is the table block's measure, and the wall's
 * rows before the icon column.
 *
 * Three pills share the lane's width after its padding and the Status box's
 * own: at 280 each pill is about 73 pt, which is what `Reference` needs at
 * 11.5 pt type. Medium's 298 pt lane has room for the word; Small's 257 pt does
 * not.
 */
export const NARROW_LANE_WIDTH = 280;

/**
 * The same cut for the wall's icon rows, which take 28 pt of the row for the
 * icon column and give some of it back by dropping the Status card. It is the
 * narrowest lane whose pills have room for both long words, from
 * `wallPillWidths`: at 296 the progress pill is about 88 pt and `Reference`
 * 70 pt, where the words need about 86 and 68. Medium's 298 pt lane keeps the
 * words; Small's 251 pt does not.
 */
export const WALL_NARROW_LANE_WIDTH = 296;

/** Padding of a wall lane on each side, in pt. */
export const WALL_LANE_PAD = 14;
/** The wall's icon column: 18 pt of icon and a 10 pt gap, in pt. */
export const WALL_ICON_COLUMN = 28;
/** The gap between the three Status pills, in pt. */
export const STATUS_PILL_GAP = 6;
/**
 * How much of the pills' width the progress pill takes against 1 for each of
 * the others. It has to match `flex-grow` on `goko-row-status-pill` under
 * `goko-wall-lane` in styles.css.
 */
export const WALL_PROGRESS_PILL_GROW = 1.25;

/**
 * The outer widths, in pt, of the Seen, progress and Reference pills in a wall
 * lane `laneWidth` pt wide: what is left of the lane after its padding, the
 * icon column and the two gaps, shared 1 : 1.25 : 1.
 */
export function wallPillWidths(laneWidth: number): {
  seen: number;
  progress: number;
  reference: number;
} {
  const row = laneWidth - 2 * WALL_LANE_PAD - WALL_ICON_COLUMN - 2 * STATUS_PILL_GAP;
  const unit = Math.max(0, row) / (2 + WALL_PROGRESS_PILL_GROW);
  return { seen: unit, progress: unit * WALL_PROGRESS_PILL_GROW, reference: unit };
}

/**
 * Whether a lane `laneWidth` pt wide is too narrow for the long pill words. A
 * width that is not known (not measured yet, or zero because the block is
 * hidden) is not narrow: the long form is what a pill then clips with an
 * ellipsis, rather than guessing short.
 */
function isNarrowLane(laneWidth: number | null | undefined, narrowBelow: number): boolean {
  return typeof laneWidth === "number" && Number.isFinite(laneWidth) && laneWidth > 0
    ? laneWidth < narrowBelow
    : false;
}

/**
 * The words of the two pills whose label does not follow the progress, for a
 * lane `laneWidth` pt wide.
 *
 * `laneWidth` is the lane the Status box sits in: the wall's detail lane, or
 * the table block's metadata column.
 */
export function statusPillWords(
  laneWidth?: number | null,
  narrowBelow: number = NARROW_LANE_WIDTH
): { seen: string; reference: string } {
  return { seen: "Seen", reference: isNarrowLane(laneWidth, narrowBelow) ? "Ref." : "Reference" };
}

/** The three pills of the Status row, in the order they are drawn. */
export type StatusPill = "seen" | "progress" | "reference";

export interface StatusTap {
  status: ReadingStatus;
  progress: number;
}

/**
 * What tapping a Status pill saves.
 *
 * Tapping the lit pill clears the status. Tapping Seen or Reference selects it
 * with no progress. Tapping the progress pill from anywhere else returns to
 * the scale at `saved`, the percentage still in the item's frontmatter, or at
 * Unread 0 when there is none.
 */
export function statusPillTap(
  current: ReadingStatus,
  pill: StatusPill,
  saved: number
): StatusTap {
  if (pill === "seen") {
    return current === "seen" ? { status: "none", progress: 0 } : { status: "seen", progress: 0 };
  }
  if (pill === "reference") {
    return current === "reference"
      ? { status: "none", progress: 0 }
      : { status: "reference", progress: 0 };
  }
  if (hasProgressBar(current)) return { status: "none", progress: 0 };
  const pct = Number.isFinite(saved) ? Math.max(0, Math.min(100, Math.round(saved))) : 0;
  return { status: statusForProgress(pct), progress: pct };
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

/** Width of the square handle on the Reading bar, in pixels. */
export const READING_HANDLE = 12;

/** Progress moves in steps of five, as the panel's slider does. */
const PROGRESS_STEP = 5;

/**
 * The percentage a finger at `clientX` means on the Reading bar.
 *
 * The handle's centre follows the finger, so the bar's usable run is its
 * width less one handle: its left edge is 0% and its right edge is 100%.
 */
export function progressFromPointer(
  clientX: number,
  left: number,
  width: number,
  handle: number = READING_HANDLE
): number {
  if (width <= handle) return 0;
  const raw = ((clientX - left - handle / 2) / (width - handle)) * 100;
  return Math.max(0, Math.min(100, Math.round(raw / PROGRESS_STEP) * PROGRESS_STEP));
}

/** The status a dragged-to percentage settles on: 0 is unread, 100 is done. */
export function statusForProgress(pct: number): ReadingStatus {
  if (pct >= 100) return "done";
  return pct > 0 ? "reading" : "unread";
}
