import { appName } from "./core/app-name";
import { Menu, Notice, Platform, setIcon } from "obsidian";
import { chipLabel, detailRow, paintCardMeta, paintTitleField } from "./card-meta";
import type { CardMetaOptions } from "./card-meta";
import type { HeldEntry } from "./core/annotations";
import {
  INSPECTOR_MAX,
  INSPECTOR_MIN,
  INSPECTOR_MIN_PANE,
  clampInspectorWidth,
  fileFacts,
  inspectorVisible,
  selectionLabel,
} from "./core/inspector";
import { standsAside } from "./core/tier";
import { ignoreSwipe, paneTier } from "./tier";
import { segmentIndex, stepIndex, swipeDirection } from "./core/carousel";
import { dragAxis } from "./core/sideways";
import { setGlyph } from "./glyph";
import { planDetailActions, planInlineOpen, planInlineRowMore } from "./core/detail-actions";
import type { ActionFacts, ActionPlan, MoreRow } from "./core/detail-actions";
import {
  INLINE_COVER_MIN_W,
  INLINE_VIDEO_MIN_W,
  coverBox,
  inlineColumns,
  inlineHalf,
} from "./core/inline-layout";
import { opensMenu } from "./menu-button";
import { paintNotesLine } from "./notes-line";
import { countOf, paintNotesLanes, paintNotesList } from "./notes-list";
import type { NotesKind } from "./notes-list";
import type { WallInspectorPaintMeta } from "./wall-inline-inspector";
import {
  INLINE_LANE_PAD,
  INLINE_ROW_GAP,
  READING_HANDLE,
  progressFromPointer,
  isNarrowLane,
  progressPillLabel,
  progressPillName,
  statusPillWords,
  showsInlineReadingBar,
  statusForProgress,
  statusPillTap,
} from "./core/inline-block";
import type { StatusPill } from "./core/inline-block";
import { openInApp, systemAvailable } from "./core/system";
import { domainOf } from "./core/scan";
import { pictureOf, savedPictures } from "./core/tile";
import { startsMuted } from "./core/video-sound";
import type { TileModel } from "./core/tile";
import { attachTip } from "./core/tip";
import {
  hasProgressBar,
  readProgress,
  readStatus,
  savedProgress,
} from "./core/reading";
import type { QuoteColor, QuoteEntry } from "./core/quotes";
import type { ReadingStatus } from "./core/reading";

/**
 * The panel down the right of the wall: what the selected card is, and every
 * way of changing it, without leaving the wall to find out.
 *
 * A click used to open the full screen. That is the right gesture for looking
 * at a picture and the wrong one for reading a title, fixing a tag or seeing
 * where something came from: it covers the wall, it loses your place, and it
 * answers one card at a time. So the click now selects, this panel says what
 * was selected, and the full screen is behind a button in it — a gesture you
 * choose rather than one you fall into.
 *
 * A drawer, not a column: away until a card is picked, then in from the edge,
 * over the wall rather than beside it.
 *
 * It stood there permanently at first, on the reasoning that appearing on the
 * click would reflow the masonry under the very card just clicked. Sliding
 * over the wall instead settles that without costing a column of the wall all
 * day: nothing is ever laid out again, so nothing moves under the pointer.
 * What it does cover is the last column and the wall's own controls, so the
 * controls step aside by the same width and in the same moment.
 *
 * On a phone there is no room for a column, so the same panel is a sheet
 * along the bottom and the wall keeps its whole width above it.
 */

export interface InspectorHandlers {
  /** The full screen, for the one card the button belongs to. */
  onOpen: (id: string) => void;
  /** Open the item inside Obsidian's reader (forcing Reader Mode for web pages). */
  onReadInObsidian?: (id: string) => void;
  /** Open the item's source URL in Obsidian's browser (or OS default browser when external=true). */
  onOpenBrowser?: (id: string, external: boolean) => void;
  /** Save a clean offline Markdown snapshot of the source web page into the clipping note. */
  onSaveOfflineCopy?: (id: string) => void;
  /** Update the clipping's title in frontmatter. */
  onEditTitle?: (id: string, title: string) => void;
  /** Append a quote under `## Quotes` in the clipping's Markdown note. */
  onAddQuote?: (id: string, quote: string, color?: QuoteColor, note?: string) => void;
  /** Update a saved quote's highlight color and/or note. */
  onUpdateQuote?: (id: string, held: HeldEntry, patch: { color?: QuoteColor; note?: string }) => void;
  /** Remove a saved quote from `## Quotes`. */
  onRemoveQuote?: (id: string, held: HeldEntry) => void;
  /** Append a standalone note card under `## Notes`. */
  onAddItemNote?: (id: string, note: string) => void;
  /** Update a standalone note card under `## Notes`. */
  onUpdateItemNote?: (id: string, held: HeldEntry, note: string) => void;
  /** Remove a standalone note card under `## Notes`. */
  onRemoveItemNote?: (id: string, held: HeldEntry) => void;
  /** Check whether a domain is opted into Web Viewer Reader Mode. */
  isReaderModeForDomain?: (domain: string) => boolean;
  /** Toggle Web Viewer Reader Mode opt-in for a domain. */
  onToggleReaderMode?: (domain: string) => void;
  /** Update reading completion status and/or progress % in frontmatter. */
  onSetReading?: (id: string, status: ReadingStatus, progress?: number) => void;
  /** Whether to show explicit progress percentage text alongside the progress bar. */
  showDetailedProgress?: () => boolean;
  /** The clipping's note, opened in Obsidian. */
  onOpenNote: (id: string) => void;
  /** The clipping's first file, shown in the system file manager. */
  onReveal: (id: string) => void;
  onDelete: (ids: string[]) => void;
  /** One property's value picker, for every selected clipping at once. */
  /** `key` is the property to start in, or null for none. */
  onEditProperty: (ids: string[], key: string | null, x: number, y: number) => void;
  /** One prose property, written whole. Single selection only. */
  onEditText: (id: string, key: string, value: string) => void;
  onMoveToGrid: (ids: string[], x: number, y: number) => void;
  onMoveToFolder: (ids: string[], x: number, y: number) => void;
  /** Drops the selection, which empties the panel. */
  onClear: () => void;
  /** A width the person dragged, to be remembered for this device. */
  onResize: (width: number) => void;
  /** The inspector appearing, closing, or resizing so the wall can reflow beside it. */
  onLayout?: () => void;
  /** Whether the clipping is a PDF or an EPUB, read here rather than on the web. */
  inVault: (model: TileModel) => boolean;
  /** What the archived file weighs, for the folded facts. */
  bytesOf: (model: TileModel) => number;
  /** A vault path as something an <img> can load. */
  resource: (path: string) => string;
  /** Every picture this clipping holds, for stepping through them here. */
  reelFor: (model: TileModel) => TileModel[];
  /** A frame grabbed off a playing video, to stand as the card's cover. */
  onSetCoverFrame: (id: string, frame: Blob) => void;
  /** The box for a first note or quote closed, so a refresh it held off can happen. */
  onNoteWritten: () => void;
  /** What the inbox is called, which is where a card with no category is. */
  homeName: () => string;
  /** The card's category where the place on screen does not say it already, else null. */
  placeToShow: (model: TileModel) => string | null;
  /** The card's own list of properties (Settings → Properties → Card). */
  properties: () => string[];
  /** Whether videos open without sound, read fresh for every video. */
  openMuted: () => boolean;
  /** Starts a video where it was left. */
  resumeVideo: (video: HTMLVideoElement, file: string) => void;
  /** Whether this plugin may write that key. */
  editable: (key: string) => boolean;
}

/**
 * How long the drawer takes to leave, matching the transition in the
 * stylesheet. The contents are dropped when it lands rather than when it is
 * asked to go, or it would slide out blank.
 */
const SHUT_MS = 280;

