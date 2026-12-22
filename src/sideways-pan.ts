import { LIFT_HOLD_MS } from "./core/lift";
import { dragAxis, flickSpeed, glide } from "./core/sideways";
import type { DragSample } from "./core/sideways";

/**
 * Moves a wide scroll box sideways with a finger from anywhere on its rows.
 *
 * The rows let the browser pan vertically only, so a swipe up never carries
 * the table sideways with it. A drag that starts sideways is scrolled by hand.
 *
 * Touch events and not pointer events: on a box that may pan vertically WebKit
 * cancels the pointer as soon as a drag is off level by any amount, so only a
 * perfectly level swipe would survive. A touchmove that is prevented before
 * the browser has begun its own scroll keeps the whole touch.
 */
export class SidewaysPan {
  private touch = -1;
  private target: Element | null = null;
  private start = { x: 0, y: 0, t: 0, left: 0 };
  private panning = false;
  /** The touch landed on a table still running on, and is there to stop it. */
  private stopping = false;
  private samples: DragSample[] = [];
  private frame = 0;

  /**
   * `rows` says whether a touch began on what pans; the header does its own.
   * `began` is told when a drag is one, so a press on a row stops waiting.
   */
  constructor(
    private box: HTMLElement,
    private rows: (target: Element) => boolean,
    private began: () => void
  ) {
    box.addEventListener("touchstart", this.onStart, { passive: true });
    // WebKit asks a page about a touch only where a listener that may prevent
    // it already stands when the finger lands.
    box.addEventListener("touchmove", SidewaysPan.ask, { passive: false });
    box.addEventListener("wheel", this.showBar, { passive: true });
  }

  destroy(): void {
    this.box.removeEventListener("touchstart", this.onStart);
    this.box.removeEventListener("touchmove", SidewaysPan.ask);
    this.box.removeEventListener("wheel", this.showBar);
    this.release();
    this.stopGlide();
  }

  private static ask(this: void): void {}

  /**
   * iPadOS moves its scroll bar only for a scroll of its own. One still fading
   * from a scroll down would be carried off with the rows and stay among them,
   * so it is away from the start of a pan until something else scrolls.
   */
  private showBar = (): void => this.box.removeClass("is-panned");

  private onStart = (event: TouchEvent): void => {
    this.stopping = this.stopGlide();
    this.release();
    const touch = event.touches[0];
    const target = event.target;
    // A second finger is not a pan.
    if (event.touches.length !== 1 || !touch || !(target instanceof Element)) return;
    if (this.box.scrollWidth - this.box.clientWidth <= 1 || !this.rows(target)) {
      this.showBar();
      return;
    }

    this.touch = touch.identifier;
    this.start = {
      x: touch.clientX,
      y: touch.clientY,
      t: event.timeStamp,
      left: this.box.scrollLeft,
    };
    // On what was touched, not on the box: the list replaces its rows as it
    // scrolls, and a touch keeps reporting to its row after that has gone.
    this.target = target;
    target.addEventListener("touchmove", this.onMove, { passive: false });
    target.addEventListener("touchend", this.onEnd, { passive: false });
    target.addEventListener("touchcancel", this.onCancel);
  };

  private onMove = (event: Event): void => {
    const moved = event as TouchEvent;
    const touch = this.mine(moved);
    if (!touch) return;
    if (!this.panning) {
      const axis = dragAxis(touch.clientX - this.start.x, touch.clientY - this.start.y);
      if (axis === null) return;
      // Held still first, the finger has picked the row up to carry it.
      const held = moved.timeStamp - this.start.t >= LIFT_HOLD_MS;
      if (axis === "vertical" || held || !moved.cancelable) {
        this.release();
        this.showBar();
        return;
      }
      this.panning = true;
      this.box.addClass("is-panned");
      this.began();
    }
    if (moved.cancelable) moved.preventDefault();
    this.samples.push({ x: touch.clientX, t: moved.timeStamp });
    if (this.samples.length > 12) this.samples.shift();
    this.box.scrollLeft = this.start.left - (touch.clientX - this.start.x);
  };

  private onEnd = (event: Event): void => {
    const ended = event as TouchEvent;
    if (!this.mine(ended)) return;
    const speed = this.panning ? -flickSpeed(this.samples, ended.timeStamp) : 0;
    // Neither a drag nor a touch that stopped the table is a tap on a row.
    if ((this.panning || this.stopping) && ended.cancelable) ended.preventDefault();
    this.release();
    if (speed !== 0) this.runOn(speed);
  };

  private onCancel = (): void => this.release();

  private mine(event: TouchEvent): Touch | null {
    return Array.from(event.changedTouches).find((t) => t.identifier === this.touch) ?? null;
  }

  private release(): void {
    this.target?.removeEventListener("touchmove", this.onMove);
    this.target?.removeEventListener("touchend", this.onEnd);
    this.target?.removeEventListener("touchcancel", this.onCancel);
    this.target = null;
    this.touch = -1;
    this.panning = false;
    this.samples = [];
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

  /** Whether there was a run-on to stop. */
  private stopGlide(): boolean {
    if (!this.frame) return false;
    this.box.win.cancelAnimationFrame(this.frame);
    this.frame = 0;
    return true;
  }
}
