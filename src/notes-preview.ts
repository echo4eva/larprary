import {
  itemNoteCard,
  itemNotesSection,
  newestNotes,
  quoteCard,
  quotesOf,
  quotesSection,
} from "./card-meta";
import type { CardMetaOptions, MetaWrites } from "./card-meta";
import {
  PREVIEW_CANDIDATES,
  PREVIEW_NOTE_LINES,
  dealColumns,
  fitPreview,
} from "./core/notes-preview";
import type { PreviewCard, PreviewFit } from "./core/notes-preview";
import type { TileModel } from "./core/tile";

/** A quote on a tablet is for reading: copy and remove, and no edit buttons. */
export const QUOTE_LOOK: CardMetaOptions = {
  quoteCardClass: "goko-row-quote",
  quoteEditControls: false,
};
const TEXT = ".goko-note-preview-text, .hub-quote-text";
/** Narrower than this, two columns of cards are too thin to read. */
const TWO_COLUMNS_MIN = 340;

/**
 * Puts the columns for a set of cards into `host`, two where `width` has room,
 * and returns the column each text's card goes in.
 */
export function cardColumns(host: HTMLElement, texts: string[], width: number): HTMLElement[] {
  const row = host.createDiv({ cls: "goko-notes-columns" });
  if (width < TWO_COLUMNS_MIN) {
    const only = row.createDiv({ cls: "goko-notes-column" });
    return texts.map(() => only);
  }
  // Seven points a character and a card's own padding are close enough to keep
  // the two columns level.
  const perLine = Math.max(8, (width / 2 - 50) / 7);
  const dealt = dealColumns(texts.map((text) => 48 + Math.ceil(text.length / perLine) * 18));
  const out: HTMLElement[] = [];
  for (const indexes of dealt) {
    const column = row.createDiv({ cls: "goko-notes-column" });
    for (const index of indexes) out[index] = column;
  }
  return out;
}

/**
 * Notes and Quotes in the wall inspector: what fits beside the details, and a
 * `Show all` that puts the rest in two columns below both lanes.
 *
 * Opening it moves nothing that is already on screen except the quote that was
 * cut, which then shows whole.
 */
export class NotesPreview {
  private readonly notes;
  private readonly quotes;
  private readonly noteList: HTMLElement | null;
  private readonly quoteList: HTMLElement | null;
  private readonly noteCards: HTMLElement[];
  private readonly quoteCards: HTMLElement[];
  private readonly toggle: HTMLButtonElement;
  private rest: HTMLElement[] = [];
  private fit: PreviewFit | null = null;
  private available: number | null | undefined = undefined;

  /**
   * `below` is the box under both lanes. Without one (a one-column wall, or an
   * Extra small card's foot) the rest goes on down the lane itself.
   */
  constructor(
    private lane: HTMLElement,
    private below: HTMLElement | null,
    private model: TileModel,
    private writes: MetaWrites,
    private open: boolean,
    private onToggle: (open: boolean) => void
  ) {
    this.notes = newestNotes(model);
    this.quotes = quotesOf(model);
    const noteList = itemNotesSection(lane, model, writes);
    this.noteList = noteList;
    this.noteCards = noteList
      ? this.notes
          .slice(0, PREVIEW_CANDIDATES)
          .map(({ entry, idx }) => itemNoteCard(noteList, model, entry, idx, writes, true))
      : [];
    const quoteList = this.quotes.length > 0 ? quotesSection(lane, model, writes) : null;
    this.quoteList = quoteList;
    this.quoteCards = quoteList
      ? this.quotes
          .slice(0, PREVIEW_CANDIDATES)
          .map((entry, idx) => quoteCard(quoteList, model, entry, idx, writes, QUOTE_LOOK))
      : [];
    this.toggle = this.toggleButton(lane, true);
  }

  /**
   * Fits the lane to the room beside the details, or to a fixed size when
   * `available` is null. While the rest is open the choice stands: a fold
   * opened in the details must not deal the cards out again.
   */
  update(available: number | null): void {
    if (this.fit && (this.open || this.available === available)) return;
    this.available = available;
    this.fit = this.choose(available);
    if (!this.fit.more && this.open) {
      this.open = false;
      this.onToggle(false);
    }
    this.apply();
  }

