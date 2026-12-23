import { appName } from "./core/app-name";
import { Menu, Notice, setIcon } from "obsidian";
import { formatAnnotationTime } from "./core/annotations";
import type { HeldEntry } from "./core/annotations";
import { formatItemAnnotationsMarkdown } from "./core/export-annotations";
import { facetLabel } from "./core/filter";
import type { NoteEntry } from "./core/notes";
import { QUOTE_COLORS, quoteColorCssVar, quoteColorLabel } from "./core/quotes";
import type { QuoteColor, QuoteEntry } from "./core/quotes";
import { isHttpUrl } from "./core/resolve";
import { NOTE_KEY, SUMMARY_KEY } from "./core/scan";
import { attachTip } from "./core/tip";
import type { TileModel } from "./core/tile";
import { opensMenu } from "./menu-button";

/**
 * The rows that describe one clipping: its title, where it came from, its
 * properties as chips, the model's summary, and the reader's own note.
 *
 * Lifted out of the detail view because the inspector wants the same rows in
 * the same order with the same writes behind them. Two panels drawing the
 * same facts from two bodies of code is how they drift apart, and the one
 * that drifts is always the one nobody happens to be looking at.
 *
 * Draws into a host and does nothing else: where the panel sits, how wide it
 * is and whether it animates in are the caller's business. The class names
 * stay `goko-detail-*` so both hosts inherit one stylesheet rather than two
 * that have to be kept in step.
 */

/**
 * Frontmatter keys the panel already reports in its own words, so enabling one
 * as a filter property does not print it twice. Filename and Resolution are
 * read off the media rather than the note, so no key can collide with them.
 */
export const INTRINSIC = new Set(["title", "source", "created"]);

/** What the reader is invited to write when the note is empty. */
export const NOTE_PROMPT = "Why did you save this…";

export interface MetaWrites {
  /**
   * Opens one property's value picker, anchored at the chip that asked.
   *
   * The write itself stays behind this: the licence to touch a note the
   * plugin did not create lives in one place in the view, and this only
   * moves where the request is made from.
   */
  onEditProperty: (id: string, key: string, x: number, y: number) => void;
  /**
   * Writes one prose property whole. A picker lists values to choose among;
   * a note is written, not chosen, so it needs its own way through the same
   * gate. An empty value clears the key.
   */
  onEditText: (id: string, key: string, value: string) => void;
  /** Writes the clipping's title in frontmatter. */
  onEditTitle?: (id: string, title: string) => void;
  /** Appends a quote under `## Quotes` in the clipping note. */
  onAddQuote?: (id: string, quote: string, color?: QuoteColor, note?: string) => void;
  /** Updates a saved quote's highlight color and/or note. */
  onUpdateQuote?: (id: string, held: HeldEntry, patch: { color?: QuoteColor; note?: string }) => void;
  /** Removes a saved quote from `## Quotes`. */
  onRemoveQuote?: (id: string, held: HeldEntry) => void;
  /** Appends a standalone note card under `## Notes`. */
  onAddItemNote?: (id: string, note: string) => void;
  /** Updates a standalone note card under `## Notes`. */
  onUpdateItemNote?: (id: string, held: HeldEntry, note: string) => void;
  /** Removes a standalone note card under `## Notes`. */
  onRemoveItemNote?: (id: string, held: HeldEntry) => void;
}

export interface MetaSource {
  /** The card's own list of properties (Settings → Properties → Card). */
  properties: () => string[];
  /** Whether this plugin may write that key on this note. */
  editable: (key: string) => boolean;
  /** The address an img can load for a vault path. */
  resource: (path: string) => string;
}

export interface CardMetaOptions {
  /** Leave Notes and Quotes out of the metadata column when placed under the thumbnail. */
  omitNotesAndQuotes?: boolean;
  /** Leave Title out when the host renders it elsewhere (e.g. uneven wall pocket). */
  omitTitle?: boolean;
  /** Class name for each quote card (defaults to "hub-quote-card"). */
  quoteCardClass?: string;
  /**
   * Whether a quote card offers its edit-note and highlight-colour buttons
   * (default true). The tablet's expanded row is for reading, so it leaves
   * them out and keeps copy and remove.
   */
  quoteEditControls?: boolean;
  /**
   * Draw Title without its label and every other field in a row that leads
   * with an icon instead of one; a property the reader chose to show keeps its
   * name beside its icon. The tablet's inline blocks, the wall's lanes
   * and the table's row, ask for this; the desktop panel and the phone sheet
   * keep their labels.
   */
  iconRows?: boolean;
}

