export interface VirtualWindow {
  /** Inclusive first row index to mount. */
  start: number;
  /** Exclusive last row index to mount. */
  end: number;
  /** Height in pixels of the top spacer row above `start`. */
  topPad: number;
  /** Height in pixels of the bottom spacer row below `end`. */
  bottomPad: number;
}

/**
 * A block of extra height that opens under one row.
 *
 * The table's rows are a virtual list of one height, so anything taller than a
 * row has to be counted into the offsets rather than laid on top of them: a
 * block painted over the rows would hide whichever ones it covered while the
 * scrollbar still believed they were where they used to be.
 *
 * The block is not a row. It sits after `index` in the flow, so every row below
 * it starts a block's height lower than its own number would say, and the list
 * is that much taller. `pinTop` is where its top comes to rest once the person
 * has scrolled past it: the sticky header's own height, since the header never
 * leaves the top of the table either.
 */
export interface VirtualBlock {
  /** The row the block sits under: the row it belongs to. */
  index: number;
  /** Its measured height in pixels. */
  height: number;
  /**
   * Where the top of it pins inside the viewport, under the sticky header.
   *
   * Zero for a block that does not pin: it keeps the flow's own position and
   * scrolls away with the row below it. Its height still counts in the
   * offsets, because the rows under it do start lower; what changes is that
   * nothing is hidden behind it.
   */
  pinTop: number;
  /** Extra pixels the block's own row adds beyond `rowHeight` (e.g. a 52pt selected tablet row). */
  rowExtra?: number;
}

/** The y the block's slot begins at, in content coordinates. */
export function blockSlotTop(index: number, rowHeight: number, rowExtra = 0): number {
  return (index + 1) * Math.max(1, rowHeight) + Math.max(0, rowExtra);
}

/**
 * The y a row starts at, counting the block in for the rows below it.
 *
 * Rows above the block are where they always were. The row right after it
 * starts where the block ends, and so does every row after that.
 */
export function rowOffsetOf(
  index: number,
  rowHeight: number,
  block?: VirtualBlock | null
): number {
  const above = index * Math.max(1, rowHeight);
  if (!block || block.height <= 0 || index <= block.index) return above;
  return above + block.height + Math.max(0, block.rowExtra ?? 0);
}

/** How tall the whole list is, block included. What the scrollbar measures. */
export function contentRowsHeight(
  total: number,
  rowHeight: number,
  block?: VirtualBlock | null
): number {
  const rows = Math.max(0, total) * Math.max(1, rowHeight);
  return block && block.height > 0 ? rows + block.height + Math.max(0, block.rowExtra ?? 0) : rows;
}

/**
 * The y the block's top sits at, in content coordinates, for this scroll
 * position: its slot until the slot would go above `pinTop`, then pinned.
 *
 * A `pinTop` of zero is a block that does not pin, and its slot is where it
 * stays: the flow moves it as the person scrolls, the same way it moves the
 * row it belongs to.
 *
 * This is the one number the block is moved by, and it is read on every scroll
 * step rather than on every paint, so the block never has to be rebuilt to
 * stay still on screen.
 */
export function blockPinnedTop(scrollTop: number, slotTop: number, pinTop: number): number {
  if (pinTop <= 0) return slotTop;
  return Math.max(slotTop, Math.max(0, scrollTop) + pinTop);
}

/**
 * The first row that can be on screen, with the block in the way or not.
 *
 * The answer is never later than the truth: a row that is half visible above
 * the block still gets mounted, which costs a row and keeps a gap from ever
 * appearing under it.
 */
export function firstVisibleIndex(
  total: number,
  scrollTop: number,
  rowHeight: number,
  block?: VirtualBlock | null
): number {
  const rowH = Math.max(1, rowHeight);
  const last = Math.max(0, total);
  const scroll = Math.max(0, scrollTop);
  const plain = Math.min(last, Math.floor(scroll / rowH));
  if (!block || block.height <= 0) return plain;

  const extra = Math.max(0, block.rowExtra ?? 0);
  const slotTop = blockSlotTop(block.index, rowH, extra);
  const pin = Math.max(0, block.pinTop);
  if (pin === 0) {
    // A block that does not pin covers no row, so every row is in the open.
    // What it does do is hold its height in the list, which leaves the rows
    // below it a block's height lower than their number says: the first one
    // anyone can see is the first that begins past that shift.
    if (scroll < slotTop) return Math.min(plain, block.index);
    const below = Math.floor((scroll - block.height - extra - rowH) / rowH) + 1;
    return Math.min(last, Math.max(block.index + 1, below));
  }
  // Above its slot: the rows above are still in view, and the block is below
  // them, so nothing is hidden yet.
  if (scroll + pin < slotTop) return Math.min(plain, block.index);
  // Pinned: it starts at `pin` in the viewport and covers the top of the list,
  // so the first row anyone can see is the one below its slot that has not
  // been scrolled past. The rows under the block start a block's height lower
  // and the block's bottom edge is that same height lower too, so the block's
  // height cancels; the selected row's extra height shifts those rows down by
  // that much more, which makes the first visible row start that much earlier.
  return Math.min(last, Math.max(block.index + 1, Math.floor((scroll + pin - extra) / rowH)));
}

/**
 * Computes the slice of fixed-height table rows that should be mounted in the
 * DOM for the current scroll offset and viewport height, plus top/bottom spacer
 * heights so scrollbar metrics stay exact for lists of thousands of links.
 *
 * `block` is the table's inline inspector when one is open. It is not a row
 * and is not mounted here: the caller paints it into its own slot, and the
 * arithmetic treats that slot as the extra height a fixed list cannot otherwise
 * account for.
 */
export function computeVirtualWindow(
  total: number,
  scrollTop: number,
  viewportHeight: number,
  rowHeight: number,
  overscan = 10,
  block?: VirtualBlock | null
): VirtualWindow {
  if (total <= 0) {
    return { start: 0, end: 0, topPad: 0, bottomPad: 0 };
  }
  const safeRowH = Math.max(1, rowHeight);
  const safeViewH = Math.max(safeRowH * 8, viewportHeight || 640);
  const clampedScroll = Math.max(0, scrollTop);
  const firstVisible = firstVisibleIndex(total, clampedScroll, safeRowH, block);
  const visibleCount = Math.ceil(safeViewH / safeRowH);
  const start = Math.max(0, firstVisible - overscan);
  const end = Math.min(total, firstVisible + visibleCount + overscan);
  return {
    start,
    end,
    topPad: rowOffsetOf(start, safeRowH, block),
    bottomPad: Math.max(0, contentRowsHeight(total, safeRowH, block) - rowOffsetOf(end, safeRowH, block)),
  };
}
