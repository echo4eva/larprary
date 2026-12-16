import type { TileModel } from "./core/tile";

/**
 * The inspector's controls, in the table, under the row they belong to.
 *
 * D1 "Picture left, controls right": on a tablet the 320pt column costs the
 * table a third of its width to describe a row that is on screen anyway, so the
 * block opens under that row at the table's full width instead.
 *
 * D2 "In its row, not held over it": on a tablet the block stays where the flow
 * puts it, under the row it describes, and scrolls away with the table rather
 * than holding its place under the header while the rows move behind it. It
 * must still not be rebuilt while a field in it has the caret. Those two rules
 * decide this class, because the table's body is a virtual list that replaces
 * every row it holds on each scroll step.
 *
 * So the block is not a row. It is one element in the table's scroll box,
 * outside the tbody the virtual window rebuilds, moved by a transform alone.
 * The rows make room for it through the offsets in `core/virtual-window.ts`,
 * which is where its height is counted, so the scrollbar tells the truth and
 * the block itself never has to be repainted to stay put.
 */

export interface InlineInspectorOptions {
  /** Paints one card's controls into the element it is given. */
  paint: (host: HTMLElement, model: TileModel) => void;
  /**
   * The block changed height on its own: a picture decoded, a fold opened, a
   * composer appeared. The list's offsets are the table's to change.
   */
  resize?: (height: number) => void;
  /** Forgets the controls when the block goes away. */
  release?: () => void;
}

export class InlineInspector {
  private root: HTMLElement | null = null;
  private body: HTMLElement | null = null;
  private held: TileModel | null = null;
  private width = 0;
  private maxHeight = 0;
  private top = 0;
  private measured = 0;
  private observer: ResizeObserver | null = null;

  constructor(
    private scroller: HTMLElement,
    private options: InlineInspectorOptions
  ) {}

  /** The card the block is about, or nothing when it is shut. */
  get model(): TileModel | null {
    return this.root?.isConnected ? this.held : null;
  }

  get isOpen(): boolean {
    return this.root !== null && this.root.isConnected;
  }

  /**
   * Whether a field in the block has the caret.
   *
   * A repaint replaces the textarea, which takes the caret and the unsaved
   * text with it. The vault refreshes on its own schedule and the table
   * repaints its body when the data changes; neither is worth a sentence
   * someone was in the middle of.
   */
  isEditing(): boolean {
    if (!this.body?.isConnected) return false;
    const active = this.scroller.doc.activeElement;
    if (!(active instanceof HTMLElement) || !this.body.contains(active)) return false;
    return (
      active.isContentEditable ||
      active.instanceOf(HTMLTextAreaElement) ||
      active.instanceOf(HTMLInputElement)
    );
  }

  /** The table's own width, so the block's edges match the rows' edges. */
  setWidth(width: number): void {
    this.width = width;
    if (this.root) this.root.style.width = `${Math.max(0, Math.round(width))}px`;
  }

  /** The space it pins into, which is as tall as it may ever be. */
  setMaxHeight(height: number): void {
    this.maxHeight = height;
    if (this.root) this.root.style.maxHeight = `${Math.max(0, Math.round(height))}px`;
  }

  /**
   * Shows one card, or repaints the block if it is already about that card.
   *
   * A repaint while a field has the caret is skipped rather than queued: the
   * next write the person makes is already on its way back through the table
   * as fresh data, and that is the paint that will pick it up.
   */
  show(model: TileModel): void {
    const same = this.root !== null && this.root.isConnected && this.held?.id === model.id;
    if (!same) this.teardown();
    else if (this.isEditing()) return;
    this.held = model;
    if (!this.root || !this.body) {
      // Both classes: the rows inside are the panel's rows, and the panel's
      // own stylesheet is written against `goko-inspector`.
      this.root = this.scroller.createDiv({ cls: "goko-inspector goko-inline-inspector" });
      this.body = this.root.createDiv({ cls: "goko-inspector-body" });
      this.setWidth(this.width);
      this.setMaxHeight(this.maxHeight);
      this.placeTop(this.top);
      this.watch();
    }
    this.options.paint(this.body, model);
    this.measured = this.measure();
  }

  /**
   * Moves the block on its own, for the scroll step.
   *
   * Only the transform: the width and the ceiling are the table's measure and
   * do not change between two scroll steps, and reading them again here would
   * put a layout on the frame the person is scrolling.
   */
  placeTop(top: number): void {
    this.top = top;
    if (this.root) this.root.style.transform = `translateY(${Math.round(top)}px)`;
  }

  /** Measured height, which the virtual offsets need before anything lands. */
  measure(): number {
    return this.root?.isConnected ? this.root.offsetHeight : 0;
  }

  /**
   * Follows the block's own height.
   *
   * Most of it is known when it is painted, but not all: a cover decodes, a
   * quote list is opened, a composer appears. The list around the block holds
   * a slot of its measured height, so a block that grows past it would cover
   * the rows it is meant to sit above.
   */
  private watch(): void {
    if (!this.root || typeof ResizeObserver === "undefined") return;
    this.observer?.disconnect();
    this.observer = new ResizeObserver(() => {
      const height = this.measure();
      if (height <= 0 || Math.abs(height - this.measured) < 2) return;
      this.measured = height;
      this.options.resize?.(height);
    });
    this.observer.observe(this.root);
  }

  close(): void {
    if (!this.root) return;
    this.teardown();
    this.options.release?.();
  }

  destroy(): void {
    this.close();
  }

  private teardown(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.measured = 0;
    this.root?.remove();
    this.root = null;
    this.body = null;
    this.held = null;
  }
}