/** A label and a value, or nothing at all when there is no value. */
function field(host: HTMLElement, label: string, value: string, bare = false): void {
  if (!value) return;
  const block = host.createDiv({ cls: "goko-detail-field" });
  if (!bare) block.createDiv({ cls: "goko-detail-label", text: label });
  block.createDiv({ cls: "goko-detail-value", text: value });
}

/**
 * One row of a tablet's inline block: an icon in a column every row shares,
 * then the value beside it. The row says what it is through `name` instead of
 * a visible label, so it is a named group and the icon, which only repeats
 * that, is hidden from a screen reader.
 *
 * `kind` is the row's class. A property the reader chose to show is named by
 * its own key, which could be the name of a built-in row, so those pass one.
 *
 * Returns the value's box for the caller to paint the field into.
 */
export function detailRow(
  host: HTMLElement,
  icon: string,
  name: string,
  kind = name.toLowerCase()
): HTMLElement {
  const row = host.createDiv({
    cls: `goko-detail-row goko-detail-row-${kind}`,
    attr: { role: "group", "aria-label": name },
  });
  setIcon(row.createSpan({ cls: "goko-detail-row-icon", attr: { "aria-hidden": "true" } }), icon);
  return row.createDiv({ cls: "goko-detail-row-value" });
}

/**
 * A chip's text, in a span of its own.
 *
 * A narrow lane clips a long value with an ellipsis, and it is the label that
 * clips: overflow on the chip itself would cut off anything the chip draws
 * outside its box, as a tap area does.
 */
export function chipLabel(chip: HTMLElement, text: string): void {
  chip.createSpan({ cls: "goko-detail-chip-label", text });
}

/**
 * A property's values as chips, one per value, wrapping.
 *
 * They were one joined string in one button, which the panel's edge clipped
 * at the third of five categories with the rest unreachable. A chip is its
 * own target: clicking one opens the property's picker at that chip, where
 * the value can be unticked or another added, and the trailing + opens the
 * same picker with nothing pointed at.
 *
 * A read-only property gets the same chips as plain spans; with no values it
 * gets no row, as the fields above do, while an editable one keeps the +,
 * since a property with nothing in it is exactly the one worth clicking.
 */
function chipsField(
  host: HTMLElement,
  id: string,
  key: string,
  label: string,
  values: string[],
  editable: boolean,
  writes: MetaWrites,
  bare = false
): void {
  if (!editable && values.length === 0) return;
  const block = host.createDiv({
    cls: editable ? "goko-detail-field is-editable" : "goko-detail-field",
  });
  if (!bare) block.createDiv({ cls: "goko-detail-label", text: label });
  const chips = block.createDiv({ cls: "goko-detail-chips" });

  const pick = (anchor: HTMLElement): void => {
    const rect = anchor.getBoundingClientRect();
    writes.onEditProperty(id, key, rect.left, rect.bottom + 4);
  };

  for (const value of values) {
    if (!editable) {
      chipLabel(chips.createSpan({ cls: "goko-detail-chip" }), value);
      continue;
    }
    const chip = chips.createEl("button", { cls: "goko-detail-chip" });
    chipLabel(chip, value);
    chip.onclick = () => pick(chip);
  }
  if (!editable) return;

  const add = chips.createEl("button", { cls: "goko-detail-chip is-add" });
  chipLabel(add, "+");
  attachTip(add, `Add ${label.toLowerCase()}`);
  add.onclick = () => pick(add);
}

/**
 * The whole address, which copies itself when pressed.
 *
 * It does not lead to the page: every view that shows it has an Open button
 * for that. The value wraps anywhere, so a long one costs lines rather than
 * being clipped, and the copy glyph after its last letter is part of the same
 * button, there to say what a press does.
 */
