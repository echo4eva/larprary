import { setIcon } from "obsidian";
import {
  LIFT_HOLD_MS,
  beginLift,
  holdLift,
  moveLift,
  releaseLift,
  stillPressing,
} from "./core/lift";
import type { Lift, LiftPoint } from "./core/lift";

/**
 * The press, hold, carry and let go that a finger uses to move something.
 *
 * Wired the same way wherever something can be moved, because the gesture has
 * to be the same everywhere for any of it to be learnable: the wall's cards,
 * the rail's rows and the table's lines all lift after the same hold and all
 * follow the finger the same way. What each of them does with the lift is its
 * own business, which is the handlers below.
 *
 * One instance per surface, holding one lift at a time. A second finger, a
 * scroll that started before the hold, or the platform taking the gesture
 * away cancels it: nothing here ever fights the browser for a drag it has
 * already started.
 */

export interface LiftGestureHandlers {
  /**
   * What the press landed on, or null where a press means nothing. Read at
   * pointerdown, before anything is held, so a surface that wants no part of
   * the gesture can simply say so.
   */
  pick: (event: PointerEvent) => { grabbed: string; ids: string[] } | null;
  /** Held long enough: the thing is picked up and is still where it was. */
  lift: (lift: Lift) => void;
  /** First travel past the slop: it is a drag now and is being carried. */
  drag: (lift: Lift) => void;
  /** Carried: the finger is somewhere new. */
  move: (lift: Lift) => void;
  /** Let go while carrying: whatever is under the finger takes it. */
  drop: (lift: Lift) => void;
  /** Let go of a hold that never travelled, for the press's own meaning. */
  menu: (lift: Lift) => void;
  /** Over, whatever it was. Nothing is in flight once this has run. */
  end: (lift: Lift) => void;
}

export class LiftGesture {
  /** What is in flight, from the press to the release. */
  private lift: Lift | null = null;
  private pointer = -1;
  private hold = 0;
  /**
   * Removes the touchmove blocker, once the browser would otherwise scroll
   * the thing being carried out from under it.
   */
  private unblock: (() => void) | null = null;

  constructor(private target: HTMLElement, private handlers: LiftGestureHandlers) {
    target.addEventListener("pointerdown", this.onDown);
  }

  /** Drops whatever is in flight, as when the platform cancels the gesture. */
  abort(): void {
    const lift = this.lift;
    if (!lift) return;
    this.clear();
    this.handlers.end(lift);
  }

  private onDown = (event: PointerEvent): void => {
    // A mouse drags with the browser's own drag and drop, which this is not
    // a replacement for.
    if (event.pointerType === "mouse") return;
    // A finger landing while another is doing something is a pinch or a
    // second thought, not this.
    if (this.lift) {
      this.abort();
      return;
    }
    const picked = this.handlers.pick(event);
    if (!picked) return;

    this.pointer = event.pointerId;
    this.lift = beginLift(picked.grabbed, picked.ids, this.at(event));
    const win = this.win;
    win.addEventListener("pointermove", this.onMove, { passive: true });
    win.addEventListener("pointerup", this.onUp);
    win.addEventListener("pointercancel", this.onCancel);
    win.addEventListener("pointerdown", this.onStray, { passive: true });
    this.hold = win.setTimeout(() => this.onHold(), LIFT_HOLD_MS);
  };

  /** The window the surface lives in: a popout has its own. */
  private get win(): Window {
    return this.target.win;
  }

  private at(event: { clientX: number; clientY: number }): LiftPoint {
    return { x: event.clientX, y: event.clientY };
  }

  private onHold(): void {
    this.hold = 0;
    const lift = this.lift;
    if (!lift || lift.phase !== "pressing") return;
    this.lift = holdLift(lift);
    // From here the thing under the finger is the thing being carried, so
    // the gesture is this one and the browser must not read it as a scroll.
    this.blockScroll();
    this.handlers.lift(this.lift);
  }

