import type { TileModel } from "./core/tile";
import type { WallInspectorPlan, WallNotesPlacement, WallSpan } from "./core/wall-inspector";

/**
 * Renders the tablet wall view's joined-blob inline inspector inside the
 * wall's canvas layer so it pans and scrolls with the cards without
 * repainting on scroll steps.
 *
 * Layered in these parts inside the canvas:
 *   1. `fillSvg` (below tiles): solid accent-tinted shell matching the card edges.
 *   2. `detailEl` (interactive): the lane under the tapped card, or the one
 *      wide foot across the tapped column and its neighbour when the card is
 *      too narrow for lanes (no notes lane then).
 *   3. `notesEl` (interactive, only while the card has notes or quotes): the
 *      lane under the neighbour card, cut to what fits beside the details.
 *   4. `moreEl` (interactive, empty until `Show all`): the rest of the notes
 *      and quotes, across both columns below the lanes.
 *   5. `strokeSvg` (above the tapped tile, `pointer-events: none`): 3px accent
 *      outline clipped strictly inward to the blob path so outer edges stay
 *      flush with the cards.
 *
 * A lane's box is as tall as the plan says, which is the lower lane's height.
 * Its content keeps its own height at the top: what the plan needs is each
 * lane's natural height, measured here from the lane's children.
 */

export interface WallInspectorPaintMeta {
  side: WallSpan["side"];
  notesPlacement: WallNotesPlacement;
  /** The detail lane's width in pt, which decides how the Status pills are worded. */
  laneWidth: number;
  /** `Show less` took the rest of the notes away. */
  onFolded: () => void;
}

export interface WallLaneHeights {
  detail: number;
  notes: number;
  /** The notes and quotes opened below both lanes; 0 while closed. */
  more: number;
}

/** The boxes Notes and Quotes go in when they have a lane of their own. */
export interface WallNotesHosts {
  lane: HTMLElement;
  below: HTMLElement;
}

/**
 * Paints a card into the lanes. Returns what fits the notes lane to the room
 * beside the details, or null when there is no such lane.
 */
export type WallInspectorPaint = (
  detailHost: HTMLElement,
  notesHosts: WallNotesHosts | null,
  model: TileModel,
  meta: WallInspectorPaintMeta
) => ((available: number) => void) | null;

export interface WallInlineInspectorOptions {
  paint: WallInspectorPaint;
  resize?: (heights: WallLaneHeights) => void;
  /** The rest of the notes is gone and laid out, which may leave the view far below the card. */
  folded?: () => void;
  release?: (host?: HTMLElement) => void;
}

const SVG_NS = "http://www.w3.org/2000/svg";
/** A lane that changes by less than this has not changed: sub-pixel layout jitter. */
const MEASURE_JITTER = 2;
let clipIdCounter = 0;

function makeSvgEl<K extends keyof SVGElementTagNameMap>(
  doc: Document,
  tag: K
): SVGElementTagNameMap[K] {
  return doc.createElementNS(SVG_NS, tag);
}

/**
 * How tall a lane's content is on its own, whatever height its box was given.
 *
 * The box is as tall as the lower lane, so its own height says nothing about
 * the content: the children, the gaps between them and the padding do.
 */
function naturalHeight(lane: HTMLElement): number {
  const style = lane.win.getComputedStyle(lane);
  const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
  const gap = parseFloat(style.rowGap) || 0;
  let sum = 0;
  let count = 0;
  for (const child of Array.from(lane.children)) {
    const h = (child as HTMLElement).offsetHeight;
    if (h <= 0) continue;
    sum += h;
    count += 1;
  }
  if (count === 0) return 0;
  return Math.ceil(sum + gap * (count - 1) + padding);
}

export class WallInlineInspector {
  private fillSvg: SVGSVGElement | null = null;
  private fillPath: SVGPathElement | null = null;
  private strokeSvg: SVGSVGElement | null = null;
  private clipPathEl: SVGPathElement | null = null;
  private strokePath: SVGPathElement | null = null;
  private clipId = "";

  private detailEl: HTMLElement | null = null;
  private notesEl: HTMLElement | null = null;
  private moreEl: HTMLElement | null = null;
  private held: TileModel | null = null;
  private lastSig = "";
  private measured: WallLaneHeights = { detail: 0, notes: 0, more: 0 };
  private fitNotes: ((available: number) => void) | null = null;
  /** How much lower the notes lane starts than the details beside it. */
  private notesDrop = 0;
  private resizeObserver: ResizeObserver | null = null;
  private mutationObserver: MutationObserver | null = null;

  constructor(
    private canvas: HTMLElement,
    private options: WallInlineInspectorOptions
  ) {
    this.clipId = `goko-wall-blob-clip-${++clipIdCounter}`;
  }

  get isOpen(): boolean {
    return this.detailEl !== null && this.detailEl.isConnected;
  }

  isEditing(): boolean {
    const active = this.canvas.doc.activeElement;
    if (!(active instanceof HTMLElement)) return false;
    if (![this.detailEl, this.notesEl, this.moreEl].some((lane) => lane?.contains(active))) return false;
    return (
      active.isContentEditable ||
      active.instanceOf(HTMLTextAreaElement) ||
      active.instanceOf(HTMLInputElement)
    );
  }

