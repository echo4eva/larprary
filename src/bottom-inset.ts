/**
 * Publishes how much of a view's bottom edge Obsidian's mobile navbar covers,
 * as --goko-bottom-inset on the view or on the parts of it named.
 *
 * The navbar is a bar of its own laid over the view, not something the view is
 * sized above, so whatever sits at the bottom ends up underneath it.
 *
 * There is no height to read: Obsidian publishes --safe-area-inset-bottom and
 * --mobile-toolbar-height, but the latter is the editor's toolbar and neither
 * describes the navbar. So the overlap is measured, which is more honest than
 * a constant anyway: it answers with nothing at all when the navbar is hidden,
 * on a phone that has none, and on desktop.
 */
export function syncBottomInset(view: HTMLElement, parts: readonly HTMLElement[] = [view]): void {
  const navbar = view.doc.body.querySelector<HTMLElement>(".mobile-navbar");
  // Not isShown(), which asks for an offset parent: the navbar is fixed to the
  // window and has none, so it was always taken for hidden.
  if (!navbar || navbar.getClientRects().length === 0) {
    for (const part of parts) part.style.removeProperty("--goko-bottom-inset");
    return;
  }

  const content = view.getBoundingClientRect();
  // A view in a background tab is display:none and measures as all zeros,
  // which would pin the inset to 0px until the next resize. Skipped instead:
  // the view measures again the moment its tab is shown.
  if (content.width === 0 && content.height === 0) return;

  // How much of our own bottom edge the navbar covers, rather than how tall it
  // is: the two differ whenever the view does not run to the bottom of the
  // window.
  // Its place in the layout, not where it is drawn: full screen slides it off
  // while scrolling, and it comes back over the same strip.
  const overlap = Math.max(0, content.bottom - navbar.offsetTop);
  for (const part of parts) {
    part.style.setProperty("--goko-bottom-inset", `${Math.round(overlap)}px`);
  }
}
