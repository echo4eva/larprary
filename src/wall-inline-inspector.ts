import type { TileModel } from "./core/tile";
import type { WallInspectorPlan, WallPocketMode, WallSpan } from "./core/wall-inspector";

/**
 * Renders the tablet wall view's joined-blob inline inspector inside the
 * wall's canvas layer so it pans and scrolls with the cards without
 * repainting on scroll steps.
 *
 * Layered in three parts inside the canvas:
 *   1. `fillSvg` (below tiles): solid accent-tinted shell matching the card edges.
 *   2. `container` (interactive): optional full-width pocket under the short
 *      tapped card + the lower two-column inspector body.
 *   3. `strokeSvg` (above the tapped tile, `pointer-events: none`): 3px accent
 *      outline clipped strictly inward to the blob path so outer edges stay
 *      flush with the cards.
 */

export interface WallInspectorPaintMeta {
  pocketMode: WallPocketMode;
  side: WallSpan["side"];
  tappedW: number;
  inspectorW: number;
  /** Horizontal offset of the tapped column inside the inspector box (0 on left). */
  tappedOffsetX: number;
  pocketHeight: number;
}

export interface WallInlineInspectorOptions {
  paint: (
    pocketHost: HTMLElement | null,
    bodyHost: HTMLElement,
    model: TileModel,
    meta: WallInspectorPaintMeta
  ) => void;
  resize?: (height: number) => void;
  release?: (host?: HTMLElement) => void;
}

const SVG_NS = "http://www.w3.org/2000/svg";
let clipIdCounter = 0;

function makeSvgEl<K extends keyof SVGElementTagNameMap>(
  doc: Document,
  tag: K
): SVGElementTagNameMap[K] {
  return doc.createElementNS(SVG_NS, tag);
}

export class WallInlineInspector {
  private fillSvg: SVGSVGElement | null = null;
  private fillPath: SVGPathElement | null = null;
  private strokeSvg: SVGSVGElement | null = null;
  private clipPathEl: SVGPathElement | null = null;
  private strokePath: SVGPathElement | null = null;
  private clipId = "";

  private pocketEl: HTMLElement | null = null;
  private bodyEl: HTMLElement | null = null;
  private held: TileModel | null = null;
  private lastSig = "";
  private measured = 0;
  private observer: ResizeObserver | null = null;

  constructor(
    private canvas: HTMLElement,
    private options: WallInlineInspectorOptions
  ) {
    this.clipId = `goko-wall-blob-clip-${++clipIdCounter}`;
  }

  get modelId(): string {
    return this.held?.id ?? "";
  }

  get isOpen(): boolean {
    return this.bodyEl !== null && this.bodyEl.isConnected;
  }

  isEditing(): boolean {
    if (!this.bodyEl?.isConnected && !this.pocketEl?.isConnected) return false;
    const active = this.canvas.doc.activeElement;
    if (!(active instanceof HTMLElement)) return false;
    const inBody = this.bodyEl?.contains(active) ?? false;
    const inPocket = this.pocketEl?.contains(active) ?? false;
    if (!inBody && !inPocket) return false;
    return (
      active.isContentEditable ||
      active.instanceOf(HTMLTextAreaElement) ||
      active.instanceOf(HTMLInputElement)
    );
  }

  isDragging(): boolean {
    return Boolean(this.bodyEl?.querySelector(".is-dragging"));
  }

  get body(): HTMLElement | null {
    return this.bodyEl;
  }

