import { appName } from "./core/app-name";
import { FileView, Notice, Platform, TFile, WorkspaceLeaf, setIcon } from "obsidian";
import "foliate-js/view.js";
import { readEpubCfi } from "./core/reading";
import { TABLET_MIN_PANE, standsAside } from "./core/tier";
import type { GokoSettings } from "./core/settings";
import { syncBottomInset } from "./bottom-inset";
import type { ClippingIndex } from "./index-store";
import type { ProgressTracker } from "./progress-tracker";
import { ReaderNotesSidebar } from "./reader-notes-dock";
import type { ReaderAnnotationActions } from "./reader-notes-dock";
import { ignoreSwipe, paneTier } from "./tier";

export const VIEW_TYPE_EPUB = "content-hub-epub";

interface FoliateTocItem {
  label?: string;
  href?: string;
  subitems?: FoliateTocItem[];
}

interface FoliateRelocateDetail {
  fraction?: number;
  cfi?: string;
  tocItem?: FoliateTocItem;
}

interface FoliateViewElement extends HTMLElement {
  book?: {
    metadata?: { title?: string | Record<string, string>; author?: unknown };
    toc?: FoliateTocItem[];
  };
  open: (file: File) => Promise<void>;
  init: (opts: { lastLocation?: string; showTextStart?: boolean }) => Promise<void>;
  prev: (distance?: number) => Promise<void>;
  next: (distance?: number) => Promise<void>;
  goTo: (target: string | number) => Promise<void>;
  close: () => void;
  /** Fixed pages, as in a comic, rather than text that flows into pages. */
  isFixedLayout: boolean;
  renderer?: HTMLElement & {
    setStyles?: (css: string) => void;
  };
}

/**
 * Built-in EPUB reader tab inside Obsidian powered by foliate-js (Readest's engine).
 * Saves exact CFI position and completion percentage straight to the linked clipping's
 * YAML frontmatter so reading progress syncs across Mac and iPhone via Obsidian Sync.
 */
export class EpubReaderView extends FileView {
  private foliate: FoliateViewElement | null = null;
  private titleEl: HTMLElement | null = null;
  private chapterEl: HTMLElement | null = null;
  private pctEl: HTMLElement | null = null;
  private barFillEl: HTMLElement | null = null;
  private tocBtn: HTMLButtonElement | null = null;
  private tocDrawer: HTMLElement | null = null;
  private tocList: HTMLElement | null = null;
  private stageEl: HTMLElement | null = null;
  private notesBtn: HTMLButtonElement | null = null;
  private notesCountEl: HTMLSpanElement | null = null;
  private notesSidebar: ReaderNotesSidebar | null = null;
  private chapterDoc: Document | null = null;
  private unsubIndex: (() => void) | null = null;
  private fontSizePx = 17;
  private clippingPath: string | null = null;
  private tocOpen = false;

  constructor(
    leaf: WorkspaceLeaf,
    private index: ClippingIndex,
    private progressTracker: ProgressTracker,
    private getSettings?: () => GokoSettings,
    private onSaveSettings?: () => Promise<void>,
    private annotationActions?: ReaderAnnotationActions
  ) {
    super(leaf);
    const savedSize = this.getSettings?.().epubFontSize;
    if (typeof savedSize === "number" && savedSize >= 12 && savedSize <= 28) {
      this.fontSizePx = savedSize;
    }
  }

  getViewType(): string {
    return VIEW_TYPE_EPUB;
  }

  getDisplayText(): string {
    return this.file?.basename ?? "EPUB Reader";
  }

  getIcon(): string {
    return "book-open";
  }

  canAcceptExtension(extension: string): boolean {
    return extension.toLowerCase() === "epub";
  }

  async onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass("hub-epub-view");

    // Top reader bar
    const header = this.contentEl.createDiv({ cls: "hub-epub-bar" });
    const left = header.createDiv({ cls: "hub-epub-bar-group" });
    const tocBtn = left.createEl("button", { cls: "hub-epub-btn", attr: { title: "Table of contents" } });
    setIcon(tocBtn, "list");
    tocBtn.onclick = () => this.setToc(!this.tocOpen);
    this.tocBtn = tocBtn;

    const meta = left.createDiv({ cls: "hub-epub-meta" });
    this.titleEl = meta.createDiv({ cls: "hub-epub-title", text: "EPUB Reader" });
    this.chapterEl = meta.createDiv({ cls: "hub-epub-chapter", text: "" });

