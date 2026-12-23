/**
 * Shared docked Notes & Quotes sidebar for both the built-in EPUB reader and
 * Obsidian's built-in PDF viewer, keeping full visual and functional parity
 * with the Web Viewer Notes & Quotes sidebar.
 */

import { appName } from "./core/app-name";
import { App, Menu, Notice, Platform, TFile, View, setIcon } from "obsidian";
import {
  WEBVIEW_SIDEBAR_DEFAULT,
  buildAnnotationStream,
  clampWebViewerSidebarWidth,
  formatAnnotationTime,
  locateEntry,
} from "./core/annotations";
import type { AnnotationFilter, AnnotationOrder } from "./core/annotations";
import { formatItemAnnotationsMarkdown } from "./core/export-annotations";
import { normalizeItemNote } from "./core/notes";
import type { NoteEntry } from "./core/notes";
import { QUOTE_COLORS, normalizeQuoteText, quoteColorCssVar, quoteColorLabel } from "./core/quotes";
import type { QuoteColor, QuoteEntry } from "./core/quotes";
import type { GokoSettings } from "./core/settings";
import { syncBottomInset } from "./bottom-inset";
import { FieldGuard } from "./field-guard";
import type { ClippingIndex } from "./index-store";
import type { ProgressTracker } from "./progress-tracker";
import { opensMenu } from "./menu-button";
import { ignoreSwipe, paneTier } from "./tier";

export interface ReaderAnnotationActions {
  getSettings: () => GokoSettings;
  onAddQuote: (clippingPath: string, quote: string, color?: QuoteColor, note?: string) => Promise<unknown>;
  onUpdateQuote: (clippingPath: string, index: number, patch: { color?: QuoteColor; note?: string }) => Promise<unknown>;
  onRemoveQuote: (clippingPath: string, index: number) => Promise<unknown>;
  /** Answers whether the note was written, so an unsaved one is kept. */
  onAddNote: (clippingPath: string, note: string) => Promise<boolean>;
  onUpdateNote: (clippingPath: string, index: number, note: string) => Promise<unknown>;
  onRemoveNote: (clippingPath: string, index: number) => Promise<unknown>;
  onResizeSidebar?: (width: number) => void;
}

export interface ReaderNotesSidebarOptions {
  app: App;
  host: HTMLElement;
  index: ClippingIndex;
  actions: ReaderAnnotationActions;
  getClippingPath: () => string | null;
  /** What is selected in the page being read. */
  getSelection: () => Selection | null;
  onClose?: () => void;
}

/**
 * Reusable right-docked Notes & Quotes sidebar matching the Web Viewer sidebar
 * 1-to-1 (chronological stack, filters, centered color dots, hover actions, resize).
 */
export class ReaderNotesSidebar {
  readonly el: HTMLElement;
  private bodyEl: HTMLDivElement;
  private sidebarWidth: number;
  private open = false;
  private searchOpen = false;
  private noteComposerOpen = false;
  private streamOrder: AnnotationOrder = "newest";
  private streamFilter: AnnotationFilter = "all";
  private query = "";
  private colorFilter: QuoteColor | "all" = "all";
  private selectedColor: QuoteColor = "accent";
  /** Notes being written, by the clipping they are for, until they are saved. */
  private drafts = new Map<string, string>();
  private guard: FieldGuard;
  private observer: ResizeObserver;
  /** Ends the listeners that sit on documents this does not own. */
  private life = new AbortController();
  /** The button a selection brings up on a touch screen, and what it would save. */
  private quoteBtn: HTMLButtonElement | null = null;
  private selected = "";
  private selectionTimer = 0;