export class Inspector {
  private backdrop: HTMLElement;
  private root: HTMLElement;
  private body: HTMLElement;
  private handle: HTMLElement;
  private models: TileModel[] = [];
  private width = 0;
  private hidden = false;
  private shown = false;
  /** Which folded sections are open, kept across repaints of the same card. */
  private unfolded = new Set<string>();
  /**
   * Set once the person unmutes a video here, so the next card they pick
   * plays with sound too. Forgotten when the panel closes or is hidden.
   */
  private soundOn = false;
  /** A repaint asked for this frame, so a marquee paints once rather than
      once per card it sweeps over. */
  private frame = 0;
  private pillObserver: ResizeObserver | null = null;
  private lastRenderKey = "";
  /**
   * The block inside the table, when it is the one holding this panel.
   *
   * One set of controls with two places to stand: the column beside the wall,
   * and the row's own block in the table. The panel that is not on screen
   * paints nothing, so the two never race for the same selection.
   */
  private inlineHost: HTMLElement | null = null;
  /** The wall inspector's notes lane, where Quotes live when it has one. */
  private inlineNotesHost: HTMLElement | null = null;
  private inlineModelId = "";
  /** Which of Notes and Quotes is open in the tablet's inline details. */
  private openNotes: NotesKind | null = null;
  /** Opens or shuts one of them in the table, where the block is not painted again for it. */
  private showNotes: ((kind: NotesKind | null) => void) | null = null;
  private coverObserver: ResizeObserver | null = null;
  /** The table is hosting the controls, so the column stands aside. */
  private inline = false;

  constructor(
    private container: HTMLElement,
    private handlers: InspectorHandlers,
    width: number
  ) {
    this.width = clampInspectorWidth(width);
    this.backdrop = container.createDiv({ cls: "goko-inspector-backdrop" });
    this.backdrop.onclick = (e) => {
      e.stopPropagation();
      this.handlers.onClear();
    };
    this.root = container.createDiv({ cls: "goko-inspector" });
    this.body = this.root.createDiv({ cls: "goko-inspector-body" });
    this.handle = this.root.createDiv({ cls: "goko-inspector-handle" });
    this.handle.setAttribute("aria-hidden", "true");
    ignoreSwipe(this.handle);
    this.installResize();
    this.installSheetSwipe();
    this.apply();
  }

  /** Allows mobile users to swipe down near the top of the Inspector sheet to dismiss it. */
  private installSheetSwipe(): void {
    let startY = 0;
    let tracking = false;
    this.root.addEventListener(
      "touchstart",
      (e: TouchEvent) => {
        if (!this.root.hasClass("is-sheet") || !this.shown || e.touches.length !== 1) return;
        const rect = this.root.getBoundingClientRect();
        const relY = e.touches[0].clientY - rect.top;
        // Swipe from the top grab header, or anywhere when scrolled to top.
        if (relY <= 56 || this.body.scrollTop <= 0) {
          startY = e.touches[0].clientY;
          tracking = true;
        }
      },
      { passive: true }
    );
    this.root.addEventListener(
      "touchend",
      (e: TouchEvent) => {
        if (!tracking || e.changedTouches.length !== 1) return;
        tracking = false;
        const dy = e.changedTouches[0].clientY - startY;
        if (dy > 64 && this.body.scrollTop <= 0) {
          this.handlers.onClear();
        }
      },
      { passive: true }
    );
  }

  /** Hidden by the setting, whatever the pane is doing. */
  setHidden(hidden: boolean): void {
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    this.apply();
  }

  get isHidden(): boolean {
    return this.hidden;
  }

  /**
   * The table hosts these controls in the row they belong to, so the column
   * stands aside and gives the table its width back.
   *
   * A flag rather than a second panel: the table draws the same rows from here,
   * so the two can never disagree about what is selected.
   */
  setInline(inline: boolean): void {
    if (this.inline === inline) return;
    this.inline = inline;
    this.apply();
  }

  /** Whether the panel is on screen right now, pane width included. */
  get isShowing(): boolean {
    return this.shown;
  }

  setWidth(width: number): void {
    this.width = clampInspectorWidth(width);
    this.apply();
    // A sheet lies over the wall rather than beside it, so a phone has no
    // width to give back; a column does.
    if (this.shown && !this.root.hasClass("is-sheet")) this.handlers.onLayout?.();
  }

  /**
   * What is selected now.
   *
   * Rebuilt rather than diffed, as the rail is: a panel of a dozen rows is
   * nothing to paint, and a diff of a list that changes shape is where stale
   * values come from. A selection of the same one card repaints in place,
   * which is what keeps an edit from elsewhere showing up here.
   */
  show(models: TileModel[]): void {
    this.models = models;
    if (models.length !== 1) this.unfolded.clear();
    // Coalesced. A marquee reports every card it sweeps over, and painting a
    // panel of chips per card makes the drag itself stutter.
    if (this.frame) return;
    this.frame = window.requestAnimationFrame(() => {
      this.frame = 0;
      this.apply();
    });
  }

  /** The pane changed size, so the panel may no longer fit beside the wall. */
  measure(knownWidth?: number): void {
    const paneWidth = knownWidth ?? this.container.getBoundingClientRect().width;
    // Hidden background tab measures 0px: keep current DOM intact so switching back is instant.
    if (paneWidth === 0) return;
    // With the table hosting the rows, this element has nothing to show and
    // no width to hold: the block is inside the table's own scroll box.
    const isSheet = !this.inline && standsAside(paneTier(paneWidth), paneWidth, INSPECTOR_MIN_PANE);
    const nextShown =
      !this.inline &&
      this.models.length === 1 &&
      (isSheet ? !this.hidden : inspectorVisible(paneWidth, this.hidden));
    if (nextShown !== this.shown || isSheet !== this.root.hasClass("is-sheet")) {
      this.apply(paneWidth);
    }
  }

  private renderSignature(model: TileModel): string {
    const r = model.record;
    return [
      model.id,
      model.signature,
      r.title,
      r.source,
      r.grid,
      r.folder,
      r.cover,
      (r.properties.status ?? []).join(","),
      (r.properties.progress ?? []).join(","),
      (r.properties.tags ?? []).join(","),
      (r.properties.note ?? []).join(","),
      (r.properties.summary ?? []).join(","),
      (r.properties.offline ?? []).join(","),
      (r.quoteEntries ?? (r.quotes ?? []).map((text): QuoteEntry => ({ text })))
        .map((q) => `${q.text}\u0001${q.color ?? ""}\u0001${q.note ?? ""}`)
        .join("\u001e"),
      (r.itemNotes ?? []).join("\u001e"),
      this.handlers.showDetailedProgress?.() ? "1" : "0",
      this.handlers.placeToShow(model) ?? "",
    ].join("\u001f");
  }

