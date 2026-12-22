/**
 * How much of a card's Notes and Quotes stands beside its details, in the wall
 * inspector's notes lane, before `Show all` opens the rest below both lanes.
 *
 * The details set the height: the lane shows what fits beside them and never
 * makes them spread. One note and one quote always show, the quote cut to a few
 * lines when it has to be. Pure, so the choice is testable; notes-preview.ts
 * measures the cards and applies the answer.
 */

/** A card in the lane: everything but its text, and the lines its text runs to. */
export interface PreviewCard {
  chrome: number;
  lines: number;
}

export interface PreviewInput {
  /** Room beside the details, or null where there are none (a one-column lane). */
  available: number | null;
  /** Headings, gaps between sections and the lane's padding: all but the cards. */
  fixed: number;
  /** The `Show all` row with the gap above it, only spent when it is needed. */
  toggle: number;
  /** Between two cards of one section. */
  cardGap: number;
  lineHeight: number;
  /** The first few notes and quotes, as measured. */
  notes: readonly PreviewCard[];
  quotes: readonly PreviewCard[];
  totalNotes: number;
  totalQuotes: number;
}

export interface PreviewFit {
  notes: number;
  quotes: number;
  /** Lines the last quote shown is cut to; null when it shows whole. */
  quoteLines: number | null;
  /** Something is hidden or cut, so there is a `Show all`. */
  more: boolean;
}

/** A note in the lane is cut to this many lines. */
export const PREVIEW_NOTE_LINES = 2;
/** Fewer lines than this say too little of a quote to be worth showing. */
export const PREVIEW_QUOTE_MIN_LINES = 2;
/** What a quote is cut to where no details stand beside it to set the height. */
export const PREVIEW_QUOTE_LINES = 4;
/** Measured candidates per section; more would never fit beside the details. */
export const PREVIEW_CANDIDATES = 4;
/**
 * How far past the details the lane may run to avoid a `Show all` that would
 * reveal a line or two: the row for the button costs as much as it saves.
 */
export const PREVIEW_SLACK = 24;

export function fitPreview(input: PreviewInput): PreviewFit {
  const { notes, quotes, cardGap, lineHeight, totalNotes, totalQuotes } = input;
  const whole = (card: PreviewCard): number => card.chrome + card.lines * lineHeight;
  const noteHeight = (card: PreviewCard): number =>
    card.chrome + Math.min(card.lines, PREVIEW_NOTE_LINES) * lineHeight;
  const sum = (heights: number[]): number =>
    heights.reduce((a, b) => a + b, 0) + Math.max(0, heights.length - 1) * cardGap;

  const cutNote = notes.some((card) => card.lines > PREVIEW_NOTE_LINES);
  const measuredAll = notes.length === totalNotes && quotes.length === totalQuotes;
  if (measuredAll && !cutNote) {
    const all = input.fixed + sum(notes.map(whole)) + sum(quotes.map(whole));
    const fits =
      input.available === null
        ? notes.length <= 1 && quotes.length <= 1 && (quotes[0]?.lines ?? 0) <= PREVIEW_QUOTE_LINES
        : all <= input.available + PREVIEW_SLACK;
    if (fits) return { notes: notes.length, quotes: quotes.length, quoteLines: null, more: false };
  }

  let shownNotes = Math.min(1, notes.length);
  let shownQuotes = Math.min(1, quotes.length);
  const firstLines = quotes[0]?.lines ?? 0;
  const result = (lines: number): PreviewFit => {
    const last = quotes[shownQuotes - 1];
    const cut = last !== undefined && lines < last.lines;
    return {
      notes: shownNotes,
      quotes: shownQuotes,
      quoteLines: cut ? lines : null,
      more:
        cut ||
        shownNotes < totalNotes ||
        shownQuotes < totalQuotes ||
        notes.slice(0, shownNotes).some((card) => card.lines > PREVIEW_NOTE_LINES),
    };
  };
  if (input.available === null) return result(Math.min(firstLines, PREVIEW_QUOTE_LINES));

  let room =
    input.available -
    input.fixed -
    input.toggle -
    sum(notes.slice(0, shownNotes).map(noteHeight)) -
    (quotes[0]?.chrome ?? 0);
  let lines = Math.min(
    firstLines,
    Math.max(PREVIEW_QUOTE_MIN_LINES, Math.floor(room / lineHeight))
  );
  room -= lines * lineHeight;
  // A second item is only worth its room once the first quote shows whole.
  if (lines < firstLines) return result(lines);

  while (shownNotes < notes.length && noteHeight(notes[shownNotes]) + cardGap <= room) {
    room -= noteHeight(notes[shownNotes]) + cardGap;
    shownNotes += 1;
  }
  while (shownQuotes > 0 && shownQuotes < quotes.length) {
    const next = quotes[shownQuotes];
    const fit = Math.floor((room - cardGap - next.chrome) / lineHeight);
    if (fit < Math.min(next.lines, PREVIEW_QUOTE_MIN_LINES)) break;
    lines = Math.min(next.lines, fit);
    room -= cardGap + next.chrome + lines * lineHeight;
    shownQuotes += 1;
    if (lines < next.lines) break;
  }
  return result(lines);
}

/**
 * Deals cards into two columns, each to the one that is shorter so far, so the
 * pair ends about level while the order still reads across the top.
 *
 * `weights` are estimated heights: measuring every card would lay the page out
 * once per card.
 */
export function dealColumns(weights: readonly number[]): [number[], number[]] {
  const columns: [number[], number[]] = [[], []];
  const height = [0, 0];
  weights.forEach((weight, index) => {
    const at = height[1] < height[0] ? 1 : 0;
    columns[at].push(index);
    height[at] += weight;
  });
  return columns;
}
