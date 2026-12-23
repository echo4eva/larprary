import { hasProgressBar } from "./reading";
import type { ReadingStatus } from "./reading";
import type { LayoutTier } from "./tier";

/** Selected row height in pixels on a tablet when expanded. */
export const TABLET_OPEN_ROW_HEIGHT = 52;

/**
 * Whether the table carries the inspector in the row it belongs to.
 *
 * On a tablet the 320pt column costs the table a third of its width to
 * describe one row that is on screen anyway, and a phone has no width for a
 * column at all, so the block opens under that row instead. A desktop keeps
 * its column.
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
    facts.tier !== "desktop" &&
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
 * Under a finger it must not pin: a thumb dragging the list expects the piece
 * it opened to travel with the row underneath it, and a block that holds its
 * place fights the drag. A desktop asking for one keeps the pinned block the
 * column's stand-in was drawn as.
 */
export function pinsInlineBlock(tier: LayoutTier): boolean {
  return tier === "desktop";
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

/** Left around an opened item, so its edge does not touch the bar beside it. */
const ROOM = 8;
/** Kept above the point that was tapped when details grow from a fold in them. */
export const TAPPED_KEPT = 24;

/**
 * How far to scroll so that an item just opened can be seen, in pixels: down
 * is positive, up is negative.
 *
 * Down, as far as brings the details' end into view, and never so far that `keep`, the
 * top of what they belong to, leaves it. On a phone a row near the bottom, or any
 * card one column wide, opens its details below the edge of the screen, and a
 * tap that shows nothing reads as a tap that did nothing.
 *
 * The bars over the top slide away with the scroll. Where the room under them
 * is too little, the scroll is made long enough to take the whole of them away.
 *
 * Up, when the details fit but `start`, the top of the whole item, is cut off:
 * all the way to it, or until the details' end reaches the bottom, whichever
 * comes first. The bars stay as they are, unless the item only fits without.
 */
export function revealOpened(
  view: {
    top: number;
    /** What the bars cover now: 0 while they are away. */
    bars: number;
    /** Sends the bars away with this scroll, and holds them there; false when they stay. */
    barsGo: () => boolean;
    /** The list is scrolled past the bars' own room, so any scroll takes them. */
    passed: boolean;
    bottom: number;
  },
  keep: number,
  end: number,
  start = Infinity
): number {
  const need = end + ROOM - view.bottom;
  if (end <= view.bottom) {
    if (start >= view.top + view.bars) return 0;
    const beside = start - ROOM - view.top - view.bars;
    // Asked while they are away as well: a scroll up would bring them back.
    if (view.bars > 0 && beside >= need) return Math.round(beside);
    if (!view.barsGo() || !view.passed) return Math.min(0, Math.round(Math.max(need, beside)));
    // A pixel at least, as they only go with a scroll.
    return Math.min(view.bars > 0 ? -1 : 0, Math.round(Math.max(need, start - ROOM - view.top)));
  }
  const under = keep - view.top;
  if (need <= under - view.bars) return Math.round(need);
  const go = view.barsGo();
  if (go && view.passed) return Math.max(0, Math.round(Math.min(need, under)));
  // The bars go once they are passed, which for the first row is a pixel further
  // than its own top.
  const gone = view.bars + 1;
  const by = go && under >= view.bars ? Math.min(Math.max(under, gone), Math.max(need, gone)) : under - view.bars;
  return Math.max(0, Math.round(by));
}

/** A second tap this soon after the one that opened a row is half of a double-tap. */
export const RETAP_GUARD_MS = 450;

export interface RetapFacts {
  /** The row's block is open: the picked row, under a finger. */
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
 * finished item is `Done`, and anything between is its percentage, which the
 * bar under the pills explains. `Reading 45%` would be longer than `Reference`
 * and make all three pills wider than a table row with a picture has room for.
 * A status with no progress (Seen, Reference, unset) rests on `Unread`, which
 * is what tapping the pill would set.
 */
export function progressPillLabel(progress: number): string {
  const pct = Math.max(0, Math.min(100, Math.round(progress)));
  if (pct >= 100) return "Done";
  if (pct <= 0) return "Unread";
  return `${pct}%`;
}

/** The progress pill's tooltip and spoken name, which has no bar to lean on. */
export function progressPillName(progress: number): string {
  const label = progressPillLabel(progress);
  return label.endsWith("%") ? `Reading ${label}` : label;
}

/**
 * A lane narrower than this (in pt) writes `Ref.` for `Reference` and packs the
 * pills tighter, in the wall's lanes and the table's block alike.
 *
 * Three pills at their one width of 76 pt and two gaps of 6 take 240 pt, and
 * the lane's padding and icon column 56 more. Below that the three shrink
 * together. 240 has to match `goko-row-reading-track-wrap` in styles.css.
 */
export const NARROW_LANE_WIDTH = 296;

/** Padding of a wall lane on each side, in pt. */
export const INLINE_LANE_PAD = 14;
/** Between two rows of the inline details, in pt. */
export const INLINE_ROW_GAP = 12;
/**
 * Whether a lane `laneWidth` pt wide is too narrow for the long pill words. A
 * width that is not known (not measured yet, or zero because the block is
 * hidden) is not narrow: the long form is what a pill then clips with an
 * ellipsis, rather than guessing short.
 */
export function isNarrowLane(laneWidth: number | null | undefined): boolean {
  return typeof laneWidth === "number" && Number.isFinite(laneWidth) && laneWidth > 0
    ? laneWidth < NARROW_LANE_WIDTH
    : false;
}

/**
 * The words of the two pills whose label does not follow the progress, for a
 * lane `laneWidth` pt wide.
 *
 * `laneWidth` is the lane the Status row sits in: the wall's detail lane, or
 * the table block's metadata column with the same padding counted in.
 */
export function statusPillWords(laneWidth?: number | null): { seen: string; reference: string } {
  return { seen: "Seen", reference: isNarrowLane(laneWidth) ? "Ref." : "Reference" };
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