  private apply(knownWidth?: number): void {
    const paneWidth = knownWidth ?? this.container.getBoundingClientRect().width;
    // Hidden background tab: keep open/closed layout intact so switching back is instant,
    // while still refreshing in place if the selected item's data changed (e.g. reading progress).
    // A phone is the case that must not take this road: its sheet takes no
    // width off the wall, so it has nothing to wait for, and the zero it
    // reports here is the tab being hidden rather than a pane to lay out.
    if (paneWidth === 0 && !Platform.isMobile) {
      if (this.shown && this.models.length === 1) {
        const nextKey = this.renderSignature(this.models[0]);
        if (nextKey !== this.lastRenderKey) {
          this.lastRenderKey = nextKey;
          this.render();
        }
      }
      return;
    }
    // One card picked, and only one: the drawer says what that card is. With
    // two or more the question is what to do to all of them, and every answer
    // to that is on the selection bar already. The drawer then only lies over
    // the last column, where the cards someone is still sweeping into the
    // selection are, so it stays shut.
    // A column takes width off the wall and a sheet does not, so this is the
    // one question the whole panel turns on: room enough to stand beside the
    // wall, on a device that has the room to give.
    const isSheet = !this.inline && standsAside(paneTier(paneWidth), paneWidth, INSPECTOR_MIN_PANE);
    const shown =
      !this.inline &&
      this.models.length === 1 &&
      (isSheet ? !this.hidden : inspectorVisible(paneWidth, this.hidden));
    const changed = shown !== this.shown;
    this.shown = shown;
    // A closed panel starts the next viewing from the setting again.
    if (!shown) {
      this.soundOn = false;
      this.lastRenderKey = "";
    }

    this.root.toggleClass("is-sheet", isSheet);
    this.root.toggleClass("is-showing", shown);
    this.backdrop.toggleClass("is-showing", isSheet && shown);
    this.root.style.width = isSheet ? "" : `${this.width}px`;
    // Reserve the inspector's exact width on the right of the wall so cards
    // reflow cleanly beside the drawer instead of getting covered.
    this.container.style.setProperty(
      "--goko-inspector-w",
      shown && !isSheet ? `${this.width}px` : "0px"
    );
    if (changed && !isSheet) this.handlers.onLayout?.();

    if (shown) {
      const nextKey = this.renderSignature(this.models[0]);
      if (changed || nextKey !== this.lastRenderKey) {
        this.lastRenderKey = nextKey;
        this.render();
      }
    }
    // Emptied a beat later than it closes, so the drawer slides out with its
    // contents rather than blank.
    else if (changed) window.setTimeout(() => this.clearIfShut(), SHUT_MS);
  }

  /**
   * Whether the reader is part-way through typing into the panel.
   *
   * A repaint replaces the textarea, which takes the caret and the unsaved
   * text with it. Refreshes arrive from the vault on their own schedule — an
   * archive finishing, a rule firing — and none of them are worth a sentence
   * someone was in the middle of.
   */
  private isEditing(): boolean {
    const active = this.body.doc.activeElement;
    if (!(active instanceof HTMLElement)) return false;
    // Either host: a repaint of one takes the caret out of whichever of them
    // the person happens to be typing in.
    const typing =
      (this.body.contains(active) || Boolean(this.inlineHost?.contains(active))) &&
      (active.isContentEditable ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLInputElement);
    return typing;
  }

  /** Drops the contents of a drawer that is still shut when the slide ends. */
  private clearIfShut(): void {
    if (!this.shown) {
      this.body.empty();
    }
  }

  private render(): void {
    if (this.isEditing()) return;
    this.pillObserver?.disconnect();
    this.pillObserver = null;
    this.body.empty();
    if (this.models.length === 1) this.renderOne(this.models[0]);
  }

  private renderOne(model: TileModel): void {
    if (Platform.isMobile && this.root.hasClass("is-sheet")) {
      this.body.dataset.inlineCols = inlineColumns(this.body.clientWidth);
      this.paintInline(this.body, model);
      return;
    }
    delete this.body.dataset.inlineCols;
    this.paintHead(this.body, [model]);
    this.paintPreview(this.body, model);
    this.paintBar(this.body, model);
    if (this.handlers.onSetReading) this.paintReading(this.body, model);

    const meta = this.body.createDiv({ cls: "goko-inspector-meta" });
    this.paintMeta(meta, model);
    this.paintPlace(meta, [model]);
    this.paintFacts(meta, model);
  }

  /**
   * The same controls, laid out for the table's own row.
   *
   * On a tablet the block is the title, then the picture beside the same icon
   * rows as the wall's detail lane. The picture keeps its own shape and is as
   * tall as the details, so the block is one level rectangle whatever was
   * saved. Notes or Quotes open below both, across the whole block. Open and
   * More live on the selected row above it. A phone stacks the same parts and
   * begins with Open and More.
   */
  paintInline(host: HTMLElement, model: TileModel): void {
    this.inlineHost = host;
    this.inlineNotesHost = null;
    if (this.inlineModelId !== model.id) {
      this.inlineModelId = model.id;
      this.openNotes = null;
    }
    this.pillObserver?.disconnect();
    this.pillObserver = null;
    this.coverObserver?.disconnect();
    this.coverObserver = null;
    host.empty();

    // A phone's row is all title, so its buttons lead the block under it.
    if (paneTier(this.container.getBoundingClientRect().width) === "phone") {
      this.paintOpenAndMore(host, model);
    }
    const head = host.createDiv({ cls: "goko-inline-head" });
    paintTitleField(head, model, this.metaWrites(), true);
    this.clearButton(head);

    const band = host.createDiv({ cls: "goko-inline-row" });
    const cover = band.createDiv({ cls: "goko-inline-cover" });
    this.paintPreview(cover, model, true);
    const meta = band.createDiv({ cls: "goko-inline-meta" });
    // The least the details can get, whatever the picture leaves them: the pill
    // words must not depend on a picture that has not loaded. A width that is
    // not laid out yet reads 0 and gets the full words. The narrow threshold is
    // meant for a lane's outer width, so the padding a lane has is added.
    const width = band.clientWidth;
    const least = inlineColumns(width) === "one" ? width : inlineHalf(width);
    const below = host.createDiv({ cls: "goko-notes-open" });
    const show = (kind: NotesKind | null): void => {
      // A badge on a row opens these too. A box that goes while it still has the
      // caret never blurs, and leaving it is what saves the text.
      const active = below.doc.activeElement;
      if (active?.instanceOf(HTMLElement) && below.contains(active)) active.blur();
      if (kind && countOf(kind, model) === 0) kind = null;
      this.openNotes = kind;
      mark(kind);
      below.empty();
      if (kind) paintNotesList(below, model, this.metaWrites(), kind, below.clientWidth);
    };
    const mark = this.paintDetailRows(
      meta,
      model,
      width > 0 ? least + 2 * INLINE_LANE_PAD : 0,
      show,
      true
    );
    this.fitCover(band, cover, meta, model);
    show(this.notesOpenFor(model));
    this.showNotes = show;
  }

  /** Which of Notes and Quotes is open on `model`; null once the last one is deleted. */
  notesOpenFor(model: TileModel): NotesKind | null {
    const kind = this.inlineModelId === model.id ? this.openNotes : null;
    return kind && countOf(kind, model) > 0 ? kind : null;
  }

  /**
   * Sizes the picture to its own shape and the details' height, and keeps it so
   * as the picture loads, a tag wraps onto another line or the pane is resized.
   *
   * An open Details fold and the box for a first note do not count: the picture
   * is about as tall as what is always there, and should not swell for them.
   */
  private fitCover(
    band: HTMLElement,
    cover: HTMLElement,
    meta: HTMLElement,
    model: TileModel
  ): void {
    const frame = cover.querySelector<HTMLElement>(".goko-inspector-frame");
    const media = cover.querySelector<HTMLImageElement | HTMLVideoElement>(".goko-inspector-image");
    if (!frame || !media) {
      cover.remove();
      return;
    }
    const isVideo = "videoWidth" in media;
    const least = isVideo ? INLINE_VIDEO_MIN_W : INLINE_COVER_MIN_W;
    let ratio = model.width / model.height;
    const fit = (): void => {
      if (!band.isConnected || band.clientWidth === 0) return;
      const fold = meta.querySelector("details");
      const opened = fold?.open
        ? fold.offsetHeight - (fold.querySelector("summary")?.offsetHeight ?? 0)
        : 0;
      const compose = meta.querySelector<HTMLElement>(".goko-notes-compose");
      const composing = compose ? compose.offsetHeight + INLINE_ROW_GAP : 0;
      const height = meta.offsetHeight - opened - composing;
      const box = coverBox(ratio, band.clientWidth, height, least);
      frame.style.width = `${box.width}px`;
      frame.style.height = `${box.height}px`;
    };
    const learn = (): boolean => {
      const [w, h] =
        "videoWidth" in media
          ? [media.videoWidth, media.videoHeight]
          : [media.naturalWidth, media.naturalHeight];
      const known = w > 0 && h > 0;
      if (known) ratio = w / h;
      fit();
      return known;
    };
    // The cover alone sets the shape. Stepping through a card's other pictures
    // loads them into the same element, and the block must not jump for each.
    if (!learn()) {
      media.addEventListener(isVideo ? "loadedmetadata" : "load", () => learn(), { once: true });
    }
    if (typeof ResizeObserver === "undefined") return;
    this.coverObserver = new ResizeObserver(fit);
    this.coverObserver.observe(band);
    this.coverObserver.observe(meta);
  }

