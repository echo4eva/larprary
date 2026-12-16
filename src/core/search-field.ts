/**
 * The table header's search field copy, and which placeholders fit its width.
 *
 * The field is sized by the pane (CSS), which on a tablet means the 16px touch
 * font needs more room than the old fixed 210px field had. When the field is
 * still narrower than the full placeholder needs, the shorter string keeps
 * the hint readable instead of cutting it off mid-word. Pure apart from the
 * caller's own text measurement, so the choice has a test.
 */

export const SEARCH_PLACEHOLDER_FULL = "Search title, domain, tags...";
export const SEARCH_PLACEHOLDER_SHORT = "Search title, tags...";
export const SEARCH_PLACEHOLDER_MIN = "Search";

export interface SearchPlaceholderWidths {
  full: number;
  short: number;
  min: number;
}

/** The longest placeholder whose measured width fits `availableWidth`. */
export function pickSearchPlaceholder(
  availableWidth: number,
  widths: SearchPlaceholderWidths
): string {
  if (availableWidth >= widths.full) return SEARCH_PLACEHOLDER_FULL;
  if (availableWidth >= widths.short) return SEARCH_PLACEHOLDER_SHORT;
  return SEARCH_PLACEHOLDER_MIN;
}