export function sourceField(host: HTMLElement, source: string, bare = false): void {
  if (!isHttpUrl(source)) {
    field(host, "Source", source, bare);
    return;
  }

  const block = host.createDiv({ cls: "goko-detail-field" });
  if (!bare) block.createDiv({ cls: "goko-detail-label", text: "Source" });
  // `goko-detail-source` is what the tablet's inline blocks style as one row.
  const value = block.createDiv({ cls: "goko-detail-value goko-detail-source" });
  // The title carries the whole address for the blocks that cut it short.
  const copy = value.createEl("button", {
    cls: "goko-detail-link",
    attr: { type: "button", title: `Copy link\n${source}` },
  });
  copy.createSpan({ cls: "goko-detail-link-text", text: source });
  // setIcon appends rather than replaces, so the glyph has a holder of its own
  // that can be emptied without taking the address with it.
  const glyph = copy.createSpan({
    cls: "goko-detail-link-glyph",
    attr: { "aria-hidden": "true" },
  });
  setIcon(glyph, "copy");
  copy.createSpan({ cls: "goko-sr-only", text: "Copy link" });

  let restore = 0;
  const showGlyph = (icon: string): void => {
    glyph.empty();
    setIcon(glyph, icon);
  };

  copy.onclick = () => {
    void navigator.clipboard
      .writeText(source)
      .then(() => {
        // Only on success: a tick over an empty clipboard is a lie, and the
        // write can be refused outright on a page without focus.
        showGlyph("check");
        copy.addClass("is-copied");
        window.clearTimeout(restore);
        restore = window.setTimeout(() => {
          // The panel is rebuilt on every step through the wall and the reel,
          // so by now this button may belong to no document at all.
          if (!copy.isConnected) return;
          showGlyph("copy");
          copy.removeClass("is-copied");
        }, 1200);
      })
      .catch(() => {
        showGlyph("x");
        window.clearTimeout(restore);
        restore = window.setTimeout(() => {
          if (copy.isConnected) showGlyph("copy");
        }, 1200);
      });
  };
}

/**
 * A prose property edited in place, as a textarea rather than a picker.
 *
 * Saves on blur and on ⌘↩; Escape puts the old text back. Both paths go
 * through onEditText, which the view routes into the same setProperty a click
 * on a value goes through, so the licence to write stays in one place.
 */
export function noteField(
  host: HTMLElement,
  model: TileModel,
  source: MetaSource,
  writes: MetaWrites
): void {
  if (!source.editable(NOTE_KEY)) return;
  let held = (model.record.properties[NOTE_KEY] ?? []).join(" ");

  const block = host.createDiv({ cls: "goko-detail-field is-editable is-note" });
  block.createDiv({ cls: "goko-detail-label", text: "Note" });

  const area = block.createEl("textarea", {
    cls: "goko-detail-note is-inline",
    attr: {
      rows: "1",
      placeholder: NOTE_PROMPT,
      "aria-label": "Note",
    },
  });
  area.value = held;

  const fitHeight = (): void => {
    area.setCssProps({ height: "auto" });
    const focused = area.ownerDocument.activeElement === area;
    const minH = focused ? 44 : 24;
    area.style.height = `${Math.max(minH, area.scrollHeight)}px`;
  };
  fitHeight();
  window.requestAnimationFrame(() => {
    if (area.isConnected) fitHeight();
  });

  const commit = (save: boolean): void => {
    const next = area.value.trim();
    if (!save) {
      area.value = held;
      fitHeight();
      return;
    }
    if (next === held) {
      fitHeight();
      return;
    }
    held = next;
    area.value = next;
    fitHeight();
    writes.onEditText(model.id, NOTE_KEY, next);
  };

  area.onfocus = () => fitHeight();
  area.oninput = () => fitHeight();
  area.onblur = () => commit(true);
  area.onkeydown = (event) => {
    // The host's own key handler takes Escape to close and the arrows to
    // move. While typing, none of that may fire.
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      commit(false);
      area.blur();
    } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      commit(true);
      area.blur();
    }
  };
}

