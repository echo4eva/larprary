import { setIcon } from "obsidian";
import {
  itemNoteCard,
  itemNotesSection,
  newestNotes,
  quoteCard,
  quotesOf,
  quotesSection,
} from "./card-meta";
import type { MetaWrites } from "./card-meta";
import { QUOTE_LOOK, cardColumns } from "./notes-preview";
import type { TileModel } from "./core/tile";

export type PeekKind = "notes" | "quotes";

/**
 * Notes and Quotes in the table's open row: one slim half each, with the symbol
 * its cards wear, how many there are, and the first of them on one line. A tap
 * opens that kind below, across the whole block, and another tap shuts it.
 *
 * A kind the card has none of is only its name and a grey `+ Add`, with no box:
 * the first one can be added here, but most cards never get one, and nothing
 * should ask for it.
 */
export function paintNotesPeek(
  host: HTMLElement,
  model: TileModel,
  writes: MetaWrites,
  open: PeekKind | null,
  onOpen: (kind: PeekKind | null) => void
): (kind: PeekKind | null) => void {
  const notes = newestNotes(model);
  const quotes = quotesOf(model);
  const row = host.createDiv({ cls: "goko-peek-row" });
  const below = host.createDiv({ cls: "goko-peek-open" });
  const halves = new Map<PeekKind, { button: HTMLElement; chevron: HTMLElement }>();

  const show = (kind: PeekKind | null): void => {
    // On iOS a tap on a button can leave the text box focused. Leaving it is
    // what saves the text, so that has to happen before the box goes.
    const active = below.doc.activeElement;
    if (active?.instanceOf(HTMLElement) && below.contains(active)) active.blur();
    open = kind;
    onOpen(kind);
    paint();
  };

  /** The text box for the first note or quote, which goes once it is left. */
  const compose = (kind: PeekKind): void => {
    show(null);
    if (kind === "notes") itemNotesSection(below, model, writes);
    else quotesSection(below, model, writes);
    // The name and `+ Add` are already in the row above.
    below.addClass("is-first");
    below.querySelector<HTMLElement>(".hub-quotes-add-btn")?.click();
    const area = below.querySelector("textarea");
    const done = (): void => {
      if (area && !area.isConnected && below.hasClass("is-first")) paint();
    };
    area?.addEventListener("blur", done);
    area?.addEventListener("keydown", done);
  };

  const emptyHalf = (kind: PeekKind, name: string): void => {
    const button = row.createEl("button", {
      cls: "goko-peek-add",
      attr: { type: "button", "aria-label": `Add ${kind === "notes" ? "note" : "quote"}` },
    });
    button.createSpan({ cls: "goko-peek-add-name", text: name });
    button.createSpan({ text: "+ Add" });
    button.onclick = (e) => {
      e.stopPropagation();
      compose(kind);
    };
  };

  const half = (kind: PeekKind, count: number, first: string, add: boolean): void => {
    const name = kind === "notes" ? "Notes" : "Quotes";
    if (count === 0) {
      // The last one was deleted while they were open.
      if (open === kind) {
        open = null;
        onOpen(null);
      }
      if (add) emptyHalf(kind, name);
      return;
    }
    const button = row.createEl("button", {
      cls: `goko-peek is-${kind}`,
      attr: { type: "button", "aria-label": `${name}, ${count}` },
    });
    const glyph = button.createSpan({ cls: "goko-peek-glyph", attr: { "aria-hidden": "true" } });
    if (kind === "notes") setIcon(glyph, "sticky-note");
    else glyph.setText("\u201C");
    button.createSpan({ cls: "goko-peek-count", text: String(count) });
    button.createSpan({ cls: "goko-peek-text", text: first.replace(/\s+/g, " ").trim() });
    const chevron = button.createSpan({ cls: "goko-peek-chevron", attr: { "aria-hidden": "true" } });
    halves.set(kind, { button, chevron });
    button.onclick = (e) => {
      e.stopPropagation();
      show(open === kind ? null : kind);
    };
  };

  const paint = (): void => {
    for (const [kind, { button, chevron }] of halves) {
      const on = open === kind;
      button.toggleClass("is-open", on);
      button.setAttribute("aria-expanded", String(on));
      chevron.empty();
      setIcon(chevron, on ? "chevron-down" : "chevron-right");
    }
    below.empty();
    below.removeClass("is-first");
    const width = below.clientWidth || row.clientWidth;
    if (open === "notes") {
      const list = itemNotesSection(below, model, writes);
      if (!list) return;
      const columns = cardColumns(list, notes.map(({ entry }) => entry.text), width);
      notes.forEach(({ entry, idx }, i) =>
        itemNoteCard(columns[i], model, entry, idx, writes, true)
      );
    } else if (open === "quotes") {
      const list = quotesSection(below, model, writes);
      const columns = cardColumns(list, quotes.map((entry) => entry.text), width);
      quotes.forEach((entry, i) => quoteCard(columns[i], model, entry, i, writes, QUOTE_LOOK));
    }
  };

  half("notes", notes.length, notes[0]?.entry.text ?? "", Boolean(writes.onAddItemNote));
  half("quotes", quotes.length, quotes[0]?.text ?? "", Boolean(writes.onAddQuote));
  paint();
  return show;
}