  constructor(private opts: ReaderNotesSidebarOptions) {
    this.sidebarWidth = clampWebViewerSidebarWidth(
      opts.actions.getSettings().webViewerSidebarWidth
    );
    const doc = opts.host.doc;
    this.el = doc.createElement("aside");
    this.el.className = "hub-wv-quotes-sidebar hub-reader-notes-sidebar";
    this.el.style.width = `${this.sidebarWidth}px`;
    this.el.setCssProps({ display: "none" });

    const resizeHandle = doc.createElement("div");
    resizeHandle.className = "hub-wv-resize-handle";
    resizeHandle.setAttribute("title", "Drag to resize (double-click to reset)");
    this.el.appendChild(resizeHandle);
    this.bindResize(resizeHandle);

    this.bodyEl = doc.createElement("div");
    this.bodyEl.className = "hub-wv-sidebar-body";
    this.el.appendChild(this.bodyEl);
    this.guard = new FieldGuard(this.bodyEl, () => this.paint(), {
      kept: [".hub-wv-note-draft", ".hub-wv-quotes-search"],
      scroller: ".hub-wv-quotes-list",
    });

    opts.host.appendChild(this.el);
    if (Platform.isMobile) this.addQuoteButton();
    this.observer = new ResizeObserver(() => this.fitHost());
    this.observer.observe(opts.host);
  }

  /** Whether the notes take the whole pane, with no room beside them for the page. */
  get coversPage(): boolean {
    return paneTier(this.opts.host.clientWidth) === "phone";
  }

  private fitHost(): void {
    this.el.toggleClass("is-cover", this.coversPage);
    syncBottomInset(this.opts.host, this.quoteBtn ? [this.el, this.quoteBtn] : [this.el]);
  }

  /**
   * On a touch screen the selection's own menu is the system's, and the
   * sidebar's Highlight is behind it or off the page. So a selection brings up
   * a button of its own.
   */
  private addQuoteButton(): void {
    const btn = this.opts.host.createEl("button", {
      cls: "mod-cta goko-save-quote",
      attr: { type: "button" },
    });
    setIcon(btn.createSpan({ cls: "goko-save-quote-icon" }), "highlighter");
    btn.createSpan({ text: "Save quote" });
    btn.hide();
    // The press must not take the selection away before it is read.
    btn.addEventListener("pointerdown", (event) => event.preventDefault());
    btn.onclick = (event) => {
      event.stopPropagation();
      void this.saveQuote(this.selected);
    };
    this.quoteBtn = btn;
  }

  /** Follows the selection in a document that shows the page, such as a chapter's. */
  watchSelection(doc: Document): void {
    if (!this.quoteBtn) return;
    doc.addEventListener("selectionchange", () => this.onSelection(doc), {
      signal: this.life.signal,
    });
  }

  private onSelection(doc: Document): void {
    const { host } = this.opts;
    const selection = doc.getSelection();
    const anchor = selection?.anchorNode ?? null;
    // The same document can hold the whole workspace, and this very sidebar.
    const onPage =
      anchor !== null &&
      (doc !== host.doc || (host.contains(anchor) && !this.el.contains(anchor)));
    const text = onPage ? normalizeQuoteText(selection?.toString() ?? "") : "";
    window.clearTimeout(this.selectionTimer);
    if (text && this.opts.getClippingPath()) {
      this.selected = text;
      this.quoteBtn?.show();
      return;
    }
    // Not at once: a tap on the button can clear the selection before the
    // click arrives.
    this.selectionTimer = window.setTimeout(() => {
      this.selected = "";
      this.quoteBtn?.hide();
    }, 300);
  }

  get isOpen(): boolean {
    return this.open;
  }

  setOpen(open: boolean): void {
    this.open = open;
    this.el.style.display = open ? "flex" : "none";
    if (!open) return;
    this.fitHost();
    this.paint();
  }

  toggle(): boolean {
    this.setOpen(!this.open);
    return this.open;
  }

  /** Saves the current selection as a quote in the linked clipping note. */
  saveSelectionAsQuote(): Promise<boolean> {
    return this.saveQuote(this.opts.getSelection()?.toString() ?? "");
  }

  private async saveQuote(raw: string): Promise<boolean> {
    const path = this.opts.getClippingPath();
    if (!path) {
      new Notice(`${appName()}: this file is not linked to a ${appName()} item`);
      return false;
    }
    const text = normalizeQuoteText(raw);
    if (!text) return false;
    await this.opts.actions.onAddQuote(path, text, this.selectedColor);
    // Saved, so the same words are not saved again by the next press.
    this.opts.getSelection()?.removeAllRanges();
    // Where the notes would cover the page, the reader stays on the page.
    if (this.open) this.refresh();
    else if (!this.coversPage) this.setOpen(true);
    return true;
  }