/**
 * Every row that describes one clipping, in the order both panels show them.
 *
 * Title, then where it came from, then whatever properties the card is set to
 * report, then the model's summary, then the reader's own line — which is
 * offered whether or not it is filled in, because why this was saved is the
 * one thing no clipper and no model can write, and the empty row is the
 * invitation.
 */
/** Editable single-line title field: click to edit, Enter/blur saves, Escape cancels. */
function titleField(host: HTMLElement, model: TileModel, writes: MetaWrites, bare = false): void {
  const held = model.record.title || "";
  if (!writes.onEditTitle) {
    field(host, "Title", held, bare);
    return;
  }

  const block = host.createDiv({ cls: "goko-detail-field is-editable is-title" });
  if (!bare) block.createDiv({ cls: "goko-detail-label", text: "Title" });

  const show = block.createEl("button", {
    cls: "goko-detail-value goko-detail-edit",
    attr: { title: "Click to edit title" },
  });
  // The text sits in its own span so the wall can clamp it to three lines: a
  // line clamp on the button itself clips at its padding box and does not take
  // in WebKit, where a button is not a block container.
  const text = show.createSpan({ cls: "goko-detail-title-text", text: held || "Untitled…" });
  if (!held) show.addClass("is-empty");

  show.onclick = () => {
    const input = block.createEl("textarea", {
      cls: "hub-title-input",
      attr: { rows: "1" },
    });
    input.value = held;
    show.hide();

    const fitHeight = (): void => {
      input.setCssProps({ height: "auto" });
      input.style.height = `${input.scrollHeight}px`;
    };
    fitHeight();
    input.focus();
    input.select();

    let settled = false;
    const finish = (save: boolean): void => {
      if (settled) return;
      settled = true;
      const next = input.value.replace(/\s+/g, " ").trim();
      input.remove();
      show.show();
      if (!save || !next || next === held) return;
      text.textContent = next;
      show.removeClass("is-empty");
      writes.onEditTitle?.(model.id, next);
    };

    input.oninput = () => fitHeight();
    input.onblur = () => finish(true);
    input.onkeydown = (event) => {
      event.stopPropagation();
      if (event.key === "Escape") {
        event.preventDefault();
        finish(false);
      } else if (event.key === "Enter") {
        event.preventDefault();
        finish(true);
      }
    };
  };
}

export function paintTitleField(
  host: HTMLElement,
  model: TileModel,
  writes: MetaWrites,
  bare = false
): void {
  titleField(host, model, writes, bare);
}

/** A post's author: the name, and the handle beside it. */
export function paintWho(host: HTMLElement, who: { name: string; handle: string }): void {
  const line = host.createDiv({ cls: "goko-post-who" });
  line.createSpan({ cls: "goko-post-name", text: who.name });
  if (who.handle) line.createSpan({ cls: "goko-post-handle", text: who.handle });
}

/** The whole of the post a clipped post quotes. Its picture only when the card is not already showing it. */
function quotedPostField(host: HTMLElement, model: TileModel, source: MetaSource): void {
  const quoted = model.record.post?.quoted;
  if (!quoted) return;
  const box = host.createDiv({ cls: "goko-post-quote goko-detail-quoted" });
  paintWho(box, quoted);
  if (quoted.text) box.createDiv({ cls: "goko-post-quoted", text: quoted.text });
  const picture = model.quotedPicture;
  if (!picture) return;
  const image = box.createEl("img", { attr: { alt: "", loading: "lazy" } });
  image.onerror = () => image.remove();
  image.src = picture.remote ? picture.path : source.resource(picture.path);
}

