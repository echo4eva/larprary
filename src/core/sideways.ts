/**
 * The arithmetic of moving a wide table sideways with a finger: which way a
 * drag is going, and how the table runs on after the finger has left it.
 */

/** How far a finger goes, in px, before its direction is settled. */
export const SIDEWAYS_SLOP = 8;
/** How quickly the run-on dies, in ms: WebKit's own scrolling feels like this. */
const GLIDE_MS = 325;
/** Below this speed, in px per ms, there is nothing left to see. */
const GLIDE_STOP = 0.02;
/** A finger that rested this long before lifting has stopped, not flicked. */
const REST_MS = 60;

/** Settled once, at the start: a drag that began sideways stays sideways. */
export function dragAxis(dx: number, dy: number): "sideways" | "vertical" | null {
  if (Math.hypot(dx, dy) < SIDEWAYS_SLOP) return null;
  return Math.abs(dx) > Math.abs(dy) ? "sideways" : "vertical";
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