    const right = header.createDiv({ cls: "hub-epub-bar-group" });
    const smaller = right.createEl("button", { cls: "hub-epub-btn", text: "A-", attr: { title: "Smaller text" } });
    smaller.onclick = () => this.adjustFont(-2);
    const larger = right.createEl("button", { cls: "hub-epub-btn", text: "A+", attr: { title: "Larger text" } });
    larger.onclick = () => this.adjustFont(2);

    const prevBtn = right.createEl("button", { cls: "hub-epub-btn", attr: { title: "Previous page" } });
    setIcon(prevBtn, "chevron-left");
    prevBtn.onclick = () => void this.foliate?.prev();

    const nextBtn = right.createEl("button", { cls: "hub-epub-btn", attr: { title: "Next page" } });
    setIcon(nextBtn, "chevron-right");
    nextBtn.onclick = () => void this.foliate?.next();

    if (this.annotationActions) {
      const qBtn = right.createEl("button", {
        cls: "hub-epub-btn hub-epub-notes-btn",
        attr: { type: "button", title: "Save selected text as quote, or toggle Notes sidebar" },
      });
      setIcon(qBtn.createSpan({ cls: "hub-epub-notes-icon" }), "quote");
      this.notesCountEl = qBtn.createSpan({ cls: "hub-epub-notes-count" });
      this.notesBtn = qBtn;
      qBtn.onclick = () => {
        const sel = this.readSelection()?.toString().trim();
        if (sel && this.notesSidebar) {
          void this.notesSidebar.saveSelectionAsQuote().then(() => {
            this.syncNotesHeader();
          });
          return;
        }
        if (this.notesSidebar) {
          if (this.tocFloats()) this.setToc(false);
          const open = this.notesSidebar.toggle();
          qBtn.toggleClass("is-active", open);
        }
      };
    }

    this.pctEl = right.createSpan({ cls: "hub-epub-pct", text: "0%" });
    if (!this.getSettings?.().showDetailedProgress) {
      this.pctEl.hide();
    }

    // Slim progress strip
    const bar = this.contentEl.createDiv({ cls: "hub-epub-progress" });
    this.barFillEl = bar.createDiv({ cls: "hub-epub-progress-fill" });

    // Body: TOC drawer + foliate-view stage
    const body = this.contentEl.createDiv({ cls: "hub-epub-body" });
    this.tocDrawer = body.createDiv({ cls: "hub-epub-toc" });
    this.tocDrawer.createDiv({ cls: "hub-epub-toc-head", text: "Contents" });
    this.tocList = this.tocDrawer.createDiv({ cls: "hub-epub-toc-list" });
    // The page beside the contents, where they float over it: a tap there puts
    // them away.
    body.createDiv({ cls: "goko-epub-outside" }).onclick = () => this.setToc(false);
    this.stageEl = body.createDiv({ cls: "hub-epub-stage" });
    // Turning a page near the edge must not pull Obsidian's sidebar out.
    ignoreSwipe(this.stageEl);

    if (this.annotationActions) {
      this.notesSidebar = new ReaderNotesSidebar({
        app: this.app,
        host: body,
        index: this.index,
        actions: this.annotationActions,
        getClippingPath: () => this.clippingPath,
        getSelection: () => this.readSelection(),
        onClose: () => {
          this.notesBtn?.removeClass("is-active");
        },
      });
      this.unsubIndex = this.index.onChange(() => {
        this.syncNotesHeader();
        this.notesSidebar?.refresh();
      });
    }

    this.bindTouchSwipe(this.stageEl);
    this.fitPane();
    this.registerEvent(this.app.workspace.on("resize", () => this.fitPane()));
    // Layout settling after open can move the navbar under us a frame late.
    this.app.workspace.onLayoutReady(() => this.fitPane());