export function paintCardMeta(
  host: HTMLElement,
  model: TileModel,
  source: MetaSource,
  writes: MetaWrites,
  options?: CardMetaOptions
): void {
  const iconRows = Boolean(options?.iconRows);
  if (!options?.omitTitle) titleField(host, model, writes, iconRows);
  quotedPostField(host, model, source);
  if (!iconRows) sourceField(host, model.record.source);
  else if (model.record.source) {
    sourceField(detailRow(host, "link", "Source"), model.record.source, true);
  }

  const shownKeys = new Set<string>();
  const propKeys = ["tags", ...source.properties()];
  for (const rawKey of propKeys) {
    const key = rawKey === "categories" ? "tags" : rawKey;
    if (shownKeys.has(key) || INTRINSIC.has(key) || key === NOTE_KEY || key === SUMMARY_KEY) continue;
    shownKeys.add(key);
    const values = model.record.properties[key] ?? [];
    const editable = source.editable(key);
    // A row with nothing to show and nothing to add would be an icon alone.
    if (iconRows && !editable && values.length === 0) continue;
    const label = facetLabel(key);
    const box = !iconRows
      ? host
      : key === "tags"
        ? detailRow(host, "tags", label, "tags")
        : detailRow(host, "list", label, "property");
    // Every chosen property has the same icon, so only its name tells it apart.
    chipsField(box, model.id, key, label, values, editable, writes, iconRows && key === "tags");
  }

  // The model's summary, read-only here: it is regenerated, not edited, and a
  // hand-edited summary would be overwritten by the next run anyway.
  const summary = (model.record.properties[SUMMARY_KEY] ?? []).join(" ");
  if (summary) {
    field(iconRows ? detailRow(host, "file-text", "Summary") : host, "Summary", summary, iconRows);
  }

  if (!options?.omitNotesAndQuotes) {
    itemNotesField(host, model, writes);
    quotesField(host, model, writes, options);
  }
}

/** The card's notes, newest first, each with its index in the note file. */
export function newestNotes(model: TileModel): Array<{ entry: NoteEntry; idx: number }> {
  const entries: NoteEntry[] =
    model.record.itemNoteEntries ?? (model.record.itemNotes ?? []).map((text) => ({ text }));
  return entries.map((entry, idx) => ({ entry, idx })).reverse();
}

/** The card's saved quotes, in the note's order. */
export function quotesOf(model: TileModel): QuoteEntry[] {
  return model.record.quoteEntries ?? (model.record.quotes ?? []).map((text) => ({ text }));
}

/**
 * Standalone multi-note cards stored under `## Notes` (synced with Web Viewer's Notes tab).
 * Shows when there is 1+ note card, or offers a quiet + right beside the heading.
 */
function itemNotesField(host: HTMLElement, model: TileModel, writes: MetaWrites): void {
  const list = itemNotesSection(host, model, writes);
  if (!list) return;
  for (const { entry, idx } of newestNotes(model)) itemNoteCard(list, model, entry, idx, writes);
}

/** The Notes heading and its Add button; returns the box for the cards, if there are any. */
export function itemNotesSection(
  host: HTMLElement,
  model: TileModel,
  writes: MetaWrites
): HTMLElement | null {
  const count = newestNotes(model).length;
  if (count === 0 && !writes.onAddItemNote) return null;

  const block = host.createDiv({ cls: "goko-detail-field goko-detail-item-notes" });
  const head = block.createDiv({ cls: "hub-quotes-head" });
  head.createDiv({
    cls: "goko-detail-label",
    text: count > 0 ? `Notes (${count})` : "Notes",
  });

  if (writes.onAddItemNote) {
    const addBtn = head.createEl("button", {
      cls: "hub-quotes-add-btn goko-quotes-plus",
      text: "+",
      attr: { type: "button", "aria-label": "Add note" },
    });
    addBtn.onclick = () => {
      if (block.querySelector(".hub-note-composer")) return;
      const composer = block.createDiv({ cls: "hub-note-composer" });
      const area = composer.createEl("textarea", {
        cls: "goko-detail-note",
        attr: { rows: "2", placeholder: "Write a note…" },
      });
      const fit = (): void => {
        area.setCssProps({ height: "auto" });
        area.style.height = `${Math.max(44, area.scrollHeight)}px`;
      };
      fit();
      area.focus();
      let settled = false;
      const finish = (save: boolean): void => {
        if (settled) return;
        settled = true;
        const next = area.value.replace(/\s+/g, " ").trim();
        composer.remove();
        if (save && next) writes.onAddItemNote?.(model.id, next);
      };
      area.oninput = () => fit();
      area.onblur = () => finish(true);
      area.onkeydown = (e: KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          finish(false);
        } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          finish(true);
        }
      };
    };
  }

  return count > 0 ? block.createDiv({ cls: "hub-item-notes-list" }) : null;
}