  isDragging(): boolean {
    return Boolean(
      this.detailEl?.querySelector(".is-dragging") ?? this.notesEl?.querySelector(".is-dragging")
    );
  }

  /**
   * Places the blob and, when something changed, paints the lanes.
   *
   * Returns whether the lanes were painted. A caller that remembers what it
   * last painted must only update that memory on `true`: a skipped repaint (the
   * layout is the same, or a field is being edited or a handle dragged) leaves
   * the old content on screen.
   */
  show(model: TileModel, plan: WallInspectorPlan, forceRepaint = false): boolean {
    const sameModel = this.held?.id === model.id && this.isOpen;
    // Heights measured on another card say nothing about this one: a stale pair
    // would make the first report from this card look like jitter and be dropped.
    if (!sameModel) this.measured = { detail: 0, notes: 0, more: 0 };
    this.ensureDom();
    this.placeLayers(plan);

    const sig = [
      model.id,
      plan.notesPlacement,
      plan.foot,
      plan.span.side,
      plan.detailFrame.w,
      plan.notesFrame?.w ?? 0,
    ].join("|");
    const shouldPaint = forceRepaint || !sameModel || sig !== this.lastSig;
    if (shouldPaint && !(sameModel && (this.isEditing() || this.isDragging()))) {
      this.held = model;
      this.lastSig = sig;
      if (this.detailEl) {
        this.notesEl?.empty();
        this.moreEl?.empty();
        const notesHosts =
          plan.notesFrame && this.notesEl && this.moreEl
            ? { lane: this.notesEl, below: this.moreEl }
            : null;
        this.fitNotes = this.options.paint(this.detailEl, notesHosts, model, {
          side: plan.span.side,
          notesPlacement: plan.notesPlacement,
          laneWidth: plan.detailFrame.w,
          // A frame later, once the observers have given the wall its new height.
          onFolded: () => this.canvas.win.requestAnimationFrame(() => this.options.folded?.()),
        });
        this.observeChildren();
      }
      return true;
    }
    return false;
  }

  updateGeometry(plan: WallInspectorPlan): void {
    if (!this.isOpen) return;
    this.placeLayers(plan);
  }

  /**
   * Each lane's natural content height now; 0 for a lane that is not shown.
   *
   * The details are measured first and the notes lane fitted to them, so what
   * comes back is already the pair that belongs together.
   */
  measureLanes(): WallLaneHeights {
    const detail = this.detailEl?.isConnected ? naturalHeight(this.detailEl) : 0;
    if (!this.notesEl?.isConnected || this.notesEl.hasClass("is-hidden")) {
      return { detail, notes: 0, more: 0 };
    }
    if (detail > 0) this.fitNotes?.(detail - this.notesDrop);
    return {
      detail,
      notes: naturalHeight(this.notesEl),
      more: this.moreEl ? naturalHeight(this.moreEl) : 0,
    };
  }

  close(): void {
    if (!this.fillSvg && !this.detailEl && !this.notesEl && !this.strokeSvg) return;
    const released = this.detailEl ?? undefined;
    this.teardown();
    this.options.release?.(released);
  }

  destroy(): void {
    this.close();
  }

  private ensureDom(): void {
    if (this.fillSvg?.isConnected && this.detailEl?.isConnected && this.strokeSvg?.isConnected) {
      return;
    }
    const doc = this.canvas.doc;

    const fillSvg = makeSvgEl(doc, "svg");
    fillSvg.setAttribute("class", "goko-wall-blob-fill");
    fillSvg.setAttribute("aria-hidden", "true");
    const fillPath = makeSvgEl(doc, "path");
    fillPath.setAttribute("class", "goko-wall-blob-fill-path");
    fillSvg.appendChild(fillPath);

    const detailEl = this.canvas.createDiv({ cls: "goko-wall-lane goko-wall-lane-detail" });
    const notesEl = this.canvas.createDiv({ cls: "goko-wall-lane goko-wall-lane-notes is-hidden" });
    const moreEl = this.canvas.createDiv({ cls: "goko-wall-lane goko-wall-lane-more" });
    this.stopCanvasGestures(detailEl);
    this.stopCanvasGestures(notesEl);
    this.stopCanvasGestures(moreEl);

    const strokeSvg = makeSvgEl(doc, "svg");
    strokeSvg.setAttribute("class", "goko-wall-blob-stroke");
    strokeSvg.setAttribute("aria-hidden", "true");
    const defs = makeSvgEl(doc, "defs");
    const clip = makeSvgEl(doc, "clipPath");
    clip.setAttribute("id", this.clipId);
    const clipPathEl = makeSvgEl(doc, "path");
    clip.appendChild(clipPathEl);
    defs.appendChild(clip);
    const strokePath = makeSvgEl(doc, "path");
    strokePath.setAttribute("class", "goko-wall-blob-stroke-path");
    strokePath.setAttribute("clip-path", `url(#${this.clipId})`);
    strokeSvg.appendChild(defs);
    strokeSvg.appendChild(strokePath);

    // Insert fill behind tiles so the tapped card image sits cleanly on top of it,
    // and stroke at the top so the 3px accent rim wraps unbroken around the card.
    this.canvas.insertBefore(fillSvg, this.canvas.firstChild);
    this.canvas.appendChild(strokeSvg);

    this.fillSvg = fillSvg;
    this.fillPath = fillPath;
    this.detailEl = detailEl;
    this.notesEl = notesEl;
    this.moreEl = moreEl;
    this.strokeSvg = strokeSvg;
    this.clipPathEl = clipPathEl;
    this.strokePath = strokePath;

    this.watch();
  }