  /**
   * What a card is, as the tablet's two inline blocks both show it: Title (the
   * table's block has it on a line of its own above), then Source, Tags and
   * Status as one icon row each, one line for Notes and Quotes, then Details.
   * Category has a row before Status only where the place on screen does not say
   * it; More has Move to category everywhere.
   *
   * Each row is a direct child of `host`. In the wall that is what
   * `measureLanes` adds up and the resize observer watches, so a Tags row that
   * wraps onto another line makes the lane taller and the blob follows.
   */
  private paintDetailRows(
    host: HTMLElement,
    model: TileModel,
    laneWidth: number,
    onOpenNotes: (kind: NotesKind | null, byKey: boolean) => void,
    omitTitle = false
  ): (kind: NotesKind | null) => void {
    this.paintMeta(host, model, { omitNotesAndQuotes: true, iconRows: true, omitTitle });
    const place = this.handlers.placeToShow(model);
    if (place !== null) this.paintPlace(detailRow(host, "folder", "Category"), [model], place);
    if (this.handlers.onSetReading) this.paintInlineReading(host, model, laneWidth);
    const mark = paintNotesLine(
      host,
      model,
      this.metaWrites(),
      this.notesOpenFor(model),
      onOpenNotes,
      () => this.handlers.onNoteWritten()
    );
    this.paintFacts(host, model);
    return mark;
  }

  private metaWrites() {
    return {
      onEditProperty: (id: string, key: string, x: number, y: number) =>
        this.handlers.onEditProperty([id], key, x, y),
      onEditText: (id: string, key: string, value: string) =>
        this.handlers.onEditText(id, key, value),
      onEditTitle: this.handlers.onEditTitle,
      onAddQuote: this.handlers.onAddQuote,
      onUpdateQuote: this.handlers.onUpdateQuote,
      onRemoveQuote: this.handlers.onRemoveQuote,
      onAddItemNote: this.handlers.onAddItemNote,
      onUpdateItemNote: this.handlers.onUpdateItemNote,
      onRemoveItemNote: this.handlers.onRemoveItemNote,
    };
  }

  /** The card's own rows: title, source, properties, notes, quotes. */
  private paintMeta(host: HTMLElement, model: TileModel, options?: CardMetaOptions): void {
    paintCardMeta(
      host,
      model,
      { properties: this.handlers.properties, editable: this.handlers.editable },
      this.metaWrites(),
      options
    );
  }

  /**
   * Tablet wall inline joined-blob inspector: two lanes.
   *
   * The detail lane hangs under the tapped card: Open and More,
   * Title, then the rows of `paintDetailRows`. While Notes or Quotes is open its
   * cards go down the notes lane under the neighbour card and on below Details,
   * or all below Details when the wall is one column wide. With neither open
   * there is no notes lane (`notesHost` is null, `meta.notesPlacement` "none"),
   * so the neighbour's cards stay where they are. The function returned deals
   * the cards out once the details have been measured.
   *
   * A card too narrow for lanes gets one wide foot instead. It is the same
   * content in the same order, in one flow with Notes and Quotes at the end
   * (`meta.notesPlacement` is "below"), so only the lane's width and look
   * differ, which the plan and the stylesheet carry.
   */
  paintInlineWall(
    detailHost: HTMLElement,
    notesHost: HTMLElement | null,
    model: TileModel,
    meta: WallInspectorPaintMeta
  ): ((detailsHeight: number) => void) | null {
    this.inlineHost = detailHost;
    this.inlineNotesHost = notesHost;
    if (this.inlineModelId !== model.id) {
      this.inlineModelId = model.id;
      this.openNotes = null;
    }
    // Forgotten once the last one is deleted, or the next would open by itself.
    this.openNotes = this.notesOpenFor(model);
    this.showNotes = null;
    this.pillObserver?.disconnect();
    this.pillObserver = null;
    detailHost.empty();

    this.paintOpenAndMore(detailHost, model);
    this.paintDetailRows(detailHost, model, meta.laneWidth, (kind, byKey) => {
      const pressed = kind ?? this.openNotes;
      this.openNotes = kind;
      meta.onNotesToggled();
      // The lanes were painted again, so a keyboard goes on from the new button.
      // A tap has no focus to keep.
      if (byKey) {
        detailHost
          .querySelector<HTMLElement>(`.goko-notes-count.is-${pressed}`)
          ?.focus({ preventScroll: true });
      }
    });

    const open = this.notesOpenFor(model);
    if (!open || meta.notesPlacement === "none") return null;
    if (notesHost) return paintNotesLanes(notesHost, detailHost, model, this.metaWrites(), open);
    paintNotesList(detailHost, model, this.metaWrites(), open, detailHost.clientWidth);
    return null;
  }

  /** Open and More side by side, where the item's own row or card has no room for them. */
  private paintOpenAndMore(host: HTMLElement, model: TileModel): void {
    const actions = host.createDiv({ cls: "goko-wall-actions" });
    const { primary } = this.actionPlan(model);
    const open = planInlineOpen({
      tier: paneTier(this.container.getBoundingClientRect().width),
      source: model.record.source ?? "",
      inVault: this.handlers.inVault(model),
    });
    const openBtn = actions.createEl("button", {
      cls: "goko-row-open-button goko-wall-open-button",
      attr: { type: "button", title: open.name, "aria-label": open.name },
    });
    setIcon(openBtn.createSpan({ cls: "goko-row-open-glyph" }), open.icon);
    openBtn.createSpan({ cls: "goko-row-open-label", text: open.text });
    openBtn.onclick = (e) => {
      e.stopPropagation();
      if (primary.kind === "app") {
        openInApp(primary.app.address, model.record.source ?? "", host.win);
      } else if (primary.kind === "browser") {
        const external = primary.external || e.metaKey || e.ctrlKey || e.altKey;
        if (this.handlers.onOpenBrowser) this.handlers.onOpenBrowser(model.id, external);
        else this.handlers.onOpen(model.id);
      } else if (this.handlers.onReadInObsidian) {
        this.handlers.onReadInObsidian(model.id);
      } else {
        this.handlers.onOpen(model.id);
      }
    };

    const moreBtn = actions.createEl("button", {
      cls: "goko-row-more-button goko-wall-more-button",
      attr: { type: "button", title: "More", "aria-label": "More actions" },
    });
    setIcon(moreBtn, "more-horizontal");
    opensMenu(moreBtn, () => {
      const rect = moreBtn.getBoundingClientRect();
      this.showInlineMore(model, rect.right, rect.bottom + 4);
    });
  }

  /** Returns the current render signature for a model so callers can skip no-op repaints. */
  signatureFor(model: TileModel): string {
    return this.renderSignature(model);
  }

  /** Forgets the table's or wall's inline block, only when it owns the host. */
  releaseInline(host?: HTMLElement): void {
    if (host && this.inlineHost !== host) return;
    this.inlineHost = null;
    this.inlineNotesHost = null;
    this.inlineModelId = "";
    this.openNotes = null;
    this.showNotes = null;
    this.pillObserver?.disconnect();
    this.pillObserver = null;
    this.coverObserver?.disconnect();
    this.coverObserver = null;
  }