/**
 * One note, edited in place. With `preview` it rests as plain text, and a tap
 * turns it into the text box.
 */
export function itemNoteCard(
  list: HTMLElement,
  model: TileModel,
  entry: NoteEntry,
  idx: number,
  writes: MetaWrites,
  preview = false
): HTMLElement {
  const card = list.createDiv({ cls: "hub-item-note-card" });
  setIcon(card.createSpan({ cls: "hub-item-note-gutter-icon" }), "sticky-note");
  const area = card.createEl("textarea", {
    cls: "hub-item-note-input",
    attr: { rows: "1", "aria-label": `Note ${idx + 1}` },
  });
  let held = entry.text;
  const holding = (): HeldEntry => ({ text: held, createdAt: entry.createdAt, index: idx });
  area.value = held;
  const fit = (): void => {
    area.setCssProps({ height: "auto" });
    area.style.height = `${Math.max(22, area.scrollHeight)}px`;
  };
  fit();
  window.requestAnimationFrame(() => {
    if (area.isConnected) fit();
  });
  const commit = (save: boolean): void => {
    const next = area.value.replace(/\s+/g, " ").trim();
    if (!save) {
      area.value = held;
      fit();
      return;
    }
    if (next === held) {
      fit();
      return;
    }
    const was = holding();
    held = next;
    area.value = next;
    fit();
    writes.onUpdateItemNote?.(model.id, was, next);
  };
  area.oninput = () => fit();
  area.onblur = () => commit(true);
  area.onkeydown = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      commit(false);
      area.blur();
    } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      commit(true);
      area.blur();
    }
  };

  if (preview) {
    const text = card.createDiv({
      cls: "goko-note-preview-text",
      text: held,
      attr: { tabindex: "0", role: "button", "aria-label": `Edit note: ${held}` },
    });
    area.hide();
    const edit = (): void => {
      text.hide();
      area.show();
      fit();
      area.focus();
    };
    text.onclick = edit;
    text.onkeydown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      e.stopPropagation();
      edit();
    };
    // Not at once: the text is shorter than the box, and what was tapped to
    // leave it would move away from under the finger before the tap landed.
    area.addEventListener("blur", () => {
      window.setTimeout(() => {
        if (!area.isConnected || area.doc.activeElement === area) return;
        text.setText(held);
        area.hide();
        text.show();
      }, 300);
    });
  }

  const foot = card.createDiv({ cls: "hub-card-foot" });
  const ts = formatAnnotationTime(entry.createdAt);
  if (ts) {
    foot.createSpan({ cls: "hub-card-time", text: ts.short, attr: { title: ts.full } });
  }
  const actions = foot.createDiv({ cls: "hub-card-icon-actions" });
  const copyBtn = actions.createEl("button", {
    cls: "hub-card-icon-btn",
    attr: { type: "button", title: "Copy note" },
  });
  setIcon(copyBtn, "copy");
  copyBtn.onclick = (e) => {
    e.stopPropagation();
    void navigator.clipboard.writeText(held).then(() => {
      copyBtn.empty();
      setIcon(copyBtn, "check");
      window.setTimeout(() => {
        if (copyBtn.isConnected) {
          copyBtn.empty();
          setIcon(copyBtn, "copy");
        }
      }, 1200);
    });
  };
  if (writes.onRemoveItemNote) {
    const rmBtn = actions.createEl("button", {
      cls: "hub-card-icon-btn is-remove",
      attr: { type: "button", title: "Remove note" },
    });
    setIcon(rmBtn, "trash-2");
    rmBtn.onclick = (e) => {
      e.stopPropagation();
      writes.onRemoveItemNote?.(model.id, holding());
    };
  }
  return card;
}

/**
 * Saved quotes section right below Note in the Inspector (Decision 9, Option A).
 * Only renders when the item has 1+ saved quotes so untouched items stay clean.
 */