  /** Repaints for a change in the library, once nobody is typing in here. */
  refresh(): void {
    if (this.open && this.guard.ready()) this.paint();
  }

  /** Repaints now, for something pressed in here or another file being shown. */
  paint(): void {
    if (this.open) this.guard.paint(() => this.build());
  }

  private entriesAt(path: string): { quotes: QuoteEntry[]; notes: NoteEntry[] } {
    const record = this.opts.index.get(path);
    return {
      quotes: record?.quoteEntries ?? (record?.quotes ?? []).map((text) => ({ text })),
      notes: record?.itemNoteEntries ?? (record?.itemNotes ?? []).map((text) => ({ text })),
    };
  }

  private build(): void {
    const path = this.opts.getClippingPath();
    const record = path ? this.opts.index.get(path) : undefined;
    const { quotes: entries, notes: noteEntries } = path
      ? this.entriesAt(path)
      : { quotes: [], notes: [] };

    const body = this.bodyEl;
    body.empty();
    const total = entries.length + noteEntries.length;

    // 1. Header
    const head = body.createDiv({ cls: "hub-wv-quotes-head" });
    head.createDiv({
      cls: "hub-wv-quotes-title",
      text: total > 0 ? `Notes (${total})` : "Notes",
    });

    const headRight = head.createDiv({ cls: "hub-wv-head-actions" });

    if (record) {
      const openNoteBtn = headRight.createEl("button", {
        cls: "hub-wv-quotes-close",
        attr: { type: "button", title: "Open clipping note in Obsidian" },
      });
      setIcon(openNoteBtn, "file-text");
      openNoteBtn.onclick = (e) => {
        e.stopPropagation();
        const file = this.opts.app.vault.getAbstractFileByPath(record.path);
        if (file instanceof TFile) {
          void this.opts.app.workspace.getLeaf("tab").openFile(file);
        }
      };
    }

    if (total > 0) {
      const copyAllBtn = headRight.createEl("button", {
        cls: "hub-wv-quotes-close",
        attr: { type: "button", title: "Copy all quotes & notes as Markdown" },
      });
      setIcon(copyAllBtn, "clipboard-copy");
      copyAllBtn.onclick = (e) => {
        e.stopPropagation();
        const md = formatItemAnnotationsMarkdown({
          title: record?.title || "Untitled",
          source: record?.source,
          quotes: entries,
          notes: noteEntries,
          style: this.opts.actions.getSettings().annotationExportStyle ?? "blockquote",
        });
        void navigator.clipboard.writeText(md).then(() => {
          new Notice(`${appName()}: copied quotes & notes as Markdown`);
        });
      };

      const searchBtn = headRight.createEl("button", {
        cls: `hub-wv-quotes-close${this.searchOpen || this.query ? " is-active" : ""}`,
        attr: {
          type: "button",
          title: this.searchOpen ? "Hide search" : "Search quotes & notes",
        },
      });
      setIcon(searchBtn, "search");
      searchBtn.onclick = (e) => {
        e.stopPropagation();
        this.searchOpen = !this.searchOpen;
        if (!this.searchOpen) this.query = "";
        this.paint();
        // In the press itself: an iPhone only brings its keyboard up then.
        if (this.searchOpen) body.querySelector<HTMLInputElement>(".hub-wv-quotes-search")?.focus();
      };
    }

    const sortBtn = headRight.createEl("button", {
      cls: "hub-wv-quotes-close",
      attr: {
        type: "button",
        title:
          this.streamOrder === "newest"
            ? "Newest first · click for oldest first"
            : "Oldest first · click for newest first",
      },
    });
    setIcon(
      sortBtn,
      this.streamOrder === "newest" ? "arrow-down-wide-narrow" : "arrow-up-narrow-wide"
    );
    sortBtn.onclick = (e) => {
      e.stopPropagation();
      this.streamOrder = this.streamOrder === "newest" ? "oldest" : "newest";
      this.paint();
    };

    const closeBtn = headRight.createEl("button", {
      cls: "hub-wv-quotes-close",
      attr: { type: "button", title: "Close sidebar" },
    });
    setIcon(closeBtn, "x");
    closeBtn.onclick = (e) => {
      e.stopPropagation();
      this.setOpen(false);
      this.opts.onClose?.();
    };

    if (total > 0 && (this.searchOpen || this.query)) {
      const search = body.createEl("input", {
        type: "search",
        cls: "hub-wv-quotes-search",
        attr: { placeholder: "Search quotes & notes…" },
      });
      search.value = this.query;
      search.oninput = () => {
        this.query = search.value;
        this.paint();
      };
      search.onkeydown = (e: KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          this.searchOpen = false;
          this.query = "";
          this.paint();
        }
      };
    }

