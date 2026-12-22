import { setIcon } from "obsidian";
import { itemNotesSection, quotesSection } from "./card-meta";
import type { MetaWrites } from "./card-meta";
import { countOf } from "./notes-list";
import type { NotesKind } from "./notes-list";
import type { TileModel } from "./core/tile";

/**
 * Notes and Quotes on the first look at a card: one line of plain text, each
 * with its own symbol and how many there are. The cards themselves show only
 * once one of them is pressed.
 *
 * A kind the card has none of has a plus where the number goes. That is how
 * anyone finds out notes and quotes exist, and pressing it writes the first.
 *
 * Returns the function that marks which kind is open, for a caller that shows
 * the cards without painting the line again.
 */
export function paintNotesLine(
  host: HTMLElement,
  model: TileModel,
  writes: MetaWrites,
  open: NotesKind | null,
  onOpen: (kind: NotesKind | null, byKey: boolean) => void,
  onWritten: () => void
): (kind: NotesKind | null) => void {
  const line = host.createDiv({ cls: "goko-notes-line" });
  const counted = new Map<NotesKind, HTMLElement>();
  let writing: NotesKind | null = null;

  /** The text box for the first note or quote, right under the line. It goes once it is left. */
  const compose = (kind: NotesKind): void => {
    const box = host.createDiv({ cls: "goko-notes-compose" });
    line.after(box);
    writing = kind;
    if (kind === "notes") itemNotesSection(box, model, writes);
    else quotesSection(box, model, writes);
    box.querySelector<HTMLElement>(".hub-quotes-add-btn")?.click();
    const area = box.querySelector("textarea");
    const done = (): void => {
      if (area?.isConnected || !box.isConnected) return;
      box.remove();
      writing = null;
      onWritten();
    };
    area?.addEventListener("blur", done);
    area?.addEventListener("keydown", done);
  };

  const entry = (kind: NotesKind, name: string, canAdd: boolean): void => {
    const count = countOf(kind, model);
    if (count === 0 && !canAdd) return;
    const button = line.createEl("button", {
      cls: `goko-notes-count is-${kind}`,
      attr: {
        type: "button",
        "aria-label": count > 0 ? `${name}, ${count}` : `Add ${kind === "notes" ? "note" : "quote"}`,
      },
    });
    const glyph = button.createSpan({ cls: "goko-notes-glyph", attr: { "aria-hidden": "true" } });
    if (kind === "notes") setIcon(glyph, "sticky-note");
    else glyph.setText("\u201C");
    const text = button.createSpan({ text: `${name}: ${count > 0 ? count : ""}` });
    if (count === 0) text.createSpan({ cls: "goko-notes-plus", text: "+" });
    if (count > 0) counted.set(kind, button);
    button.onclick = (e) => {
      e.stopPropagation();
      const wasWriting = writing;
      // On iOS a tap on a button can leave a text box focused. Leaving it is
      // what saves the text, so that has to happen before the box goes.
      const active = line.doc.activeElement;
      if (active?.instanceOf(HTMLElement) && active !== button) active.blur();
      if (count > 0) onOpen(open === kind ? null : kind, e.detail === 0);
      else if (wasWriting !== kind) compose(kind);
    };
  };

  const mark = (kind: NotesKind | null): void => {
    open = kind;
    for (const [each, button] of counted) {
      button.toggleClass("is-open", each === kind);
      button.setAttribute("aria-expanded", String(each === kind));
    }
  };

  entry("notes", "Notes", Boolean(writes.onAddItemNote));
  entry("quotes", "Quotes", Boolean(writes.onAddQuote));
  if (line.childElementCount === 0) line.remove();
  mark(open);
  return mark;
}