function quotesField(
  host: HTMLElement,
  model: TileModel,
  writes: MetaWrites,
  options?: CardMetaOptions
): void {
  const entries = quotesOf(model);
  if (entries.length === 0) return;

  const list = quotesSection(host, model, writes);
  entries.forEach((entry, idx) => quoteCard(list, model, entry, idx, writes, options));
}

/** The Quotes heading with Copy all and Add; returns the box for the cards. */
export function quotesSection(
  host: HTMLElement,
  model: TileModel,
  writes: MetaWrites
): HTMLElement {
  const entries = quotesOf(model);
  const block = host.createDiv({ cls: "goko-detail-field goko-detail-quotes" });
  const head = block.createDiv({ cls: "hub-quotes-head" });
  head.createDiv({
    cls: "goko-detail-label",
    text: entries.length > 0 ? `Quotes (${entries.length})` : "Quotes",
  });

  const headActions = head.createDiv({ cls: "hub-quotes-head-actions" });
  if (entries.length > 0) {
    const copyAllBtn = headActions.createEl("button", {
      cls: "hub-quotes-add-btn",
      text: "Copy all",
      attr: { type: "button", title: "Copy all quotes & notes as Markdown" },
    });
    copyAllBtn.onclick = () => {
      const notes: NoteEntry[] =
        model.record.itemNoteEntries ?? (model.record.itemNotes ?? []).map((text) => ({ text }));
      const md = formatItemAnnotationsMarkdown({
        title: model.record.title || "Untitled",
        source: model.record.source,
        quotes: entries,
        notes,
      });
      void navigator.clipboard.writeText(md).then(() => {
        new Notice(`${appName()}: copied quotes & notes as Markdown`);
      });
    };
  }

  if (writes.onAddQuote) {
    const addBtn = headActions.createEl("button", {
      cls: "hub-quotes-add-btn goko-quotes-plus",
      text: "+",
      attr: { type: "button", "aria-label": "Add quote" },
    });
    addBtn.onclick = () => {
      if (block.querySelector(".hub-quote-composer")) return;
      const composer = block.createDiv({ cls: "hub-quote-composer" });
      const area = composer.createEl("textarea", {
        cls: "goko-detail-note",
        attr: { rows: "2", placeholder: "Paste or write a quote…" },
      });
      const fit = (): void => {
        area.setCssProps({ height: "auto" });
        area.style.height = `${Math.max(44, area.scrollHeight)}px`;
      };
      fit();
      area.focus();
      let settled = false;
      const finish = (save: boolean): void => {
        if (settled) return;
        settled = true;
        const next = area.value.replace(/\s+/g, " ").trim();
        composer.remove();
        if (save && next) writes.onAddQuote?.(model.id, next);
      };
      area.oninput = () => fit();
      area.onblur = () => finish(true);
      area.onkeydown = (e: KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          finish(false);
        } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey || !e.shiftKey)) {
          e.preventDefault();
          finish(true);
        }
      };
    };
  }

  return block.createDiv({ cls: "hub-quotes-list" });
}