  /** Scrolls to a card's Notes or Quotes once rendered, opening them where they are folded away. */
  scrollToAnnotations(kind: NotesKind): void {
    const section = kind === "notes" ? ".goko-detail-item-notes" : ".goko-detail-quotes";
    const attempt = (): void => {
      const host = this.inlineHost?.isConnected ? this.inlineHost : this.body;
      if (host === this.inlineHost && this.openNotes !== kind) this.showNotes?.(kind);
      const el =
        host.querySelector<HTMLElement>(section) ??
        (this.inlineNotesHost?.isConnected
          ? this.inlineNotesHost.querySelector<HTMLElement>(section)
          : null);
      el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    window.requestAnimationFrame(() => window.requestAnimationFrame(attempt));
  }

  /** The count, and a way out of the selection. */
  private paintHead(host: HTMLElement, models: TileModel[]): void {
    const head = host.createDiv({ cls: "goko-inspector-head" });
    head.createSpan({
      cls: "goko-inspector-count",
      text: selectionLabel(models.length),
    });
    this.clearButton(head);
  }

  private clearButton(head: HTMLElement): void {
    const clear = head.createEl("button", { cls: "goko-inspector-icon" });
    setIcon(clear, "x");
    clear.setAttribute("title", "Clear selection");
    clear.onclick = () => this.handlers.onClear();
  }

  /**
   * The picture, with what it is written over the corner.
   *
   * Reads the file the wall paints, so this costs a cached decode rather than
   * a fetch. A GIF plays here, as a video does, though on the wall it rests
   * on its still until the pointer is over it. A video has no still to show
   * unless it was given a poster, and shows its format chip alone rather
   * than a hole.
   */
  private paintPreview(host: HTMLElement, model: TileModel, bare = false): void {
    const frame = host.createDiv({ cls: "goko-inspector-frame" });

    if (model.kind === "video" && model.filePath) {
      this.paintVideo(frame, model, bare);
      return;
    }

    const preview = pictureOf(model);
    if (!preview) {
      // Auto-collapse preview block when the item has no cover image so notes sit near the top.
      frame.remove();
      return;
    }

    const image = frame.createEl("img", { cls: "goko-inspector-image" });
    const src = (tile: TileModel): string => {
      const held = pictureOf(tile);
      if (!held) return "";
      return held.remote ? held.path : this.handlers.resource(held.path);
    };
    image.src = preview.remote ? preview.path : this.handlers.resource(preview.path);
    image.decoding = "async";

    this.paintReel(frame, image, model, src);
  }

  /**
   * A video, playing, with the browser's own controls under it.
   *
   * Not on hover, as the wall is: picking one card is already the deliberate
   * act that hovering stands in for out there, and a panel you have to keep
   * the pointer inside to watch is a panel you cannot scrub. So it plays on
   * arrival and carries a timeline, which is the thing the wall cannot give
   * a clip and the reason to open one card at all.
   *
   * `bare` is the tablet table's picture: it plays like a GIF, silent and with
   * nothing drawn over it. iPadOS lays its controls across the whole picture
   * from the first frame, and there is no pointer to leave and clear them.
   * Setting the frame as the cover is in the row's More menu there.
   */
  private paintVideo(frame: HTMLElement, model: TileModel, bare: boolean): void {
    const video = frame.createEl("video", { cls: "goko-inspector-image goko-inspector-video" });
    video.autoplay = true;
    video.loop = true;
    video.playsInline = true;
    if (bare) video.muted = true;
    this.handlers.resumeVideo(video, model.filePath);
    video.src = model.remote ? model.filePath : this.handlers.resource(model.filePath);
    if (model.posterPath) video.poster = this.handlers.resource(model.posterPath);
    if (bare) return;

    video.controls = true;
    // Muting queues a volumechange that the listener below still receives,
    // as the event fires in a later task. It changes nothing: the handler
    // reads video.muted, the value set here, and a video starts muted only
    // while soundOn is already off. Starting with sound fires no event, a
    // new element being unmuted already. After that only the viewer's own
    // controls fire it: taking the element out of the page does not.
    video.muted = startsMuted(this.handlers.openMuted(), this.soundOn);
    video.addEventListener("volumechange", () => {
      if (video.isConnected) this.soundOn = !video.muted;
    });

    const grab = frame.createEl("button", { cls: "goko-inspector-grab" });
    setGlyph(grab.createSpan({ cls: "goko-bar-glyph" }), "image-plus", "image", "camera");
    attachTip(grab, "Set frame as cover");
    grab.setAttribute("aria-label", "Set frame as cover");
    grab.onclick = (event: MouseEvent) => {
      event.stopPropagation();
      this.grabFrame(video, model.id);
    };
  }

  /**
   * The frame showing right now, as the card's cover.
   *
   * A video's cover is whatever poster the archiver derived, which is the
   * first frame it could decode — often black, often a hand halfway into
   * shot. The one frame that says what the clip is, is the one you stopped
   * on, and by then you are already looking at it.
   */
  private grabFrame(video: HTMLVideoElement, id: string): void {
    if (!video.videoWidth || !video.videoHeight) return;
    const canvas = createEl("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;

    try {
      context.drawImage(video, 0, 0);
      // Throws rather than returning null on a canvas the video tainted,
      // which is what a file still being served from its origin does.
      canvas.toBlob(
        (blob) => {
          if (blob) this.handlers.onSetCoverFrame(id, blob);
        },
        "image/jpeg",
        0.92
      );
    } catch {
      new Notice(`${appName()}: this video will not give up a frame`);
    }
  }

  /**
   * Stepping through a post's other pictures, here as well as on the wall.
   *
   * The card scrubs under the pointer and the full screen has a reel, and
   * between them sat the one place that showed a stack as a single picture
   * and gave no hint there were sixteen more. The dots are the hint; the
   * sweep is the wall's own gesture, brought over unchanged so it is the
   * same thing being learnt once.
   *
   * A click steps one frame on, because a sweep needs a pointer and this
   * panel is a sheet on a phone. There a finger can also swipe through them,
   * either way, as it does in the full screen.
   */
  private paintReel(
    frame: HTMLElement,
    image: HTMLImageElement,
    model: TileModel,
    src: (tile: TileModel) => string
  ): void {
    const reel = this.handlers.reelFor(model).filter((tile) => pictureOf(tile) !== null);
    if (reel.length < 2) return;

    frame.addClass("is-reel");
    const dots = frame.createDiv({ cls: "goko-dots" });
    const marks = reel.map((_tile, i) =>
      dots.createSpan({ cls: i === 0 ? "goko-dot-step is-on" : "goko-dot-step" })
    );

    // Where the frame returns to when the mouse leaves: the cover, which is
    // what the wall shows and so what this panel is understood to be about.
    let shown = 0;
    const show = (index: number): void => {
      const next = Math.max(0, Math.min(reel.length - 1, index));
      if (next === shown) return;
      shown = next;
      const href = src(reel[next]);
      if (href) image.src = href;
      marks.forEach((mark, i) => mark.toggleClass("is-on", i === next));
    };

    frame.addEventListener("pointermove", (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const box = frame.getBoundingClientRect();
      show(segmentIndex(event.clientX - box.left, box.width, reel.length));
    });
    // Only a mouse leaves. A finger is reported as leaving each time it lifts,
    // and going back to the cover then kept every tap on the second picture.
    frame.addEventListener("pointerleave", (event: PointerEvent) => {
      if (event.pointerType === "mouse") show(0);
    });
    frame.addEventListener("click", () => show(stepIndex(shown, reel.length, 1)));
    this.installReelSwipe(frame, (direction) => show(stepIndex(shown, reel.length, direction)));
  }

  /**
   * A sideways swipe over the picture, one step for each.
   *
   * Touch events for the reason SidewaysPan gives: WebKit cancels the pointer
   * of a drag that is off level. A drag that starts up or down is let go of
   * at once and scrolls the panel as it would anywhere else on it.
   */
  private installReelSwipe(frame: HTMLElement, step: (direction: -1 | 1) => void): void {
    ignoreSwipe(frame);
    let start: { x: number; y: number } | null = null;
    let sideways = false;
    const travel = (from: { x: number; y: number }, event: TouchEvent): [number, number] => {
      const touch = event.changedTouches[0];
      return [touch.clientX - from.x, touch.clientY - from.y];
    };

    frame.addEventListener(
      "touchstart",
      (event: TouchEvent) => {
        // The table pans sideways under a finger too, and here the swipe is
        // the picture's. The sheet on a phone still has to hear the touch,
        // since a swipe down puts it away.
        if (this.inline) event.stopPropagation();
        const touch = event.touches[0];
        start = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
        sideways = false;
      },
      { passive: true }
    );
    frame.addEventListener(
      "touchmove",
      (event: TouchEvent) => {
        if (!start) return;
        if (!sideways) {
          const axis = dragAxis(...travel(start, event));
          if (axis === null) return;
          if (axis === "vertical" || !event.cancelable) {
            start = null;
            return;
          }
          sideways = true;
        }
        if (event.cancelable) event.preventDefault();
      },
      { passive: false }
    );
    frame.addEventListener(
      "touchend",
      (event: TouchEvent) => {
        if (!start || !sideways) return;
        // A drag is not also a tap, which would step a second time.
        if (event.cancelable) event.preventDefault();
        const direction = swipeDirection(...travel(start, event));
        start = null;
        if (direction !== null) step(direction);
      },
      { passive: false }
    );
    frame.addEventListener("touchcancel", () => {
      start = null;
    });
  }

  /**
   * One big Open button, then the two smaller ways of opening, then Delete
   * and More as a quiet pair at the foot.
   *
   * Most taps on a card are Open, so Open is the one large target and the
   * rest are smaller: Open in browser under an app-first Open, and Read, the
   * way into Obsidian's reader, on a desktop only. Everything else lives in
   * More, which is also where the wall's context menu already keeps it. Which
   * buttons show, and what the big one is, is decided in core/detail-actions.
   */
  private paintBar(host: HTMLElement, model: TileModel): void {
    const plan = this.actionPlan(model);
    const bar = host.createDiv({ cls: "goko-inspector-bar" });

    const button = (
      parent: HTMLElement,
      cls: string,
      icon: string,
      label: string,
      run?: (event: MouseEvent) => void,
      tip = label
    ): HTMLButtonElement => {
      const element = parent.createEl("button", { cls: `goko-inspector-btn ${cls}` });
      setIcon(element.createSpan({ cls: "goko-inspector-btn-glyph" }), icon);
      element.createSpan({ cls: "goko-inspector-btn-label", text: label });
      attachTip(element, tip);
      element.setAttribute("aria-label", tip);
      if (run) element.onclick = (event: MouseEvent) => run(event);
      return element;
    };

    const openBrowser = (external: boolean): void =>
      this.handlers.onOpenBrowser?.(model.id, external);

    const { primary } = plan;
    if (primary.kind === "app") {
      button(bar, "is-primary", "external-link", primary.label, () =>
        openInApp(primary.app.address, model.record.source ?? "", host.win)
      );
    } else if (primary.kind === "browser") {
      button(
        bar,
        "is-primary",
        "globe",
        primary.label,
        (event) =>
          openBrowser(primary.external || event.metaKey || event.ctrlKey || event.altKey),
        primary.external ? primary.label : `${primary.label} (⌘/Alt+click for default browser)`
      );
    } else {
      button(bar, "is-primary", "book-open", primary.label, () => {
        if (this.handlers.onReadInObsidian) this.handlers.onReadInObsidian(model.id);
        else this.handlers.onOpen(model.id);
      });
    }

    if (plan.browser) {
      button(bar, "is-secondary", "globe", "Open in browser", () => openBrowser(true));
    }
    if (plan.read) {
      button(
        bar,
        "is-secondary",
        "book-open",
        "Read",
        () => {
          if (this.handlers.onReadInObsidian) this.handlers.onReadInObsidian(model.id);
          else this.handlers.onOpen(model.id);
        },
        "Open in Reader Mode"
      );
    }

    const foot = bar.createDiv({ cls: "goko-inspector-foot" });
    button(foot, "is-quiet is-destructive", "trash-2", "Delete", () => this.handlers.onDelete([model.id]));
    // Anchored to its own button, so a tap and a keyboard press land in the
    // same place rather than wherever the pointer happened to be.
    const more = button(foot, "is-quiet", "more-horizontal", "More");
    opensMenu(more, () => {
      const rect = more.getBoundingClientRect();
      this.showMore(model, rect.left, rect.bottom + 4);
    });
  }

  private actionFacts(model: TileModel): ActionFacts {
    const rec = model.record;
    const host = domainOf(rec.source ?? "");
    const inVault = this.handlers.inVault(model);
    return {
      tier: paneTier(this.container.getBoundingClientRect().width),
      source: rec.source ?? "",
      inVault,
      hasOffline: (rec.properties.offline ?? []).includes("true") || rec.excerpt.length >= 400,
      readerModeOptedIn: host ? (this.handlers.isReaderModeForDomain?.(host) ?? false) : false,
      hasFile: Boolean(model.filePath) && !model.remote,
      canReveal: systemAvailable(),
      // An EPUB's picture is its cover, and what there is to open is the book.
      pictures: inVault ? 0 : savedPictures(model, this.handlers.reelFor(model)),
    };
  }

  /** What this card can do here, decided in core/detail-actions. */
  private actionPlan(model: TileModel): ActionPlan {
    return planDetailActions(this.actionFacts(model));
  }

  /** Opens the More menu for the selected tablet row, including Delete behind a rule. */
  showInlineMore(model: TileModel, x: number, y: number): void {
    this.showMore(model, x, y, true);
  }

  /** The rows core/detail-actions keeps out of the big buttons. */
  private showMore(model: TileModel, x: number, y: number, includeDelete = false): void {
    const video =
      includeDelete && this.inlineModelId === model.id
        ? (this.inlineHost?.querySelector<HTMLVideoElement>(".goko-inspector-video") ?? null)
        : null;
    const rows: MoreRow[] = includeDelete
      ? planInlineRowMore(this.actionFacts(model), video !== null)
      : this.actionPlan(model).more;

    const menu = new Menu();
    if (video) {
      // Held still while the menu is up, so the frame that is set is the one on
      // screen when it was opened.
      video.pause();
      menu.onHide(() => void video.play().catch(() => undefined));
    }
    for (const row of rows) {
      if (row.separatorBefore) menu.addSeparator();
      menu.addItem((item) => {
        item.setTitle(row.label).setIcon(row.icon);
        if (row.checked !== undefined) item.setChecked(row.checked);
        if (row.destructive) item.setWarning(true);
        item.onClick(() => {
          if (row.id === "reader-mode" && row.host) {
            this.handlers.onToggleReaderMode?.(row.host);
            this.render();
          } else if (row.id === "offline") {
            this.handlers.onSaveOfflineCopy?.(model.id);
          } else if (row.id === "pictures") {
            this.handlers.onOpen(model.id);
          } else if (row.id === "properties") {
            this.handlers.onEditProperty([model.id], null, x, y);
          } else if (row.id === "browser") {
            this.handlers.onOpenBrowser?.(model.id, true);
          } else if (row.id === "cover" && video) {
            this.grabFrame(video, model.id);
          } else if (row.id === "move") {
            this.handlers.onMoveToGrid([model.id], x, y);
          } else if (row.id === "note") {
            this.handlers.onOpenNote(model.id);
          } else if (row.id === "file") {
            this.handlers.onReveal(model.id);
          } else if (row.id === "delete") {
            this.handlers.onDelete([model.id]);
          }
        });
      });
    }
    menu.showAtPosition({ x, y });
  }

  /**
   * The Status row of the tablet's table block and wall inspector: three pills,
   * `Seen`, the progress pill and `Reference`, with the 4 pt Reading bar under
   * them whenever the progress pill is lit.
   *
   * The middle pill says where the item is on the progress scale (Unread,
   * Reading 45%, Done). Tapping a pill that is not lit selects it; tapping the
   * lit one clears the status. What each tap saves is `statusPillTap`.
   *
   * `laneWidth` is the width of the lane the row sits in. A narrow lane writes
   * `Ref.` for `Reference`; the pill's tooltip and its spoken name keep the long
   * words.
   */
  private paintInlineReading(host: HTMLElement, model: TileModel, laneWidth: number): void {
    const status = readStatus(model.record, model.kind, model.isDocument);
    const progress = readProgress(model.record, status);
    const saved = savedProgress(model.record);
    // The bar goes in the value column with the pills, so the two line up.
    const box = detailRow(host, "circle-check", "Status");
    const trackWrap = box.createDiv({ cls: "goko-row-reading-track-wrap" });
    const pillRow = trackWrap.createDiv({
      cls: isNarrowLane(laneWidth) ? "goko-row-pills is-narrow" : "goko-row-pills",
    });
    const words = statusPillWords(laneWidth);
    const choices: Array<{ id: StatusPill; label: string; full: string; active: boolean }> = [
      { id: "seen", label: words.seen, full: "Seen", active: status === "seen" },
      {
        id: "progress",
        label: progressPillLabel(progress),
        full: progressPillName(progress),
        active: showsInlineReadingBar(status),
      },
      { id: "reference", label: words.reference, full: "Reference", active: status === "reference" },
    ];
    for (const c of choices) {
      const btn = pillRow.createEl("button", {
        cls: `goko-row-status-pill${c.active ? " is-active" : ""}`,
        attr: {
          type: "button",
          "aria-pressed": String(c.active),
          title: c.full,
          "aria-label": c.full,
          "data-status": c.id,
        },
      });
      // The label clips, not the button: the button's ::after is its 44 pt tap
      // area, and overflow on the button would cut that down to its 24 pt.
      btn.createSpan({ cls: "goko-row-status-pill-label", text: c.label });
      btn.onclick = () => {
        const next = statusPillTap(status, c.id, saved);
        this.handlers.onSetReading?.(model.id, next.status, next.progress);
      };
    }

    if (showsInlineReadingBar(status)) {
      // The pill and the handle read the same number: a note that says
      // `unread` with `progress: 45` shows "Reading 45%" and 45%, not 0%.
      this.paintInlineSlider(trackWrap, model, progress);
    }
  }

  /**
   * The Reading bar with a handle to drag, for a tablet that has no side panel.
   *
   * Dragging sets how far through the item the person is; letting go saves it.
   * The same rules as the panel's slider: steps of five, 0 is unread and 100
   * is done. The bar stays 4 pt; the handle and a 44 pt tap area are what a
   * finger grabs.
   */
  private paintInlineSlider(host: HTMLElement, model: TileModel, progress: number): void {
    const slider = host.createDiv({
      cls: "goko-row-slider",
      attr: {
        role: "slider",
        tabindex: "0",
        "aria-label": "Reading progress",
        "aria-valuemin": "0",
        "aria-valuemax": "100",
      },
    });
    ignoreSwipe(slider);
    const bar = slider.createDiv({ cls: "goko-row-progress" });
    const fill = bar.createDiv({ cls: "goko-row-progress-fill" });
    const handle = slider.createDiv({ cls: "goko-row-slider-handle" });

    let current = progress;
    const paint = (value: number): void => {
      current = value;
      const run = `(100% - ${READING_HANDLE}px)`;
      slider.setAttribute("aria-valuenow", String(value));
      slider.setAttribute("title", `${value}%`);
      handle.style.left = `calc(${value / 100} * ${run})`;
      fill.style.width = value === 0 ? "0px" : `calc(${value / 100} * ${run} + ${READING_HANDLE / 2}px)`;
    };
    paint(progress);

    const commit = (value: number): void => {
      this.handlers.onSetReading?.(model.id, statusForProgress(value), value);
    };

    // A finger on the handle has the handle: whichever way it strays, the page
    // under it stays put. The stylesheet says so too; this holds it on a
    // WebKit that has already begun to ask.
    handle.addEventListener(
      "touchmove",
      (e: TouchEvent) => {
        if (e.cancelable) e.preventDefault();
      },
      { passive: false }
    );

    slider.onpointerdown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const doc = slider.doc;
      // Taken by its handle it moves from where it is, not to the fingertip:
      // the handle is small and a finger lands beside its middle.
      const grabbed = e.target === handle;
      const box = handle.getBoundingClientRect();
      const off = grabbed ? e.clientX - (box.left + box.width / 2) : 0;
      const at = (clientX: number): number => {
        const rect = slider.getBoundingClientRect();
        return progressFromPointer(clientX - off, rect.left, rect.width);
      };
      const before = current;
      slider.addClass("is-dragging");
      if (!grabbed) paint(at(e.clientX));
      // The block can be rebuilt under a finger (a refresh, a finished download);
      // a slider that is gone measures as zero wide and would read as 0%.
      const onMove = (ev: PointerEvent): void => {
        if (slider.isConnected) paint(at(ev.clientX));
      };
      const stop = (): void => {
        doc.removeEventListener("pointermove", onMove, true);
        doc.removeEventListener("pointerup", onUp, true);
        doc.removeEventListener("pointercancel", onCancel, true);
        slider.removeClass("is-dragging");
      };
      const onUp = (): void => {
        stop();
        if (slider.isConnected && !(grabbed && current === before)) commit(current);
      };
      // The browser took the touch for a vertical scroll: nothing was meant.
      const onCancel = (): void => {
        stop();
        if (slider.isConnected) paint(before);
      };
      doc.addEventListener("pointermove", onMove, true);
      doc.addEventListener("pointerup", onUp, true);
      doc.addEventListener("pointercancel", onCancel, true);
    };

    slider.onkeydown = (e: KeyboardEvent) => {
      const step = e.key === "ArrowRight" || e.key === "ArrowUp" ? 5 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -5 : 0;
      if (step === 0) return;
      e.preventDefault();
      paint(Math.max(0, Math.min(100, current + step)));
      commit(current);
    };
  }

  /** Optional Status pills (Unread / Reading / Seen / Done / Reference) + conditional progress slider. */
  private paintReading(host: HTMLElement, model: TileModel): void {
    const status = readStatus(model.record, model.kind, model.isDocument);
    const progress = readProgress(model.record, status);
    const box = host.createDiv({ cls: "hub-inspector-reading" });
    box.createDiv({ cls: "hub-inspector-section-label", text: "Status" });

    const pillRow = box.createDiv({ cls: "hub-inspector-pills" });
    const choices: Array<{ id: ReadingStatus; label: string; shortLabel?: string }> = [
      { id: "unread", label: "Unread" },
      { id: "reading", label: "Reading" },
      { id: "seen", label: "Seen" },
      { id: "done", label: "Done" },
      { id: "reference", label: "Reference", shortLabel: "Ref." },
    ];
    let refBtn: HTMLButtonElement | null = null;
    for (const c of choices) {
      const active = status === c.id;
      const btn = pillRow.createEl("button", {
        cls: `hub-inspector-pill${active ? " is-active" : ""}`,
        text: c.label,
        attr: { "aria-pressed": String(active), title: c.label, "data-status": c.id },
      });
      if (c.id === "reference") refBtn = btn;
      btn.onclick = () => {
        // Clicking the active status pill deselects it back to no status.
        if (active) {
          this.handlers.onSetReading?.(model.id, "none", 0);
          return;
        }
        const nextPct =
          c.id === "done"
            ? 100
            : c.id === "reading"
              ? Math.max(progress, 10)
              : 0;
        this.handlers.onSetReading?.(model.id, c.id, nextPct);
      };
    }

    if (refBtn) {
      const targetRef = refBtn;
      const syncRefLabel = (): void => {
        const available = pillRow.clientWidth || Math.max(0, this.width - 48);
        // Five pills with full "Reference" need ~310px; below that shorten to "Ref." so all 5 stay on one row.
        targetRef.setText(available < 312 ? "Ref." : "Reference");
      };
      syncRefLabel();
      if (typeof ResizeObserver !== "undefined") {
        this.pillObserver?.disconnect();
        this.pillObserver = new ResizeObserver(syncRefLabel);
        this.pillObserver.observe(pillRow);
      }
    }

    if (hasProgressBar(status)) {
      const detailed = Boolean(this.handlers.showDetailedProgress?.());
      const sliderWrap = box.createDiv({ cls: "hub-inspector-progress" });
      let readout: HTMLElement | null = null;
      if (detailed) {
        const head = sliderWrap.createDiv({ cls: "hub-inspector-progress-head" });
        head.createSpan({ text: "Progress" });
        readout = head.createSpan({ cls: "hub-inspector-progress-pct", text: `${progress}%` });
      }

      const track = sliderWrap.createDiv({
        cls: "hub-progress-slider",
        attr: {
          role: "slider",
          tabindex: "0",
          "aria-label": "Reading progress",
          "aria-valuemin": "0",
          "aria-valuemax": "100",
          "aria-valuenow": String(progress),
          "data-status": status,
          title: `${progress}%`,
        },
      });
      ignoreSwipe(track);
      const fill = track.createDiv({ cls: "hub-progress-slider-fill" });
      const thumb = track.createDiv({ cls: "hub-progress-slider-thumb" });

      let currentVal = progress;
      const paintVal = (val: number): void => {
        currentVal = Math.max(0, Math.min(100, Math.round(val / 5) * 5));
        const frac = currentVal / 100;
        readout?.setText(`${currentVal}%`);
        track.setAttribute("aria-valuenow", String(currentVal));
        track.setAttribute("title", `${currentVal}%`);
        thumb.style.left = `calc(${frac} * (100% - 14px))`;
        fill.style.width =
          currentVal === 0 ? "0px" : `calc(${frac} * (100% - 14px) + 14px)`;
      };
      paintVal(progress);

      const valueFromPointer = (clientX: number): number => {
        const rect = track.getBoundingClientRect();
        if (rect.width <= 14) return 0;
        const raw = ((clientX - rect.left - 7) / (rect.width - 14)) * 100;
        return Math.max(0, Math.min(100, Math.round(raw / 5) * 5));
      };

      const commitVal = (val: number): void => {
        const nextSt: ReadingStatus = val >= 100 ? "done" : val > 0 ? "reading" : "unread";
        this.handlers.onSetReading?.(model.id, nextSt, val);
      };

      track.onpointerdown = (e: PointerEvent) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const doc = track.doc;
        track.addClass("is-dragging");
        paintVal(valueFromPointer(e.clientX));

        const onMove = (ev: PointerEvent): void => {
          paintVal(valueFromPointer(ev.clientX));
        };
        const onUp = (): void => {
          doc.removeEventListener("pointermove", onMove, true);
          doc.removeEventListener("pointerup", onUp, true);
          doc.removeEventListener("pointercancel", onUp, true);
          track.removeClass("is-dragging");
          commitVal(currentVal);
        };
        doc.addEventListener("pointermove", onMove, true);
        doc.addEventListener("pointerup", onUp, true);
        doc.addEventListener("pointercancel", onUp, true);
      };

      track.onkeydown = (e: KeyboardEvent) => {
        if (e.key === "ArrowRight" || e.key === "ArrowUp") {
          e.preventDefault();
          paintVal(currentVal + 5);
          commitVal(currentVal);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
          e.preventDefault();
          paintVal(currentVal - 5);
          commitVal(currentVal);
        }
      };
    }
  }