    // 2. Highlight & Note quick actions
    const quickBar = body.createDiv({ cls: "hub-wv-quick-actions" });

    const hlBtn = quickBar.createEl("button", {
      cls: "hub-wv-quick-btn goko-quick-highlight",
      attr: { type: "button", title: "Save selected text as a quote" },
    });
    const hlIcon = hlBtn.createSpan({ cls: "hub-wv-quick-icon" });
    setIcon(hlIcon, "highlighter");
    hlIcon.style.color = quoteColorCssVar(this.selectedColor);
    hlBtn.createSpan({ text: "Highlight" });
    hlBtn.onclick = async (e) => {
      e.stopPropagation();
      const saved = await this.saveSelectionAsQuote();
      if (!saved) new Notice(`${appName()}: select text first to save a quote`);
    };

    const noteBtn = quickBar.createEl("button", {
      cls: `hub-wv-quick-btn${this.noteComposerOpen ? " is-active" : ""}`,
      attr: { type: "button", title: "Add a standalone note" },
    });
    setIcon(noteBtn.createSpan({ cls: "hub-wv-quick-icon" }), "sticky-note");
    noteBtn.createSpan({ text: "Note" });
    noteBtn.onclick = (e) => {
      e.stopPropagation();
      this.noteComposerOpen = !this.noteComposerOpen;
      this.paint();
      if (this.noteComposerOpen) body.querySelector<HTMLTextAreaElement>(".hub-wv-note-draft")?.focus();
    };