  private stopCanvasGestures(el: HTMLElement): void {
    el.addEventListener("pointerdown", (e: PointerEvent) => {
      e.stopPropagation();
    });
    el.addEventListener("click", (e: MouseEvent) => {
      e.stopPropagation();
    });
  }

  private placeLayers(plan: WallInspectorPlan): void {
    const vb = plan.viewBox;
    const vbStr = `${vb.x} ${vb.y} ${vb.w} ${vb.h}`;
    for (const svg of [this.fillSvg, this.strokeSvg]) {
      if (!svg) continue;
      svg.setAttribute("viewBox", vbStr);
      svg.style.left = `${vb.x}px`;
      svg.style.top = `${vb.y}px`;
      svg.style.width = `${vb.w}px`;
      svg.style.height = `${vb.h}px`;
    }
    this.fillPath?.setAttribute("d", plan.blobPath);
    this.clipPathEl?.setAttribute("d", plan.blobPath);
    this.strokePath?.setAttribute("d", plan.blobPath);

    if (this.detailEl) {
      const f = plan.detailFrame;
      this.detailEl.style.left = `${f.x}px`;
      this.detailEl.style.top = `${f.y}px`;
      this.detailEl.style.width = `${f.w}px`;
      this.detailEl.style.height = `${f.h}px`;
      this.detailEl.dataset.side = plan.span.side;
    }
    this.notesDrop = plan.notesFrame ? plan.notesFrame.y - plan.detailFrame.y : 0;
    if (this.moreEl) {
      const f = plan.moreFrame;
      this.moreEl.toggleClass("is-hidden", !f);
      if (f) {
        this.moreEl.style.left = `${f.x}px`;
        this.moreEl.style.top = `${f.y}px`;
        this.moreEl.style.width = `${f.w}px`;
        this.moreEl.style.height = `${f.h}px`;
      }
    }
    if (this.notesEl) {
      const f = plan.notesFrame;
      this.notesEl.toggleClass("is-hidden", !f);
      if (f) {
        this.notesEl.style.left = `${f.x}px`;
        this.notesEl.style.top = `${f.y}px`;
        this.notesEl.style.width = `${f.w}px`;
        this.notesEl.style.height = `${f.h}px`;
        this.notesEl.dataset.side = plan.span.side;
      }
    }
  }

  /**
   * Watches the lanes' children rather than the lanes: a lane's box is stretched
   * to the other lane's height, so only a child's size says the content changed.
   * A child added or removed has no observer yet, so the lanes are also watched
   * for that and the children are observed again.
   */
  private watch(): void {
    if (typeof ResizeObserver === "undefined") return;
    this.resizeObserver?.disconnect();
    this.resizeObserver = new ResizeObserver(() => this.report());
    if (typeof MutationObserver !== "undefined") {
      this.mutationObserver?.disconnect();
      this.mutationObserver = new MutationObserver(() => {
        this.observeChildren();
        this.report();
      });
      for (const lane of [this.detailEl, this.notesEl, this.moreEl]) {
        if (lane) this.mutationObserver.observe(lane, { childList: true });
      }
    }
    this.observeChildren();
  }

  private observeChildren(): void {
    if (!this.resizeObserver) return;
    this.resizeObserver.disconnect();
    for (const lane of [this.detailEl, this.notesEl, this.moreEl]) {
      if (!lane) continue;
      for (const child of Array.from(lane.children)) this.resizeObserver.observe(child);
    }
  }

  private report(): void {
    const next = this.measureLanes();
    if (next.detail <= 0) return;
    const moved =
      Math.abs(next.detail - this.measured.detail) >= MEASURE_JITTER ||
      Math.abs(next.notes - this.measured.notes) >= MEASURE_JITTER ||
      Math.abs(next.more - this.measured.more) >= MEASURE_JITTER;
    if (!moved) return;
    this.measured = next;
    this.options.resize?.(next);
  }

  private teardown(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.mutationObserver?.disconnect();
    this.mutationObserver = null;
    this.measured = { detail: 0, notes: 0, more: 0 };
    this.fitNotes = null;
    this.lastSig = "";
    this.held = null;
    this.fillSvg?.remove();
    this.strokeSvg?.remove();
    this.detailEl?.remove();
    this.notesEl?.remove();
    this.moreEl?.remove();
    this.fillSvg = null;
    this.fillPath = null;
    this.strokeSvg = null;
    this.clipPathEl = null;
    this.strokePath = null;
    this.detailEl = null;
    this.notesEl = null;
    this.moreEl = null;
  }
}
