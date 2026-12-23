/** Obsidian's own type for a text field, whichever window it belongs to. */
type TextField = HTMLInputElement | HTMLTextAreaElement;

/**
 * How long after a press or a field losing its caret a held repaint waits.
 * The tap that ends an edit is usually on a button in the same panel, and a
 * repaint before its click arrives would take the button away.
 */
const SETTLE_MS = 300;

/**
 * Keeps a panel that rebuilds itself from taking a field away from someone
 * who is typing in it.
 *
 * The library changes on its own schedule: a sync, a download, a tag written
 * by the model. A panel repainted for that drops the caret, the scroll place
 * and any unsaved words. So such a repaint asks first, and one that is held
 * back is made as soon as the field is left.
 */
export class FieldGuard {
  private pressed = false;
  private owed = false;
  private timer = 0;

  /**
   * @param body the panel, which outlives its own repaints
   * @param repaint makes the repaint that was held back
   * @param options.kept fields whose text the panel itself holds on to, so they
   * come back in a repaint and only need their caret; any other field is left
   * first, which is what saves it
   * @param options.scroller what scrolls in the panel, when it is not the body
   */
  constructor(
    private body: HTMLElement,
    private repaint: () => void,
    private options: { kept?: readonly string[]; scroller?: string } = {}
  ) {
    body.addEventListener("focusout", () => this.settle());
    body.addEventListener("pointerdown", () => {
      this.pressed = true;
      const doc = body.doc;
      const release = (): void => {
        this.pressed = false;
        doc.removeEventListener("pointerup", release, true);
        doc.removeEventListener("pointercancel", release, true);
        this.settle();
      };
      doc.addEventListener("pointerup", release, true);
      doc.addEventListener("pointercancel", release, true);
    });
  }

  /** Whether the panel may be rebuilt now. A no is remembered and made good later. */
  ready(): boolean {
    this.owed = this.pressed || this.field() !== null;
    return !this.owed;
  }

  /** Rebuilds the panel, keeping the scroll place and the caret where they can be kept. */
  paint(build: () => void): void {
    this.owed = false;
    const field = this.field();
    const kept = field ? this.options.kept?.find((selector) => field.matches(selector)) : undefined;
    const caret: [number | null, number | null] | null =
      field && kept ? [field.selectionStart, field.selectionEnd] : null;
    if (field && !kept) field.blur();
    const top = this.scroller()?.scrollTop ?? 0;

    build();

    const scroller = this.scroller();
    if (scroller) scroller.scrollTop = top;
    const next = kept ? this.body.querySelector<TextField>(kept) : null;
    if (!next || !caret) return;
    next.focus({ preventScroll: true });
    next.setSelectionRange(caret[0], caret[1]);
  }

  destroy(): void {
    window.clearTimeout(this.timer);
    this.owed = false;
  }

  private settle(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      if (this.owed && this.ready()) this.repaint();
    }, SETTLE_MS);
  }

  private scroller(): HTMLElement | null {
    const { scroller } = this.options;
    return scroller ? this.body.querySelector<HTMLElement>(scroller) : this.body;
  }

  /** The field in the panel that has the caret. */
  private field(): TextField | null {
    const active = this.body.doc.activeElement;
    if (!active || !this.body.contains(active)) return null;
    if (active.instanceOf(HTMLTextAreaElement) || active.instanceOf(HTMLInputElement)) return active;
    return null;
  }
}