    if (this.noteComposerOpen && path) {
      const composer = body.createDiv({ cls: "hub-wv-note-composer" });
      const draft = composer.createEl("textarea", {
        cls: "hub-wv-note-draft",
        attr: { rows: "2", placeholder: "Write a note…" },
      });
      draft.value = this.drafts.get(path) ?? "";
      const fitDraft = (): void => {
        draft.setCssProps({ height: "auto" });
        draft.style.height = `${Math.max(48, Math.min(140, draft.scrollHeight))}px`;
      };
      fitDraft();
      draft.oninput = () => {
        this.drafts.set(path, draft.value);
        fitDraft();
      };
      const closeDraft = (): void => {
        this.drafts.delete(path);
        this.noteComposerOpen = false;
        this.paint();
      };
      const submitDraft = (): void => {
        const words = draft.value;
        const clean = normalizeItemNote(words);
        if (!clean) return;
        closeDraft();
        void this.opts.actions
          .onAddNote(path, clean)
          .catch(() => false)
          .then((added) => {
            if (added) return this.refresh();
            new Notice(`${appName()}: could not save the note`);
            this.drafts.set(path, words);
            this.noteComposerOpen = true;
            this.paint();
          });
      };
      draft.onkeydown = (e: KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          submitDraft();
        } else if (e.key === "Escape") {
          e.preventDefault();
          closeDraft();
        }
      };
      const foot = composer.createDiv({ cls: "hub-wv-composer-foot" });
      const cancelBtn = foot.createEl("button", {
        cls: "hub-quote-action-btn",
        text: "Cancel",
        attr: { type: "button" },
      });
      cancelBtn.onclick = closeDraft;
      const addBtn = foot.createEl("button", {
        cls: "hub-wv-composer-save",
        text: "Add note",
        attr: { type: "button" },
      });
      addBtn.onclick = () => submitDraft();
    }

    // Highlight color palette
    const palette = body.createDiv({ cls: "hub-wv-hl-colors" });
    for (const color of QUOTE_COLORS) {
      const dot = palette.createEl("button", {
        cls: `hub-wv-hl-dot${this.selectedColor === color ? " is-selected" : ""}`,
        attr: { type: "button", title: `${quoteColorLabel(color)} highlight` },
      });
      dot.style.backgroundColor = quoteColorCssVar(color);
      dot.onclick = (e) => {
        e.stopPropagation();
        this.selectedColor = color;
        this.paint();
      };
    }

    // 3. Filter pills (All | Quotes | With notes | Notes + centered color dots on Quotes views)
    if (total > 0) {
      const filterRow = body.createDiv({ cls: "hub-wv-quotes-filters" });
      const filters: Array<{ id: AnnotationFilter; label: string }> = [
        { id: "all", label: "All" },
        { id: "quotes", label: "Quotes" },
        { id: "with-notes", label: "With notes" },
        { id: "notes", label: "Notes" },
      ];
      for (const f of filters) {
        const active =
          f.id === "all"
            ? this.streamFilter === "all" && this.colorFilter === "all"
            : this.streamFilter === f.id;
        const pill = filterRow.createEl("button", {
          cls: `hub-wv-filter-pill${active ? " is-active" : ""}`,
          text: f.label,
          attr: { type: "button" },
        });
        pill.onclick = (e) => {
          e.stopPropagation();
          if (f.id === "all") {
            this.streamFilter = "all";
            this.colorFilter = "all";
          } else {
            this.streamFilter = this.streamFilter === f.id ? "all" : f.id;
            if (this.streamFilter === "all" || this.streamFilter === "notes") {
              this.colorFilter = "all";
            }
          }
          this.paint();
        };
      }

      const usedColors = [...new Set(entries.map((e) => e.color ?? "accent"))];
      if (
        usedColors.length > 1 &&
        (this.streamFilter === "quotes" || this.streamFilter === "with-notes")
      ) {
        const colorFilters = filterRow.createDiv({ cls: "hub-wv-filter-colors" });
        for (const color of usedColors) {
          const btn = colorFilters.createEl("button", {
            cls: `hub-wv-filter-dot${this.colorFilter === color ? " is-active" : ""}`,
            attr: { type: "button", title: `Filter by ${quoteColorLabel(color)}` },
          });
          btn.style.backgroundColor = quoteColorCssVar(color);
          btn.onclick = (e) => {
            e.stopPropagation();
            this.colorFilter = this.colorFilter === color ? "all" : color;
            this.paint();
          };
        }
      }
    }

    // 4. Unified chronological stack
    const list = body.createDiv({ cls: "hub-wv-quotes-list" });
    if (total === 0) {
      list.createDiv({
        cls: "hub-wv-quotes-empty",
        text: this.quoteBtn
          ? "Select text on the page to save a quote."
          : "Select text and click Highlight, or click Note to jot down a thought.",
      });
      return;
    }

    const stream = buildAnnotationStream(entries, noteEntries, {
      order: this.streamOrder,
      filter: this.streamFilter,
      colorFilter: this.colorFilter,
      query: this.query,
    });
    if (stream.length === 0) {
      list.createDiv({ cls: "hub-wv-quotes-empty", text: "No matching quotes or notes." });
      return;
    }

    for (const item of stream) {
      if (item.kind === "quote" && path) {
        this.renderQuoteCard(list, path, item.entry, item.idx);
      } else if (item.kind === "note" && path) {
        this.renderNoteCard(list, path, item.entry, item.idx);
      }
    }
  }

  private renderQuoteCard(
    list: HTMLElement,
    path: string,
    entry: QuoteEntry,
    idx: number
  ): void {
    const card = list.createDiv({ cls: "hub-wv-quote-card" });
    card.style.setProperty("--hub-q-color", quoteColorCssVar(entry.color));
    card.createDiv({ cls: "hub-wv-quote-card-text", text: entry.text });

    const noteHost = card.createDiv({ cls: "hub-quote-note-host" });
    const mountNote = (autoFocus: boolean): void => {
      noteHost.empty();
      const area = noteHost.createEl("textarea", {
        cls: "hub-quote-note-input",
        attr: { rows: "1", placeholder: "Add a note…" },
      });
      let held = entry.note ?? "";
      area.value = held;
      const fit = (): void => {
        area.setCssProps({ height: "auto" });
        area.style.height = `${Math.max(24, area.scrollHeight)}px`;
      };
      fit();
      const commit = (save: boolean): void => {
        const next = area.value.trim();
        if (!save) {
          if (!held) noteHost.empty();
          else {
            area.value = held;
            fit();
          }
          return;
        }
        if (next === held) {
          if (!next) noteHost.empty();
          return;
        }
        held = next;
        const at = locateEntry(this.entriesAt(path).quotes, entry, idx);
        // The quote went on another device. What was written about it is kept.
        const saved =
          at >= 0
            ? this.opts.actions.onUpdateQuote(path, at, { note: next })
            : this.opts.actions.onAddNote(path, next);
        void saved.then(() => this.refresh());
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
      if (autoFocus) area.focus();
    };
    if (entry.note) mountNote(false);

    const foot = card.createDiv({ cls: "hub-card-foot" });
    const ts = formatAnnotationTime(entry.createdAt);
    if (ts) {
      foot.createSpan({ cls: "hub-card-time", text: ts.short, attr: { title: ts.full } });
    }
    const actions = foot.createDiv({ cls: "hub-card-icon-actions" });

    const noteBtn = actions.createEl("button", {
      cls: "hub-card-icon-btn",
      attr: { type: "button", title: entry.note ? "Edit note" : "Add note" },
    });
    setIcon(noteBtn, entry.note ? "pencil" : "message-square-plus");
    noteBtn.onclick = (e) => {
      e.stopPropagation();
      const existing = noteHost.querySelector<HTMLTextAreaElement>("textarea");
      if (existing) existing.focus();
      else mountNote(true);
    };

    const colorBtn = actions.createEl("button", {
      cls: "hub-card-icon-btn hub-card-color-btn",
      attr: { type: "button", title: `Highlight color: ${quoteColorLabel(entry.color)}` },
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
            .onClick(() => {
              const at = locateEntry(this.entriesAt(path).quotes, entry, idx);
              void this.opts.actions.onUpdateQuote(path, at, { color }).then(() => this.refresh());
            });
          const iconEl = (item as unknown as { iconEl?: HTMLElement }).iconEl;
          if (iconEl) iconEl.style.color = quoteColorCssVar(color);
        });
      }
      const rect = colorBtn.getBoundingClientRect();
      menu.showAtPosition({ x: Math.round(rect.left), y: Math.round(rect.bottom + 4) });
    });

    const copyBtn = actions.createEl("button", {
      cls: "hub-card-icon-btn",
      attr: { type: "button", title: "Copy quote" },
    });
    setIcon(copyBtn, "copy");
    copyBtn.onclick = (e) => {
      e.stopPropagation();
      const out = entry.note ? `> ${entry.text}\n\n${entry.note}` : entry.text;
      void navigator.clipboard.writeText(out);
    };

    const rmBtn = actions.createEl("button", {
      cls: "hub-card-icon-btn is-remove",
      attr: { type: "button", title: "Remove quote" },
    });
    setIcon(rmBtn, "trash-2");
    rmBtn.onclick = (e) => {
      e.stopPropagation();
      const at = locateEntry(this.entriesAt(path).quotes, entry, idx);
      void this.opts.actions.onRemoveQuote(path, at).then(() => this.refresh());
    };
  }

  private renderNoteCard(
    list: HTMLElement,
    path: string,
    entry: NoteEntry,
    idx: number
  ): void {
    const card = list.createDiv({ cls: "hub-item-note-card" });
    setIcon(card.createSpan({ cls: "hub-item-note-gutter-icon" }), "sticky-note");

    const area = card.createEl("textarea", {
      cls: "hub-item-note-input",
      attr: { rows: "1", "aria-label": `Note ${idx + 1}` },
    });
    let held = entry.text;
    // The write before this one: until it lands the library still has the old
    // words, and the note could not be found by its new ones.
    let saving: Promise<unknown> = Promise.resolve();
    const place = (text: string): number =>
      locateEntry(this.entriesAt(path).notes, { text, createdAt: entry.createdAt }, idx);
    area.value = held;
    const fit = (): void => {
      area.setCssProps({ height: "auto" });
      area.style.height = `${Math.max(24, area.scrollHeight)}px`;
    };
    fit();
    window.requestAnimationFrame(() => {
      if (area.isConnected) fit();
    });
    const commit = (save: boolean): void => {
      const next = normalizeItemNote(area.value);
      if (!save) {
        area.value = held;
        fit();
        return;
      }
      if (next === held) return;
      if (!next) {
        remove();
        return;
      }
      const was = held;
      held = next;
      saving = saving.then(async () => {
        const at = place(was);
        // The note went on another device. The new words are kept as a new one.
        if (at >= 0) await this.opts.actions.onUpdateNote(path, at, next);
        else await this.opts.actions.onAddNote(path, next);
        this.refresh();
      });
    };
    const remove = (): void => {
      saving = saving.then(async () => {
        await this.opts.actions.onRemoveNote(path, place(held));
        this.refresh();
      });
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
      void navigator.clipboard.writeText(held);
    };

    const rmBtn = actions.createEl("button", {
      cls: "hub-card-icon-btn is-remove",
      attr: { type: "button", title: "Remove note" },
    });
    setIcon(rmBtn, "trash-2");
    rmBtn.onclick = (e) => {
      e.stopPropagation();
      remove();
    };
  }

  private bindResize(handle: HTMLElement): void {
    ignoreSwipe(handle);
    handle.addEventListener("pointerdown", (event: PointerEvent) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      const doc = this.el.doc;
      const startX = event.clientX;
      const startW = this.el.getBoundingClientRect().width || this.sidebarWidth;
      handle.addClass("is-dragging");
      const onMove = (ev: PointerEvent): void => {
        const next = clampWebViewerSidebarWidth(startW + (startX - ev.clientX));
        this.sidebarWidth = next;
        this.el.style.width = `${next}px`;
      };
      const onUp = (): void => {
        handle.removeClass("is-dragging");
        doc.removeEventListener("pointermove", onMove, true);
        doc.removeEventListener("pointerup", onUp, true);
        this.opts.actions.onResizeSidebar?.(this.sidebarWidth);
      };
      doc.addEventListener("pointermove", onMove, true);
      doc.addEventListener("pointerup", onUp, true);
    });

    handle.addEventListener("dblclick", (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      this.sidebarWidth = WEBVIEW_SIDEBAR_DEFAULT;
      this.el.style.width = `${WEBVIEW_SIDEBAR_DEFAULT}px`;
      this.opts.actions.onResizeSidebar?.(WEBVIEW_SIDEBAR_DEFAULT);
    });
  }

  destroy(): void {
    this.observer.disconnect();
    this.life.abort();
    this.guard.destroy();
    window.clearTimeout(this.selectionTimer);
    this.quoteBtn?.remove();
    this.el.remove();
  }
}