  show(model: TileModel, plan: WallInspectorPlan, forceRepaint = false): void {
    const sameModel = this.held?.id === model.id && this.isOpen;
    this.ensureDom();
    this.placeLayers(plan);

    const sig = `${model.id}|${plan.pocketMode}|${plan.span.side}|${plan.inspectorFrame.w}|${plan.tappedFrame.w}`;
    const shouldPaint = forceRepaint || !sameModel || sig !== this.lastSig;
    if (shouldPaint && !(sameModel && (this.isEditing() || this.isDragging()))) {
      this.held = model;
      this.lastSig = sig;
      const meta: WallInspectorPaintMeta = {
        pocketMode: plan.pocketMode,
        side: plan.span.side,
        tappedW: plan.tappedFrame.w,
        inspectorW: plan.inspectorFrame.w,
        tappedOffsetX: plan.tappedFrame.x - plan.inspectorFrame.x,
        pocketHeight: plan.pocketHeight,
      };
      if (this.bodyEl) {
        const usePocket = plan.pocketMode !== "none" ? this.pocketEl : null;
        if (this.pocketEl) {
          if (!usePocket) this.pocketEl.empty();
          this.pocketEl.toggleClass("is-hidden", !usePocket);
        }
        this.options.paint(usePocket, this.bodyEl, model, meta);
      }
    }
  }

  updateGeometry(plan: WallInspectorPlan): void {
    if (!this.isOpen) return;
    this.placeLayers(plan);
  }

  measureBody(): number {
    return this.bodyEl?.isConnected ? this.bodyEl.offsetHeight : 0;
  }

  close(): void {
    if (!this.fillSvg && !this.bodyEl && !this.pocketEl && !this.strokeSvg) return;
    const released = this.bodyEl ?? undefined;
    this.teardown();
    this.options.release?.(released);
  }

  destroy(): void {
    this.close();
  }

  private ensureDom(): void {
    if (this.fillSvg?.isConnected && this.bodyEl?.isConnected && this.strokeSvg?.isConnected) {
      return;
    }
    const doc = this.canvas.doc;

    const fillSvg = makeSvgEl(doc, "svg");
    fillSvg.setAttribute("class", "goko-wall-blob-fill");
    fillSvg.setAttribute("aria-hidden", "true");
    const fillPath = makeSvgEl(doc, "path");
    fillPath.setAttribute("class", "goko-wall-blob-fill-path");
    fillSvg.appendChild(fillPath);

    const pocketEl = this.canvas.createDiv({ cls: "goko-wall-pocket" });
    const bodyEl = this.canvas.createDiv({ cls: "goko-wall-inspector" });
    this.stopCanvasGestures(pocketEl);
    this.stopCanvasGestures(bodyEl);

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
    this.pocketEl = pocketEl;
    this.bodyEl = bodyEl;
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

    if (this.pocketEl) {
      this.pocketEl.style.left = `${plan.tappedFrame.x}px`;
      this.pocketEl.style.top = `${plan.tappedFrame.y + plan.tappedFrame.h}px`;
      this.pocketEl.style.width = `${plan.tappedFrame.w}px`;
      this.pocketEl.style.height = `${Math.max(0, plan.inspectorFrame.y - (plan.tappedFrame.y + plan.tappedFrame.h))}px`;
    }
    if (this.bodyEl) {
      this.bodyEl.style.left = `${plan.inspectorFrame.x}px`;
      this.bodyEl.style.top = `${plan.inspectorFrame.y}px`;
      this.bodyEl.style.width = `${plan.inspectorFrame.w}px`;
      this.bodyEl.dataset.side = plan.span.side;
      this.bodyEl.dataset.pocketMode = plan.pocketMode;
      this.bodyEl.dataset.narrow = plan.inspectorFrame.w < 580 ? "true" : "false";
    }
  }

  private watch(): void {
    if (!this.bodyEl || typeof ResizeObserver === "undefined") return;
    this.observer?.disconnect();
    this.observer = new ResizeObserver(() => {
      const h = this.measureBody();
      if (h <= 0 || Math.abs(h - this.measured) < 2) return;
      this.measured = h;
      this.options.resize?.(h);
    });
    this.observer.observe(this.bodyEl);
  }

  private teardown(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.measured = 0;
    this.lastSig = "";
    this.held = null;
    this.fillSvg?.remove();
    this.strokeSvg?.remove();
    this.pocketEl?.remove();
    this.bodyEl?.remove();
    this.fillSvg = null;
    this.fillPath = null;
    this.strokeSvg = null;
    this.clipPathEl = null;
    this.strokePath = null;
    this.pocketEl = null;
    this.bodyEl = null;
  }
}