  /**
   * Where these cards live, as two buttons rather than as chips.
   *
   * A grid and a folder are one value each and a move, not a set and a tick,
   * so the picker they open is the wall's move menu rather than a property's.
   */
  private paintPlace(host: HTMLElement, models: TileModel[], shown?: string): void {
    const ids = models.map((model) => model.id);
    const places = new Set(
      models.map((model) => {
        const g = model.record.grid || "";
        const f = model.record.folder || "";
        if (g && f) return `${g} / ${f}`;
        return g || f || "";
      })
    );

    const block = host.createDiv({ cls: "goko-detail-field is-editable" });
    // With `shown` the text is given and an icon stands in for the label.
    if (shown === undefined) block.createDiv({ cls: "goko-detail-label", text: "Category" });
    const chips = block.createDiv({ cls: "goko-detail-chips" });
    const text =
      shown ?? (places.size > 1 ? "Mixed" : [...places][0] || this.handlers.homeName());
    // `goko-detail-place` lets the tablet's inline blocks draw the value as plain
    // text while the desktop panel and the phone sheet keep their chip.
    const chip = chips.createEl("button", { cls: "goko-detail-chip goko-detail-place" });
    chipLabel(chip, text);
    // With the label gone the button is all that names the field.
    if (shown !== undefined) chip.setAttribute("aria-label", `Category: ${text}`);
    opensMenu(chip, () => {
      const rect = chip.getBoundingClientRect();
      this.handlers.onMoveToGrid(ids, rect.left, rect.bottom + 4);
    });
  }