interface AttachedPdfLeaf {
  view: View;
  button: HTMLButtonElement;
  countEl: HTMLSpanElement;
  sidebar: ReaderNotesSidebar;
}

/**
 * Attaches a quiet Notes & Quotes button + docked right sidebar to any Obsidian
 * PDF tab whose file belongs to a Library clipping.
 */
export class PdfNotesDock {
  private attached = new Map<View, AttachedPdfLeaf>();

  constructor(
    private app: App,
    private index: ClippingIndex,
    private progressTracker: ProgressTracker,
    private actions: ReaderAnnotationActions
  ) {}

  syncWorkspace(): void {
    const live = new Set<View>();
    this.app.workspace.iterateAllLeaves((leaf) => {
      const view = leaf.view;
      if (view.getViewType() !== "pdf") return;
      const file = (view as unknown as { file?: TFile }).file;
      if (!(file instanceof TFile)) return;
      const clippingPath = this.progressTracker.findClippingForAttachment(file.path);
      if (!clippingPath) return;
      live.add(view);
      this.attachOrRefresh(view, clippingPath);
    });

    for (const [view, entry] of [...this.attached.entries()]) {
      if (!live.has(view) || !view.containerEl.isConnected) {
        entry.button.remove();
        entry.sidebar.destroy();
        this.attached.delete(view);
      }
    }
  }

