import { holdWhilePressed } from "./press-hold";
import { appName } from "./core/app-name";
import { bottomInset } from "./core/insets";
import { Menu, Platform, setIcon } from "obsidian";
import { DRAG_TYPE, NOTE_LINK_DRAG_TYPE } from "./core/drag";
import { BARS_HIDE_AFTER, barsAtRest, stepBarScroll } from "./core/bar-scroll";
import type { LiftPoint } from "./core/lift";
import { LiftGesture, LiftGhost, paintLiftPill, swallowLiftClicks } from "./lift-gesture";
import type { DensityStage } from "./core/density";
import type { WallOrder } from "./core/order";
import type { SidebarMode } from "./core/sidebar";
import type { LayoutTier } from "./core/tier";
import type { ViewMode } from "./core/spaces";
import { openChoice } from "./core/open-choice";
import type { OpenChoice } from "./core/open-choice";
import { matchesScanFolders } from "./core/note-links";
import type { NoteLinkEntry } from "./core/note-links";
import { nextStatus, readStatus } from "./core/reading";
import type { ReadingStatus } from "./core/reading";
import {
  ALL_TABLE_COLUMN_DEFS,
  DEFAULT_COLUMN_ORDER,
  DEFAULT_TABLE_COLUMNS,
  TABLE_COLUMN_DEFS,
  filterByReadingStatus,
  listRowFacts,
  normalizeColumnOrder,
  readingCounts,
  reorderColumn,
  sortTableRows,
  toTableRow,
  visibleTableColumns,
} from "./core/table";
import type {
  ReadingFilter,
  TableColumnId,
  TableOptionalColumn,
  TableRowView,
  TableSortColumn,
  TableSortDirection,
} from "./core/table";
import type { TileModel } from "./core/tile";
import { nativeAppFor, planInlineOpen } from "./core/detail-actions";
import { openInApp } from "./core/system";
import {
  TABLET_OPEN_ROW_HEIGHT,
  coveredCells,
  pinsInlineBlock,
  showsInlineBlock,
  retapClosesRow,
  revealOpened,
  TAPPED_KEPT,
  showsRowMore,
} from "./core/inline-block";
import { inlineBlockWidth } from "./core/inline-layout";
import {
  SEARCH_PLACEHOLDER_FULL,
  SEARCH_PLACEHOLDER_MIN,
  SEARCH_PLACEHOLDER_SHORT,
  pickSearchPlaceholder,
} from "./core/search-field";
import {
  blockPinnedTop,
  blockSlotTop,
  computeVirtualWindow,
  contentRowsHeight,
  rowOffsetOf,
} from "./core/virtual-window";
import type { VirtualBlock } from "./core/virtual-window";
import { InlineInspector } from "./inline-inspector";
import { opensMenu } from "./menu-button";
import { SidewaysPan } from "./sideways-pan";
import { ignoreSwipe } from "./tier";
import { COPY, PLAY_LABELS } from "./core/settings-copy";

/** How narrow the window must be before the table is a list on any device. */
const NARROW_WINDOW = 680;

/** A list row at the usual text size; the real one is measured once it is drawn. */
const LIST_ROW_HEIGHT = 60;
/** Whether a click on a row landed where its checkbox is. A list row takes it for the box. */
function onRowCheck(event: MouseEvent): boolean {
  return (event.target as HTMLElement).closest(".hub-col-check") !== null;
}

/** How long after a tap in the list the open details growing still scrolls them into view. */
const COVER_LANDS_MS = 600;
/** Long enough for a smooth scroll to end. */
const BARS_PASS_MS = 700;

/** How narrow it must be before the columns share that width instead of scrolling. */
const NARROW_TABLE_PANE = 640;

/** The orders the links found in notes can stand in. */
type NotesSort = "recent" | "refs" | "title" | "source" | "note";

interface VirtualTableState {
  tbody: HTMLElement;
  total: number;
  colSpan: number;
  rowHeight: number;
  start: number;
  end: number;
  paintAt: (index: number, tbody: HTMLElement) => void;
}

export interface TableViewHandlers {
  onSelect: (ids: string[]) => void;
  /** A row's note or quote count was tapped: show that kind in the details. */
  onOpenAnnotations?: (id: string, kind: "notes" | "quotes") => void;
  /** Whether the item is a document read in the vault, link or no link. */
  inVault: (model: TileModel) => boolean;
  onOpen: (model: TileModel, opts?: { preferMarkdown?: boolean; externalBrowser?: boolean }) => void;
  /** Which layout this pane is: a phone's, a tablet's or a desktop's, so
   * a plain open knows where it goes. Read per gesture, like the view reads
   * it, because a rotation or a split changes it mid-session. */
  getLayoutTier: () => LayoutTier;
  onCycleStatus: (id: string, next: ReadingStatus) => void;
  onContextMenu: (ids: string[], x: number, y: number) => void;
  onSwitchMode: (mode: ViewMode) => void;
  onClipClipboard: () => void;
  onSearch: (query: string) => void;
  onOpenNoteLinkUrl: (url: string, external?: boolean) => void;
  onJumpToNote: (notePath: string, line: number) => void;
  onSaveNoteLink: (url: string) => void;
  onNoteLinksContextMenu?: (entries: NoteLinkEntry[], x: number, y: number) => void;
  getArchivedNoteLinks?: () => string[];
  getPendingNoteLinks?: () => ReadonlySet<string>;
  onArchiveNoteLinks?: (urls: string[]) => void;
  onUnarchiveNoteLinks?: (urls: string[]) => void;
  onSelectSavedClipping: (clippingPath: string) => void;
  onRefreshNotes: () => void;
  getScanFolders: () => string[];
  onSetScanFolders: (folders: string[]) => void;
  getVaultFolders: () => string[];
  getTableColumns: () => TableOptionalColumn[];
  onSetTableColumns: (columns: TableOptionalColumn[]) => void;
  getTableColumnOrder: () => TableColumnId[];
  onSetTableColumnOrder: (order: TableColumnId[]) => void;
  getTableColumnWidths: () => Partial<Record<TableColumnId, number>>;
  onSetTableColumnWidths: (widths: Partial<Record<TableColumnId, number>>) => void;
  getShowDetailedProgress?: () => boolean;
  onSetShowDetailedProgress?: (show: boolean) => void;
  getShowStatusFilters?: () => boolean;
  onSetShowStatusFilters?: (show: boolean) => void;
  getWallDisplay?: () => {
    title: boolean;
    tags: boolean;
    category: boolean;
    groupSubfolders: boolean;
    autoplayVideo: boolean;
    tileSize: DensityStage;
    order: WallOrder;
  };
  onSetWallDisplay?: (next: {
    title: boolean;
    tags: boolean;
    category: boolean;
    groupSubfolders: boolean;
    autoplayVideo: boolean;
    tileSize: DensityStage;
    order: WallOrder;
  }) => void;
  onOpenFilterMenu?: (x: number, y: number, anchor?: HTMLElement) => void;
  onClearAllFilters?: () => void;
  onOpenFromNotes?: () => void;
  onOpenGuide?: () => void;
  getSidebarMode?: () => SidebarMode;
  onCycleSidebar?: () => void;
  /** The height of the bars that lie over the wall, on touch. */
  onBarsHeight?: (px: number) => void;
  onOpenMoreMenu?: (x: number, y: number) => void;
  getActiveFilterCount?: () => number;
  onReadingFilterChanged?: (filter: ReadingFilter) => void;
  onBulkMove?: (ids: string[], x: number, y: number) => void;
  onBulkTag?: (ids: string[]) => void;
  onBulkStatus?: (ids: string[], x: number, y: number) => void;
  onBulkDelete?: (ids: string[]) => void;
  onBulkAddNoteLinks?: (urls: string[], x: number, y: number) => void;
  onWallSelectionMode?: (enabled: boolean) => void;
  onWallSelectAll?: () => void;
  onWallClearSelection?: () => void;
  getWallSelectedIds?: () => string[];
  onDragLifted?: (lifted: boolean) => void;
  /** A row carried by a finger is over the rail, or is not. */
  onLiftOver?: (point: LiftPoint) => boolean;
  /** The same reading at the release: answers whether the rail took the drop. */
  onLiftDrop?: (ids: string[], point: LiftPoint) => boolean;
  /** The Inspector is switched off in the view's menu, so no block either. */
  getInspectorHidden?: () => boolean;
  /** The block is gone, so whatever drew into it should forget it. */
  onInlineRelease?: () => void;
  /** Opens the More menu anchored to the selected tablet row's More button. */
  onInlineMore?: (model: TileModel, x: number, y: number) => void;
}

/**
 * Zotero-style compact 5-column table view that sits inside GokoView alongside
 * the masonry wall, sharing the same left rail, right inspector, search, and filters.
 * Also renders the virtual "From Notes" feed of external links pasted in daily notes.
 */
export class HubTableView {
  readonly root: HTMLElement;
  private toolbar: HTMLElement;
  private sidebarToggleBtn: HTMLButtonElement | null = null;
  private headingEl: HTMLElement;
  private countEl: HTMLElement;
  private statusBar: HTMLElement;
  private renderStatusBar: () => void;
  private searchInput: HTMLInputElement;
  /** Beside the search on a phone: the buttons that end the status bar elsewhere. */
  private toolsEl: HTMLElement;
  private tableSegBtn: HTMLButtonElement;
  private wallSegBtn: HTMLButtonElement;
  private scroller: HTMLElement;
  private navObserver: ResizeObserver | null = null;
  /** On touch the bars lie over the list and slide away as it scrolls down. */
  private readonly slidingBars = Platform.isMobile;
  private barScroll = barsAtRest();
  /** Until when a scroll of our own takes the bars with it. */
  private barsPassBy = 0;
  private sidewaysPan: SidewaysPan | null = null;
  /** How far down the list starts, to clear the bars over it; 0 with a mouse. */
  private barsInset = 0;
  /** The item whose details were last brought into view, so a repaint does not scroll again. */
  private revealedId = "";
  /** When that was, or when the list was last tapped since. */
  private revealedAt = 0;
  /** How far down the list that tap was. */
  private tappedAt = 0;
  private layoutMode: "table" | "wall" = "table";
  private viewMode: ViewMode = "table";
  private layoutInitialized = false;
  private bodyDirty = true;

  private models: TileModel[] = [];
  private noteLinks: NoteLinkEntry[] = [];
  private mode: "clippings" | "notes" = "clippings";
  private selectedIds: Set<string> = new Set();
  private selectionMode = false;
  private selectedNoteUrls: Set<string> = new Set();
  private notesSelectionMode = false;
  private lastNoteAnchorUrl: string | null = null;
  /**
   * A row picked up by a finger. The table's own way of moving one on a touch
   * screen, since iPadOS starts no HTML5 drag from one: hold a row, carry it
   * to a row in the rail, let go.
   */
  private liftGesture: LiftGesture | null = null;
  private liftGhost: LiftGhost | null = null;
  /** Eats the click a lifted row's finger leaves behind (see lift-gesture.ts). */
  private armClickSwallow: () => void = () => {};
  private visibleNoteUrls: string[] = [];
  private visibleNoteByUrl = new Map<string, NoteLinkEntry>();
  private notesSortCol: NotesSort = "recent";
  private notesSortDir: "asc" | "desc" = "desc";
  private notesColWidths: Partial<Record<"link" | "source" | "note", number>> = {};
  private wallSelectionMode = false;
  private wallSelectedCount = 0;
  private wallTotalCount = 0;
  private lastAnchorId: string | null = null;
  private visibleIds: string[] = [];
  private sortCol: TableSortColumn = "created";
  private sortDir: TableSortDirection = "desc";
  private readingFilter: ReadingFilter = "all";
  private notesFilter: "unsaved" | "all" | "archived" = "unsaved";
  private searchQuery = "";
  private shown = false;
  private filterPopover: HTMLElement | null = null;
  private filterButtonEl: HTMLElement | null = null;
  private notesUnsavedPillEl: HTMLElement | null = null;
  private notesAllPillEl: HTMLElement | null = null;
  private notesArchiveBtnEl: HTMLElement | null = null;
  private colsPopover: HTMLElement | null = null;
  private colsCleanup: (() => void) | null = null;
  private virtualState: VirtualTableState | null = null;
  private virtualFrame = 0;
  private lastNoteLinksRef: NoteLinkEntry[] | null = null;
  private lastNoteStateSig = "";
  private refitTableWidth: (() => void) | null = null;
  private isDraggingCol = false;
  private lastRootW = 0;
  /**
   * The inspector, when it stands in the table rather than beside it.
   *
   * The view decides that (it is the one place that knows the tier and which
   * surface is on screen) and hands the paint over; everything about where
   * the block goes is the table's, because the table is what knows its rows.
   */
  private inline: InlineInspector | null = null;
  private inlinePaint: ((host: HTMLElement, model: TileModel) => void) | null = null;
  /** The block the virtual offsets are counting for, or none. */
  private inlineBlock: VirtualBlock | null = null;
  /** The sticky header's height, which every scroll-box top is measured under. */
  private inlineHead = 0;
  /** The Open button and More button pinned to the right edge of the selected tablet row. */
  private rowBar: HTMLElement | null = null;
  /** What the hidden-cell pass last measured, so a vertical scroll step skips it. */
  private coveredKey = "";
  /** The row a tap opened, and when: see retapClosesRow. */
  private openedRow: { id: string; at: number } | null = null;
  private rowBarModelId = "";
  private rowBarOpenName = "";