  /**
   * What the file is, folded away.
   *
   * These rows were pulled out of the detail panel once because a designer's
   * card is about the picture and not about the file. That is still true of
   * the card; it is not true of the moment you need to know whether this is
   * big enough to use.
   */
  private paintFacts(host: HTMLElement, model: TileModel): void {
    const facts = fileFacts(model, this.handlers.bytesOf(model));
    if (facts.length === 0) return;

    const fold = host.createEl("details", { cls: "goko-inspector-fold" });
    fold.open = this.unfolded.has("facts");
    const summary = fold.createEl("summary", { cls: "goko-inspector-summary" });
    summary.createSpan({ text: "Details" });
    fold.ontoggle = () => {
      if (fold.open) this.unfolded.add("facts");
      else this.unfolded.delete("facts");
    };

    const table = fold.createDiv({ cls: "goko-inspector-facts" });
    for (const fact of facts) {
      const line = table.createDiv({ cls: "goko-inspector-fact" });
      line.createSpan({ cls: "goko-inspector-fact-label", text: fact.label });
      line.createSpan({ cls: "goko-inspector-fact-value", text: fact.value });
    }
  }

  destroy(): void {
    this.soundOn = false;
    this.pillObserver?.disconnect();
    this.pillObserver = null;
    if (this.frame) window.cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.root.remove();
    // The wall keeps the width back, in case the pane outlives this panel.
    this.container.setCssProps({ "--goko-inspector-w": "0px" });
  }

  private installResize(): void {
    let from = 0;
    let start = 0;

    const move = (event: PointerEvent): void => {
      // The handle is on the panel's left edge, so travel to the left widens
      // it: the sign is the mirror of the rail's, not a different rule.
      const next = clampInspectorWidth(start + (from - event.clientX));
      this.width = next;
      this.root.style.width = `${next}px`;
      this.container.style.setProperty("--goko-inspector-w", `${next}px`);
      this.handlers.onLayout?.();
    };
    const up = (): void => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      this.container.doc.body.removeClass("goko-resizing");
      this.handlers.onResize(this.width);
    };

    this.handle.addEventListener("pointerdown", (event: PointerEvent) => {
      event.preventDefault();
      event.stopPropagation();
      from = event.clientX;
      start = this.width;
      this.container.doc.body.addClass("goko-resizing");
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    });

    // Double-click resets, which is the only way back from a width dragged to
    // an extreme without dragging it back by hand.
    this.handle.addEventListener("dblclick", (event) => {
      event.stopPropagation();
      this.setWidth((INSPECTOR_MIN + INSPECTOR_MAX) / 2);
      this.handlers.onResize(this.width);
    });
  }
}