    this.registerDomEvent(this.contentEl.doc, "keydown", (event: KeyboardEvent) => {
      if (this.app.workspace.activeLeaf !== this.leaf) return;
      this.handleReaderKey(event);
    });
  }

  /** Also what a tab coming out of the background gets, where it had no size. */
  onResize(): void {
    super.onResize();
    this.fitPane();
  }

  private fitPane(): void {
    this.contentEl.toggleClass("is-toc-floating", this.tocFloats());
    this.contentEl.toggleClass("is-narrow", paneTier(this.contentEl.clientWidth) === "phone");
    syncBottomInset(this.contentEl);
  }

  /**
   * Whether the contents lie over the page instead of beside it: always on a
   * touch screen, where a list that stays would keep a quarter of the page, and
   * wherever there is no room for both.
   */
  private tocFloats(): boolean {
    const width = this.contentEl.clientWidth;
    return Platform.isMobile || standsAside(paneTier(width), width, TABLET_MIN_PANE);
  }

  async onLoadFile(file: TFile): Promise<void> {
    await super.onLoadFile(file);
    this.closeBook();
    if (!this.stageEl) return;

    this.clippingPath = this.progressTracker.findClippingForAttachment(file.path);
    this.syncNotesHeader();
    this.notesSidebar?.paint();
    const linkedRecord = this.clippingPath ? this.index.get(this.clippingPath) : null;
    const savedCfi = linkedRecord ? readEpubCfi(linkedRecord) : this.readFallbackCfi(file.path);

    if (this.titleEl) this.titleEl.setText(linkedRecord?.title || file.basename);
    if (this.chapterEl) this.chapterEl.setText("Loading book...");

    try {
      const bytes = await this.app.vault.readBinary(file);
      const bookFile = new File([bytes], file.name, { type: "application/epub+zip" });

      const el = this.stageEl.doc.createElement("foliate-view") as FoliateViewElement;
      el.className = "hub-foliate";
      this.stageEl.empty();
      this.stageEl.appendChild(el);
      this.foliate = el;

      el.addEventListener("relocate", (event: Event) => {
        const detail = (event as CustomEvent<FoliateRelocateDetail>).detail;
        this.onRelocate(file.path, detail);
      });

      el.addEventListener("load", (event: Event) => {
        this.applyReaderStyles();
        const doc = (event as CustomEvent<{ doc?: Document }>).detail?.doc;
        this.chapterDoc = doc ?? null;
        if (doc) {
          doc.addEventListener("keydown", (ke: KeyboardEvent) => this.handleReaderKey(ke));
          this.bindTouchSwipe(doc);
          this.notesSidebar?.watchSelection(doc);
        }
      });

      await el.open(bookFile);
      if (Platform.isMobile) this.fitTouch(el);
      this.renderToc(el.book?.toc ?? []);

      const rawTitle = el.book?.metadata?.title;
      const resolvedTitle =
        typeof rawTitle === "string"
          ? rawTitle
          : rawTitle && typeof rawTitle === "object"
            ? Object.values(rawTitle)[0]
            : file.basename;
      if (this.titleEl && resolvedTitle) this.titleEl.setText(resolvedTitle);

      await el.init({ lastLocation: savedCfi || undefined, showTextStart: !savedCfi });
      this.applyReaderStyles();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      new Notice(`${appName()}: could not open EPUB (${msg})`);
      if (this.chapterEl) this.chapterEl.setText("Could not open this EPUB file.");
    }
  }

  async onUnloadFile(file: TFile): Promise<void> {
    this.closeBook();
    await super.onUnloadFile(file);
  }

  async onClose(): Promise<void> {
    this.unsubIndex?.();
    this.unsubIndex = null;
    this.notesSidebar?.destroy();
    this.notesSidebar = null;
    this.closeBook();
  }

  private readSelection(): Selection | null {
    const inChapter = this.chapterDoc?.getSelection();
    return inChapter?.toString().trim() ? inChapter : this.contentEl.win.getSelection();
  }

  private syncNotesHeader(): void {
    const btn = this.notesBtn;
    const countEl = this.notesCountEl;
    if (!btn || !countEl) return;
    btn.toggleClass("is-hidden", !this.clippingPath);
    if (!this.clippingPath) return;
    const rec = this.index.get(this.clippingPath);
    const total =
      (rec?.quoteEntries?.length ?? rec?.quotes?.length ?? 0) +
      (rec?.itemNoteEntries?.length ?? rec?.itemNotes?.length ?? 0);
    countEl.setText(total > 0 ? String(total) : "");
    btn.toggleClass("has-count", total > 0);
    btn.toggleClass("is-active", Boolean(this.notesSidebar?.isOpen));
  }

  private closeBook(): void {
    this.chapterDoc = null;
    try {
      this.foliate?.close();
    } catch {
      // Safe teardown if book failed mid-open.
    }
    this.foliate?.remove();
    this.foliate = null;
  }

  private setToc(open: boolean): void {
    this.tocOpen = open;
    this.tocDrawer?.toggleClass("is-open", open);
    this.tocBtn?.toggleClass("is-active", open);
    // The notes would lie over the contents just asked for.
    if (open && this.notesSidebar?.isOpen && this.notesSidebar.coversPage) {
      this.notesSidebar.setOpen(false);
      this.notesBtn?.removeClass("is-active");
    }
  }

  /** The page follows the finger, so it should also glide the rest of the way. */
  private fitTouch(el: FoliateViewElement): void {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.renderer?.toggleAttribute("animated", !still);
    // The space above and below the text, which the reader makes 48 px.
    if (Platform.isPhone) el.renderer?.setAttribute("margin", "24px");
  }

  /**
   * Turns the page on a sideways swipe in a book of fixed pages.
   *
   * Only there: the reader drags and snaps the pages of flowing text itself,
   * and a second handler on the same swipe turned two pages at once.
   */
  private bindTouchSwipe(target: Document | HTMLElement): void {
    let startX = 0;
    let startY = 0;
    let active = false;
    target.addEventListener(
      "touchstart",
      (ev: Event) => {
        const te = ev as TouchEvent;
        if (te.touches.length !== 1 || !this.foliate?.isFixedLayout) return;
        startX = te.touches[0].clientX;
        startY = te.touches[0].clientY;
        active = true;
      },
      { passive: true }
    );
    target.addEventListener(
      "touchend",
      (ev: Event) => {
        if (!active) return;
        active = false;
        const te = ev as TouchEvent;
        if (te.changedTouches.length !== 1) return;
        // Do not flip pages when the user just dragged to select text for a highlight.
        if (this.readSelection()?.toString().trim()) return;
        const dx = te.changedTouches[0].clientX - startX;
        const dy = Math.abs(te.changedTouches[0].clientY - startY);
        if (Math.abs(dx) < 48 || Math.abs(dx) < dy * 1.4) return;
        if (dx < 0) void this.foliate?.next();
        else void this.foliate?.prev();
      },
      { passive: true }
    );
  }

  private handleReaderKey(event: KeyboardEvent): void {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    const tag = target?.tagName?.toLowerCase();
    if (tag === "input" || tag === "textarea" || target?.isContentEditable) return;

    if (event.key === "ArrowLeft" || event.key === "PageUp") {
      event.preventDefault();
      void this.foliate?.prev();
    } else if (event.key === "ArrowRight" || event.key === "PageDown" || event.key === " ") {
      event.preventDefault();
      void this.foliate?.next();
    }
  }

  private adjustFont(delta: number): void {
    this.fontSizePx = Math.max(12, Math.min(28, this.fontSizePx + delta));
    const settings = this.getSettings?.();
    if (settings) {
      settings.epubFontSize = this.fontSizePx;
      void this.onSaveSettings?.();
    }
    this.applyReaderStyles();
  }

  private applyReaderStyles(): void {
    const styles = getComputedStyle(this.contentEl.doc.body);
    const fg = styles.getPropertyValue("--text-normal").trim() || "#1f2328";
    const bg = styles.getPropertyValue("--background-primary").trim() || "#ffffff";
    const link = styles.getPropertyValue("--text-accent").trim() || "#2563eb";
    this.foliate?.renderer?.setStyles?.(`
      :root { color-scheme: light dark; }
      html, body {
        color: ${fg} !important;
        background: ${bg} !important;
        font-size: ${this.fontSizePx}px !important;
        line-height: 1.65 !important;
      }
      a { color: ${link} !important; }
    `);
  }

  private renderToc(items: FoliateTocItem[], depth = 0): void {
    if (!this.tocList) return;
    if (depth === 0) this.tocList.empty();
    for (const item of items) {
      const row = this.tocList.createEl("button", {
        cls: "hub-epub-toc-item",
        text: item.label?.trim() || "Section",
      });
      row.style.paddingLeft = `${12 + depth * 14}px`;
      row.onclick = () => {
        if (item.href) void this.foliate?.goTo(item.href);
        // Floating over the text it leads to, the list goes once one is picked.
        if (this.tocFloats()) this.setToc(false);
      };
      if (item.subitems?.length) this.renderToc(item.subitems, depth + 1);
    }
  }

  private onRelocate(filePath: string, detail: FoliateRelocateDetail): void {
    const fraction = Math.max(0, Math.min(1, detail.fraction ?? 0));
    const pct = Math.round(fraction * 100);
    if (this.pctEl) this.pctEl.setText(`${pct}%`);
    if (this.barFillEl) this.barFillEl.style.width = `${pct}%`;
    if (this.chapterEl) {
      this.chapterEl.setText(detail.tocItem?.label?.trim() || "");
    }
    if (detail.cfi) this.saveFallbackCfi(filePath, detail.cfi);
    if (this.clippingPath) {
      this.progressTracker.recordProgress(this.clippingPath, fraction, detail.cfi);
    }
  }

  private readFallbackCfi(filePath: string): string {
    try {
      return window.localStorage.getItem(`content-hub:epub-cfi:${filePath}`) ?? "";
    } catch {
      return "";
    }
  }

  private saveFallbackCfi(filePath: string, cfi: string): void {
    try {
      window.localStorage.setItem(`content-hub:epub-cfi:${filePath}`, cfi);
    } catch {
      // Ignore private-mode storage errors.
    }
  }
}
