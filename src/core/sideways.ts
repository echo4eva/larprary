/**
 * The arithmetic of moving a wide table sideways with a finger: which way a
 * drag is going, and how the table runs on after the finger has left it.
 */

/**
 * How far a finger goes, in px, before its direction is settled. Well short of
 * the 10 at which iPadOS starts a scroll of its own, which cannot be undone.
 */
const SIDEWAYS_SLOP = 3;
/**
 * How much steeper than level a drag may start and still be sideways: up to
 * about 51 degrees. A thumb swings in an arc, and a scroll starts far steeper.
 */
const SIDEWAYS_LEAN = 1.25;
/** How quickly the run-on dies, in ms: iPadOS keeps 0.998 of the speed each ms. */
const GLIDE_MS = 500;
/** Below this speed, in px per ms, there is nothing left to see. */
const GLIDE_STOP = 0.02;
/** A finger that rested this long before lifting has stopped, not flicked. */
const REST_MS = 60;

/** Settled once, at the start: a drag that began sideways stays sideways. */
export function dragAxis(dx: number, dy: number): "sideways" | "vertical" | null {
  if (Math.hypot(dx, dy) < SIDEWAYS_SLOP) return null;
  return Math.abs(dx) * SIDEWAYS_LEAN > Math.abs(dy) ? "sideways" : "vertical";
}

export interface DragSample {
  x: number;
  t: number;
}

/** The finger's speed as it lifts, in px per ms, from its last few places. */
export function flickSpeed(samples: readonly DragSample[], now: number): number {
  const last = samples[samples.length - 1];
  if (!last || now - last.t > REST_MS) return 0;
  const first = samples.find((s) => last.t - s.t <= 100) ?? last;
  const span = last.t - first.t;
  return span > 0 ? (last.x - first.x) / span : 0;
}

/** One frame of running on: how far it goes, and how fast it still is after. */
export function glide(speed: number, dt: number): { by: number; speed: number } {
  const next = speed * Math.exp(-dt / GLIDE_MS);
  return { by: (speed - next) * GLIDE_MS, speed: Math.abs(next) < GLIDE_STOP ? 0 : next };
}
