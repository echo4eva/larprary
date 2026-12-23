/**
 * Holds a redraw of `el` back while something in it is pressed.
 *
 * Pressing a button leaves the note being typed, which saves it and refreshes
 * everything. A list rebuilt between the press and its release has replaced the
 * button by then, and the click goes nowhere.
 *
 * Returns the redraw to call: it runs at once, or once when the press is over.
 */
export function holdWhilePressed(el: HTMLElement, redraw: () => void): () => void {
  let pressed = false;
  let owed = false;
  el.addEventListener(
    "pointerdown",
    () => {
      pressed = true;
      const doc = el.doc;
      const release = (): void => {
        doc.removeEventListener("pointerup", release, true);
        doc.removeEventListener("pointercancel", release, true);
        // The click comes right after the release.
        window.setTimeout(() => {
          pressed = false;
          if (!owed) return;
          owed = false;
          redraw();
        });
      };
      doc.addEventListener("pointerup", release, true);
      doc.addEventListener("pointercancel", release, true);
    },
    { capture: true }
  );
  return () => {
    if (pressed) owed = true;
    else redraw();
  };
}
