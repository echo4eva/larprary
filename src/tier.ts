import { Platform } from "obsidian";
import { layoutTier } from "./core/tier";
import type { LayoutTier } from "./core/tier";

/**
 * Keeps a drag on `el` from also being a swipe that opens Obsidian's sidebars.
 *
 * On a phone or a tablet Obsidian listens for sideways swipes on the whole
 * workspace, in touch events of its own, so nothing a pointer handler does
 * stops it. It skips a touch that starts inside an element carrying this
 * attribute, which is how its own resize handles opt out. Anything that is
 * dragged sideways needs it.
 */
export function ignoreSwipe(el: HTMLElement): void {
  el.dataset.ignoreSwipe = "true";
}

/**
 * Which layout a pane this wide is getting, on this platform.
 *
 * The one place that asks the platform a layout question. An iPad reports
 * `isMobile` and is not a phone, which used to be indistinguishable from a
 * phone everywhere else in the plugin; here the width finishes the answer.
 */
export function paneTier(paneWidth: number): LayoutTier {
  return layoutTier({ mobile: Platform.isMobile, phone: Platform.isPhone, paneWidth });
}
