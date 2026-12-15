import { Platform } from "obsidian";
import { layoutTier } from "./core/tier";
import type { LayoutTier } from "./core/tier";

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
