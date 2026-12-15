/**
 * Where "open this clipping" goes, from the layout tier and the gesture that
 * asked for it.
 *
 * Opening a clipping has two destinations: the source in a browser, or the
 * clipping inside Obsidian. Until this existed the choice was the modifier
 * keys alone — ⌘, Ctrl or Alt held meant the browser, nothing held meant
 * Obsidian — which a finger on a touch screen can never express. Every tap on
 * a phone or tablet therefore landed on the Obsidian route, and the row's
 * hover "Open" buttons were the only way out, which a touch screen does not
 * reveal until it is too late.
 *
 * So the tier decides what a plain open means: on a phone or a tablet the
 * article is already in Obsidian as a note and the finger is on the way
 * somewhere else, so it goes to the source; on a desktop the clipping itself
 * opens, exactly as before. The gestures that name a destination keep naming
 * it on every tier — Shift for the clipped note, a modifier for the browser —
 * so the routes a keyboard can reach are unchanged.
 *
 * A document is the exception, and the reason is in the vault: a PDF opened
 * here is the thing being read, and its publisher's page is not. Only the
 * plain open changes side; ⌘ still goes to the browser there, as it did.
 *
 * Pure: the shell reads the tier and the event, this decides.
 */

import type { LayoutTier } from "./tier";

/** The modifier keys a click can carry. Shift is separate because it names a
 * different destination rather than a different browser. */
export interface OpenModifiers {
  shift: boolean;
  modifier: boolean;
}

/** What opening the clipping should do, in the shape `openHubItem` takes. */
export interface OpenChoice {
  /** Open the clipped Markdown note rather than the article it came from. */
  preferMarkdown: boolean;
  /** Open the source address in a browser rather than in Obsidian. */
  externalBrowser: boolean;
}

/** A tap, or a click with nothing held. */
export const NO_MODIFIERS: OpenModifiers = { shift: false, modifier: false };

export function openChoice(
  tier: LayoutTier,
  mods: OpenModifiers = NO_MODIFIERS,
  document = false
): OpenChoice {
  // A modifier is a request for the browser whatever else is held, which is
  // what it already meant: openHubItem reads externalBrowser first.
  if (mods.modifier) return { preferMarkdown: mods.shift, externalBrowser: true };
  // Shift alone asks for the note, which is inside Obsidian on every tier.
  if (mods.shift) return { preferMarkdown: true, externalBrowser: false };
  return { preferMarkdown: false, externalBrowser: !document && tier !== "desktop" };
}
