import { LIFT_HOLD_MS } from "./core/lift";
import { SIDEWAYS_SLOP, dragAxis, flickSpeed, glide } from "./core/sideways";
import type { DragSample } from "./core/sideways";

/**
 * Moves a wide scroll box sideways with a finger from anywhere on its rows.
 *
 * The rows tell the browser to pan vertically only, so a swipe up never
 * carries the table sideways with it. What the browser leaves alone, a drag
 * that starts sideways, arrives here as pointer events and is scrolled by
 * hand. A drag the browser does take ends with a pointercancel.
 */
export class SidewaysPan {
  private pointer = -1;
  private start = { x: 0, y: 0, t: 0, left: 0 };
  private panning = false;
  private samples: DragSample[] = [];
  private frame = 0;

  /**
   * `rows` says whether a touch began on what pans; the header does its own.
   * `panned` is told when a drag has moved the table, which is then no tap.
   */
  constructor(
    private box: HTMLElement,
    private rows: (target: Element) => boolean,
    private panned: () => void
  ) {
    box.addEventListener("pointerdown", this.onDown, true);
  }

  destroy(): void {
    this.box.removeEventListener("pointerdown", this.onDown, true);
    this.release();
    this.stopGlide();
  }

  private onDown = (event: PointerEvent): void => {
    this.stopGlide();
    if (event.pointerType === "mouse") return;
    // A second finger is not a pan.
    if (this.pointer !== -1) {
      this.release();
      return;
    }
    const wide = this.box.scrollWidth - this.box.clientWidth > 1;
    // Obsidian opens its sidebars on a sideways swipe unless the touch begins
    // in something marked so. A table that fits has no use for the swipe.
    if (wide) this.box.dataset.ignoreSwipe = "true";
    else delete this.box.dataset.ignoreSwipe;
    const target = event.target;
    if (!wide || !(target instanceof Element) || !this.rows(target)) return;

    this.pointer = event.pointerId;
    this.start = {
      x: event.clientX,
      y: event.clientY,
      t: event.timeStamp,
      left: this.box.scrollLeft,
    };
    const win = this.box.win;
    win.addEventListener("pointermove", this.onMove, { passive: true });
    win.addEventListener("pointerup", this.onUp);
    win.addEventListener("pointercancel", this.onCancel);
  };

  private onMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointer) return;
    if (!this.panning) {
      const dx = event.clientX - this.start.x;
      const axis = dragAxis(dx, event.clientY - this.start.y);
      // Held still first, the finger has picked the row up to carry it.
      const held = event.timeStamp - this.start.t >= LIFT_HOLD_MS;
      if (axis === "vertical" || held) this.release();
      if (axis !== "sideways" || held) return;
      this.panning = true;
      // From where it was settled, or the table would jump by the slop.
      this.start.x += Math.sign(dx) * SIDEWAYS_SLOP;
    }
    this.samples.push({ x: event.clientX, t: event.timeStamp });
    if (this.samples.length > 12) this.samples.shift();
    this.box.scrollLeft = this.start.left - (event.clientX - this.start.x);
  };

  private onUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointer) return;
    const speed = this.panning ? -flickSpeed(this.samples, event.timeStamp) : 0;
    if (this.panning) this.panned();
    this.release();
    if (speed !== 0) this.runOn(speed);
  };

  private onCancel = (event: PointerEvent): void => {
    if (event.pointerId === this.pointer) this.release();
  };

  private release(): void {
    this.pointer = -1;
    this.panning = false;
    this.samples = [];
    const win = this.box.win;
    win.removeEventListener("pointermove", this.onMove);
    win.removeEventListener("pointerup", this.onUp);
    win.removeEventListener("pointercancel", this.onCancel);
  }

  private runOn(from: number): void {
    const win = this.box.win;
    let speed = from;
    // Kept here because scrollLeft may round what it is given.
    let left = this.box.scrollLeft;
    let last = win.performance.now();
    const step = (now: number): void => {
      const next = glide(speed, Math.max(0, now - last));
      last = now;
      speed = next.speed;
      left += next.by;
      const end = this.box.scrollWidth - this.box.clientWidth;
      this.box.scrollLeft = left;
      this.frame =
        speed === 0 || left <= 0 || left >= end ? 0 : win.requestAnimationFrame(step);
    };
    this.frame = win.requestAnimationFrame(step);
  }

  private stopGlide(): void {
    if (this.frame) this.box.win.cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
}