  private choose(available: number | null): PreviewFit {
    const cards = [...this.noteCards, ...this.quoteCards];
    for (const card of cards) {
      card.show();
      card.removeClass("is-cut");
    }
    this.toggle.show();

    const win = this.lane.win;
    const texts = cards.map((card) => card.querySelector<HTMLElement>(TEXT));
    const first = texts.find((text) => text !== null);
    const lineHeight = (first && parseFloat(win.getComputedStyle(first).lineHeight)) || 18;
    const measured = cards.map((card, i): PreviewCard => {
      const text = texts[i]?.offsetHeight ?? 0;
      return { chrome: card.offsetHeight - text, lines: Math.max(1, Math.round(text / lineHeight)) };
    });

    const style = win.getComputedStyle(this.lane);
    const laneGap = parseFloat(style.rowGap) || 0;
    const lists = [this.noteList, this.quoteList];
    const list = lists.find((el) => el !== null);
    let fixed = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0) - laneGap;
    for (const section of Array.from(this.lane.children) as HTMLElement[]) {
      if (section === this.toggle) continue;
      const held = lists.find((el) => el !== null && section.contains(el));
      fixed += section.offsetHeight - (held?.offsetHeight ?? 0) + laneGap;
    }
    return fitPreview({
      available,
      fixed,
      toggle: this.toggle.offsetHeight + laneGap,
      cardGap: (list && parseFloat(win.getComputedStyle(list).rowGap)) || 0,
      lineHeight,
      notes: measured.slice(0, this.noteCards.length),
      quotes: measured.slice(this.noteCards.length),
      totalNotes: this.notes.length,
      totalQuotes: this.quotes.length,
    });
  }

  private apply(): void {
    const fit = this.fit;
    if (!fit) return;
    this.noteCards.forEach((card, i) => {
      card.toggle(i < fit.notes);
      card.toggleClass("is-cut", !this.open);
      card.style.setProperty("--goko-preview-lines", String(PREVIEW_NOTE_LINES));
    });
    this.quoteCards.forEach((card, i) => {
      const cut = !this.open && fit.quoteLines !== null && i === fit.quotes - 1;
      card.toggle(i < fit.quotes);
      card.toggleClass("is-cut", cut);
      if (cut) card.style.setProperty("--goko-preview-lines", String(fit.quoteLines));
    });

    const total = this.notes.length + this.quotes.length;
    this.toggle.setText(total > fit.notes + fit.quotes ? `Show all ${total}` : "Show more");
    this.toggle.toggle(fit.more && !this.open);
    for (const el of this.rest) el.remove();
    this.rest = this.open ? this.paintRest(fit) : [];
  }

  private paintRest(fit: PreviewFit): HTMLElement[] {
    const host = this.below ?? this.lane;
    const made: HTMLElement[] = [];
    const notes = this.notes.slice(fit.notes);
    if (notes.length > 0) {
      const columns = this.restSection(host, "Notes", notes.map(({ entry }) => entry.text), made);
      notes.forEach(({ entry, idx }, i) =>
        itemNoteCard(columns[i], this.model, entry, idx, this.writes)
      );
    }
    const quotes = this.quotes.slice(fit.quotes);
    if (quotes.length > 0) {
      const columns = this.restSection(host, "Quotes", quotes.map((entry) => entry.text), made);
      quotes.forEach((entry, i) =>
        quoteCard(columns[i], this.model, entry, fit.quotes + i, this.writes, QUOTE_LOOK)
      );
    }
    made.push(this.toggleButton(host, false));
    return made;
  }

  /** A heading over the columns; returns the column each text's card goes in. */
  private restSection(
    host: HTMLElement,
    label: string,
    texts: string[],
    made: HTMLElement[]
  ): HTMLElement[] {
    const section = host.createDiv({ cls: "goko-notes-rest" });
    made.push(section);
    section.createDiv({ cls: "goko-detail-label", text: label });
    // Below both lanes there are about two lanes' width to fill.
    return cardColumns(section, texts, this.below ? this.lane.clientWidth * 2 : 0);
  }

  private toggleButton(host: HTMLElement, opens: boolean): HTMLButtonElement {
    const button = host.createEl("button", {
      cls: "goko-row-quotes-toggle goko-notes-toggle",
      text: opens ? "Show all" : "Show less",
      attr: { type: "button" },
    });
    button.onclick = (e) => {
      e.stopPropagation();
      this.open = opens;
      this.onToggle(opens);
      this.apply();
      // The button pressed is gone, so a keyboard goes on from the one that
      // undoes it. A tap has no focus to keep.
      if (e.detail === 0) {
        const next = opens ? this.rest[this.rest.length - 1] : this.toggle;
        next?.focus({ preventScroll: true });
      }
    };
    return button;
  }
}