  constructor(
    container: HTMLElement,
    private handlers: TableViewHandlers
  ) {
    this.root = container.createDiv({ cls: "hub-table-root" });

    // Top compact toolbar
    this.toolbar = this.root.createDiv({ cls: "hub-toolbar" });
    const left = this.toolbar.createDiv({ cls: "hub-toolbar-left" });
    if (this.handlers.onCycleSidebar) {
      const toggleBtn = left.createEl("button", {
        cls: "hub-sidebar-toggle-btn",
        attr: { type: "button" },
      });
      this.sidebarToggleBtn = toggleBtn;
      toggleBtn.onclick = (e) => {
        e.stopPropagation();
        this.handlers.onCycleSidebar?.();
      };
      this.setSidebarMode(this.handlers.getSidebarMode?.() ?? "expanded");
    }
    this.headingEl = left.createSpan({ cls: "hub-toolbar-heading", text: appName() });
    this.countEl = left.createSpan({ cls: "hub-toolbar-count", text: "" });
    // On a phone the places are in a drawer, and the name of the one on screen
    // is where a thumb goes to change it.
    this.headingEl.onclick = () => {
      if (this.handlers.getLayoutTier() === "phone") this.handlers.onCycleSidebar?.();
    };

    const right = this.toolbar.createDiv({ cls: "hub-toolbar-right" });
    const searchWrap = right.createDiv({ cls: "hub-search-wrap" });
    const searchIcon = searchWrap.createSpan({ cls: "hub-search-icon" });
    setIcon(searchIcon, "search");
    this.searchInput = searchWrap.createEl("input", {
      cls: "hub-search-input",
      type: "search",
      placeholder: SEARCH_PLACEHOLDER_FULL,
    });
    this.searchInput.addEventListener("input", () => {
      this.searchQuery = this.searchInput.value;
      if (this.mode === "notes") this.renderBody();
      else this.handlers.onSearch(this.searchQuery);
    });
    this.searchInput.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        this.searchInput.value = "";
        this.searchQuery = "";
        if (this.mode === "notes") this.renderBody();
        else this.handlers.onSearch("");
        this.searchInput.blur();
      }
    });

    this.toolsEl = right.createDiv({ cls: "goko-toolbar-tools" });

    const clipBtn = right.createEl("button", {
      cls: "hub-btn hub-btn-primary",
      attr: { type: "button", "aria-label": "Clip URL" },
    });
    setIcon(clipBtn.createSpan({ cls: "hub-btn-icon" }), "plus");
    clipBtn.createSpan({ text: "Clip URL" });
    clipBtn.onclick = () => this.handlers.onClipClipboard();

    const seg = right.createDiv({ cls: "hub-seg" });
    this.tableSegBtn = seg.createEl("button", { cls: "hub-seg-btn is-active", text: "Table" });
    this.wallSegBtn = seg.createEl("button", { cls: "hub-seg-btn", text: "Wall" });
    this.tableSegBtn.onclick = () => this.handlers.onSwitchMode("table");
    this.wallSegBtn.onclick = () => this.handlers.onSwitchMode("wall");

    if (this.handlers.onOpenMoreMenu) {
      const moreBtn = right.createEl("button", {
        cls: "hub-more-btn",
        attr: { type: "button", title: "More actions (Import, Export, Tags, Shortcuts)" },
      });
      setIcon(moreBtn, "more-horizontal");
      opensMenu(moreBtn, () => {
        const rect = moreBtn.getBoundingClientRect();
        this.handlers.onOpenMoreMenu?.(rect.right, rect.bottom + 4);
      });
    }

    // Secondary slim status filter bar
    this.statusBar = this.root.createDiv({ cls: "hub-status-bar" });
    this.renderStatusBar = holdWhilePressed(this.statusBar, () => this.drawStatusBar());

    // Scrollable table area
    this.scroller = this.root.createDiv({ cls: "hub-table-scroller" });
    this.scroller.addEventListener(
      "scroll",
      () => {
        this.followScroll(this.scroller);
        if (!this.virtualState || this.virtualFrame) return;
        this.virtualFrame = window.requestAnimationFrame(() => {
          this.virtualFrame = 0;
          this.syncVirtualSlice(false);
          this.pinInline();
        });
      },
      { passive: true }
    );

    this.scroller.addEventListener(
      "click",
      (event) => {
        this.revealedAt = Date.now();
        this.tappedAt = event.clientY - this.scroller.getBoundingClientRect().top + this.scroller.scrollTop;
      },
      { capture: true }
    );

    this.installLift();
    if (Platform.isTablet) {
      // Obsidian opens its sidebars on a sideways swipe unless the touch begins
      // in something marked so. Here the swipe is the table's, at its ends and
      // when it happens to fit as well, or one swipe would mean two things.
      ignoreSwipe(this.scroller);
      this.sidewaysPan = new SidewaysPan(
        this.scroller,
        (target) =>
          target.closest("thead, input, textarea, [contenteditable='true'], .goko-row-slider") ===
          null,
        () => this.liftGesture?.abort()
      );
    }

    // Keep the parent view's --hub-nav-h in sync with the top nav bar height
    // so the Wall viewport always starts cleanly below it without overlap,
    // and expand the virtualized table slice if the scroller grows taller.
    const syncNavHeight = (): void => {
      const h =
        this.layoutMode === "wall"
          ? this.root.offsetHeight || this.toolbar.offsetHeight
          : this.toolbar.offsetHeight;
      if (h > 0) container.style.setProperty("--hub-nav-h", `${h}px`);
      this.measureBars();
      if (this.virtualState && this.scroller.clientHeight > 0) {
        this.syncVirtualSlice(false);
      }
      // Only re-check table fit when the outer root box itself changes width
      // (never in response to scroller scrollbar toggles, which would oscillate).
      const rootW = this.root.clientWidth;
      if (rootW > 0 && this.listMode() !== this.root.hasClass("is-list-mode")) {
        // Rows and buttons are drawn differently on either side of the line.
        this.renderStatusBar();
        this.bodyDirty = true;
        if (this.shown && this.layoutMode === "table") this.renderBody();
      }
      if (!this.isDraggingCol && rootW > 0 && Math.abs(rootW - this.lastRootW) >= 4) {
        this.lastRootW = rootW;
        this.refitTableWidth?.();
        if (this.inline) this.syncInline();
      }
      this.syncSearchPlaceholder();
    };
    if (typeof ResizeObserver !== "undefined") {
      this.navObserver = new ResizeObserver(syncNavHeight);
      this.navObserver.observe(this.root);
      this.navObserver.observe(this.toolbar);
      this.navObserver.observe(this.statusBar);
      // A longer heading narrows the field without resizing the toolbar, and
      // the placeholder is chosen by the field's width.
      this.navObserver.observe(this.searchInput);
    }
    syncNavHeight();
    // A change that waited for a field to be left is drawn once it is.
    this.scroller.addEventListener("focusout", () => {
      this.root.win.setTimeout(() => {
        if (this.bodyDirty && this.shown && this.layoutMode === "table") this.renderBody();
      }, 0);
    });
  }

  /** The item a step along the rows as they are listed, or null past either end. */
  neighbor(id: string, direction: -1 | 1): TileModel | null {
    const at = this.visibleIds.indexOf(id);
    const next = at < 0 ? undefined : this.visibleIds[at + direction];
    return this.models.find((model) => model.id === next) ?? null;
  }

  /** Scrolls the row of an item into view. */
  reveal(id: string): void {
    const index = this.visibleIds.indexOf(id);
    if (index >= 0) this.scrollRowIntoView(index);
  }

  /**
   * A row picked up by a finger and carried to the rail.
   *
   * One gesture on the scroller rather than one per row: the body is a
   * virtual list that replaces its rows as it scrolls, and a listener per
   * row would be discarded with the row. What was pressed is read from the
   * element under the finger, which is the row that is there now.
   *
   * The rail is the only place a row can be put: a table's order is its sort
   * order, and moving a row somewhere is filing it, exactly as it is on a
   * desktop. The rail answers for the target through the view.
   */
  private installLift(): void {
    if (!this.handlers.onLiftDrop) return;
    this.liftGhost = new LiftGhost(this.root.doc.body, (host, grabbed, ids) =>
      paintLiftPill(host, ids.length > 1 ? "layers" : "list", grabbed, ids.length)
    );
    this.armClickSwallow = swallowLiftClicks(this.scroller);
    this.liftGesture = new LiftGesture(this.scroller, {
      pick: (event) => {
        const target = event.target;
        const tr = target instanceof HTMLElement ? target.closest<HTMLElement>("tr.hub-row") : null;
        const id = tr?.dataset.clipId ?? "";
        // A note-link row carries a URL rather than a clipping and keeps the
        // desktop's own drag: its drop is a different one.
        if (!id) return null;
        const ids =
          this.selectedIds.has(id) && this.selectedIds.size > 1 ? [...this.selectedIds] : [id];
        return { grabbed: tr?.querySelector(".hub-title-text")?.textContent ?? "", ids };
      },
      lift: (lift) => {
        for (const tr of this.paintedRows()) {
          tr.toggleClass("is-dragging", lift.ids.includes(tr.dataset.clipId ?? ""));
        }
        this.liftGhost?.show(lift.grabbed, lift.ids, lift.at);
      },
      drag: (lift) => {
        this.liftGhost?.move(lift.at);
        this.handlers.onDragLifted?.(true);
      },
      move: (lift) => {
        this.liftGhost?.move(lift.at);
        this.handlers.onLiftOver?.(lift.at);
      },
      drop: (lift) => {
        this.handlers.onLiftDrop?.(lift.ids, lift.at);
      },
      // A row's hold has no other meaning here, so there is nothing owed.
      menu: () => {},
      end: (lift) => {
        // The finger coming off must not also toggle the row it is over.
        if (lift.phase !== "pressing") this.armClickSwallow();
        for (const tr of this.paintedRows()) tr.removeClass("is-dragging");
        this.liftGhost?.hide();
        this.handlers.onDragLifted?.(false);
      },
    });
  }

  private measureBars(): void {
    if (!this.slidingBars) return;
    const h = this.toolbar.offsetHeight + this.statusBar.offsetHeight;
    // A tab in the background measures nothing, and the bars are still there.
    if (this.toolbar.offsetHeight === 0 || h === this.barsInset) return;
    this.barsInset = h;
    this.root.parentElement?.style.setProperty("--goko-bars-h", `${h}px`);
    this.handlers.onBarsHeight?.(h);
  }

  /** One scroll step of the table or the wall: slides the bars away or back. */
  followScroll(list: HTMLElement): void {
    if (!this.slidingBars) return;
    this.barScroll = stepBarScroll(this.barScroll, {
      scrollTop: list.scrollTop,
      maxScroll: list.scrollHeight - list.clientHeight,
      viewport: list.clientHeight,
      bars: this.barsInset,
    });
    if (this.barsInUse()) {
      if (this.barScroll.hidden) this.barScroll = { ...this.barScroll, hidden: false, travel: 0 };
    } else if (list.scrollTop > this.barsInset && Date.now() < this.barsPassBy) {
      this.barScroll = { hidden: true, top: list.scrollTop, travel: BARS_HIDE_AFTER };
    }
    this.root.parentElement?.toggleClass("is-bars-away", this.barScroll.hidden);
  }

  /**
   * The scroll about to happen brings opened details into view, so the bars go
   * as soon as they are passed instead of waiting for a finger to mean it.
   * Answers whether they will: in use, they stay.
   */
  letBarsPass(): boolean {
    if (!this.slidingBars || this.barsInUse()) return false;
    this.barsPassBy = Date.now() + BARS_PASS_MS;
    return true;
  }

  /** Whether the bars over the top have slid away. */
  barsAway(): boolean {
    return this.barScroll.hidden;
  }

  /** Picking several items keeps what to do with them in the bar, and so on. */
  private barsInUse(): boolean {
    return (
      this.isPicking() ||
      this.colsPopover !== null ||
      this.filterPopover !== null ||
      this.searchInput.doc.activeElement === this.searchInput
    );
  }

  private isPicking(): boolean {
    return this.layoutMode === "wall"
      ? this.wallSelectionMode || this.wallSelectedCount > 1
      : this.mode === "notes"
        ? this.notesSelectionMode || this.selectedNoteUrls.size > 1
        : this.selectionMode || this.selectedIds.size > 1;
  }

  private showBars(): void {
    this.barScroll = barsAtRest();
    this.root.parentElement?.removeClass("is-bars-away");
  }

  /** The rows in the body right now, which is what a carried row can be one of. */
  private paintedRows(): HTMLElement[] {
    return Array.from(this.scroller.querySelectorAll<HTMLElement>("tr.hub-row"));
  }

  destroy(): void {
    this.liftGesture?.abort();
    this.sidewaysPan?.destroy();
    if (this.virtualFrame) {
      window.cancelAnimationFrame(this.virtualFrame);
      this.virtualFrame = 0;
    }
    this.virtualState = null;
    this.navObserver?.disconnect();
    this.navObserver = null;
    this.inline?.destroy();
    this.inline = null;
    this.inlineBlock = null;
    this.syncRowBar(null);
    this.closeFilterPopover();
    this.closeColumnsPopover();
    this.root.remove();
  }

  setVisible(visible: boolean): void {
    this.shown = visible;
    this.root.toggleClass("is-showing", visible);
    this.syncInline();
  }

  /**
   * The table, or the wall in either of its arrangements. The board is the
   * wall's own toolbar over a different layout, so it is a wall to everything
   * here except which button is lit.
   */
  setLayoutMode(mode: ViewMode): void {
    if (this.layoutInitialized && this.viewMode === mode) return;
    this.layoutInitialized = true;
    this.viewMode = mode;
    this.layoutMode = mode === "table" ? "table" : "wall";
    const isWall = mode !== "table";
    this.root.toggleClass("is-wall-mode", isWall);
    this.tableSegBtn.toggleClass("is-active", mode === "table");
    this.wallSegBtn.toggleClass("is-active", mode === "wall");
    this.closeFilterPopover();
    this.closeColumnsPopover();
    // Another list is on screen now, at a place of its own.
    this.showBars();
    if (!isWall) {
      this.bodyDirty = true;
    }
    this.renderStatusBar();
    const h = isWall ? this.root.offsetHeight || this.toolbar.offsetHeight : this.toolbar.offsetHeight;
    if (h > 0) this.root.parentElement?.style.setProperty("--hub-nav-h", `${h}px`);
    this.syncInline();
  }

  /** Greys the Wall button out where there is no wall to switch to. */
  setWallAvailable(available: boolean): void {
    this.wallSegBtn.disabled = !available;
    if (available) this.wallSegBtn.removeAttribute("title");
    else this.wallSegBtn.setAttribute("title", "From vault only has a table");
  }

  get isVisible(): boolean {
    return this.shown && this.layoutMode === "table";
  }

  /** The status of each item, which is all the wall's bar has to know of them. */
  private statuses(): Array<{ status: ReadingStatus }> {
    return this.models.map((m) => ({ status: readStatus(m.record, m.kind, m.isDocument) }));
  }

  showWallHeader(heading: string, models: TileModel[]): void {
    this.models = models;
    this.bodyDirty = true;
    this.wallTotalCount = models.length;
    this.headingEl.setText(heading);
    const counts = readingCounts(this.statuses());
    this.countEl.setText(
      counts.unread > 0
        ? `${models.length} items · ${counts.unread} unread`
        : models.length === 1
          ? "1 item"
          : `${models.length} items`
    );
    if (this.layoutMode === "wall") this.renderStatusBar();
  }

  setWallSelection(count: number, total: number, selectionMode?: boolean): void {
    this.wallSelectedCount = count;
    this.wallTotalCount = total;
    if (selectionMode !== undefined) this.wallSelectionMode = selectionMode;
    if (this.layoutMode === "wall") this.renderStatusBar();
  }

  get currentReadingFilter(): ReadingFilter {
    return this.readingFilter;
  }

  setReadingFilter(filter: ReadingFilter): void {
    this.readingFilter = filter;
    this.dropHiddenPicks();
    this.renderStatusBar();
    this.renderBody();
  }

  /**
   * Where this row's open goes, for this pane and this event.
   *
   * One reader of the rule, so a row's double-click and the Open button
   * beside it cannot send the same gesture to two different places. Clippings
   * bring their model, since a document in the vault stays a document; a From
   * Notes row is a URL and has none to bring.
   */
  private openChoiceFor(e: MouseEvent, model?: TileModel): OpenChoice {
    return openChoice(
      this.handlers.getLayoutTier(),
      { shift: e.shiftKey, modifier: e.metaKey || e.ctrlKey || e.altKey },
      model ? this.handlers.inVault(model) : false
    );
  }

  /** Opens a row, in the app its link belongs to when a touch screen has one. */
  private openRow(e: MouseEvent, model: TileModel): void {
    const choice = this.openChoiceFor(e, model);
    const source = model.record.source ?? "";
    const plain = !e.metaKey && !e.ctrlKey && !e.altKey;
    const app = plain && choice.externalBrowser ? nativeAppFor(source) : null;
    if (app) openInApp(app.address, source, this.scroller.win);
    else this.handlers.onOpen(model, choice);
  }

  setSelected(ids: string[]): void {
    const next = new Set(ids);
    const same =
      next.size === this.selectedIds.size && [...next].every((id) => this.selectedIds.has(id));
    if (same) return;
    this.selectedIds = next;
    if (this.selectedIds.size === 0) this.lastAnchorId = null;
    this.renderStatusBar();
    this.renderBody();
  }

  get isSelecting(): boolean {
    return this.selectionMode || this.selectedIds.size > 1;
  }

  setSelectionMode(enabled: boolean): void {
    if (this.selectionMode === enabled) return;
    this.selectionMode = enabled;
    if (this.mode === "clippings" && this.layoutMode === "table") {
      this.renderStatusBar();
      this.renderBody();
    }
  }

  /**
   * Hands the table the inspector's controls to draw under a row, or takes
   * them away.
   *
   * The view decides whether they belong here: it is the one place that knows
   * the tier, which surface is on screen and whether the Inspector is switched
   * off. The table only asks what a row needs, which is where the row is.
   */
  setInlineInspector(paint: ((host: HTMLElement, model: TileModel) => void) | null): void {
    if (!paint) {
      this.inline?.destroy();
      this.inline = null;
      this.inlinePaint = null;
      this.dropInlineBlock();
      return;
    }
    this.inlinePaint = paint;
    if (!this.inline) {
      this.inline = new InlineInspector(this.scroller, {
        paint: (host, model) => this.inlinePaint?.(host, model),
        resize: (height) => this.resizeInlineBlock(height),
        release: () => this.handlers.onInlineRelease?.(),
      });
    }
    this.syncInline();
  }

  /** Whether the selected row stands open, with its details under it. */
  private rowOpen(): boolean {
    return (
      this.inlinePaint !== null &&
      showsInlineBlock({
        tier: this.handlers.getLayoutTier(),
        // A hidden tab has no block: it has nothing on screen to keep steady.
        tableShowing: this.shown && this.layoutMode === "table" && this.mode === "clippings",
        selectionCount: this.selectedIds.size,
        selectionMode: this.selectionMode,
        inspectorHidden: this.handlers.getInspectorHidden?.() ?? false,
      })
    );
  }

  /** Whether the open row carries the Open and More buttons itself, as a tablet's does. */
  private tabletRowBarActive(): boolean {
    return this.handlers.getLayoutTier() === "tablet" && this.rowOpen();
  }

  /** The row the block describes, if this pane and this selection have one. */
  private inlineModel(): TileModel | null {
    if (!this.inline || !this.rowOpen()) return null;
    const id = [...this.selectedIds][0];
    return this.models.find((model) => model.id === id) ?? null;
  }

  /**
   * Opens, closes or repaints the block, and gives the list its height.
   *
   * Called when the selection, the surface or the pane changes, never on
   * scroll: the block's position is a transform and its contents stay where
   * the caret is, so a scroll step moves it and touches nothing else.
   */
  private syncInline(): void {
    const model = this.inlineModel();
    if (!this.inline || !model) {
      this.inline?.close();
      this.dropInlineBlock();
      return;
    }
    // Sized before it is measured, at the width it will live at: a block
    // measured at the table's width (wider than the pane when columns are
    // saved wider than it) would reserve a height for a row the person cannot
    // see the end of.
    const pinned = pinsInlineBlock(this.handlers.getLayoutTier());
    this.inline.setWidth(this.paneWidth());
    // A pinned block is capped to the space under the header and scrolls
    // inside. The tablet's block stays in the row, so its height is its
    // content's and the table scroll travels the whole of it.
    this.inline.setMaxHeight(pinned ? this.inlineMaxHeight() : 0);
    this.inline.show(model);
    const index = this.visibleIds.indexOf(model.id);
    if (index < 0) {
      this.inline.close();
      this.dropInlineBlock();
      return;
    }
    const header = this.headerHeight();
    this.inlineHead = header + this.barsInset;
    const tabletOpen = this.tabletRowBarActive();
    const rowHeight = this.virtualState?.rowHeight ?? this.estimatedRowHeight();
    const rowExtra = tabletOpen ? Math.max(0, TABLET_OPEN_ROW_HEIGHT - rowHeight) : 0;
    const next: VirtualBlock = {
      index,
      height: Math.max(0, Math.round(this.inline.measure())),
      // The header's height is where a pinned block comes to rest. A tier that
      // does not pin reports nothing to rest under, and the block stays in its
      // slot in the flow.
      pinTop: pinned ? header : 0,
      rowExtra,
    };
    const prev = this.inlineBlock;
    this.inlineBlock = next;
    this.syncRowBar(tabletOpen ? model : null);
    const changed =
      !prev ||
      prev.index !== next.index ||
      prev.pinTop !== next.pinTop ||
      (prev.rowExtra ?? 0) !== (next.rowExtra ?? 0) ||
      Math.abs(prev.height - next.height) >= 2;
    // The list is a fixed row height, so a block of another height is a hole
    // the offsets have to be told about before the rows around it can land.
    if (changed) this.syncVirtualSlice(true);
    this.pinInline();
    if (this.revealedId === model.id) return;
    this.revealedId = model.id;
    this.revealedAt = Date.now();
    this.revealInline();
  }

  /** Scrolls the list until the row that was just opened, and its details, are on screen. */
  private revealInline(): void {
    if (!this.inlineBlock) return;
    const real = this.measureOpenRow();
    if (!real) return;
    const top = this.scroller.scrollTop;
    // A fold opened in the details may take the row off the top, but not itself.
    const inDetails = this.tappedAt > real.slotTop;
    const by = revealOpened(
      {
        top: top + this.inlineHead - this.barsInset,
        bars: this.barsAway() ? 0 : this.barsInset,
        barsGo: () => this.letBarsPass(),
        passed: top > this.barsInset,
        bottom: top + this.scroller.clientHeight - bottomInset(this.scroller),
      },
      Math.max(real.rowTop, inDetails ? this.tappedAt - TAPPED_KEPT : 0),
      real.slotTop + this.inlineBlock.height,
      inDetails ? undefined : real.rowTop
    );
    if (by !== 0) this.scroller.scrollTo({ top: top + by, behavior: "smooth" });
  }

  /**
   * Keeps the Open button and More button mounted at the right edge of the
   * selected tablet row, outside the virtual tbody so horizontal scroll keeps
   * More flush with the pane's right edge.
   */
  private syncRowBar(model: TileModel | null): void {
    if (!model) {
      this.rowBar?.remove();
      this.rowBar = null;
      this.rowBarModelId = "";
      this.rowBarOpenName = "";
      return;
    }
    const rec = model.record;
    const open = planInlineOpen({
      tier: this.handlers.getLayoutTier(),
      source: rec.source ?? "",
      inVault: this.handlers.inVault(model),
    });
    if (
      this.rowBar?.isConnected &&
      this.rowBarModelId === model.id &&
      this.rowBarOpenName === open.name
    ) {
      return;
    }
    this.rowBar?.remove();
    const bar = this.scroller.createDiv({ cls: "goko-row-bar" });
    const actions = bar.createDiv({ cls: "goko-row-bar-actions" });

    const openBtn = actions.createEl("button", {
      cls: "goko-row-open-button",
      attr: { type: "button", title: open.name, "aria-label": open.name },
    });
    setIcon(openBtn.createSpan({ cls: "goko-row-open-glyph" }), open.icon);
    openBtn.createSpan({ cls: "goko-row-open-label", text: open.text });
    openBtn.onclick = (e) => {
      e.stopPropagation();
      this.openRow(e, model);
    };

    const moreBtn = actions.createEl("button", {
      cls: "goko-row-more-button",
      attr: { type: "button", title: "More", "aria-label": "More actions" },
    });
    setIcon(moreBtn, "more-horizontal");
    opensMenu(moreBtn, () => {
      const rect = moreBtn.getBoundingClientRect();
      if (this.handlers.onInlineMore) {
        this.handlers.onInlineMore(model, rect.right, rect.bottom + 4);
      } else {
        this.handlers.onContextMenu([model.id], rect.right, rect.bottom + 4);
      }
    });

    this.rowBar = bar;
    this.rowBarModelId = model.id;
    this.rowBarOpenName = open.name;
  }

  /**
   * The block grew or shrank after it landed: a cover decoded, a fold opened.
   *
   * The slot is what keeps the rows below the block below it, so it follows.
   * Under two pixels is the measure wobbling rather than anything moving.
   */
  private resizeInlineBlock(height: number): void {
    if (!this.inlineBlock) return;
    if (Math.abs(this.inlineBlock.height - height) < 2) return;
    this.inlineBlock = { ...this.inlineBlock, height };
    this.syncVirtualSlice(true);
    this.pinInline();
    // The cover arrived, or a fold in it was opened: a tap is still being answered.
    if (Date.now() - this.revealedAt < COVER_LANDS_MS && !this.inline?.isEditing()) this.revealInline();
  }

  /** Closes the block and gives the list back the height it was holding. */
  private dropInlineBlock(): void {
    this.syncRowBar(null);
    this.revealedId = "";
    if (!this.inlineBlock) return;
    this.inlineBlock = null;
    this.inlineHead = 0;
    this.syncVirtualSlice(true);
  }

  /** The one thing a scroll step does to the block: it moves it. */
  private pinInline(): void {
    if (!this.inline || !this.inlineBlock) return;
    const rowHeight = this.virtualState?.rowHeight ?? this.estimatedRowHeight();
    // The slot row lives inside the tbody, which starts below the sticky
    // header; the block's transform is measured from the scroll box's top,
    // which includes that header. Without this the block covers the bottom of
    // the row it describes.
    // The tablet's block rides in the flow, so it must land exactly where the
    // list put its slot. Counting rows (index times an assumed height) drifts
    // by the difference between that height and the real one for every row
    // above, and a row a point taller than assumed puts the block and the
    // buttons a dozen points off by the tenth row. The tablet asks the DOM.
    const real = pinsInlineBlock(this.handlers.getLayoutTier()) ? null : this.measureOpenRow();
    const slotTop =
      real?.slotTop ??
      blockSlotTop(this.inlineBlock.index, rowHeight, this.inlineBlock.rowExtra) + this.inlineHead;
    this.inline.place(
      blockPinnedTop(this.scroller.scrollTop, slotTop, this.inlineBlock.pinTop),
      this.scroller.scrollLeft
    );
    if (this.rowBar?.isConnected) {
      const rowTop =
        real?.rowTop ??
        rowOffsetOf(this.inlineBlock.index, rowHeight, this.inlineBlock) + this.inlineHead;
      const pane = Math.max(0, Math.round(this.paneWidth()));
      const left = Math.round(this.scroller.scrollLeft);
      this.rowBar.style.width = `${pane}px`;
      this.rowBar.style.transform = `translate(${left}px, ${Math.round(rowTop)}px)`;
      // Only a sideways scroll, a pane resize or another row or label moves the
      // buttons relative to the cells; a vertical step leaves the answer as it was.
      this.hideCoveredCells(`${this.rowBarModelId}|${this.rowBarOpenName}|${left}|${pane}`);
    }
  }

  /**
   * Where the open row and the block's slot really are, in the scroller's
   * own coordinates, or null while either is not mounted (the list is
   * between two slices, or the row has scrolled out of the window).
   */
  private measureOpenRow(): { rowTop: number; slotTop: number } | null {
    const row = this.scroller.querySelector<HTMLElement>("tr.goko-open-row");
    const slot = this.scroller.querySelector<HTMLElement>("tr.hub-inline-slot");
    if (!row || !slot) return null;
    const origin =
      this.scroller.getBoundingClientRect().top - this.scroller.clientTop - this.scroller.scrollTop;
    return {
      rowTop: row.getBoundingClientRect().top - origin,
      slotTop: slot.getBoundingClientRect().top - origin,
    };
  }

  /**
   * Hides the contents of every column the Open and More buttons sit on, so
   * the selected row reads clean instead of showing half a cell beside a
   * button. Measured rather than assumed: which columns are under the buttons
   * depends on the pane, the column widths and the horizontal scroll.
   */
  private hideCoveredCells(key = ""): void {
    if (key !== "" && key === this.coveredKey) return;
    this.coveredKey = key;
    const row = this.scroller.querySelector<HTMLElement>("tr.goko-tablet-open-row");
    const openBtn = this.rowBar?.querySelector<HTMLElement>(".goko-row-open-button");
    if (!row || !openBtn) return;
    const buttonsLeft = openBtn.getBoundingClientRect().left;
    const columnOf = (td: HTMLElement): string =>
      Array.from(td.classList).find((c) => c.startsWith("hub-col-")) ?? "";
    const cells = Array.from(row.querySelectorAll<HTMLElement>(":scope > td"));
    const covered = new Set(
      coveredCells(
        cells.map((td) => ({ key: columnOf(td), right: td.getBoundingClientRect().right })),
        buttonsLeft
      )
    );
    for (const td of cells) td.toggleClass("goko-cell-covered", covered.has(columnOf(td)));
  }

  /**
   * What the block spans: the visible scroll pane, not the table inside it.
   *
   * The table can be wider than the pane (saved column widths on a tablet
   * are the common case) and scroll sideways; a block as wide as the table
   * would put the metadata column off the right edge, and a block left at
   * the content origin would scroll away with it.
   */
  private paneWidth(): number {
    const view = this.scroller.doc.defaultView;
    const style = view?.getComputedStyle(this.scroller);
    const padL = parseFloat(style?.paddingLeft ?? "") || 0;
    const padR = parseFloat(style?.paddingRight ?? "") || 0;
    return inlineBlockWidth(this.scroller.clientWidth, padL, padR);
  }

  /**
   * Keeps the search hint inside the field the pane gives it.
   *
   * The stylesheet sizes the field from the pane; at touch's 16px font that
   * can still be short of the full hint on a narrow pane, so the longest
   * placeholder that measures within the field is used instead of clipping
   * the full one mid-word.
   */
  private syncSearchPlaceholder(): void {
    const input = this.searchInput;
    if (!input.isConnected) return;
    const view = input.doc.defaultView;
    if (!view) return;
    const style = view.getComputedStyle(input);
    const available =
      input.clientWidth -
      (parseFloat(style.paddingLeft) || 0) -
      (parseFloat(style.paddingRight) || 0) -
      2;
    if (available <= 0) return;
    const context = input.doc.createElement("canvas").getContext("2d");
    if (!context) return;
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const widthOf = (text: string): number => context.measureText(text).width;
    const next = pickSearchPlaceholder(available, {
      full: widthOf(SEARCH_PLACEHOLDER_FULL),
      short: widthOf(SEARCH_PLACEHOLDER_SHORT),
      min: widthOf(SEARCH_PLACEHOLDER_MIN),
    });
    if (input.placeholder !== next) input.placeholder = next;
  }

  /**
   * The sticky header: the line a pinned block rests under, and the room the
   * block's ceiling leaves. The rows scroll under it either way, so it is
   * measured the same whether the block pins or not.
   */
  private headerHeight(): number {
    return this.scroller.querySelector<HTMLElement>("thead")?.offsetHeight ?? 0;
  }

  /** However tall the block is, it may not outgrow the space it pins into. */
  private inlineMaxHeight(): number {
    const viewport = this.scroller.clientHeight || this.root.clientHeight || 0;
    return Math.max(120, viewport - this.headerHeight() - 8);
  }

  exitSelectionMode(): void {
    if (this.mode === "notes") {
      this.clearNoteLinkSelection();
      return;
    }
    if (!this.selectionMode && this.selectedIds.size <= 1) return;
    this.selectionMode = false;
    this.selectedIds.clear();
    this.lastAnchorId = null;
    this.handlers.onSelect([]);
    this.renderStatusBar();
    this.renderBody();
  }

  /** Focuses the top search bar so keyboard users can jump straight to filtering. */
  focusSearch(): void {
    this.searchInput.focus();
    this.searchInput.select();
  }

  /** Steps selection up or down by 1 row in Table or From Notes, scrolling virtualized rows cleanly into view. */
  stepSelection(delta: -1 | 1, extendRange = false): void {
    if (this.mode === "notes") {
      if (this.visibleNoteUrls.length === 0) return;
      const anchor = this.lastNoteAnchorUrl ?? [...this.selectedNoteUrls].pop() ?? null;
      const curIdx = anchor ? this.visibleNoteUrls.indexOf(anchor) : -1;
      const nextIdx =
        curIdx === -1
          ? delta > 0
            ? 0
            : this.visibleNoteUrls.length - 1
          : Math.max(0, Math.min(this.visibleNoteUrls.length - 1, curIdx + delta));
      const nextUrl = this.visibleNoteUrls[nextIdx];
      if (!extendRange) this.selectedNoteUrls.clear();
      this.selectedNoteUrls.add(nextUrl);
      this.lastNoteAnchorUrl = nextUrl;
      this.scrollRowIntoView(nextIdx);
      this.renderStatusBar();
      this.renderBody();
      return;
    }

    if (this.visibleIds.length === 0) return;
    const anchor = this.lastAnchorId ?? [...this.selectedIds].pop() ?? null;
    const curIdx = anchor ? this.visibleIds.indexOf(anchor) : -1;
    const nextIdx =
      curIdx === -1
        ? delta > 0
          ? 0
          : this.visibleIds.length - 1
        : Math.max(0, Math.min(this.visibleIds.length - 1, curIdx + delta));
    const nextId = this.visibleIds[nextIdx];
    if (!extendRange) this.selectedIds.clear();
    this.selectedIds.add(nextId);
    this.lastAnchorId = nextId;
    this.scrollRowIntoView(nextIdx);
    this.handlers.onSelect([...this.selectedIds]);
    this.renderStatusBar();
    this.renderBody();
  }

  /** Opens the currently focused/selected row via keyboard Enter. */
  openFocused(external = false): void {
    if (this.mode === "notes") {
      const targetUrl = this.lastNoteAnchorUrl ?? [...this.selectedNoteUrls][0];
      if (targetUrl) this.handlers.onOpenNoteLinkUrl(targetUrl, external);
      return;
    }
    const targetId = this.lastAnchorId ?? [...this.selectedIds][0];
    if (!targetId) return;
    const model = this.models.find((m) => m.id === targetId);
    if (model) this.handlers.onOpen(model, { externalBrowser: external });
  }

  /** Selects every currently visible row in Library Table or From Notes. */
  selectAllVisible(): void {
    if (this.mode === "notes") {
      if (this.visibleNoteUrls.length === 0) return;
      this.selectedNoteUrls = new Set(this.visibleNoteUrls);
      this.renderStatusBar();
      this.renderBody();
      return;
    }
    if (this.visibleIds.length === 0) return;
    this.selectedIds = new Set(this.visibleIds);
    this.handlers.onSelect([...this.selectedIds]);
    this.renderStatusBar();
    this.renderBody();
  }

  private scrollRowIntoView(index: number): void {
    const rowH = this.virtualState?.rowHeight ?? this.estimatedRowHeight();
    const headerH = 32 + this.barsInset;
    const top = index * rowH;
    const bottom = top + rowH;
    const viewTop = this.scroller.scrollTop;
    const viewBottom = viewTop + Math.max(rowH, this.scroller.clientHeight - headerH);
    if (top < viewTop) {
      this.scroller.scrollTop = top;
    } else if (bottom > viewBottom) {
      this.scroller.scrollTop = Math.max(0, bottom - (this.scroller.clientHeight - headerH));
    }
  }

  get isViewingArchivedNotes(): boolean {
    return this.mode === "notes" && this.notesFilter === "archived";
  }

  get selectedNoteLinkUrls(): string[] {
    return [...this.selectedNoteUrls];
  }

  /** Forces From Notes status bar + virtual table repaint (e.g. after archive/unarchive). */
  refreshNoteLinksView(): void {
    if (this.mode !== "notes") return;
    this.renderStatusBar();
    this.renderBody();
  }

  clearNoteLinkSelection(silent = false): void {
    if (!this.notesSelectionMode && this.selectedNoteUrls.size === 0) return;
    this.notesSelectionMode = false;
    this.selectedNoteUrls.clear();
    this.lastNoteAnchorUrl = null;
    if (!silent && this.mode === "notes") {
      this.renderStatusBar();
      this.renderBody();
    }
  }

  setSearchValue(value: string): void {
    if (this.searchInput.value !== value) {
      this.searchInput.value = value;
      this.searchQuery = value;
    }
  }

  showClippings(heading: string, models: TileModel[], selectedIds: string[]): void {
    const modeChanged = this.mode !== "clippings";
    const sameHeading = this.headingEl.textContent === heading;
    const valid = new Set(models.map((m) => m.id));
    const nextSel = this.shownPicks(models, selectedIds.filter((id) => valid.has(id)));
    const sameSel =
      nextSel.size === this.selectedIds.size &&
      [...nextSel].every((id) => this.selectedIds.has(id));
    const sameModels =
      !modeChanged &&
      models.length === this.models.length &&
      models.every((m, i) => m.id === this.models[i].id && m.signature === this.models[i].signature);

    this.mode = "clippings";
    if (modeChanged) {
      // Picking links in From vault ends with leaving it.
      this.notesSelectionMode = false;
      this.selectedNoteUrls.clear();
    }
    this.lastNoteLinksRef = null;
    this.models = models;
    this.selectedIds = nextSel;
    if (nextSel.size < selectedIds.length) this.handlers.onSelect([...nextSel]);
    if (!sameHeading) this.headingEl.setText(heading);
    if (modeChanged) this.scroller.scrollTop = 0;
    this.renderStatusBar();
    if (this.bodyDirty || !sameModels || !sameSel || this.scroller.childElementCount === 0) {
      this.renderBody();
    }
    // Data arriving for the open row is the one other reason the block
    // changes: a quote saved from the reader, a status set from the rail.
    this.syncInline();
  }

  showNoteLinks(entries: NoteLinkEntry[]): void {
    const modeChanged = this.mode !== "notes";
    const archivedLen = this.handlers.getArchivedNoteLinks?.().length ?? 0;
    const pendingSize = this.handlers.getPendingNoteLinks?.().size ?? 0;
    const stateSig = `${entries.length}:${archivedLen}:${pendingSize}`;
    if (
      !modeChanged &&
      entries === this.lastNoteLinksRef &&
      stateSig === this.lastNoteStateSig &&
      this.virtualState
    ) {
      return;
    }
    this.mode = "notes";
    this.lastNoteLinksRef = entries;
    this.lastNoteStateSig = stateSig;
    this.selectionMode = false;
    this.selectedIds.clear();
    this.noteLinks = entries;
    const validUrls = new Set(entries.map((e) => e.url));
    for (const u of [...this.selectedNoteUrls]) {
      if (!validUrls.has(u)) this.selectedNoteUrls.delete(u);
    }
    this.headingEl.setText("From vault");
    if (modeChanged) this.scroller.scrollTop = 0;
    this.renderStatusBar();
    this.renderBody();
  }

  /**
   * All, Unread, Reading, Seen, Done and Reference, with how many of each.
   *
   * They can be switched off, but a status that is narrowing the list keeps
   * them up: hidden, there would be nothing to say why items are missing and no
   * way back to All.
   */
  private appendStatusPills(rows: Parameters<typeof readingCounts>[0], onPick: () => void): void {
    const shown = this.handlers.getShowStatusFilters?.() ?? true;
    if (!shown && this.readingFilter === "all") return;
    const counts = readingCounts(rows);
    const pills: Array<{ id: ReadingFilter; label: string }> = [
      { id: "all", label: `All (${rows.length})` },
      { id: "unread", label: `Unread (${counts.unread})` },
      { id: "reading", label: `Reading (${counts.reading})` },
      { id: "seen", label: `Seen (${counts.seen})` },
      { id: "done", label: `Done (${counts.done})` },
      { id: "reference", label: `Reference (${counts.reference})` },
    ];
    for (const p of pills) {
      const btn = this.statusBar.createEl("button", {
        cls: `hub-filter-pill${this.readingFilter === p.id ? " is-active" : ""}`,
        text: p.label,
      });
      btn.onclick = () => {
        this.readingFilter = p.id;
        onPick();
      };
    }
  }

  /** One labelled switch in the Display or the Columns menu. */
  private appendSwitchRow(
    host: HTMLElement,
    label: string,
    on: boolean,
    commit: (on: boolean) => void,
    icon?: string
  ): void {
    const row = host.createDiv({ cls: "hub-display-row" });
    if (icon) setIcon(row.createSpan({ cls: "hub-display-icon" }), icon);
    row.createSpan({ cls: "hub-display-label", text: label });
    const toggle = row.createDiv({
      cls: `checkbox-container hub-display-switch${on ? " is-enabled" : ""}`,
    });
    const input = toggle.createEl("input", { type: "checkbox", attr: { tabindex: "-1" } });
    input.checked = on;
    row.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      on = !on;
      input.checked = on;
      toggle.toggleClass("is-enabled", on);
      commit(on);
    };
  }

  /** The switch for the status pills, the same one in both menus. */
  private appendStatusFiltersSwitch(host: HTMLElement, icon?: string): void {
    const save = this.handlers.onSetShowStatusFilters;
    if (!save) return;
    const on = this.handlers.getShowStatusFilters?.() ?? true;
    this.appendSwitchRow(
      host,
      "Status filters",
      on,
      (next) => {
        save(next);
        // Hiding the pills drops the status they were narrowing to.
        if (!next && this.readingFilter !== "all") {
          this.readingFilter = "all";
          if (this.layoutMode === "wall") this.handlers.onReadingFilterChanged?.("all");
          else this.renderBody();
        }
        this.renderStatusBar();
      },
      icon
    );
  }

  private drawStatusBar(): void {
    this.statusBar.empty();
    this.toolsEl.empty();
    const list = this.listMode();
    this.root.toggleClass("is-list-mode", list);
    const tools = list ? this.toolsEl : this.statusBar;
    if (this.barScroll.hidden && this.barsInUse()) this.showBars();
    const picking = this.isPicking();
    this.statusBar.toggleClass("is-picking", picking);
    if (this.layoutMode === "wall") {
      // A phone has room for the statuses or for what to do with the picked
      // items, not for both.
      if (!list || !picking) {
        this.appendStatusPills(this.statuses(), () => {
          this.handlers.onReadingFilterChanged?.(this.readingFilter);
          this.renderStatusBar();
        });
      }

      const multiActive = this.wallSelectionMode || this.wallSelectedCount > 1;
      if (multiActive) {
        const count = this.wallSelectedCount;
        const pickedIds = this.handlers.getWallSelectedIds?.() ?? [];
        this.statusBar.createSpan({
          cls: "hub-sel-count hub-filter-right",
          text: count > 0 ? `${count} selected` : Platform.isMobile ? "Tap to select" : "Click cards to select",
        });

        if (count > 0 && pickedIds.length > 0) {
          this.appendBulkClippingButtons(pickedIds);
        }

        const allSelected = this.wallTotalCount > 0 && count >= this.wallTotalCount;
        const toggleAllBtn = this.statusBar.createEl("button", {
          cls: "hub-filter-pill",
          text: allSelected ? "Clear" : "Select all",
        });
        toggleAllBtn.onclick = () => {
          if (allSelected) this.handlers.onWallClearSelection?.();
          else this.handlers.onWallSelectAll?.();
        };

        const doneBtn = this.statusBar.createEl("button", {
          cls: "hub-filter-pill is-active",
          text: "Done",
        });
        doneBtn.onclick = () => {
          this.wallSelectionMode = false;
          this.handlers.onWallSelectionMode?.(false);
          this.handlers.onWallClearSelection?.();
          this.renderStatusBar();
        };
      } else {
        let placedRight = false;
        const rightCls = (): string => {
          if (placedRight) return "";
          placedRight = true;
          return " hub-filter-right";
        };

        if (this.handlers.onOpenFilterMenu) {
          const activeFilters = this.handlers.getActiveFilterCount?.() ?? 0;
          const filterBtn = tools.createEl("button", {
            cls: `hub-filter-pill hub-filter-btn${rightCls()}${activeFilters > 0 ? " is-active" : ""}`,
            attr: { "aria-label": "Filter", title: "Filter items by tags, category, status, and more" },
          });
          setIcon(filterBtn.createSpan({ cls: "hub-filter-icon" }), "funnel");
          filterBtn.createSpan({ text: activeFilters > 0 ? `Filter (${activeFilters})` : "Filter" });
          filterBtn.onclick = (e) => {
            e.stopPropagation();
            this.closeColumnsPopover();
            const rect = filterBtn.getBoundingClientRect();
            this.handlers.onOpenFilterMenu?.(rect.left, rect.bottom + 4, filterBtn);
          };
        }

        if (this.handlers.getWallDisplay && this.handlers.onSetWallDisplay) {
          const dispBtn = tools.createEl("button", {
            cls: `hub-filter-pill hub-filter-btn${rightCls()}`,
            attr: { "aria-label": "Display", title: "Wall layout, tile size, sort order, and card display" },
          });
          setIcon(dispBtn.createSpan({ cls: "hub-filter-icon" }), "sliders-horizontal");
          dispBtn.createSpan({ text: "Display" });
          dispBtn.onclick = (e) => {
            e.stopPropagation();
            if (this.colsPopover) {
              this.closeColumnsPopover();
              return;
            }
            const rect = dispBtn.getBoundingClientRect();
            this.openWallDisplayPopover(rect.left, rect.bottom + 4, dispBtn);
          };
        }

        const selectBtn = tools.createEl("button", {
          cls: `hub-filter-pill hub-filter-btn${rightCls()}`,
          attr: { "aria-label": "Select", title: "Select multiple cards for bulk actions (or Shift+click cards)" },
        });
        setIcon(selectBtn.createSpan({ cls: "hub-filter-icon" }), "check-square");
        selectBtn.createSpan({ text: "Select" });
        selectBtn.onclick = () => {
          this.closeColumnsPopover();
          this.wallSelectionMode = true;
          this.handlers.onWallSelectionMode?.(true);
          this.renderStatusBar();
        };
      }
      return;
    }

    if (this.mode === "notes") {
      const scanFolders = this.handlers.getScanFolders();
      const folderFiltered = this.applyFolderFilter(this.noteLinks, scanFolders);
      const archivedSet = new Set(this.handlers.getArchivedNoteLinks?.() ?? []);
      const pendingSet = this.handlers.getPendingNoteLinks?.();
      const activeLinks = folderFiltered.filter(
        (e) =>
          !archivedSet.has(e.normalizedUrl) &&
          !(pendingSet && pendingSet.has(e.normalizedUrl))
      );
      const archivedCount = folderFiltered.filter((e) => archivedSet.has(e.normalizedUrl)).length;
      const unsaved = activeLinks.filter((e) => !e.savedPath).length;
      const pills: Array<{ id: "unsaved" | "all"; label: string }> = [
        { id: "unsaved", label: `Unsaved (${unsaved})` },
        { id: "all", label: `All links (${activeLinks.length})` },
      ];
      this.notesUnsavedPillEl = null;
      this.notesAllPillEl = null;
      this.notesArchiveBtnEl = null;
      for (const p of list && picking ? [] : pills) {
        const btn = this.statusBar.createEl("button", {
          cls: `hub-filter-pill${this.notesFilter === p.id ? " is-active" : ""}`,
          text: p.label,
        });
        if (p.id === "unsaved") this.notesUnsavedPillEl = btn;
        else this.notesAllPillEl = btn;
        btn.onclick = () => {
          this.notesFilter = p.id;
          this.selectedNoteUrls.clear();
          this.lastNoteAnchorUrl = null;
          this.scroller.scrollTop = 0;
          this.renderStatusBar();
          this.renderBody();
        };
      }

      // A list has every order in its header.
      if (!list) {
        const mostLinkedBtn = this.statusBar.createEl("button", {
          cls: `hub-filter-pill${this.notesSortCol === "refs" ? " is-active" : ""}`,
          text: "Most linked",
          attr: { title: "Sort by how many vault notes reference each link" },
        });
        mostLinkedBtn.onclick = () => {
          this.notesSortCol = this.notesSortCol === "refs" ? "recent" : "refs";
          this.scroller.scrollTop = 0;
          this.renderStatusBar();
          this.renderBody();
        };
      }

      const multiNotes = this.notesSelectionMode || this.selectedNoteUrls.size > 1;
      if (multiNotes) {
        const count = this.selectedNoteUrls.size;
        this.statusBar.createSpan({
          cls: "hub-sel-count hub-filter-right",
          text:
            count > 0
              ? Platform.isMobile
                ? `${count} selected`
                : `${count} selected · right-click or drag to category`
              : Platform.isMobile
                ? "Tap to select"
                : "Click links to select",
        });

        if (count > 0) {
          if (this.handlers.onBulkAddNoteLinks) {
            const catBtn = this.statusBar.createEl("button", {
              cls: "hub-filter-pill hub-filter-btn",
              attr: { "aria-label": `Add ${count} links to a category` },
            });
            setIcon(catBtn.createSpan({ cls: "hub-filter-icon" }), "folder-input");
            catBtn.createSpan({ text: "Add to category" });
            opensMenu(catBtn, () => {
              const rect = catBtn.getBoundingClientRect();
              this.handlers.onBulkAddNoteLinks?.(
                [...this.selectedNoteUrls],
                rect.left,
                rect.bottom + 4
              );
            });
          }
          if (this.notesFilter === "archived") {
            const restoreBtn = this.statusBar.createEl("button", {
              cls: "hub-filter-pill hub-filter-btn",
              attr: { "aria-label": `Restore ${count} links to From vault` },
            });
            setIcon(restoreBtn.createSpan({ cls: "hub-filter-icon" }), "rotate-ccw");
            restoreBtn.createSpan({ text: "Restore" });
            restoreBtn.onclick = () => {
              this.handlers.onUnarchiveNoteLinks?.([...this.selectedNoteUrls]);
            };
          } else {
            const archiveBtn = this.statusBar.createEl("button", {
              cls: "hub-filter-pill hub-filter-btn",
              attr: { "aria-label": `Archive ${count} links (hide from From vault)` },
            });
            setIcon(archiveBtn.createSpan({ cls: "hub-filter-icon" }), "trash-2");
            archiveBtn.createSpan({ text: "Archive" });
            archiveBtn.onclick = () => {
              this.handlers.onArchiveNoteLinks?.([...this.selectedNoteUrls]);
            };
          }
        }

        const allFilteredUrls = this.getFilteredNoteLinks().map((e) => e.url);
        const allSelected =
          allFilteredUrls.length > 0 && allFilteredUrls.every((u) => this.selectedNoteUrls.has(u));
        const toggleAllBtn = this.statusBar.createEl("button", {
          cls: "hub-filter-pill",
          text: allSelected ? "Clear" : "Select all",
        });
        toggleAllBtn.onclick = () => {
          if (allSelected) this.selectedNoteUrls.clear();
          else this.selectedNoteUrls = new Set(allFilteredUrls);
          this.renderStatusBar();
          this.renderBody();
        };

        const doneBtn = this.statusBar.createEl("button", {
          cls: "hub-filter-pill is-active",
          text: "Done",
        });
        doneBtn.onclick = () => this.clearNoteLinkSelection();
        return;
      }

      const folderBtn = tools.createEl("button", {
        cls: `hub-filter-pill hub-filter-btn hub-filter-right${scanFolders.length > 0 ? " is-active" : ""}`,
      });
      this.filterButtonEl = folderBtn;
      this.paintFolderButton(scanFolders);
      folderBtn.onclick = (e) => {
        e.stopPropagation();
        this.toggleFolderPicker(folderBtn);
      };

      const selectBtn = tools.createEl("button", {
        cls: "hub-filter-pill hub-filter-btn",
        attr: { "aria-label": "Select", title: "Select multiple links to add to a category, archive, or drag in bulk (or Shift+click rows)" },
      });
      setIcon(selectBtn.createSpan({ cls: "hub-filter-icon" }), "check-square");
      selectBtn.createSpan({ text: "Select" });
      selectBtn.onclick = () => {
        this.notesSelectionMode = true;
        this.renderStatusBar();
        this.renderBody();
      };

      const rescan = this.statusBar.createEl("button", {
        cls: "hub-filter-pill",
        text: "Rescan",
      });
      rescan.onclick = () => this.handlers.onRefreshNotes();

      // Quiet icon-only trash bin for archived From Notes links (also accepts dragged links!)
      const trashLabel =
        this.notesFilter === "archived"
          ? "Back to From vault"
          : archivedCount > 0
            ? `Archived links (${archivedCount})`
            : "Archived links";
      const archiveToggle = tools.createEl("button", {
        cls: `hub-archive-btn${this.notesFilter === "archived" ? " is-active" : ""}`,
        attr: { type: "button", title: trashLabel, "aria-label": trashLabel },
      });
      this.notesArchiveBtnEl = archiveToggle;
      setIcon(archiveToggle, "trash-2");
      archiveToggle.onclick = () => {
        this.notesFilter = this.notesFilter === "archived" ? "unsaved" : "archived";
        this.selectedNoteUrls.clear();
        this.lastNoteAnchorUrl = null;
        this.scroller.scrollTop = 0;
        this.renderStatusBar();
        this.renderBody();
      };
      archiveToggle.addEventListener("dragover", (e: DragEvent) => {
        if (!e.dataTransfer?.types.includes(NOTE_LINK_DRAG_TYPE)) return;
        if (this.notesFilter === "archived") return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        archiveToggle.addClass("is-target");
      });
      archiveToggle.addEventListener("dragleave", (e: DragEvent) => {
        if (e.relatedTarget instanceof Node && archiveToggle.contains(e.relatedTarget)) return;
        archiveToggle.removeClass("is-target");
      });
      archiveToggle.addEventListener("drop", (e: DragEvent) => {
        archiveToggle.removeClass("is-target");
        const raw = e.dataTransfer?.getData(NOTE_LINK_DRAG_TYPE);
        if (!raw || this.notesFilter === "archived") return;
        e.preventDefault();
        e.stopPropagation();
        const urls = raw.split("\n").filter(Boolean);
        if (urls.length > 0) this.handlers.onArchiveNoteLinks?.(urls);
      });
      return;
    }
    this.closeFilterPopover();

    const projected = this.models.map((m) => toTableRow(m));
    if (!list || !picking) {
      this.appendStatusPills(projected, () => {
        this.dropHiddenPicks();
        this.renderStatusBar();
        this.renderBody();
      });
    }

    const multiActive = this.selectionMode || this.selectedIds.size > 1;
    if (multiActive) {
      const count = this.selectedIds.size;
      this.statusBar.createSpan({
        cls: "hub-sel-count hub-filter-right",
        text: count > 0 ? `${count} selected` : Platform.isMobile ? "Tap to select" : "Click rows to select",
      });

      if (count > 0) {
        this.appendBulkClippingButtons([...this.selectedIds]);
      }

      const allFilteredIds = filterByReadingStatus(projected, this.readingFilter).map((r) => r.id);
      const allSelected =
        allFilteredIds.length > 0 && allFilteredIds.every((id) => this.selectedIds.has(id));
      const toggleAllBtn = this.statusBar.createEl("button", {
        cls: "hub-filter-pill",
        text: allSelected ? "Clear" : "Select all",
      });
      toggleAllBtn.onclick = () => {
        if (allSelected) {
          this.selectedIds.clear();
        } else {
          this.selectedIds = new Set(allFilteredIds);
        }
        this.handlers.onSelect([...this.selectedIds]);
        this.renderStatusBar();
        this.renderBody();
      };

      const doneBtn = this.statusBar.createEl("button", {
        cls: "hub-filter-pill is-active",
        text: "Done",
      });
      doneBtn.onclick = () => this.exitSelectionMode();
    } else {
      let placedRight = false;
      const rightCls = (): string => {
        if (placedRight) return "";
        placedRight = true;
        return " hub-filter-right";
      };

      if (this.handlers.onOpenFilterMenu) {
        const activeFilters = this.handlers.getActiveFilterCount?.() ?? 0;
        const filterBtn = tools.createEl("button", {
          cls: `hub-filter-pill hub-filter-btn${rightCls()}${activeFilters > 0 ? " is-active" : ""}`,
          attr: { "aria-label": "Filter", title: "Filter items by tags, category, status, and more" },
        });
        setIcon(filterBtn.createSpan({ cls: "hub-filter-icon" }), "funnel");
        filterBtn.createSpan({ text: activeFilters > 0 ? `Filter (${activeFilters})` : "Filter" });
        filterBtn.onclick = (e) => {
          e.stopPropagation();
          this.closeColumnsPopover();
          const rect = filterBtn.getBoundingClientRect();
          this.handlers.onOpenFilterMenu?.(rect.left, rect.bottom + 4, filterBtn);
        };
      }

      const colsBtn = tools.createEl("button", {
        cls: `hub-filter-pill hub-filter-btn${rightCls()}`,
        attr: { "aria-label": "Columns", title: "Show, hide, and drag to reorder table columns" },
      });
      setIcon(colsBtn.createSpan({ cls: "hub-filter-icon" }), "columns-3");
      colsBtn.createSpan({ text: "Columns" });
      colsBtn.onclick = (e) => {
        e.stopPropagation();
        if (this.colsPopover) {
          this.closeColumnsPopover();
          return;
        }
        const rect = colsBtn.getBoundingClientRect();
        this.openColumnsPopover(rect.left, rect.bottom + 4, colsBtn);
      };

      const selectBtn = tools.createEl("button", {
        cls: "hub-filter-pill hub-filter-btn",
        attr: { "aria-label": "Select", title: "Select multiple items for bulk actions (or Shift+click rows)" },
      });
      setIcon(selectBtn.createSpan({ cls: "hub-filter-icon" }), "check-square");
      selectBtn.createSpan({ text: "Select" });
      selectBtn.onclick = () => {
        this.closeColumnsPopover();
        this.selectionMode = true;
        this.handlers.onSelect([...this.selectedIds]);
        this.renderStatusBar();
        this.renderBody();
      };
    }
  }

  refreshStatusBar(): void {
    this.renderStatusBar();
  }

  /** Syncs the top-left sidebar toggle button's icon and tooltip with the 3-state sidebar mode. */
  setSidebarMode(mode: SidebarMode): void {
    const btn = this.sidebarToggleBtn;
    if (!btn) return;
    btn.empty();
    const phone = this.handlers.getLayoutTier() === "phone";
    btn.toggleClass("is-place", phone);
    if (phone) {
      // After the name of the place on screen: this is where another is chosen.
      setIcon(btn, "chevron-down");
      btn.setAttribute("title", "Categories");
      return;
    }
    const icon =
      mode === "expanded"
        ? "panel-left-close"
        : mode === "icons"
          ? "panel-left-dashed"
          : "panel-left-open";
    setIcon(btn, icon);
    const tip =
      mode === "expanded"
        ? "Sidebar: Expanded · click for icons only ([)"
        : mode === "icons"
          ? "Sidebar: Icons only · click to collapse ([)"
          : "Sidebar: Collapsed · click to expand ([)";
    btn.setAttribute("title", tip);
    btn.toggleClass("is-compact", mode === "icons");
    btn.toggleClass("is-collapsed", mode === "collapsed");
  }

  private appendBulkClippingButtons(ids: string[]): void {
    if (this.handlers.onBulkMove) {
      const moveBtn = this.statusBar.createEl("button", {
        cls: "hub-filter-pill hub-filter-btn",
        attr: { title: "Move selected items to a category" },
      });
      setIcon(moveBtn.createSpan({ cls: "hub-filter-icon" }), "folder-input");
      moveBtn.createSpan({ text: "Move" });
      opensMenu(moveBtn, () => {
        const rect = moveBtn.getBoundingClientRect();
        this.handlers.onBulkMove?.(ids, rect.left, rect.bottom + 4);
      });
    }

    if (this.handlers.onBulkTag) {
      const tagBtn = this.statusBar.createEl("button", {
        cls: "hub-filter-pill hub-filter-btn",
        attr: { title: "Add or remove tags on selected items" },
      });
      setIcon(tagBtn.createSpan({ cls: "hub-filter-icon" }), "tag");
      tagBtn.createSpan({ text: "Tag" });
      tagBtn.onclick = (e) => {
        e.stopPropagation();
        this.handlers.onBulkTag?.(ids);
      };
    }

    if (this.handlers.onBulkStatus) {
      const statusBtn = this.statusBar.createEl("button", {
        cls: "hub-filter-pill hub-filter-btn",
        attr: { title: "Set status for selected items" },
      });
      setIcon(statusBtn.createSpan({ cls: "hub-filter-icon" }), "check-circle-2");
      statusBtn.createSpan({ text: "Status" });
      opensMenu(statusBtn, () => {
        const rect = statusBtn.getBoundingClientRect();
        this.handlers.onBulkStatus?.(ids, rect.left, rect.bottom + 4);
      });
    }

    if (this.handlers.onBulkDelete) {
      const delBtn = this.statusBar.createEl("button", {
        cls: "hub-filter-pill hub-filter-btn hub-filter-danger",
        attr: { title: "Delete selected items" },
      });
      setIcon(delBtn.createSpan({ cls: "hub-filter-icon" }), "trash-2");
      delBtn.createSpan({ text: "Delete" });
      delBtn.onclick = (e) => {
        e.stopPropagation();
        this.handlers.onBulkDelete?.(ids);
      };
    }
  }

  private closeColumnsPopover(): void {
    this.colsCleanup?.();
    this.colsCleanup = null;
    this.colsPopover?.remove();
    this.colsPopover = null;
  }

  /** Native Obsidian-styled Wall display popover (tile size, sort, card toggles, autoplay). */
  private openWallDisplayPopover(x: number, y: number, anchorEl?: HTMLElement): void {
    this.closeColumnsPopover();
    const getDisplay = this.handlers.getWallDisplay;
    const setDisplay = this.handlers.onSetWallDisplay;
    if (!getDisplay || !setDisplay) return;

    const doc = this.root.doc;
    const pop = doc.body.createDiv({ cls: "hub-cols-popover hub-display-popover" });
    this.colsPopover = pop;

    const state = { ...getDisplay() };

    // 1. Tile size segmented control (XS / S / M / L / XL)
    const sizeHead = pop.createDiv({ cls: "hub-display-head" });
    sizeHead.createSpan({ cls: "hub-display-title", text: "Tile size" });
    const sizeSeg = pop.createDiv({ cls: "hub-display-seg" });
    const sizes: Array<{ id: DensityStage; short: string; label: string }> = [
      { id: "xs", short: "XS", label: "Tiny" },
      { id: "s", short: "S", label: "Small" },
      { id: "m", short: "M", label: "Medium" },
      { id: "l", short: "L", label: "Large" },
      { id: "xl", short: "XL", label: "Huge" },
    ];
    const sizeBtns = new Map<DensityStage, HTMLButtonElement>();
    for (const s of sizes) {
      const btn = sizeSeg.createEl("button", {
        cls: `hub-display-seg-btn${state.tileSize === s.id ? " is-active" : ""}`,
        text: s.short,
        attr: { type: "button", title: s.label },
      });
      sizeBtns.set(s.id, btn);
      btn.onclick = (e) => {
        e.stopPropagation();
        state.tileSize = s.id;
        for (const [k, el] of sizeBtns.entries()) el.toggleClass("is-active", k === s.id);
        setDisplay({ ...state });
      };
    }

    // 2. Sort order dropdown
    const orderRow = pop.createDiv({ cls: "hub-display-select-row" });
    orderRow.createSpan({ cls: "hub-display-title", text: "Order" });
    const orderSelect = orderRow.createEl("select", { cls: "dropdown hub-display-select" });
    const orders: Array<{ id: WallOrder; label: string }> = [
      { id: "newest", label: "Newest first" },
      { id: "updated", label: "Recently updated" },
      { id: "title", label: "Title (A–Z)" },
      { id: "shuffled", label: "Shuffled" },
    ];
    for (const o of orders) {
      const opt = orderSelect.createEl("option", { value: o.id, text: o.label });
      if (state.order === o.id) opt.selected = true;
    }
    orderSelect.onchange = () => {
      state.order = orderSelect.value as WallOrder;
      setDisplay({ ...state });
    };

    // 3. When videos play. Nothing hovers under a finger.
    const playRow = pop.createDiv({ cls: "hub-display-select-row" });
    playRow.createSpan({ cls: "hub-display-title", text: COPY.autoplayVideo.name });
    const playSelect = playRow.createEl("select", { cls: "dropdown hub-display-select" });
    const touch = this.handlers.getLayoutTier() !== "desktop";
    playSelect.createEl("option", { value: "view", text: PLAY_LABELS.view });
    playSelect.createEl("option", { value: "hover", text: touch ? "When opened" : PLAY_LABELS.hover });
    playSelect.value = state.autoplayVideo ? "view" : "hover";
    playSelect.onchange = () => {
      state.autoplayVideo = playSelect.value === "view";
      setDisplay({ ...state });
    };

    // 4. Card display switches
    const listEl = pop.createDiv({ cls: "hub-cols-list hub-cols-sep" });
    const rows: Array<{
      key: "title" | "tags" | "category" | "groupSubfolders";
      label: string;
      icon: string;
    }> = [
      { key: "title", label: "Title on hover", icon: "type" },
      { key: "tags", label: "Tags on hover", icon: "tag" },
      { key: "category", label: "Category badge", icon: "folder" },
      { key: "groupSubfolders", label: "Group subcategories", icon: "folders" },
    ];

    // Nothing hovers on a phone.
    const phone = this.handlers.getLayoutTier() === "phone";
    for (const r of rows) {
      if (phone && (r.key === "title" || r.key === "tags")) continue;
      this.appendSwitchRow(
        listEl,
        r.label,
        state[r.key],
        (on) => {
          state[r.key] = on;
          setDisplay({ ...state });
        },
        r.icon
      );
    }
    this.appendStatusFiltersSwitch(listEl, "funnel");

    const place = (): void => {
      const vw = doc.documentElement.clientWidth;
      const vh = doc.documentElement.clientHeight;
      const rect = pop.getBoundingClientRect();
      const popW = rect.width || 248;
      const popH = rect.height || 260;
      const anchorRight = anchorEl ? anchorEl.getBoundingClientRect().right : x + popW;
      const left = x + popW > vw - 12 ? anchorRight - popW : x;
      pop.style.left = `${Math.max(8, Math.min(left, vw - popW - 8))}px`;
      pop.style.top = `${Math.max(8, Math.min(y, vh - popH - 8))}px`;
    };
    place();
    doc.defaultView?.requestAnimationFrame(place);

    const onOutside = (e: PointerEvent): void => {
      const target = e.target as Node | null;
      if (target && pop.contains(target)) return;
      if (target && anchorEl?.contains(target)) return;
      this.closeColumnsPopover();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.closeColumnsPopover();
      }
    };
    doc.addEventListener("pointerdown", onOutside, true);
    doc.addEventListener("keydown", onKey, true);
    this.colsCleanup = () => {
      doc.removeEventListener("pointerdown", onOutside, true);
      doc.removeEventListener("keydown", onKey, true);
    };
  }

  /**
   * Native-styled dropdown popover for toggling and drag-reordering table columns.
   * Top row = leftmost column, bottom row = rightmost column.
   */
  private openColumnsPopover(x: number, y: number, anchorEl?: HTMLElement): void {
    this.closeColumnsPopover();
    const doc = this.root.doc;
    const pop = doc.body.createDiv({ cls: "hub-cols-popover" });
    this.colsPopover = pop;

    const listEl = pop.createDiv({ cls: "hub-cols-list" });
    const foot = pop.createDiv({ cls: "hub-cols-foot" });
    foot.createSpan({ cls: "hub-cols-hint", text: "Drag to reorder" });
    const resetBtn = foot.createEl("button", { cls: "hub-cols-reset", text: "Reset" });
    resetBtn.onclick = (e) => {
      e.stopPropagation();
      this.handlers.onSetTableColumns([...DEFAULT_TABLE_COLUMNS]);
      this.handlers.onSetTableColumnOrder([...DEFAULT_COLUMN_ORDER]);
      this.handlers.onSetTableColumnWidths({});
      paint();
      this.renderBody();
    };

    const defById = new Map(ALL_TABLE_COLUMN_DEFS.map((d) => [d.id, d]));

    let dragId: TableColumnId | null = null;
    let dropTarget: { id: TableColumnId; place: "before" | "after" } | null = null;
    let dragging = false;
    let startY = 0;

    const clearDropMarks = (): void => {
      for (const el of Array.from(listEl.querySelectorAll(".hub-col-opt"))) {
        el.removeClass("is-dragging");
        el.removeClass("is-drop-before");
        el.removeClass("is-drop-after");
      }
    };

    const paint = (): void => {
      listEl.empty();
      const order = normalizeColumnOrder(this.handlers.getTableColumnOrder());
      const active = new Set<string>(this.activeColumns());

      for (const id of order) {
        const def = defById.get(id);
        if (!def) continue;
        const isPinned = Boolean(def.pinned);
        const isChecked = isPinned || active.has(id);

        const row = listEl.createDiv({ cls: "hub-col-opt" });
        row.dataset.colId = id;

        const grip = row.createSpan({ cls: "hub-col-grip" });
        setIcon(grip, "grip-vertical");

        const check = row.createEl("input", {
          type: "checkbox",
          cls: "hub-col-check-box",
          attr: { "aria-label": `Show ${def.label} column` },
        });
        check.checked = isChecked;
        if (isPinned) check.disabled = true;

        const toggleColumn = (): void => {
          if (isPinned) return;
          const next = new Set(this.activeColumns());
          const optId = id as TableOptionalColumn;
          if (next.has(optId)) next.delete(optId);
          else next.add(optId);
          const validIds = TABLE_COLUMN_DEFS.map((d) => d.id).filter((k) => next.has(k));
          this.handlers.onSetTableColumns(validIds);
          paint();
          this.renderBody();
        };

        check.onclick = (e) => {
          e.stopPropagation();
          toggleColumn();
        };
        check.onpointerdown = (e) => e.stopPropagation();

        row.createSpan({ cls: "hub-col-opt-label", text: def.label });
        if (isPinned) {
          row.createSpan({ cls: "hub-col-opt-pin", text: "Pinned" });
        }

        row.onpointerdown = (e: PointerEvent) => {
          if (e.button !== 0) return;
          // A finger on the row may be scrolling the list; the grip is what it drags by.
          const drags = e.pointerType !== "touch" || grip.contains(e.target as Node);
          if (drags) e.preventDefault();
          dragId = id;
          dropTarget = null;
          dragging = false;
          startY = e.clientY;

          const onMove = (ev: PointerEvent): void => {
            if (!dragId) return;
            if (!dragging && Math.abs(ev.clientY - startY) < 4) return;
            dragging = true;
            if (!drags) return;
            clearDropMarks();
            const srcRow = listEl.querySelector<HTMLElement>(`.hub-col-opt[data-col-id="${dragId}"]`);
            srcRow?.addClass("is-dragging");

            const rows = Array.from(listEl.querySelectorAll<HTMLElement>(".hub-col-opt"));
            let hit: { el: HTMLElement; id: TableColumnId; place: "before" | "after" } | null = null;
            for (const candidate of rows) {
              const cid = candidate.dataset.colId as TableColumnId | undefined;
              if (!cid || cid === dragId) continue;
              const rect = candidate.getBoundingClientRect();
              if (ev.clientY >= rect.top && ev.clientY <= rect.bottom) {
                const mid = rect.top + rect.height / 2;
                hit = { el: candidate, id: cid, place: ev.clientY < mid ? "before" : "after" };
                break;
              }
            }
            if (!hit && rows.length > 0) {
              const first = rows[0];
              const last = rows[rows.length - 1];
              const firstRect = first.getBoundingClientRect();
              const lastRect = last.getBoundingClientRect();
              if (ev.clientY < firstRect.top && first.dataset.colId !== dragId) {
                hit = { el: first, id: first.dataset.colId as TableColumnId, place: "before" };
              } else if (ev.clientY > lastRect.bottom && last.dataset.colId !== dragId) {
                hit = { el: last, id: last.dataset.colId as TableColumnId, place: "after" };
              }
            }

            if (hit) {
              dropTarget = { id: hit.id, place: hit.place };
              hit.el.addClass(hit.place === "before" ? "is-drop-before" : "is-drop-after");
            } else {
              dropTarget = null;
            }
          };

          const onUp = (ev: PointerEvent): void => {
            doc.removeEventListener("pointermove", onMove, true);
            doc.removeEventListener("pointerup", onUp, true);
            doc.removeEventListener("pointercancel", onUp, true);
            const wasDragging = dragging;
            const from = dragId;
            const target = dropTarget;
            dragId = null;
            dropTarget = null;
            dragging = false;
            clearDropMarks();

            if (wasDragging && from && target) {
              const nextOrder = reorderColumn(
                this.handlers.getTableColumnOrder(),
                from,
                target.id,
                target.place
              );
              this.handlers.onSetTableColumnOrder(nextOrder);
              paint();
              this.renderBody();
            } else if (!wasDragging && !isPinned && ev.type === "pointerup") {
              toggleColumn();
            }
          };

          doc.addEventListener("pointermove", onMove, true);
          doc.addEventListener("pointerup", onUp, true);
          doc.addEventListener("pointercancel", onUp, true);
        };
      }

      const footer = listEl.createDiv({ cls: "hub-cols-sep" });
      const saveDetailed = this.handlers.onSetShowDetailedProgress;
      // The list has one way to show it, the bar.
      if (saveDetailed && !this.listMode()) {
        const detailed = Boolean(this.handlers.getShowDetailedProgress?.());
        this.appendSwitchRow(footer, "Detailed progress", detailed, (on) => {
          saveDetailed(on);
          this.renderBody();
        });
      }
      this.appendStatusFiltersSwitch(footer);
    };

    paint();

    // Position inside viewport bounds
    const place = (): void => {
      const win = doc.defaultView;
      const w = pop.offsetWidth || 214;
      const h = pop.offsetHeight || 280;
      const vw = win?.innerWidth ?? 800;
      const vh = win?.innerHeight ?? 600;
      const anchorRight = anchorEl ? anchorEl.getBoundingClientRect().right : x + w;
      const left = x + w > vw - 12 ? anchorRight - w : x;
      const maxX = Math.max(8, vw - w - 8);
      const maxY = Math.max(8, vh - h - 8);
      pop.style.left = `${Math.max(8, Math.min(left, maxX))}px`;
      pop.style.top = `${Math.max(8, Math.min(y, maxY))}px`;
    };
    doc.defaultView?.requestAnimationFrame(place);

    const onOutside = (e: PointerEvent): void => {
      const target = e.target as Node | null;
      if (target && pop.contains(target)) return;
      if (target && anchorEl?.contains(target)) return;
      this.closeColumnsPopover();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.closeColumnsPopover();
      }
    };
    doc.addEventListener("pointerdown", onOutside, true);
    doc.addEventListener("keydown", onKey, true);
    this.colsCleanup = () => {
      doc.removeEventListener("pointerdown", onOutside, true);
      doc.removeEventListener("keydown", onKey, true);
    };
  }

  private activeColumns(): TableOptionalColumn[] {
    const raw = this.handlers.getTableColumns();
    const valid = new Set(TABLE_COLUMN_DEFS.map((d) => d.id));
    return raw.filter((id) => valid.has(id));
  }

  /**
   * Whether each item is one row of two lines rather than a cell per column.
   *
   * A phone has no width for columns, and neither has a window dragged as
   * narrow as one. The columns that are switched on fill the second line.
   */
  private listMode(): boolean {
    // Behind another tab the pane measures nothing, which is not a narrow one.
    if (this.lastRootW > 0 && this.root.clientWidth === 0) return this.root.hasClass("is-list-mode");
    return (
      this.handlers.getLayoutTier() === "phone" || this.root.win.innerWidth <= NARROW_WINDOW
    );
  }

  /**
   * Whether the columns share the table's width rather than keep their own and
   * scroll. On a tablet they never share it: a finger can scroll to the rest.
   */
  private sharesWidth(avail: number): boolean {
    return (
      this.handlers.getLayoutTier() === "desktop" && avail > 0 && avail < NARROW_TABLE_PANE
    );
  }

  private estimatedRowHeight(): number {
    return this.listMode() ? LIST_ROW_HEIGHT : 35;
  }

  private mountVirtualTable(
    tbody: HTMLElement,
    total: number,
    colSpan: number,
    paintAt: (index: number, targetBody: HTMLElement) => void,
    preserveScrollTop: number
  ): void {
    const rowHeight = this.estimatedRowHeight();
    this.virtualState = {
      tbody,
      total,
      colSpan,
      rowHeight,
      start: -1,
      end: -1,
      paintAt,
    };
    const maxScroll = Math.max(
      0,
      contentRowsHeight(total, rowHeight, this.inlineBlock) +
        this.barsInset -
        (this.scroller.clientHeight || 0)
    );
    const targetScroll = Math.min(Math.max(0, preserveScrollTop), maxScroll);
    this.syncVirtualSlice(true, targetScroll);
    this.scroller.scrollTop = targetScroll;
    // After layout settles (e.g. following a large batch delete/archive), re-check the
    // real clamped scrollTop and measured row height so rows are never stranded off-screen.
    window.requestAnimationFrame(() => {
      const state = this.virtualState;
      if (!state || !state.tbody.isConnected) return;
      const firstRow = state.tbody.querySelector<HTMLElement>(
        "tr.hub-row:not(.goko-tablet-open-row)"
      );
      if (firstRow) {
        const measured = Math.round(firstRow.getBoundingClientRect().height);
        if (measured >= 24 && measured <= 96 && Math.abs(measured - state.rowHeight) >= 2) {
          state.rowHeight = measured;
          if (this.inlineBlock && this.tabletRowBarActive()) {
            this.inlineBlock = {
              ...this.inlineBlock,
              rowExtra: Math.max(0, TABLET_OPEN_ROW_HEIGHT - measured),
            };
          }
          this.syncVirtualSlice(true);
          this.pinInline();
          return;
        }
      }
      this.syncVirtualSlice(false);
      this.pinInline();
    });
  }

  /**
   * Appends chunked virtual spacer rows backed by real block `<div>` elements
   * (max 12,000px per row) so Blink/TableNG never collapses an empty `<td>` or
   * clamps a single huge `<tr>` on lists of thousands of links.
   */
  private appendSpacerRows(tbody: HTMLElement, totalHeight: number, colSpan: number): void {
    const MAX_CHUNK = 12000;
    let remaining = Math.max(0, Math.round(totalHeight));
    while (remaining > 0) {
      const chunk = Math.min(MAX_CHUNK, remaining);
      remaining -= chunk;
      const row = tbody.createEl("tr", {
        cls: "hub-vspacer",
        attr: { "aria-hidden": "true" },
      });
      const td = row.createEl("td", { attr: { colspan: String(colSpan) } });
      const fill = td.createDiv({ cls: "hub-vspacer-fill" });
      fill.style.height = `${chunk}px`;
    }
  }

  /**
   * The hole the inline block stands in, as a row of the table.
   *
   * The tbody is replaced on every scroll step and the block is not part of
   * it, on purpose: a block rebuilt with the rows would take the caret out of
   * whatever field was in it. So the list leaves the block's height behind as
   * a gap, and the block sits over it, pinned or not.
   */
  private appendInlineSlot(tbody: HTMLElement, height: number, colSpan: number): void {
    const row = tbody.createEl("tr", {
      cls: "hub-inline-slot",
      attr: { "aria-hidden": "true" },
    });
    const td = row.createEl("td", { attr: { colspan: String(colSpan) } });
    td.createDiv({ cls: "hub-vspacer-fill" }).style.height = `${Math.max(0, Math.round(height))}px`;
  }

  private syncVirtualSlice(force: boolean, scrollTopOverride?: number): void {
    const state = this.virtualState;
    if (!state || !state.tbody.isConnected) return;

    const scrollTop = Math.max(
      0,
      (scrollTopOverride ?? this.scroller.scrollTop) - this.barsInset
    );
    const viewportH = this.scroller.clientHeight || this.root.clientHeight || 640;
    const block = this.inlineBlock;
    const win = computeVirtualWindow(
      state.total,
      scrollTop,
      viewportH,
      state.rowHeight,
      12,
      block
    );

    if (!force && win.start === state.start && win.end === state.end) return;
    state.start = win.start;
    state.end = win.end;

    const nextBody = this.root.doc.createElement("tbody");
    if (win.topPad > 0) {
      this.appendSpacerRows(nextBody, win.topPad, state.colSpan);
    }

    for (let i = win.start; i < win.end; i++) {
      state.paintAt(i, nextBody);
      // The block stands where its row's slot is, in the same list: rows above
      // it are unmoved, and this hole is what puts the rows below it lower.
      if (block && i === block.index) this.appendInlineSlot(nextBody, block.height, state.colSpan);
    }

    if (win.bottomPad > 0) {
      this.appendSpacerRows(nextBody, win.bottomPad, state.colSpan);
    }

    state.tbody.replaceWith(nextBody);
    state.tbody = nextBody;
    // The rows are new, so the open one has lost its hidden cells.
    if (this.rowBar?.isConnected) this.hideCoveredCells();
  }

  private renderBody(): void {
    // A field in the inline block has the caret and this rebuild replaces
    // every row of the list the block is standing in. Keep the list as it is
    // and take the next refresh: the edit being typed is what changes the
    // data anyway, and it comes back through here when it is written.
    if (this.inline?.isEditing()) {
      this.bodyDirty = true;
      return;
    }
    this.bodyDirty = false;
    const prevScroll = this.scroller.scrollTop;
    this.virtualState = null;
    this.refitTableWidth = null;
    this.scroller.empty();
    if (this.mode === "notes") {
      this.renderNoteLinksTable(prevScroll);
      this.syncInline();
      return;
    }

    const allRows = this.models.map((m) => toTableRow(m));
    const counts = readingCounts(allRows);
    const filtered = filterByReadingStatus(allRows, this.readingFilter);
    const sorted = sortTableRows(filtered, this.sortCol, this.sortDir);
    this.visibleIds = sorted.map((r) => r.id);
    const showCheckboxes = this.selectionMode || this.selectedIds.size > 1;

    this.countEl.setText(
      counts.unread > 0
        ? `${filtered.length} items · ${counts.unread} unread`
        : `${filtered.length} items`
    );

    if (sorted.length === 0) {
      const hasExternalFilter =
        (this.handlers.getActiveFilterCount?.() ?? 0) > 0 || this.searchQuery.trim().length > 0;
      const empty = this.scroller.createDiv({ cls: "hub-empty" });
      empty.createDiv({
        cls: "hub-empty-title",
        text:
          this.models.length === 0
            ? hasExternalFilter
              ? "No items match your filters"
              : "No items in this view yet"
            : "No items match this status filter",
      });
      empty.createDiv({
        cls: "hub-empty-hint",
        text:
          this.models.length === 0
            ? hasExternalFilter
              ? "Adjust your search or clear active filters to see everything here."
              : this.handlers.getLayoutTier() === "phone"
                ? "Clip a link, a photo or a file, or pull links from your vault."
                : "Clip a URL, drop a PDF or EPUB here, or pull links from your vault."
            : "Switch back to All to see every item in this view.",
      });
      const actions = empty.createDiv({ cls: "hub-empty-actions" });
      if (this.models.length === 0 && hasExternalFilter) {
        const clearBtn = actions.createEl("button", {
          cls: "mod-cta",
          text: "Clear filters",
          attr: { type: "button" },
        });
        clearBtn.onclick = () => {
          this.searchQuery = "";
          this.searchInput.value = "";
          this.readingFilter = "all";
          this.handlers.onClearAllFilters?.();
          this.handlers.onSearch("");
        };
      } else if (this.models.length === 0) {
        const clipBtn = actions.createEl("button", {
          cls: "mod-cta",
          text: "Clip URL",
          attr: { type: "button" },
        });
        clipBtn.onclick = () => this.handlers.onClipClipboard();
        if (this.handlers.onOpenFromNotes) {
          const fromVaultBtn = actions.createEl("button", {
            text: "Browse From vault",
            attr: { type: "button" },
          });
          fromVaultBtn.onclick = () => this.handlers.onOpenFromNotes?.();
        }
        if (this.handlers.onOpenGuide) {
          const guideBtn = actions.createEl("button", {
            text: "Open guide",
            attr: { type: "button" },
          });
          guideBtn.onclick = () => this.handlers.onOpenGuide?.();
        }
      } else {
        const showAllBtn = actions.createEl("button", {
          text: "Show all",
          attr: { type: "button" },
        });
        showAllBtn.onclick = () => {
          this.readingFilter = "all";
          this.renderStatusBar();
          this.renderBody();
        };
      }
      this.syncInline();
      return;
    }

    const list = this.listMode();
    const hasCustomWidths = !list && Object.keys(this.handlers.getTableColumnWidths()).length > 0;
    const table = this.scroller.createEl("table", {
      cls: [
        "hub-table",
        list ? "goko-list" : "",
        showCheckboxes ? "is-selecting" : "",
        hasCustomWidths ? "has-custom-widths" : "",
      ]
        .filter(Boolean)
        .join(" "),
    });
    const colgroup = table.createEl("colgroup");
    const thead = table.createEl("thead");
    const hrow = thead.createEl("tr");

    if (showCheckboxes) {
      colgroup.createEl("col", { cls: "hub-col-check" });
      const checkTh = hrow.createEl("th", { cls: "hub-col-check hub-th" });
      const allChecked =
        this.visibleIds.length > 0 && this.visibleIds.every((id) => this.selectedIds.has(id));
      const someChecked = !allChecked && this.visibleIds.some((id) => this.selectedIds.has(id));
      const master = checkTh.createEl("input", {
        type: "checkbox",
        cls: "hub-row-check",
        attr: { "aria-label": "Select all visible items" },
      });
      master.checked = allChecked;
      master.indeterminate = someChecked;
      master.onchange = () => {
        if (master.checked) {
          for (const id of this.visibleIds) this.selectedIds.add(id);
        } else {
          for (const id of this.visibleIds) this.selectedIds.delete(id);
        }
        this.handlers.onSelect([...this.selectedIds]);
        this.renderStatusBar();
        this.renderBody();
      };
    }

    const orderedVisibleIds = visibleTableColumns(
      this.handlers.getTableColumnOrder(),
      this.activeColumns()
    );
    if (list) {
      this.paintListHead(hrow, {
        sort: ALL_TABLE_COLUMN_DEFS.map((d) => ({ key: d.sortKey, label: d.label })),
        by: this.sortCol,
        dir: this.sortDir,
        count: `${filtered.length} ${filtered.length === 1 ? "item" : "items"}`,
        pick: (key) => this.sortBy(key),
      });
    } else {
      this.layOutColumns(table, colgroup, thead, hrow, orderedVisibleIds, showCheckboxes);
    }

    const tbody = table.createEl("tbody");
    const colSpan = (list ? 1 : orderedVisibleIds.length) + (showCheckboxes ? 1 : 0);
    this.mountVirtualTable(
      tbody,
      sorted.length,
      colSpan,
      (i, targetBody) =>
        this.paintRow(targetBody, sorted[i], showCheckboxes, orderedVisibleIds, list),
      prevScroll
    );
    // After the list: the block needs the row height the table just settled
    // on, and the row it belongs to needs to be in `visibleIds` to be found.
    this.syncInline();
  }

  /** Those of the picked items the status pill leaves on screen. */
  private shownPicks(models: TileModel[], ids: Iterable<string>): Set<string> {
    const picked = new Set(ids);
    if (this.readingFilter === "all" || picked.size === 0) return picked;
    const rows = models.filter((model) => picked.has(model.id)).map((model) => toTableRow(model));
    return new Set(filterByReadingStatus(rows, this.readingFilter).map((row) => row.id));
  }

  /** Nothing out of sight stays picked, or Delete would take it too. */
  private dropHiddenPicks(): void {
    const shown = this.shownPicks(this.models, this.selectedIds);
    if (shown.size === this.selectedIds.size) return;
    this.selectedIds = shown;
    this.handlers.onSelect([...shown]);
  }

  /** Sorts by a column, or turns the order around when it already is. */
  private sortBy(key: TableSortColumn): void {
    if (this.sortCol === key) {
      this.sortDir = this.sortDir === "asc" ? "desc" : "asc";
    } else {
      this.sortCol = key;
      this.sortDir = key === "created" ? "desc" : "asc";
    }
    this.renderBody();
  }

  /**
   * The list's header: what it is sorted by, which opens the other orders, and
   * how many rows there are. It takes the place of the column headers, which a
   * list has none of.
   */
  private paintListHead<K extends string>(
    hrow: HTMLElement,
    options: {
      sort: ReadonlyArray<{ key: K; label: string }>;
      by: K;
      dir: TableSortDirection;
      count: string;
      pick: (key: K) => void;
    }
  ): void {
    const th = hrow.createEl("th", { cls: "hub-th goko-list-head" });
    const bar = th.createDiv({ cls: "goko-list-bar" });
    const current = options.sort.find((s) => s.key === options.by);
    const button = bar.createEl("button", {
      cls: "goko-list-sort",
      attr: { type: "button", "aria-label": `Sorted by ${current?.label ?? "order"}. Change the order` },
    });
    button.createSpan({ text: current?.label ?? "Sort" });
    const arrow = options.dir === "asc" ? "arrow-up" : "arrow-down";
    setIcon(button.createSpan({ cls: "goko-list-arrow" }), arrow);
    opensMenu(button, () => {
      const menu = new Menu();
      for (const { key, label } of options.sort) {
        const on = key === options.by;
        menu.addItem((item) => {
          item.setTitle(label).onClick(() => options.pick(key));
          if (on) item.setIcon(arrow).setChecked(true);
        });
      }
      const rect = button.getBoundingClientRect();
      menu.showAtPosition({ x: rect.left, y: rect.bottom + 4 });
    });
    bar.createSpan({ cls: "goko-list-count", text: options.count });
  }

  /** The columns, their headers and widths: everything a list row does without. */
  private layOutColumns(
    table: HTMLElement,
    colgroup: HTMLElement,
    thead: HTMLElement,
    hrow: HTMLElement,
    orderedVisibleIds: TableColumnId[],
    showCheckboxes: boolean
  ): void {
    const customWidths = this.handlers.getTableColumnWidths();
    const hasCustomWidths = Object.keys(customWidths).length > 0;
    const defById = new Map(ALL_TABLE_COLUMN_DEFS.map((d) => [d.id, d]));
    const cols: Array<{ id: TableColumnId; key: TableSortColumn; label: string; cls: string }> =
      orderedVisibleIds
        .map((id) => defById.get(id))
        .filter((d): d is NonNullable<typeof d> => Boolean(d))
        .map((d) => ({ id: d.id, key: d.sortKey, label: d.label, cls: d.cls }));

    thead.oncontextmenu = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.openColumnsPopover(e.clientX, e.clientY);
    };

    const colEls = new Map<TableColumnId, HTMLElement>();
    const thEls = new Map<TableColumnId, HTMLElement>();
    const checkColWidth = showCheckboxes ? 30 : 0;
    const colWeight = (id: TableColumnId): number =>
      id === "title"
        ? 44
        : id === "note"
          ? 22
          : id === "source" || id === "tags"
            ? 16
            : id === "progress" || id === "category" || id === "author"
              ? 14
              : 10;
    const colMinPx = (id: TableColumnId): number =>
      id === "title" ? 160 : id === "note" ? 110 : id === "added" ? 76 : 90;
    const totalWeight = cols.reduce((acc, c) => acc + colWeight(c.id), 0) || 100;
    // Until the columns are given widths of their own. A tablet can scroll to
    // the ones that do not fit, so there each is wide enough to be read.
    const roomy = this.handlers.getLayoutTier() === "tablet";
    const colStartPx = (id: TableColumnId): number =>
      !roomy
        ? colMinPx(id)
        : id === "title"
          ? 260
          : id === "note"
            ? 180
            : id === "added"
              ? 90
              : 130;

    const applyAutoWidths = (): void => {
      table.removeClass("has-custom-widths");
      table.setCssProps({ width: "100%" });
      for (const c of cols) {
        const pct = ((colWeight(c.id) / totalWeight) * 100).toFixed(2);
        const cEl = colEls.get(c.id);
        const hEl = thEls.get(c.id);
        if (cEl) cEl.style.width = `${pct}%`;
        if (hEl) hEl.style.width = `${pct}%`;
      }
    };

    const applyTableWidth = (
      widths: Partial<Record<TableColumnId, number>>,
      fitToViewport = true,
      anchorCol?: TableColumnId
    ): void => {
      const avail = Math.max(0, (this.root.clientWidth || this.scroller.clientWidth) - checkColWidth);
      // Too narrow for the columns at their own widths: let responsive CSS
      // size them to 100% of the pane, with no horizontal scroll. A phone
      // does so even before its pane has been measured; a wider one only
      // while it really is that narrow.
      if (this.sharesWidth(avail)) {
        table.setCssProps({ width: "100%" });
        if (this.scroller.scrollLeft !== 0) this.scroller.scrollLeft = 0;
        for (const c of cols) {
          const cEl = colEls.get(c.id);
          const hEl = thEls.get(c.id);
          if (cEl) cEl.setCssProps({ width: "" });
          if (hEl) hEl.setCssProps({ width: "" });
        }
        return;
      }
      const resolved = new Map<TableColumnId, number>();
      let sum = 0;
      for (const c of cols) {
        const fallback =
          avail > 0
            ? Math.max(colStartPx(c.id), Math.round((colWeight(c.id) / totalWeight) * avail))
            : Math.max(colStartPx(c.id), colWeight(c.id) * 8);
        const saved = widths[c.id];
        const w = typeof saved === "number" && saved >= colMinPx(c.id) ? saved : fallback;
        resolved.set(c.id, w);
        sum += w;
      }
      // A title nobody has sized gives up its share before the table scrolls.
      const title = resolved.get("title") ?? 0;
      if (roomy && avail > 0 && sum > avail && widths.title === undefined) {
        const given = Math.max(0, Math.min(sum - avail, title - colStartPx("title")));
        resolved.set("title", title - given);
        sum -= given;
      }

      // When columns fit within the viewport (not actively dragging), use pure 100%
      // percentage ratios so CSS fills the screen smoothly with zero scrollbar jitter
      // or ResizeObserver oscillation.
      if (fitToViewport && (avail === 0 || sum <= avail)) {
        const denom = sum || 1;
        table.setCssProps({ width: "100%" });
        if (this.scroller.scrollLeft !== 0) this.scroller.scrollLeft = 0;
        for (const c of cols) {
          const w = resolved.get(c.id) ?? colMinPx(c.id);
          const pct = `${((w / denom) * 100).toFixed(3)}%`;
          const cEl = colEls.get(c.id);
          const hEl = thEls.get(c.id);
          if (cEl) cEl.style.width = pct;
          if (hEl) hEl.style.width = pct;
        }
        return;
      }

      if (!fitToViewport && avail > 0 && sum > 0 && sum < avail && anchorCol && cols.length > 1) {
        const idx = cols.findIndex((c) => c.id === anchorCol);
        const neighbor = cols[idx + 1] ?? cols[idx - 1];
        if (neighbor) {
          resolved.set(neighbor.id, (resolved.get(neighbor.id) ?? 0) + (avail - sum));
          sum = avail;
        }
      }

      for (const c of cols) {
        const w = resolved.get(c.id) ?? colMinPx(c.id);
        const cEl = colEls.get(c.id);
        const hEl = thEls.get(c.id);
        if (cEl) cEl.style.width = `${w}px`;
        if (hEl) hEl.style.width = `${w}px`;
      }
      table.style.width = `${checkColWidth + sum}px`;
    };

    let suppressSortUntil = 0;

    for (const col of cols) {
      const colEl = colgroup.createEl("col", { cls: col.cls });
      colEls.set(col.id, colEl);

      const th = hrow.createEl("th", { cls: `${col.cls} hub-th` });
      thEls.set(col.id, th);
      const active = this.sortCol === col.key;
      const arrow = active ? (this.sortDir === "asc" ? " ↑" : " ↓") : "";
      th.createSpan({ cls: "hub-th-label", text: `${col.label}${arrow}` });
      if (active) th.addClass("is-sorted");
      th.onclick = () => {
        if (performance.now() < suppressSortUntil) return;
        this.sortBy(col.key);
      };

      const resizer = th.createSpan({
        cls: "hub-col-resizer",
        attr: { title: "Drag to resize column (double-click to reset widths)" },
      });
      ignoreSwipe(resizer);
      resizer.onclick = (e) => e.stopPropagation();
      resizer.ondblclick = (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.handlers.onSetTableColumnWidths({});
        this.renderBody();
      };
      resizer.onpointerdown = (e: PointerEvent) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const doc = this.root.doc;
        const startX = e.clientX;
        const minW = colMinPx(col.id);
        const maxW = col.id === "title" ? 1600 : 900;

        // Snapshot every visible column's real rendered pixel width so resizing one
        // column starts seamlessly from its on-screen size.
        const working: Partial<Record<TableColumnId, number>> = {
          ...this.handlers.getTableColumnWidths(),
        };
        const availNow = Math.max(0, (this.scroller.clientWidth || this.root.clientWidth) - checkColWidth);
        for (const c of cols) {
          const el = thEls.get(c.id);
          const measured = Math.round(el?.getBoundingClientRect().width ?? 0);
          const fallback =
            availNow > 0
              ? Math.round((colWeight(c.id) / totalWeight) * availNow)
              : colMinPx(c.id);
          const w = Math.max(colMinPx(c.id), measured > 0 ? measured : fallback);
          working[c.id] = w;
        }
        const startW = working[col.id] ?? minW;
        this.isDraggingCol = true;
        table.addClass("has-custom-widths");
        applyTableWidth(working, false, col.id);
        resizer.addClass("is-resizing");
        doc.body.addClass("hub-col-resizing");

        let latestW = startW;
        const onMove = (ev: PointerEvent): void => {
          latestW = Math.max(minW, Math.min(maxW, Math.round(startW + (ev.clientX - startX))));
          working[col.id] = latestW;
          applyTableWidth(working, false, col.id);
          if (this.rowBar?.isConnected) this.hideCoveredCells();
        };
        const onUp = (): void => {
          doc.removeEventListener("pointermove", onMove, true);
          doc.removeEventListener("pointerup", onUp, true);
          doc.removeEventListener("pointercancel", onUp, true);
          resizer.removeClass("is-resizing");
          doc.body.removeClass("hub-col-resizing");
          this.isDraggingCol = false;
          suppressSortUntil = performance.now() + 200;
          working[col.id] = latestW;
          // Persist the final screen-filled widths of visible columns
          for (const c of cols) {
            const hEl = thEls.get(c.id);
            const finalW = Math.round(hEl?.getBoundingClientRect().width ?? 0);
            if (finalW >= colMinPx(c.id)) working[c.id] = finalW;
          }
          this.handlers.onSetTableColumnWidths(working);
          applyTableWidth(working, true);
          if (this.rowBar?.isConnected) this.hideCoveredCells();
          this.refitTableWidth = () => applyTableWidth(this.handlers.getTableColumnWidths(), true);
        };
        doc.addEventListener("pointermove", onMove, true);
        doc.addEventListener("pointerup", onUp, true);
        doc.addEventListener("pointercancel", onUp, true);
      };
    }

    if (hasCustomWidths || roomy) {
      applyTableWidth(customWidths, true);
      this.refitTableWidth = () => applyTableWidth(this.handlers.getTableColumnWidths(), true);
    } else {
      applyAutoWidths();
    }
  }

  private paintRow(
    tbody: HTMLElement,
    row: TableRowView,
    showCheckboxes: boolean,
    visibleColumns: TableColumnId[],
    list: boolean
  ): void {
    const tr = tbody.createEl("tr", { cls: "hub-row" });
    const isSelected = this.selectedIds.has(row.id);
    if (isSelected) tr.addClass("is-selected");
    const open = isSelected && this.rowOpen();
    const tabletOpen = open && this.tabletRowBarActive();
    if (open) tr.addClass("goko-open-row");
    if (tabletOpen) tr.addClass("goko-tablet-open-row");

    // Read back by the lift, which finds the row under the finger rather than
    // being attached to one: the table's rows are painted into a virtual list
    // and are replaced as it scrolls.
    tr.dataset.clipId = row.id;

    // Drag single or multi-selected rows straight onto any category/nested category in the left sidebar (desktop only)
    tr.draggable = !Platform.isMobile;
    tr.ondragstart = (e: DragEvent) => {
      if (!e.dataTransfer) return;
      const dragIds =
        this.selectedIds.has(row.id) && this.selectedIds.size > 1
          ? [...this.selectedIds]
          : [row.id];
      e.dataTransfer.setData(DRAG_TYPE, dragIds.join("\n"));
      e.dataTransfer.effectAllowed = "move";
      tr.addClass("is-dragging");

      // Show only the icon + title in the drag ghost (never the full row with buttons/tags/progress)
      const ghost = this.root.doc.body.createDiv({ cls: "hub-drag-ghost" });
      const ghostIcon = ghost.createSpan({ cls: `hub-drag-ghost-icon is-${row.kind.code}` });
      setIcon(ghostIcon, row.kind.icon);
      ghost.createSpan({ cls: "hub-drag-ghost-title", text: row.title });
      if (dragIds.length > 1) {
        ghost.createSpan({
          cls: "hub-drag-ghost-count",
          text: `+${dragIds.length - 1}`,
        });
      }
      e.dataTransfer.setDragImage(ghost, 14, 16);
      window.setTimeout(() => ghost.remove(), 0);
      this.handlers.onDragLifted?.(true);
    };
    tr.ondragend = () => {
      tr.removeClass("is-dragging");
      this.handlers.onDragLifted?.(false);
    };

    const toggleRow = (range: boolean, additive: boolean): void => {
      if (range && this.lastAnchorId && this.visibleIds.includes(this.lastAnchorId)) {
        const a = this.visibleIds.indexOf(this.lastAnchorId);
        const b = this.visibleIds.indexOf(row.id);
        if (a !== -1 && b !== -1) {
          const [start, end] = a < b ? [a, b] : [b, a];
          if (!additive && !this.selectionMode) this.selectedIds.clear();
          for (let i = start; i <= end; i++) this.selectedIds.add(this.visibleIds[i]);
        }
      } else if (additive || this.selectionMode) {
        if (this.selectedIds.has(row.id)) this.selectedIds.delete(row.id);
        else this.selectedIds.add(row.id);
        this.lastAnchorId = row.id;
      } else {
        this.selectedIds = new Set([row.id]);
        this.lastAnchorId = row.id;
      }
      this.handlers.onSelect([...this.selectedIds]);
      this.renderStatusBar();
      this.renderBody();
    };

    tr.onclick = (e) => {
      if (
        !this.selectionMode &&
        retapClosesRow({
          rowOpen: open,
          tappedOpenRow: isSelected,
          modified: e.shiftKey || e.metaKey || e.ctrlKey || e.altKey,
          sinceOpened:
            this.openedRow?.id === row.id ? Date.now() - this.openedRow.at : Infinity,
        })
      ) {
        // Tapping the open row again shuts it: nothing is picked afterwards.
        this.openedRow = null;
        this.selectedIds.clear();
        this.handlers.onSelect([]);
        this.renderStatusBar();
        this.renderBody();
        return;
      }
      if (!this.selectionMode && (e.metaKey || e.ctrlKey || e.altKey)) {
        e.preventDefault();
        this.handlers.onOpen(row.model, {
          preferMarkdown: false,
          externalBrowser: false,
        });
        return;
      }
      toggleRow(e.shiftKey, onRowCheck(e));
      this.openedRow = this.rowOpen() ? { id: row.id, at: Date.now() } : null;
    };

    tr.ondblclick = (e) => {
      if (this.selectionMode) return;
      e.preventDefault();
      this.openRow(e, row.model);
    };

    tr.oncontextmenu = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.selectedIds.has(row.id) && this.selectedIds.size > 1) {
        this.handlers.onContextMenu([...this.selectedIds], e.clientX, e.clientY);
        return;
      }
      if (!this.selectionMode) {
        this.selectedIds = new Set([row.id]);
        this.lastAnchorId = row.id;
        this.handlers.onSelect([row.id]);
        this.renderStatusBar();
        this.renderBody();
      }
      this.handlers.onContextMenu([row.id], e.clientX, e.clientY);
    };

    if (showCheckboxes) {
      const checkTd = tr.createEl("td", { cls: "hub-col-check" });
      const box = checkTd.createEl("input", {
        type: "checkbox",
        cls: "hub-row-check",
        attr: { "aria-label": `Select ${row.title}` },
      });
      box.checked = isSelected;
      box.onclick = (e) => {
        e.stopPropagation();
        toggleRow(e.shiftKey, true);
      };
    }

    if (list) {
      this.paintListCell(tr, row, visibleColumns);
      return;
    }

    for (const colId of visibleColumns) {
      switch (colId) {
        case "title": {
          const titleTd = tr.createEl("td", { cls: "hub-col-title" });
          const titleWrap = titleTd.createDiv({ cls: "hub-title-cell" });
          const iconEl = titleWrap.createSpan({
            cls: `hub-kind-icon is-${row.kind.code}`,
            attr: { title: row.kind.label },
          });
          setIcon(iconEl, row.kind.icon);

          const textStack = titleWrap.createDiv({ cls: "hub-title-stack" });
          textStack.createSpan({ cls: "hub-title-text", text: row.title });

          if (row.quoteCount > 0) {
            const preview =
              row.firstQuote.length > 100
                ? `${row.firstQuote.slice(0, 99)}…`
                : row.firstQuote;
            const quoteBadge = titleWrap.createEl("button", {
              cls: "hub-quote-badge",
              attr: {
                type: "button",
                title: `${row.quoteCount} saved ${row.quoteCount === 1 ? "quote" : "quotes"}${preview ? `\n“${preview}”` : ""}`,
              },
            });
            setIcon(quoteBadge.createSpan({ cls: "hub-quote-badge-icon" }), "quote");
            quoteBadge.createSpan({ text: String(row.quoteCount) });
            quoteBadge.onclick = (e) => {
              e.stopPropagation();
              this.selectedIds = new Set([row.id]);
              this.lastAnchorId = row.id;
              this.handlers.onSelect([row.id]);
              this.handlers.onOpenAnnotations?.(row.id, "quotes");
              this.renderStatusBar();
              this.renderBody();
            };
          }

          if (row.noteCount > 0) {
            const preview =
              row.firstNote.length > 100
                ? `${row.firstNote.slice(0, 99)}…`
                : row.firstNote;
            const noteBadge = titleWrap.createEl("button", {
              cls: "hub-quote-badge hub-note-badge",
              attr: {
                type: "button",
                title: `${row.noteCount} ${row.noteCount === 1 ? "note" : "notes"}${preview ? `\n${preview}` : ""}`,
              },
            });
            setIcon(noteBadge.createSpan({ cls: "hub-quote-badge-icon" }), "sticky-note");
            noteBadge.createSpan({ text: String(row.noteCount) });
            noteBadge.onclick = (e) => {
              e.stopPropagation();
              this.selectedIds = new Set([row.id]);
              this.lastAnchorId = row.id;
              this.handlers.onSelect([row.id]);
              this.handlers.onOpenAnnotations?.(row.id, "notes");
              this.renderStatusBar();
              this.renderBody();
            };
          }

          const openBtn = titleWrap.createEl("button", {
            cls: "hub-open-btn",
            text: "Open",
            attr: { title: "Open in Obsidian (⌘/Alt+click for default browser · Shift+click for note)" },
          });
          openBtn.onclick = (e) => {
            e.stopPropagation();
            this.openRow(e, row.model);
          };

          if (!tabletOpen && showsRowMore(this.handlers.getLayoutTier(), isSelected)) {
            const rowMoreBtn = titleWrap.createEl("button", {
              cls: "hub-row-more-btn",
              attr: { type: "button", title: "Item actions" },
            });
            setIcon(rowMoreBtn, "more-horizontal");
            opensMenu(rowMoreBtn, () => {
              const rect = rowMoreBtn.getBoundingClientRect();
              const targets =
                this.selectedIds.has(row.id) && this.selectedIds.size > 1
                  ? [...this.selectedIds]
                  : [row.id];
              this.handlers.onContextMenu(targets, rect.right, rect.bottom + 4);
            });
          }
          break;
        }
        case "source": {
          const srcTd = tr.createEl("td", { cls: "hub-col-source" });
          const srcText = row.source;
          const activeFilter =
            Boolean(srcText) &&
            this.searchQuery.trim().toLowerCase() === srcText.trim().toLowerCase();
          const srcEl = srcTd.createSpan({
            cls: `hub-source-text${srcText ? " is-clickable" : ""}${activeFilter ? " is-filter-active" : ""}`,
            text: srcText,
            attr: srcText
              ? { title: activeFilter ? "Clear source filter" : `Filter by ${srcText}` }
              : undefined,
          });
          if (srcText) {
            srcEl.onclick = (e) => {
              e.stopPropagation();
              this.toggleSearchToken(srcText);
            };
          }
          break;
        }
        case "tags": {
          const tagsTd = tr.createEl("td", { cls: "hub-col-tags" });
          const tagsWrap = tagsTd.createDiv({ cls: "hub-tags-wrap" });
          for (const tag of row.tags.slice(0, 3)) {
            const rawTag = tag.replace(/^#/, "");
            const activeTag =
              this.searchQuery.trim().toLowerCase() === rawTag.toLowerCase();
            const chip = tagsWrap.createSpan({
              cls: `hub-tag-chip is-clickable${activeTag ? " is-filter-active" : ""}`,
              text: tag.startsWith("#") ? tag : `#${tag}`,
              attr: { title: activeTag ? "Clear tag filter" : `Filter by #${rawTag}` },
            });
            chip.onclick = (e) => {
              e.stopPropagation();
              this.toggleSearchToken(rawTag);
            };
          }
          if (row.tags.length > 3) {
            tagsWrap.createSpan({ cls: "hub-tag-more", text: `+${row.tags.length - 3}` });
          }
          break;
        }
        case "note": {
          const noteTd = tr.createEl("td", { cls: "hub-col-note-prop" });
          noteTd.createSpan({
            cls: "hub-note-prop-text",
            text: row.note,
            attr: row.note ? { title: row.note } : undefined,
          });
          break;
        }
        case "category": {
          const catTd = tr.createEl("td", { cls: "hub-col-category" });
          catTd.createSpan({
            cls: "hub-source-text",
            text: row.category || "Inbox",
          });
          break;
        }
        case "author": {
          const authTd = tr.createEl("td", { cls: "hub-col-author" });
          const authText = row.author;
          const activeAuth =
            Boolean(authText) &&
            this.searchQuery.trim().toLowerCase() === authText.trim().toLowerCase();
          const authEl = authTd.createSpan({
            cls: `hub-source-text${authText ? " is-clickable" : ""}${activeAuth ? " is-filter-active" : ""}`,
            text: authText,
            attr: authText
              ? { title: activeAuth ? "Clear author filter" : `Filter by ${authText}` }
              : undefined,
          });
          if (authText) {
            authEl.onclick = (e) => {
              e.stopPropagation();
              this.toggleSearchToken(authText);
            };
          }
          break;
        }
        case "progress": {
          const progTd = tr.createEl("td", { cls: "hub-col-progress" });
          if (row.status !== "none") this.paintProgress(progTd, row);
          break;
        }
        case "added": {
          const addedTd = tr.createEl("td", { cls: "hub-col-added" });
          addedTd.createSpan({ cls: "hub-added-text", text: row.addedLabel });
          break;
        }
      }
    }
  }

  /** One link found in a note, as a list row: its title, then its site and the note. */
  private paintNoteLinkListCell(tr: HTMLElement, entry: NoteLinkEntry): void {
    const cell = tr.createEl("td", { cls: "goko-list-cell" }).createDiv({ cls: "goko-list-item" });
    setIcon(cell.createSpan({ cls: "hub-kind-icon is-web" }), "globe");
    const lines = cell.createDiv({ cls: "goko-list-lines" });
    lines
      .createDiv({ cls: "goko-list-line" })
      .createSpan({ cls: "hub-title-text", text: entry.title });
    const under = lines.createDiv({ cls: "goko-list-line goko-list-under" });
    const notes = entry.occurrences.length;
    const from = entry.occurrences[0]?.noteTitle ?? "";
    under.createSpan({
      cls: "goko-list-facts",
      text: [entry.domain, from && notes > 1 ? `${from} +${notes - 1}` : from]
        .filter(Boolean)
        .join(" · "),
    });
    if (entry.savedPath) under.createSpan({ cls: "goko-list-date", text: "Saved" });
    setIcon(cell.createSpan({ cls: "goko-list-more" }), "more-horizontal");
  }

  /** An item's status: its bar, or its name where that is asked for or there is no bar. */
  private paintProgress(host: HTMLElement, row: TableRowView): void {
    const detailed = Boolean(this.handlers.getShowDetailedProgress?.());
    const progWrap = host.createDiv({
      cls: `hub-progress-cell${detailed ? "" : " is-bar-only"}`,
    });
    if (!detailed && row.badge.pct !== null) {
      const barBtn = progWrap.createEl("button", {
        cls: "hub-progress-bar-btn",
        attr: {
          type: "button",
          title: `${row.badge.label} · Click to cycle status`,
          "aria-label": `Status ${row.badge.label}. Click to cycle status.`,
        },
      });
      const track = barBtn.createDiv({ cls: "hub-progress-track" });
      const fill = track.createDiv({ cls: `hub-progress-fill is-${row.badge.tone}` });
      fill.style.width = `${row.badge.pct}%`;
      barBtn.onclick = (e) => {
        e.stopPropagation();
        this.handlers.onCycleStatus(row.id, nextStatus(row.status));
      };
    } else {
      if (row.badge.pct !== null) {
        const track = progWrap.createDiv({ cls: "hub-progress-track" });
        const fill = track.createDiv({ cls: `hub-progress-fill is-${row.badge.tone}` });
        fill.style.width = `${row.badge.pct}%`;
      }
      const pill = progWrap.createEl("button", {
        cls: `hub-status-pill is-${row.badge.tone}`,
        text: row.badge.label,
        attr: { title: `Status: ${row.badge.label}. Click to cycle.` },
      });
      pill.onclick = (e) => {
        e.stopPropagation();
        this.handlers.onCycleStatus(row.id, nextStatus(row.status));
      };
    }
  }

  /** One item as a list row: its title and status, then the columns that are on. */
  private paintListCell(tr: HTMLElement, row: TableRowView, columns: TableColumnId[]): void {
    const cell = tr.createEl("td", { cls: "goko-list-cell" }).createDiv({ cls: "goko-list-item" });
    setIcon(cell.createSpan({ cls: `hub-kind-icon is-${row.kind.code}` }), row.kind.icon);
    const lines = cell.createDiv({ cls: "goko-list-lines" });
    const top = lines.createDiv({ cls: "goko-list-line" });
    top.createSpan({ cls: "hub-title-text", text: row.title });
    if (columns.includes("progress") && row.status !== "none") {
      // Shown, not pressed: a thumb scrolling the list would change it in passing.
      const { label, pct, tone } = row.badge;
      if (pct === null) top.createSpan({ cls: "goko-list-status", text: label });
      else if (pct > 0) {
        const track = top.createDiv({
          cls: "hub-progress-track goko-list-progress",
          attr: { role: "img", "aria-label": `${label}, ${pct}%` },
        });
        track.createDiv({ cls: `hub-progress-fill is-${tone}` }).style.width = `${pct}%`;
      }
    }

    const under = lines.createDiv({ cls: "goko-list-line goko-list-under" });
    under.createSpan({ cls: "goko-list-facts", text: listRowFacts(row, columns).join(" · ") });
    const counts: Array<[string, number]> = [
      ["quote", row.quoteCount],
      ["sticky-note", row.noteCount],
    ];
    for (const [icon, count] of counts) {
      if (count === 0) continue;
      const mark = under.createSpan({ cls: "goko-list-mark" });
      setIcon(mark, icon);
      mark.createSpan({ text: String(count) });
    }
    if (columns.includes("added")) {
      under.createSpan({ cls: "goko-list-date", text: row.addedLabel });
    }
  }

  private applyFolderFilter(entries: NoteLinkEntry[], folders: string[]): NoteLinkEntry[] {
    if (folders.length === 0) return entries;
    return entries.filter((entry) =>
      entry.occurrences.some((occ) => matchesScanFolders(occ.notePath, folders))
    );
  }

  private getFilteredNoteLinks(): NoteLinkEntry[] {
    const q = this.searchQuery.trim().toLowerCase();
    const folderFiltered = this.applyFolderFilter(this.noteLinks, this.handlers.getScanFolders());
    const archivedSet = new Set(this.handlers.getArchivedNoteLinks?.() ?? []);
    const pendingSet = this.handlers.getPendingNoteLinks?.();
    const filtered = folderFiltered.filter((entry) => {
      if (pendingSet && pendingSet.has(entry.normalizedUrl)) return false;
      const isArchived = archivedSet.has(entry.normalizedUrl);
      if (this.notesFilter === "archived") {
        if (!isArchived) return false;
      } else {
        if (isArchived) return false;
        if (this.notesFilter === "unsaved" && entry.savedPath) return false;
      }
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.url.toLowerCase().includes(q) ||
        entry.domain.toLowerCase().includes(q) ||
        entry.occurrences.some(
          (o) =>
            o.noteTitle.toLowerCase().includes(q) ||
            o.context.toLowerCase().includes(q)
        )
      );
    });
    if (this.notesSortCol === "recent") return filtered;
    if (this.notesSortCol === "refs") {
      return [...filtered].sort(
        (a, b) =>
          b.occurrences.length - a.occurrences.length ||
          a.title.localeCompare(b.title, undefined, { sensitivity: "base" })
      );
    }
    const dir = this.notesSortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      let av = "";
      let bv = "";
      if (this.notesSortCol === "title") {
        av = a.title.toLowerCase();
        bv = b.title.toLowerCase();
      } else if (this.notesSortCol === "source") {
        av = a.domain.toLowerCase();
        bv = b.domain.toLowerCase();
      } else if (this.notesSortCol === "note") {
        av = (a.occurrences[0]?.noteTitle ?? "").toLowerCase();
        bv = (b.occurrences[0]?.noteTitle ?? "").toLowerCase();
      }
      return av.localeCompare(bv) * dir;
    });
  }

  private renderNoteLinksTable(preserveScrollTop = 0): void {
    const filtered = this.getFilteredNoteLinks();
    this.visibleNoteUrls = filtered.map((e) => e.url);
    this.visibleNoteByUrl = new Map(filtered.map((e) => [e.url, e]));
    const showCheckboxes = this.notesSelectionMode || this.selectedNoteUrls.size > 1;

    this.countEl.setText(
      this.notesFilter === "archived"
        ? `${filtered.length} archived`
        : `${filtered.length} links across your notes`
    );

    if (filtered.length === 0) {
      const empty = this.scroller.createDiv({ cls: "hub-empty" });
      empty.createDiv({
        cls: "hub-empty-title",
        text:
          this.notesFilter === "archived"
            ? "No archived links"
            : this.notesFilter === "unsaved"
              ? `All note links are saved in your ${appName()}`
              : "No external links found in notes",
      });
      empty.createDiv({
        cls: "hub-empty-hint",
        text:
          this.notesFilter === "archived"
            ? "Links you archive from From vault appear here while staying untouched in your notes."
            : "Paste any http(s) link in a daily note and it will appear right here automatically.",
      });
      return;
    }

    const list = this.listMode();
    const hasCustomWidths = !list && Object.keys(this.notesColWidths).length > 0;
    const table = this.scroller.createEl("table", {
      cls: [
        "hub-table",
        "hub-notes-table",
        list ? "goko-list" : "",
        showCheckboxes ? "is-selecting" : "",
        hasCustomWidths ? "has-custom-widths" : "",
      ]
        .filter(Boolean)
        .join(" "),
    });
    const colgroup = table.createEl("colgroup");
    const thead = table.createEl("thead");
    const hrow = thead.createEl("tr");

    if (showCheckboxes) {
      colgroup.createEl("col", { cls: "hub-col-check" });
      const checkTh = hrow.createEl("th", { cls: "hub-col-check hub-th" });
      const allChecked =
        this.visibleNoteUrls.length > 0 &&
        this.visibleNoteUrls.every((u) => this.selectedNoteUrls.has(u));
      const someChecked =
        !allChecked && this.visibleNoteUrls.some((u) => this.selectedNoteUrls.has(u));
      const master = checkTh.createEl("input", {
        type: "checkbox",
        cls: "hub-row-check",
        attr: { "aria-label": "Select all visible links" },
      });
      master.checked = allChecked;
      master.indeterminate = someChecked;
      master.onchange = () => {
        if (master.checked) {
          for (const u of this.visibleNoteUrls) this.selectedNoteUrls.add(u);
        } else {
          for (const u of this.visibleNoteUrls) this.selectedNoteUrls.delete(u);
        }
        this.renderStatusBar();
        this.renderBody();
      };
    }

    if (list) {
      this.paintListHead<NotesSort>(hrow, {
        sort: [
          { key: "recent", label: "Newest" },
          { key: "title", label: "Link" },
          { key: "source", label: "Source" },
          { key: "note", label: "From note" },
          { key: "refs", label: "Most linked" },
        ],
        by: this.notesSortCol,
        dir: this.notesSortCol === "recent" || this.notesSortCol === "refs" ? "desc" : this.notesSortDir,
        count: `${filtered.length} ${filtered.length === 1 ? "link" : "links"}`,
        pick: (key) => {
          if (this.notesSortCol === key) {
            this.notesSortDir = this.notesSortDir === "asc" ? "desc" : "asc";
          } else {
            this.notesSortCol = key;
            this.notesSortDir = "asc";
          }
          this.renderStatusBar();
          this.renderBody();
        },
      });
    } else {
      this.layOutNoteColumns(table, colgroup, hrow, showCheckboxes);
    }

    const tbody = table.createEl("tbody");
    this.mountVirtualTable(
      tbody,
      filtered.length,
      (list ? 1 : 3) + (showCheckboxes ? 1 : 0),
      (i, targetBody) => this.paintNoteLinkRow(targetBody, filtered[i], showCheckboxes, list),
      preserveScrollTop
    );
  }

  private layOutNoteColumns(
    table: HTMLElement,
    colgroup: HTMLElement,
    hrow: HTMLElement,
    showCheckboxes: boolean
  ): void {
    const hasCustomWidths = Object.keys(this.notesColWidths).length > 0;
    type NotesColId = "link" | "source" | "note";
    const noteCols: Array<{
      id: NotesColId;
      label: string;
      cls: string;
      sortKey?: "title" | "source" | "note";
    }> = [
      { id: "link", label: "Link", cls: "hub-col-title", sortKey: "title" },
      { id: "source", label: "Source", cls: "hub-col-source", sortKey: "source" },
      { id: "note", label: "From Note", cls: "hub-col-note", sortKey: "note" },
    ];
    const colEls = new Map<NotesColId, HTMLElement>();
    const thEls = new Map<NotesColId, HTMLElement>();
    const checkColWidth = showCheckboxes ? 30 : 0;
    const notesWeight = (id: NotesColId): number =>
      id === "link" ? 56 : id === "source" ? 20 : 24;
    const notesMinPx = (id: NotesColId): number =>
      id === "link" ? 180 : 100;

    const applyNotesAutoWidths = (): void => {
      table.removeClass("has-custom-widths");
      table.setCssProps({ width: "100%" });
      for (const c of noteCols) {
        const pct = `${notesWeight(c.id)}%`;
        const cEl = colEls.get(c.id);
        const hEl = thEls.get(c.id);
        if (cEl) cEl.style.width = pct;
        if (hEl) hEl.style.width = pct;
      }
    };

    const applyNotesTableWidth = (fitToViewport = true, anchorCol?: NotesColId): void => {
      const avail = Math.max(0, (this.root.clientWidth || this.scroller.clientWidth) - checkColWidth);
      if (this.sharesWidth(avail)) {
        table.setCssProps({ width: "100%" });
        if (this.scroller.scrollLeft !== 0) this.scroller.scrollLeft = 0;
        for (const c of noteCols) {
          const cEl = colEls.get(c.id);
          const hEl = thEls.get(c.id);
          if (cEl) cEl.setCssProps({ width: "" });
          if (hEl) hEl.setCssProps({ width: "" });
        }
        return;
      }
      const resolved = new Map<NotesColId, number>();
      let sum = 0;
      for (const c of noteCols) {
        const fallback =
          avail > 0
            ? Math.max(notesMinPx(c.id), Math.round((notesWeight(c.id) / 100) * avail))
            : Math.max(notesMinPx(c.id), notesWeight(c.id) * 8);
        const saved = this.notesColWidths[c.id];
        const w = typeof saved === "number" && saved >= notesMinPx(c.id) ? saved : fallback;
        resolved.set(c.id, w);
        sum += w;
      }

      if (fitToViewport && (avail === 0 || sum <= avail)) {
        const denom = sum || 1;
        table.setCssProps({ width: "100%" });
        if (this.scroller.scrollLeft !== 0) this.scroller.scrollLeft = 0;
        for (const c of noteCols) {
          const w = resolved.get(c.id) ?? notesMinPx(c.id);
          const pct = `${((w / denom) * 100).toFixed(3)}%`;
          const cEl = colEls.get(c.id);
          const hEl = thEls.get(c.id);
          if (cEl) cEl.style.width = pct;
          if (hEl) hEl.style.width = pct;
        }
        return;
      }

      if (!fitToViewport && avail > 0 && sum > 0 && sum < avail && anchorCol && noteCols.length > 1) {
        const idx = noteCols.findIndex((c) => c.id === anchorCol);
        const neighbor = noteCols[idx + 1] ?? noteCols[idx - 1];
        if (neighbor) {
          resolved.set(neighbor.id, (resolved.get(neighbor.id) ?? 0) + (avail - sum));
          sum = avail;
        }
      }

      for (const c of noteCols) {
        const w = resolved.get(c.id) ?? notesMinPx(c.id);
        const cEl = colEls.get(c.id);
        const hEl = thEls.get(c.id);
        if (cEl) cEl.style.width = `${w}px`;
        if (hEl) hEl.style.width = `${w}px`;
      }
      table.style.width = `${checkColWidth + sum}px`;
    };

    let suppressNotesSortUntil = 0;

    for (const col of noteCols) {
      const colEl = colgroup.createEl("col", { cls: col.cls });
      colEls.set(col.id, colEl);

      const th = hrow.createEl("th", { cls: `${col.cls} hub-th` });
      thEls.set(col.id, th);

      const active = col.sortKey !== undefined && this.notesSortCol === col.sortKey;
      const arrow = active ? (this.notesSortDir === "asc" ? " ↑" : " ↓") : "";
      th.createSpan({ cls: "hub-th-label", text: `${col.label}${arrow}` });
      if (active) th.addClass("is-sorted");
      if (col.sortKey) {
        const key = col.sortKey;
        th.onclick = () => {
          if (performance.now() < suppressNotesSortUntil) return;
          if (this.notesSortCol === key) {
            if (this.notesSortDir === "asc") this.notesSortDir = "desc";
            else this.notesSortCol = "recent";
          } else {
            this.notesSortCol = key;
            this.notesSortDir = "asc";
          }
          this.renderBody();
        };
      }

      const resizer = th.createSpan({
        cls: "hub-col-resizer",
        attr: { title: "Drag to resize column (double-click to reset widths)" },
      });
      ignoreSwipe(resizer);
      resizer.onclick = (e) => e.stopPropagation();
      resizer.ondblclick = (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.notesColWidths = {};
        this.renderBody();
      };
      resizer.onpointerdown = (e: PointerEvent) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const doc = this.root.doc;
        const startX = e.clientX;
        const minW = notesMinPx(col.id);
        const maxW = col.id === "link" ? 1600 : 900;

        const availNow = Math.max(0, (this.scroller.clientWidth || this.root.clientWidth) - checkColWidth);
        for (const c of noteCols) {
          const el = thEls.get(c.id);
          const measured = Math.round(el?.getBoundingClientRect().width ?? 0);
          const fallback =
            availNow > 0
              ? Math.round((notesWeight(c.id) / 100) * availNow)
              : notesMinPx(c.id);
          this.notesColWidths[c.id] = Math.max(notesMinPx(c.id), measured > 0 ? measured : fallback);
        }
        const startW = this.notesColWidths[col.id] ?? minW;
        this.isDraggingCol = true;
        table.addClass("has-custom-widths");
        applyNotesTableWidth(false, col.id);
        resizer.addClass("is-resizing");
        doc.body.addClass("hub-col-resizing");

        let latestW = startW;
        const onMove = (ev: PointerEvent): void => {
          latestW = Math.max(minW, Math.min(maxW, Math.round(startW + (ev.clientX - startX))));
          this.notesColWidths[col.id] = latestW;
          applyNotesTableWidth(false, col.id);
        };
        const onUp = (): void => {
          doc.removeEventListener("pointermove", onMove, true);
          doc.removeEventListener("pointerup", onUp, true);
          doc.removeEventListener("pointercancel", onUp, true);
          resizer.removeClass("is-resizing");
          doc.body.removeClass("hub-col-resizing");
          this.isDraggingCol = false;
          suppressNotesSortUntil = performance.now() + 200;
          this.notesColWidths[col.id] = latestW;
          for (const c of noteCols) {
            const hEl = thEls.get(c.id);
            const finalW = Math.round(hEl?.getBoundingClientRect().width ?? 0);
            if (finalW >= notesMinPx(c.id)) this.notesColWidths[c.id] = finalW;
          }
          applyNotesTableWidth(true);
          this.refitTableWidth = () => applyNotesTableWidth(true);
        };
        doc.addEventListener("pointermove", onMove, true);
        doc.addEventListener("pointerup", onUp, true);
        doc.addEventListener("pointercancel", onUp, true);
      };
    }

    if (hasCustomWidths) {
      applyNotesTableWidth(true);
      this.refitTableWidth = () => applyNotesTableWidth(true);
    } else {
      applyNotesAutoWidths();
    }
  }

  private paintNoteLinkRow(
    tbody: HTMLElement,
    entry: NoteLinkEntry,
    showCheckboxes: boolean,
    list: boolean
  ): void {
    const tr = tbody.createEl("tr", { cls: "hub-row" });
    const isSelected = this.selectedNoteUrls.has(entry.url);
    if (isSelected) tr.addClass("is-selected");
    const firstOcc = entry.occurrences[0];
    const tooltip = firstOcc?.context ? `${entry.url}\n${firstOcc.context}` : entry.url;

    // Drag single or multi-selected From Notes links straight onto any category, nested category, Inbox, or Library (desktop only)
    tr.draggable = !Platform.isMobile;
    tr.ondragstart = (e: DragEvent) => {
      if (!e.dataTransfer) return;
      const dragUrls =
        this.selectedNoteUrls.has(entry.url) && this.selectedNoteUrls.size > 1
          ? [...this.selectedNoteUrls]
          : [entry.url];
      e.dataTransfer.setData(NOTE_LINK_DRAG_TYPE, dragUrls.join("\n"));
      e.dataTransfer.effectAllowed = "move";
      tr.addClass("is-dragging");

      // Same compact icon + title drag ghost used across Library
      const ghost = this.root.doc.body.createDiv({ cls: "hub-drag-ghost" });
      const ghostIcon = ghost.createSpan({ cls: "hub-drag-ghost-icon is-web" });
      setIcon(ghostIcon, "globe");
      ghost.createSpan({ cls: "hub-drag-ghost-title", text: entry.title });
      if (dragUrls.length > 1) {
        ghost.createSpan({
          cls: "hub-drag-ghost-count",
          text: `+${dragUrls.length - 1}`,
        });
      }
      e.dataTransfer.setDragImage(ghost, 14, 16);
      window.setTimeout(() => ghost.remove(), 0);
      this.handlers.onDragLifted?.(true);
    };
    tr.ondragend = () => {
      tr.removeClass("is-dragging");
      this.handlers.onDragLifted?.(false);
    };

    const toggleNoteRow = (range: boolean, additive: boolean): void => {
      if (range && this.lastNoteAnchorUrl && this.visibleNoteUrls.includes(this.lastNoteAnchorUrl)) {
        const a = this.visibleNoteUrls.indexOf(this.lastNoteAnchorUrl);
        const b = this.visibleNoteUrls.indexOf(entry.url);
        if (a !== -1 && b !== -1) {
          const [start, end] = a < b ? [a, b] : [b, a];
          if (!additive && !this.notesSelectionMode) this.selectedNoteUrls.clear();
          for (let i = start; i <= end; i++) this.selectedNoteUrls.add(this.visibleNoteUrls[i]);
        }
      } else if (additive || this.notesSelectionMode) {
        if (this.selectedNoteUrls.has(entry.url)) this.selectedNoteUrls.delete(entry.url);
        else this.selectedNoteUrls.add(entry.url);
        this.lastNoteAnchorUrl = entry.url;
      } else {
        this.selectedNoteUrls = new Set([entry.url]);
        this.lastNoteAnchorUrl = entry.url;
      }
      this.renderStatusBar();
      this.renderBody();
    };

    // Match Library Table 1-to-1: Cmd/Ctrl/Alt+click opens in Obsidian, plain click selects, Shift+click range-selects
    tr.onclick = (e) => {
      if (!this.notesSelectionMode && (e.metaKey || e.ctrlKey || e.altKey)) {
        e.preventDefault();
        this.handlers.onOpenNoteLinkUrl(entry.url, false);
        return;
      }
      // A list row has no buttons of its own: what can be done with the link is
      // in its menu, and the tap is what asks for it.
      if (list && !this.notesSelectionMode && !e.shiftKey && !onRowCheck(e)) {
        this.handlers.onNoteLinksContextMenu?.([entry], e.clientX, e.clientY);
        return;
      }
      toggleNoteRow(e.shiftKey, onRowCheck(e));
    };

    tr.ondblclick = (e) => {
      if (this.notesSelectionMode) return;
      e.preventDefault();
      this.handlers.onOpenNoteLinkUrl(entry.url, this.openChoiceFor(e).externalBrowser);
    };

    tr.oncontextmenu = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.selectedNoteUrls.has(entry.url) && this.selectedNoteUrls.size > 1) {
        const picked = [...this.selectedNoteUrls]
          .map((u) => this.visibleNoteByUrl.get(u) ?? this.noteLinks.find((n) => n.url === u))
          .filter((n): n is NoteLinkEntry => Boolean(n));
        this.handlers.onNoteLinksContextMenu?.(picked.length > 0 ? picked : [entry], e.clientX, e.clientY);
        return;
      }
      if (!this.notesSelectionMode) {
        this.selectedNoteUrls = new Set([entry.url]);
        this.lastNoteAnchorUrl = entry.url;
        this.renderStatusBar();
        this.renderBody();
      }
      this.handlers.onNoteLinksContextMenu?.([entry], e.clientX, e.clientY);
    };

    if (showCheckboxes) {
      const checkTd = tr.createEl("td", { cls: "hub-col-check" });
      const box = checkTd.createEl("input", {
        type: "checkbox",
        cls: "hub-row-check",
        attr: { "aria-label": `Select ${entry.title}` },
      });
      box.checked = isSelected;
      box.onclick = (e) => {
        e.stopPropagation();
        toggleNoteRow(e.shiftKey, true);
      };
    }

    if (list) {
      this.paintNoteLinkListCell(tr, entry);
      return;
    }

    // 1. Link title + inline hover Open button (no gray button chrome, exact 34px row height)
    const tdLink = tr.createEl("td", { cls: "hub-col-title" });
    const wrap = tdLink.createDiv({ cls: "hub-title-cell" });
    const iconEl = wrap.createSpan({ cls: "hub-kind-icon is-web" });
    setIcon(iconEl, "globe");
    const stack = wrap.createDiv({ cls: "hub-title-stack" });
    const linkEl = stack.createEl("a", {
      cls: "hub-title-text hub-notelink-link",
      text: entry.title,
      attr: { href: entry.url, title: tooltip },
    });
    linkEl.onclick = (e) => {
      e.preventDefault();
      if (!this.notesSelectionMode && (e.metaKey || e.ctrlKey || e.altKey)) {
        e.stopPropagation();
        this.handlers.onOpenNoteLinkUrl(entry.url, false);
      }
    };

    const actions = wrap.createDiv({ cls: "hub-row-actions" });
    const openBtn = actions.createEl("button", {
      cls: "hub-open-btn",
      text: "Open",
      attr: { title: "Open in Obsidian (⌘/Alt+click for default browser)" },
    });
    openBtn.onclick = (e) => {
      e.stopPropagation();
      this.handlers.onOpenNoteLinkUrl(entry.url, this.openChoiceFor(e).externalBrowser);
    };

    if (this.notesFilter === "archived") {
      const restoreBtn = actions.createEl("button", {
        cls: "hub-save-btn",
        text: "Restore",
        attr: { "aria-label": "Restore to From vault" },
      });
      restoreBtn.onclick = (e) => {
        e.stopPropagation();
        this.handlers.onUnarchiveNoteLinks?.([entry.url]);
      };
    } else {
      if (entry.savedPath) {
        const savedPath = entry.savedPath;
        const savedBtn = actions.createEl("button", {
          cls: "hub-save-btn is-saved-link",
          text: "Saved",
          attr: { title: `Already in ${appName()}, click to view` },
        });
        savedBtn.onclick = (e) => {
          e.stopPropagation();
          this.handlers.onSelectSavedClipping(savedPath);
        };
      } else {
        const saveBtn = actions.createEl("button", {
          cls: "hub-save-btn",
          text: "+ Save",
          attr: { title: `Save into ${appName()}` },
        });
        saveBtn.onclick = (e) => {
          e.stopPropagation();
          saveBtn.disabled = true;
          saveBtn.setText("Saving...");
          this.handlers.onSaveNoteLink(entry.url);
        };
      }

      const archiveBtn = actions.createEl("button", {
        cls: "hub-save-btn hub-row-icon-btn",
        attr: { type: "button", title: "Archive (hide from From vault)" },
      });
      setIcon(archiveBtn, "trash-2");
      archiveBtn.onclick = (e) => {
        e.stopPropagation();
        this.handlers.onArchiveNoteLinks?.([entry.url]);
      };
    }

    const noteMoreBtn = actions.createEl("button", {
      cls: "hub-row-more-btn",
      attr: { type: "button", title: "Link actions" },
    });
    setIcon(noteMoreBtn, "more-horizontal");
    opensMenu(noteMoreBtn, () => {
      const rect = noteMoreBtn.getBoundingClientRect();
      const targets =
        this.selectedNoteUrls.has(entry.url) && this.selectedNoteUrls.size > 1
          ? this.noteLinks.filter((n) => this.selectedNoteUrls.has(n.url))
          : [entry];
      this.handlers.onNoteLinksContextMenu?.(targets, rect.right, rect.bottom + 4);
    });

    // 2. Domain (clickable to filter)
    const tdSrc = tr.createEl("td", { cls: "hub-col-source" });
    const activeDomain =
      Boolean(entry.domain) &&
      this.searchQuery.trim().toLowerCase() === entry.domain.trim().toLowerCase();
    const srcSpan = tdSrc.createSpan({
      cls: `hub-source-text${entry.domain ? " is-clickable" : ""}${activeDomain ? " is-filter-active" : ""}`,
      text: entry.domain,
      attr: entry.domain
        ? { title: activeDomain ? "Clear domain filter" : `Filter by ${entry.domain}` }
        : undefined,
    });
    if (entry.domain) {
      srcSpan.onclick = (e) => {
        e.stopPropagation();
        this.toggleSearchToken(entry.domain);
      };
    }

    // 3. From Note (plain muted link, jumps straight to line; Shift+click or filter icon filters by note)
    const tdNote = tr.createEl("td", { cls: "hub-col-note" });
    if (firstOcc) {
      const noteWrap = tdNote.createDiv({ cls: "hub-note-cell-wrap" });
      const activeNote =
        this.searchQuery.trim().toLowerCase() === firstOcc.noteTitle.trim().toLowerCase();
      const noteEl = noteWrap.createEl("a", {
        cls: `hub-note-jump${activeNote ? " is-filter-active" : ""}`,
        text:
          entry.occurrences.length > 1
            ? `${firstOcc.noteTitle} (+${entry.occurrences.length - 1})`
            : firstOcc.noteTitle,
        attr: {
          href: "#",
          title: `Click to jump to ${firstOcc.notePath}:${firstOcc.line} · Shift+click to filter by this note`,
        },
      });
      noteEl.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) {
          this.toggleSearchToken(firstOcc.noteTitle);
          return;
        }
        this.handlers.onJumpToNote(firstOcc.notePath, firstOcc.line);
      };

      const filterBtn = noteWrap.createEl("button", {
        cls: `hub-note-filter-btn${activeNote ? " is-active" : ""}`,
        attr: {
          type: "button",
          "aria-label": activeNote
            ? "Clear note filter"
            : `Filter links from "${firstOcc.noteTitle}"`,
        },
      });
      setIcon(filterBtn, "filter");
      filterBtn.onclick = (e) => {
        e.stopPropagation();
        this.toggleSearchToken(firstOcc.noteTitle);
      };
    }
  }

  private toggleSearchToken(token: string): void {
    const clean = token.trim();
    if (!clean) return;
    const same = this.searchQuery.trim().toLowerCase() === clean.toLowerCase();
    this.searchQuery = same ? "" : clean;
    this.searchInput.value = this.searchQuery;
    this.scroller.scrollTop = 0;
    if (this.mode === "notes") {
      this.renderBody();
    } else {
      this.handlers.onSearch(this.searchQuery);
    }
  }

  private closeFilterPopover(): void {
    this.filterPopover?.remove();
    this.filterPopover = null;
  }

  private syncNotesStatusCounts(): void {
    if (this.mode !== "notes") return;
    const folderFiltered = this.applyFolderFilter(this.noteLinks, this.handlers.getScanFolders());
    const archivedSet = new Set(this.handlers.getArchivedNoteLinks?.() ?? []);
    const pendingSet = this.handlers.getPendingNoteLinks?.();
    const activeLinks = folderFiltered.filter(
      (e) =>
        !archivedSet.has(e.normalizedUrl) &&
        !(pendingSet && pendingSet.has(e.normalizedUrl))
    );
    const archivedCount = folderFiltered.filter((e) => archivedSet.has(e.normalizedUrl)).length;
    const unsaved = activeLinks.filter((e) => !e.savedPath).length;
    this.notesUnsavedPillEl?.setText(`Unsaved (${unsaved})`);
    this.notesAllPillEl?.setText(`All links (${activeLinks.length})`);
    if (this.notesArchiveBtnEl) {
      const label =
        this.notesFilter === "archived"
          ? "Back to From vault"
          : archivedCount > 0
            ? `Archived links (${archivedCount})`
            : "Archived links";
      this.notesArchiveBtnEl.setAttribute("title", label);
    }
  }

  private paintFolderButton(folders: string[]): void {
    const btn = this.filterButtonEl;
    if (!btn) return;
    btn.toggleClass("is-active", folders.length > 0);
    btn.empty();
    setIcon(btn.createSpan({ cls: "hub-btn-icon" }), "folder");
    const label =
      folders.length === 0
        ? "Folders: All vault"
        : folders.length === 1
          ? `Folder: ${folders[0]}`
          : `Folders (${folders.length})`;
    btn.createSpan({ text: label });
  }

  /** Compact searchable multi-select folder picker for the From Notes feed. */
  private toggleFolderPicker(anchor: HTMLElement): void {
    if (this.filterPopover) {
      this.closeFilterPopover();
      return;
    }

    const pop = this.root.createDiv({ cls: "hub-folder-picker" });
    this.filterPopover = pop;
    const rect = anchor.getBoundingClientRect();
    const rootRect = this.root.getBoundingClientRect();
    pop.style.top = `${Math.round(rect.bottom - rootRect.top + 6)}px`;
    pop.style.right = `${Math.max(12, Math.round(rootRect.right - rect.right))}px`;

    const allFolders = this.handlers.getVaultFolders();
    const selected = new Set<string>(this.handlers.getScanFolders());

    // Search input at top (fixed height — never shifts the checklist below)
    const searchWrap = pop.createDiv({ cls: "hub-fp-search-wrap" });
    const sIcon = searchWrap.createSpan({ cls: "hub-fp-search-icon" });
    setIcon(sIcon, "search");
    const input = searchWrap.createEl("input", {
      cls: "hub-fp-search",
      type: "search",
      placeholder: "Search folders...",
    });
    const clearBtn = searchWrap.createEl("button", {
      cls: "hub-fp-clear-btn",
      text: "Clear",
      attr: { type: "button", title: "Scan all vault folders" },
    });

    // Filtered checkbox list
    const listWrap = pop.createDiv({ cls: "hub-fp-list" });

    let activeIdx = 0;
    let visibleFolders: string[] = [];
    const rowByFolder = new Map<string, { row: HTMLElement; cb: HTMLInputElement }>();

    const syncClearBtn = (): void => {
      clearBtn.toggleClass("is-visible", selected.size > 0);
    };

    const syncActiveRow = (): void => {
      for (let i = 0; i < listWrap.children.length; i++) {
        listWrap.children[i].toggleClass("is-active", i === activeIdx);
      }
    };

    const commit = (): void => {
      const next = [...selected].sort((a, b) => a.localeCompare(b));
      this.handlers.onSetScanFolders(next);
      this.paintFolderButton(next);
      this.syncNotesStatusCounts();
      syncClearBtn();
      this.renderBody();
    };

    const toggle = (folder: string): void => {
      if (selected.has(folder)) selected.delete(folder);
      else selected.add(folder);
      const item = rowByFolder.get(folder);
      if (item) {
        const checked = selected.has(folder);
        item.cb.checked = checked;
        item.row.toggleClass("is-checked", checked);
      }
      commit();
    };

    clearBtn.onclick = (ev) => {
      ev.stopPropagation();
      selected.clear();
      for (const { row, cb } of rowByFolder.values()) {
        cb.checked = false;
        row.removeClass("is-checked");
      }
      commit();
      input.focus();
    };

    const paintList = (): void => {
      listWrap.empty();
      rowByFolder.clear();
      const q = input.value.trim().toLowerCase();
      visibleFolders = allFolders.filter((f) => !q || f.toLowerCase().includes(q));
      if (visibleFolders.length === 0) {
        listWrap.createDiv({
          cls: "hub-fp-empty",
          text: allFolders.length === 0 ? "No folders in vault." : "No matching folders.",
        });
        return;
      }
      activeIdx = Math.max(0, Math.min(activeIdx, visibleFolders.length - 1));
      visibleFolders.forEach((folder, idx) => {
        const isChecked = selected.has(folder);
        const row = listWrap.createDiv({
          cls: `hub-fp-row${idx === activeIdx ? " is-active" : ""}${isChecked ? " is-checked" : ""}`,
        });
        const cb = row.createEl("input", { type: "checkbox" });
        cb.checked = isChecked;
        cb.onclick = (ev) => ev.stopPropagation();
        cb.onchange = () => {
          toggle(folder);
        };
        const icon = row.createSpan({ cls: "hub-fp-icon" });
        setIcon(icon, "folder");
        row.createSpan({ cls: "hub-fp-name", text: folder });
        row.onclick = () => {
          activeIdx = idx;
          syncActiveRow();
          toggle(folder);
        };
        rowByFolder.set(folder, { row, cb });
      });
    };

    input.oninput = () => {
      activeIdx = 0;
      paintList();
    };
    input.onkeydown = (ev) => {
      ev.stopPropagation();
      if (ev.key === "ArrowDown" && visibleFolders.length > 0) {
        ev.preventDefault();
        activeIdx = (activeIdx + 1) % visibleFolders.length;
        syncActiveRow();
        listWrap.children[activeIdx]?.scrollIntoView({ block: "nearest" });
      } else if (ev.key === "ArrowUp" && visibleFolders.length > 0) {
        ev.preventDefault();
        activeIdx = (activeIdx - 1 + visibleFolders.length) % visibleFolders.length;
        syncActiveRow();
        listWrap.children[activeIdx]?.scrollIntoView({ block: "nearest" });
      } else if (ev.key === "Enter" && visibleFolders[activeIdx]) {
        ev.preventDefault();
        toggle(visibleFolders[activeIdx]);
      } else if (ev.key === "Escape") {
        this.closeFilterPopover();
      }
    };

    syncClearBtn();
    paintList();
    window.setTimeout(() => input.focus(), 0);

    const onDocDown = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (target && (pop.contains(target) || anchor.contains(target))) return;
      this.closeFilterPopover();
      this.root.doc.removeEventListener("pointerdown", onDocDown, true);
    };
    this.root.doc.addEventListener("pointerdown", onDocDown, true);
  }
}
