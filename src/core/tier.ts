/**
 * Which shape of layout a pane is getting: a phone's, a tablet's or a
 * desktop's.
 *
 * Obsidian answers two questions about the platform and neither of them is
 * this one. `isMobile` is true on a phone and on an iPad alike, and `isPhone`
 * is false on both an iPad and a Mac, so a 12.9" iPad and a 390px iPhone
 * looked identical to every layout in the plugin: both got a drawer rail and
 * a bottom sheet, because that is what mobile used to mean.
 *
 * A tablet is not a smaller desktop and not a larger phone. It is a pane with
 * a desktop's width and a finger's input, so the answer depends on the width
 * as well: an iPad in a split view is as narrow as a phone and wants the
 * phone's drawer, and the same iPad full screen wants the rail.
 *
 * Pure, and the only thing that decides. The widgets ask this and never
 * `Platform` for a layout question.
 */

import { SIDEBAR_MIN_PANE } from "./sidebar";

export type LayoutTier = "phone" | "tablet" | "desktop";

export interface LayoutFacts {
  /** `Platform.isMobile`: a phone or a tablet, never a desktop app. */
  mobile: boolean;
  /** `Platform.isPhone`: the hand-width screen, and nothing else. */
  phone: boolean;
  /** The pane in CSS pixels, or 0 in a tab that is not on screen. */
  paneWidth: number;
}

/**
 * How wide a pane has to be before it counts as a tablet's.
 *
 * The rail's own threshold, and deliberately the same number: the tier exists
 * to say whether the rail and the panel can stand beside the wall, and 720 is
 * where this codebase already decided that they can. Two numbers for one
 * question would be the same bug as the 680 that this replaces.
 */
export const TABLET_MIN_PANE = SIDEBAR_MIN_PANE;

export function layoutTier(facts: LayoutFacts): LayoutTier {
  if (!facts.mobile) return "desktop";
  // A phone is a phone however it is held: landscape takes it past the width
  // a rail needs, and a rail around a two-column wall on a hand-held screen
  // is still the wrong shape.
  if (facts.phone) return "phone";
  return facts.paneWidth >= TABLET_MIN_PANE ? "tablet" : "phone";
}

/**
 * Whether a rail or a panel has to stand aside here, as a drawer or a sheet.
 *
 * A phone's pane has no room to give, whatever number the platform reports;
 * every other tier asks the width, since that is what the room actually is.
 * The drawer and the sheet used to be triggered by their own copy of a 680
 * that was written down before the thresholds beside them existed, which left
 * a 40pt band on a desktop where the rail had stood aside and the drawer had
 * not yet arrived.
 */
export function standsAside(tier: LayoutTier, paneWidth: number, minPane: number): boolean {
  return tier === "phone" || paneWidth < minPane;
}
