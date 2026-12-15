/**
 * Picking something up with a finger, and putting it down somewhere else.
 *
 * Every reorder in the plugin is an HTML5 drag: drag a card onto an island,
 * a picture onto a cover band, a rail row onto another, a table row onto the
 * rail. iPadOS and iOS start none of them from a touch or a Pencil, so on a
 * tablet nothing on the wall could be moved at all.
 *
 * The gesture here is hold, then move. Hold because a one-finger drag across
 * the wall is a scroll and has to stay one: whatever the finger does in its
 * first moment, only a finger that has come to rest for a moment means "this
 * card". Move, because after the hold the thing is picked up and travel
 * carries it.
 *
 * Pure: the shape of the gesture and what is under a point. The DOM wiring
 * is src/lift-gesture.ts, and what a drop means stays with the surfaces.
 */

/** Where a finger is, in screen pixels. */
export interface LiftPoint {
  x: number;
  y: number;
}

/**
 * How far a lifted finger travels before the lift is a drag.
 *
 * The same 10 the wall already allows a press before it calls it a pan
 * (TOUCH_SLOP): below it, a hand resting on glass is not going anywhere, and
 * above it nothing is being held still.
 */
export const LIFT_SLOP = 10;

/**
 * How long a finger rests before what it is on is picked up.
 *
 * The wall's own long press, and deliberately the same number: the two are
 * the same hold, and a second number would make one of them feel unresponsive
 * next to the other.
 */
export const LIFT_HOLD_MS = 450;

/**
 * What a press has become.
 *
 * `pressing` is the finger down and not yet sure; `lifted` is "picked up" and
 * still in place; `dragging` is the same thing carried somewhere. A release
 * means a different thing in each, which is why the phase is state rather
 * than a set of flags.
 */
export type LiftPhase = "pressing" | "lifted" | "dragging";

export interface Lift {
  /** The thing the finger landed on: the front card when several travel. */
  grabbed: string;
  /** Everything being carried, which is a selection when one is up. */
  ids: string[];
  /** Where the press landed, which is where a menu asked for here opens. */
  origin: LiftPoint;
  /** The last point reported, so a drop needs no second reading of the event. */
  at: LiftPoint;
  phase: LiftPhase;
}

/** A press that may yet become a lift, a drag or nothing at all. */
export function beginLift(grabbed: string, ids: readonly string[], at: LiftPoint): Lift {
  return { grabbed, ids: [...ids], origin: { ...at }, at: { ...at }, phase: "pressing" };
}

/** How far the finger has travelled since it landed. */
export function liftTravel(lift: Lift, at: LiftPoint): number {
  return Math.hypot(at.x - lift.origin.x, at.y - lift.origin.y);
}

/**
 * Whether the press is still a press, and so whether a hold that arrives now
 * still means this thing.
 *
 * A finger that has moved further than the slop is scrolling, whatever else
 * it may look like: the hold that fires late for a press that was really a
 * pan is the one gesture mistake that turns a scroll into a reorder.
 */
export function stillPressing(lift: Lift, at: LiftPoint): boolean {
  return lift.phase === "pressing" && liftTravel(lift, at) <= LIFT_SLOP;
}

/** The hold arrived: what the finger is on is picked up, still in place. */
export function holdLift(lift: Lift): Lift {
  if (lift.phase !== "pressing") return lift;
  return { ...lift, phase: "lifted" };
}

/**
 * The finger moved. Past the slop a held thing becomes a drag, and travels;
 * before that it is a hand not quite still on something already picked up.
 */
export function moveLift(lift: Lift, at: LiftPoint): Lift {
  if (lift.phase === "pressing") return { ...lift, at: { ...at } };
  if (lift.phase === "lifted" && liftTravel(lift, at) > LIFT_SLOP) {
    return { ...lift, at: { ...at }, phase: "dragging" };
  }
  return { ...lift, at: { ...at } };
}

/**
 * The finger let go. What that means depends entirely on how far it got.
 *
 * Released after a drag: whatever is under it takes it.
 *
 * Released after a hold that never travelled: the press's own meaning, which
 * on the wall is the card's menu. Both gestures start with the same hold on
 * the same card, so movement is the only thing that can tell them apart, and
 * the answer is decided here rather than at the moment the hold fired.
 *
 * Released before either: nothing. A tap is a tap, and whatever it lands on
 * handles its own click.
 */
export function releaseLift(lift: Lift): "drop" | "menu" | "none" {
  if (lift.phase === "dragging") return "drop";
  if (lift.phase === "lifted") return "menu";
  return "none";
}

/** Something a lifted thing can be let go over: a row, in screen pixels. */
export interface LiftTarget {
  key: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The target under a point, or null over none of them.
 *
 * Last match wins, since these are read off a list in paint order and the
 * thing painted on top is the thing being pointed at. The edges are
 * inclusive, which matters across a list of rows with no gap between them:
 * a point exactly on the line between two rows belongs to one of them, never
 * to neither.
 */
export function liftTargetAt(
  targets: readonly LiftTarget[],
  point: LiftPoint
): string | null {
  let found: string | null = null;
  for (const target of targets) {
    if (
      point.x >= target.left &&
      point.x <= target.left + target.width &&
      point.y >= target.top &&
      point.y <= target.top + target.height
    ) {
      found = target.key;
    }
  }
  return found;
}