  refreshAll(): void {
    this.syncWorkspace();
  }

  destroy(): void {
    for (const entry of this.attached.values()) {
      entry.button.remove();
      entry.sidebar.destroy();
    }
    this.attached.clear();
  }

  private attachOrRefresh(view: View, clippingPath: string): void {
    let entry = this.attached.get(view);
    if (!entry) {
      const doc = view.containerEl.doc;
      const actionsHost =
        view.containerEl.querySelector<HTMLElement>(".view-actions") ??
        view.containerEl.querySelector<HTMLElement>(".view-header-right") ??
        view.containerEl.querySelector<HTMLElement>(".pdf-toolbar-right");
      const contentHost =
        view.containerEl.querySelector<HTMLElement>(".view-content") ?? view.containerEl;
      if (!actionsHost || !contentHost) return;

      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "clickable-icon view-action hub-pdf-notes-btn";
      btn.setAttribute("title", `Toggle ${appName()} Notes & Quotes sidebar`);
      const iconSpan = btn.createSpan({ cls: "hub-pdf-notes-icon" });
      setIcon(iconSpan, "quote");
      const countEl = btn.createSpan({ cls: "hub-pdf-notes-count" });
      actionsHost.prepend(btn);

      if (doc.defaultView?.getComputedStyle(contentHost).position === "static") {
        contentHost.setCssProps({ position: "relative" });
      }

      const sidebar = new ReaderNotesSidebar({
        app: this.app,
        host: contentHost,
        index: this.index,
        actions: this.actions,
        getClippingPath: () => {
          const f = (view as unknown as { file?: TFile }).file;
          return f instanceof TFile
            ? this.progressTracker.findClippingForAttachment(f.path)
            : clippingPath;
        },
        getSelection: () => view.containerEl.win.getSelection(),
        onClose: () => {
          btn.removeClass("is-active");
        },
      });
      sidebar.watchSelection(doc);

      btn.onclick = (e) => {
        e.stopPropagation();
        const sel = view.containerEl.win.getSelection()?.toString().trim() ?? "";
        if (sel) {
          void sidebar.saveSelectionAsQuote().then(() => {
            btn.toggleClass("is-active", sidebar.isOpen);
            this.paintCount(entry!, clippingPath);
          });
          return;
        }
        const nowOpen = sidebar.toggle();
        btn.toggleClass("is-active", nowOpen);
      };

      entry = { view, button: btn, countEl, sidebar };
      this.attached.set(view, entry);
    }

    this.paintCount(entry, clippingPath);
    entry.sidebar.refresh();
  }

  private paintCount(entry: AttachedPdfLeaf, clippingPath: string): void {
    const rec = this.index.get(clippingPath);
    const total =
      (rec?.quoteEntries?.length ?? rec?.quotes?.length ?? 0) +
      (rec?.itemNoteEntries?.length ?? rec?.itemNotes?.length ?? 0);
    entry.countEl.setText(total > 0 ? String(total) : "");
    entry.button.toggleClass("has-count", total > 0);
    entry.button.setAttribute(
      "title",
      total > 0
        ? `Notes & Quotes (${total}) · select PDF text and click to highlight, or click to toggle sidebar`
        : "Notes & Quotes · select PDF text and click to highlight, or click to toggle sidebar"
    );
  }
}