  /**
   * A finger that has gone somewhere before the hold is scrolling, and a
   * scroll that turns into a reorder halfway down the wall is the mistake
   * this whole gesture exists to avoid.
   */
  private onMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointer) return;
    const lift = this.lift;
    if (!lift) return;
    if (lift.phase === "pressing") {
      if (!stillPressing(lift, this.at(event))) this.abort();
      return;
    }
    const was = lift.phase;
    this.lift = moveLift(lift, this.at(event));
    if (was !== "dragging" && this.lift.phase === "dragging") this.handlers.drag(this.lift);
    this.handlers.move(this.lift);
  };

  /** Every touch that arrives while a lift is in flight is that lift's. */
  private onStray = (event: PointerEvent): void => {
    if (event.pointerId === this.pointer) return;
    this.abort();
  };

  private onUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointer) return;
    const lift = this.lift;
    if (!lift) return;
    const ending = releaseLift(lift);
    this.clear();
    if (ending === "drop") this.handlers.drop(lift);
    else if (ending === "menu") this.handlers.menu(lift);
    this.handlers.end(lift);
  };

  private onCancel = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointer) return;
    this.abort();
  };

  /**
   * Holds the scroll still, from the moment the thing is picked up.
   *
   * `touch-action` is decided when a gesture begins and cannot be changed
   * for one already under way, so the only lever left is cancelling the
   * movement itself. It works here and nowhere else: nothing has scrolled
   * yet, because a hold is a finger that has not gone anywhere, and a finger
   * that had is no longer holding anything.
   */
  private blockScroll(): void {
    if (this.unblock) return;
    const block = (event: TouchEvent): void => {
      if (event.cancelable) event.preventDefault();
    };
    const doc = this.target.doc;
    doc.addEventListener("touchmove", block, { passive: false });
    this.unblock = () => doc.removeEventListener("touchmove", block);
  }

  private clear(): void {
    const win = this.win;
    if (this.hold) win.clearTimeout(this.hold);
    this.hold = 0;
    this.lift = null;
    this.pointer = -1;
    this.unblock?.();
    this.unblock = null;
    win.removeEventListener("pointermove", this.onMove);
    win.removeEventListener("pointerup", this.onUp);
    win.removeEventListener("pointercancel", this.onCancel);
    win.removeEventListener("pointerdown", this.onStray);
  }
}

/**
 * How far above the fingertip the carried copy sits. A fingertip covers
 * about 9mm of glass, which is a good part of a card: the thing being aimed
 * at has to be readable around it.
 */
const LIFT_GHOST_GAP = 14;

/**
 * A small copy of what is being carried, following the finger.
 *
 * The browser draws its own image for an HTML5 drag and puts it wherever it
 * likes under the pointer; a carried card has to be ours, because it is the
 * only thing on screen saying what is in the air.
 */
export class LiftGhost {
  private el: HTMLElement | null = null;
  private width = 0;
  private height = 0;

  constructor(
    private container: HTMLElement,
    private build: (host: HTMLElement, grabbed: string, ids: readonly string[]) => void
  ) {}

  show(grabbed: string, ids: readonly string[], at: LiftPoint): void {
    this.hide();
    const el = this.container.createDiv({ cls: "goko-lift-ghost" });
    this.build(el, grabbed, ids);
    // Measured once: the box does not change, and reading it on every
    // movement would lay the wall out again for each pixel of the drag.
    this.width = el.offsetWidth;
    this.height = el.offsetHeight;
    this.el = el;
    this.move(at);
  }

  move(at: LiftPoint): void {
    const el = this.el;
    if (!el) return;
    el.style.left = `${at.x - this.width / 2}px`;
    el.style.top = `${at.y - this.height - LIFT_GHOST_GAP}px`;
  }

  hide(): void {
    this.el?.remove();
    this.el = null;
  }
}

/**
 * What the rail and the table carry: a pill naming the row in the air, and
 * how many of them there are when more than one travels.
 */
export function paintLiftPill(host: HTMLElement, icon: string, text: string, count = 1): void {
  const pill = host.createDiv({ cls: "goko-lift-pill" });
  setIcon(pill.createSpan({ cls: "goko-lift-pill-icon" }), icon);
  pill.createSpan({ cls: "goko-lift-pill-text", text });
  if (count > 1) pill.createSpan({ cls: "goko-lift-pill-count", text: String(count) });
}

/**
 * Eats the click a finger still produces when it comes off at the end of a
 * lift, which would otherwise also open, pick or toggle whatever the gesture
 * just moved or failed to move. One gesture, one meaning.
 *
 * On the capture phase, so it runs before the thing that was clicked and can
 * stop the click reaching it. Armed for the one click that follows the lift,
 * by the same after-the-click tick the wall's own pan uses.
 */
export function swallowLiftClicks(target: HTMLElement): () => void {
  let armed = false;
  target.addEventListener(
    "click",
    (event: MouseEvent) => {
      if (!armed) return;
      armed = false;
      event.preventDefault();
      event.stopPropagation();
    },
    true
  );
  return () => {
    armed = true;
    target.win.setTimeout(() => {
      armed = false;
    }, 0);
  };
}
