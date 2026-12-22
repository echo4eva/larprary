/**
 * When the bars at the top of the library slide away and come back.
 *
 * They go once a finger has scrolled down past them, and a small scroll up
 * brings them back from anywhere, so nothing is ever far from reach.
 */

/** Scrolled down this far in one direction, in px, before the bars go. */
export const BARS_HIDE_AFTER = 24;
/**
 * Scrolled back up this far before they return: more than going back a line to
 * reread it, less than a swipe made to fetch them.
 */
export const BARS_SHOW_AFTER = 48;

export interface BarScroll {
  hidden: boolean;
  /** Where the list was at the last step; null when it has just been swapped. */
  top: number | null;
  /** How far it has gone since it last turned round: down is positive. */
  travel: number;
}

export function barsAtRest(): BarScroll {
  return { hidden: false, top: null, travel: 0 };
}

export interface BarScrollStep {
  scrollTop: number;
  /** The furthest the list can scroll. */
  maxScroll: number;
  /** The height of the list's box, bars included. */
  viewport: number;
  /** The height of the bars, which is the empty lead-in above the first row. */
  bars: number;
}

export function stepBarScroll(state: BarScroll, step: BarScrollStep): BarScroll {
  // The rubber band past either end is not a scroll: springing back from the
  // bottom would otherwise count as scrolling up.
  const top = Math.max(0, Math.min(step.scrollTop, Math.max(0, step.maxScroll)));
  // Over the lead-in the bars have to be there, or it shows as a blank strip.
  if (top <= step.bars) return { hidden: false, top, travel: 0 };
  if (state.top === null) return { ...state, top, travel: 0 };

  const moved = top - state.top;
  // Further than the whole box in one step is the list being put somewhere, by
  // a search or a return to a place, and not a finger.
  if (Math.abs(moved) >= step.viewport) return { ...state, top, travel: 0 };

  const travel = moved * state.travel < 0 ? moved : state.travel + moved;
  const hidden =
    travel >= BARS_HIDE_AFTER ? true : travel <= -BARS_SHOW_AFTER ? false : state.hidden;
  return { hidden, top, travel };
}
