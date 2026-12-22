import {
  itemNoteCard,
  itemNotesSection,
  newestNotes,
  quoteCard,
  quotesOf,
  quotesSection,
} from "./card-meta";
import type { CardMetaOptions, MetaWrites } from "./card-meta";
import { dealColumns } from "./core/notes-list";
import { INLINE_LANE_PAD } from "./core/inline-block";
import type { TileModel } from "./core/tile";

export type NotesKind = "notes" | "quotes";

/** A quote on a tablet is for reading: copy and remove, and no edit buttons. */
const QUOTE_LOOK: CardMetaOptions = {
  quoteCardClass: "goko-row-quote",
  quoteEditControls: false,
};
/** Narrower than this, two columns of cards are too thin to read. */
const TWO_COLUMNS_MIN = 340;

/** One kind's cards: what they say, and how to draw the heading and each one. */
interface NotesCards {
  texts: string[];
  section: (host: HTMLElement) => HTMLElement | null;
  card: (host: HTMLElement, index: number) => void;
}

function cardsOf(kind: NotesKind, model: TileModel, writes: MetaWrites): NotesCards {
  if (kind === "notes") {
    const notes = newestNotes(model);
    return {
      texts: notes.map(({ entry }) => entry.text),
      section: (host) => itemNotesSection(host, model, writes),
      card: (host, i) => {
        itemNoteCard(host, model, notes[i].entry, notes[i].idx, writes, true);
      },
    };
  }
  const quotes = quotesOf(model);
  return {
    texts: quotes.map((entry) => entry.text),
    section: (host) => quotesSection(host, model, writes),
    card: (host, i) => {
      quoteCard(host, model, quotes[i], i, writes, QUOTE_LOOK);
    },
  };
}

/** How many notes or quotes a card has. */
export function countOf(kind: NotesKind, model: TileModel): number {
  return kind === "notes" ? newestNotes(model).length : quotesOf(model).length;
}

/**
 * About how tall each text's card is in a column `width` wide. Seven points a
 * character and a card's own padding are close enough to keep two columns level.
 */
function weightsOf(texts: readonly string[], width: number): number[] {
  const perLine = Math.max(8, (width - 50) / 7);
  return texts.map((text) => 48 + Math.ceil(text.length / perLine) * 18);
}

/** The whole list in one place, in two columns where `width` has room. */
export function paintNotesList(
  host: HTMLElement,
  model: TileModel,
  writes: MetaWrites,
  kind: NotesKind,
  width: number
): void {
  const cards = cardsOf(kind, model, writes);
  const row = cards.section(host)?.createDiv({ cls: "goko-notes-columns" });
  if (!row) return;
  const dealt =
    width < TWO_COLUMNS_MIN
      ? [cards.texts.map((_, index) => index)]
      : dealColumns(weightsOf(cards.texts, width / 2));
  for (const indexes of dealt) {
    const column = row.createDiv({ cls: "goko-notes-column" });
    for (const index of indexes) cards.card(column, index);
  }
}

/**
 * The list on the wall, in two columns that each run on without a break: one
 * down the lane beside the details, the other under the details themselves.
 *
 * Returns the function that deals the cards, called with the height of the
 * details beside the lane once they have been measured. It deals once: a
 * Details fold opened later makes room, and cards that jumped into it would
 * move under the reader.
 */
export function paintNotesLanes(
  lane: HTMLElement,
  details: HTMLElement,
  model: TileModel,
  writes: MetaWrites,
  kind: NotesKind
): (detailsHeight: number) => void {
  const cards = cardsOf(kind, model, writes);
  const list = cards.section(lane);
  let dealt = false;
  return (detailsHeight) => {
    if (dealt || !list) return;
    dealt = true;
    const heading = (list.parentElement?.offsetHeight ?? 0) - list.offsetHeight;
    const weights = weightsOf(cards.texts, lane.clientWidth - 2 * INLINE_LANE_PAD);
    const [under, beside] = dealColumns(weights, [detailsHeight, heading]);
    for (const index of beside) cards.card(list, index);
    if (under.length === 0) return;
    const column = details.createDiv({ cls: "goko-notes-column" });
    for (const index of under) cards.card(column, index);
  };
}
