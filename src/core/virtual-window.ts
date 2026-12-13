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
 * Computes the slice of fixed-height table rows that should be mounted in the
 * DOM for the current scroll offset and viewport height, plus top/bottom spacer
 * heights so scrollbar metrics stay exact for lists of thousands of links.
 */
export function computeVirtualWindow(
  total: number,
  scrollTop: number,
  viewportHeight: number,
  rowHeight: number,
  overscan = 10
): VirtualWindow {
  if (total <= 0) {
    return { start: 0, end: 0, topPad: 0, bottomPad: 0 };
  }
  const safeRowH = Math.max(1, rowHeight);
  const safeViewH = Math.max(safeRowH * 8, viewportHeight || 640);
  const clampedScroll = Math.max(0, scrollTop);
  const firstVisible = Math.floor(clampedScroll / safeRowH);
  const visibleCount = Math.ceil(safeViewH / safeRowH);
  const start = Math.max(0, firstVisible - overscan);
  const end = Math.min(total, firstVisible + visibleCount + overscan);
  return {
    start,
    end,
    topPad: start * safeRowH,
    bottomPad: Math.max(0, total - end) * safeRowH,
  };
}