/** One saved quote, with its note and its buttons. */
export function quoteCard(
  list: HTMLElement,
  model: TileModel,
  entry: QuoteEntry,
  idx: number,
  writes: MetaWrites,
  options?: CardMetaOptions
): HTMLElement {
  const quote: HeldEntry = { text: entry.text, createdAt: entry.createdAt, index: idx };
  const card = list.createDiv({ cls: options?.quoteCardClass ?? "hub-quote-card" });
  card.style.setProperty("--hub-q-color", quoteColorCssVar(entry.color));
  card.createDiv({ cls: "hub-quote-text", text: entry.text });

  const noteHost = card.createDiv({ cls: "hub-quote-note-host" });
  const mountInlineNote = (autoFocus: boolean): void => {
    noteHost.empty();
    const area = noteHost.createEl("textarea", {
      cls: "hub-quote-note-input",
      attr: { rows: "1", placeholder: "Add a note…", "aria-label": "Quote note" },
    });
    let held = entry.note ?? "";
    area.value = held;
    const fit = (): void => {
      area.setCssProps({ height: "auto" });
      area.style.height = `${Math.max(22, area.scrollHeight)}px`;
    };
    fit();
    window.requestAnimationFrame(() => {
      if (area.isConnected) fit();
    });
    const commit = (save: boolean): void => {
      const next = area.value.replace(/\s+/g, " ").trim();
      if (!save) {
        area.value = held;
        if (!held) noteHost.empty();
        else fit();
        return;
      }
      if (next === held) {
        if (!held) noteHost.empty();
        else fit();
        return;
      }
      held = next;
      area.value = next;
      if (!next) noteHost.empty();
      else fit();
      writes.onUpdateQuote?.(model.id, quote, { note: next });
    };
    area.onclick = (e) => e.stopPropagation();
    area.oninput = () => fit();
    area.onblur = () => commit(true);
    area.onkeydown = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        commit(false);
        area.blur();
      } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        commit(true);
        area.blur();
      }
    };
    if (autoFocus) area.focus();
  };

  if (entry.note) {
    // Without the edit controls the note is read, not typed into.
    if (options?.quoteEditControls === false) {
      noteHost.createDiv({ cls: "goko-row-quote-note", text: entry.note });
    } else {
      mountInlineNote(false);
    }
  }

  const foot = card.createDiv({ cls: "hub-card-foot" });
  const ts = formatAnnotationTime(entry.createdAt);
  if (ts) {
    foot.createSpan({ cls: "hub-card-time", text: ts.short, attr: { title: ts.full } });
  }
  const actions = foot.createDiv({ cls: "hub-card-icon-actions" });

  if (writes.onUpdateQuote && options?.quoteEditControls !== false) {
    const noteBtn = actions.createEl("button", {
      cls: "hub-card-icon-btn",
      attr: {
        type: "button",
        title: entry.note ? "Edit note" : "Add note",
      },
    });
    setIcon(noteBtn, entry.note ? "pencil" : "message-square-plus");
    noteBtn.onclick = (e) => {
      e.stopPropagation();
      const existing = noteHost.querySelector<HTMLTextAreaElement>("textarea");
      if (existing) existing.focus();
      else mountInlineNote(true);
    };

    const colorBtn = actions.createEl("button", {
      cls: "hub-card-icon-btn hub-card-color-btn",
      attr: {
        type: "button",
        title: `Highlight color: ${quoteColorLabel(entry.color)}`,
      },
    });
    const swatch = colorBtn.createSpan({ cls: "hub-card-color-swatch" });
    swatch.style.backgroundColor = quoteColorCssVar(entry.color);
    opensMenu(colorBtn, () => {
      const menu = new Menu();
      const current = entry.color ?? "accent";
      for (const color of QUOTE_COLORS) {
        menu.addItem((item) => {
          item
            .setTitle(quoteColorLabel(color))
            .setIcon("circle")
            .setChecked(current === color)
            .onClick(() => writes.onUpdateQuote?.(model.id, quote, { color }));
          const iconEl = (item as unknown as { iconEl?: HTMLElement }).iconEl;
          if (iconEl) iconEl.style.color = quoteColorCssVar(color);
        });
      }
      const rect = colorBtn.getBoundingClientRect();
      menu.showAtPosition({ x: Math.round(rect.left), y: Math.round(rect.bottom + 4) });
    });
  }

  const copyBtn = actions.createEl("button", {
    cls: "hub-card-icon-btn",
    attr: { type: "button", title: "Copy quote" },
  });
  setIcon(copyBtn, "copy");
  copyBtn.onclick = (e) => {
    e.stopPropagation();
    void navigator.clipboard.writeText(entry.text).then(() => {
      copyBtn.empty();
      setIcon(copyBtn, "check");
      window.setTimeout(() => {
        if (copyBtn.isConnected) {
          copyBtn.empty();
          setIcon(copyBtn, "copy");
        }
      }, 1200);
    });
  };

  if (writes.onRemoveQuote) {
    const rmBtn = actions.createEl("button", {
      cls: "hub-card-icon-btn is-remove",
      attr: { type: "button", title: "Remove highlight" },
    });
    setIcon(rmBtn, "trash-2");
    rmBtn.onclick = (e) => {
      e.stopPropagation();
      writes.onRemoveQuote?.(model.id, quote);
    };
  }
  return card;
}
