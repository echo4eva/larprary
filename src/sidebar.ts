import { bottomInset } from "./core/insets";
import { Menu, setIcon, setTooltip } from "obsidian";
import { DRAG_TYPE, NOTE_LINK_DRAG_TYPE } from "./core/drag";
import type { RailDrop, RailItem, SidebarGrid, SidebarMode, SidebarModel } from "./core/sidebar";
import {
  RAIL_TYPE,
  SIDEBAR_ICONS_WIDTH,
  SIDEBAR_MIN_PANE,
  SIDEBAR_SNAP_ICONS,
  clampSidebarWidth,
  dropZone,
  foldedRailMode,
  offersInto,
  railDrop,
  sidebarModeVisible,
} from "./core/sidebar";
import { liftTargetAt } from "./core/lift";
import type { LiftPoint, LiftTarget } from "./core/lift";
import { LiftGesture, LiftGhost, paintLiftPill, swallowLiftClicks } from "./lift-gesture";
import { standsAside } from "./core/tier";
import { ignoreSwipe, paneTier } from "./tier";
import { HOME_TINT, gridColorVar, gridTint } from "./core/spaces";
import { folderDepth, folderLeafName, orderFoldersTree } from "./core/folders";

/**
 * The rail down the left of the wall: Inbox, the grids with their folders,
 * the smart views, and a way to make another.
 *
 * Grids lived in a menu behind a button in the corner. That is a fine way to
 * switch between two of them and a poor way to know what you have, and it
 * gave a card nowhere to be dropped: filing something meant selecting it,
 * finding Move to grid, and reading a list that covered the wall. Here the
 * list is simply present, every row is a target, and the count beside each
 * name says what filing has actually achieved.
 *
 * An overlay pinned to the left rather than a column in a flex row: the wall
 * and everything over it are already positioned against the view, so a rail
 * that took part in the layout would have meant rebuilding all of it. The
 * viewport is inset by a custom property instead, which is one line of CSS
 * and one call to relayout.
 */

export interface SidebarHandlers {
  /** Switch the wall to this grid, or into one of its folders. */
  onPick: (grid: string, folder?: string) => void;
  /** Show every clipping in the vault, filed or not. */
  onPickAll: () => void;
  /** Show external links scanned from daily and regular notes. */
  onPickFromNotes?: () => void;
  /** Activate a saved Bases filter view in the left rail. */
  onPickSavedView?: (id: string) => void;
  /** Context menu for a saved Bases filter view (rename, edit, delete). */
  onSavedViewMenu?: (id: string, x: number, y: number) => void;
  /** The grid's own menu, at the pointer: rename, icon, colour, delete. */
  onGridMenu: (grid: string, x: number, y: number) => void;
  /** A folder's own menu, at the pointer. */
  onFolderMenu: (grid: string, folder: string, x: number, y: number) => void;
  /**
   * Make a grid named what was typed into the row at the end of the list.
   * Answers whether it was made, so a name that is refused stays in the
   * field to be fixed rather than vanishing.
   */
  onCreateGrid: (name: string) => Promise<boolean>;
  onNewSmartView: () => void;
  /** Optional modal trigger for creating a new category when in icons-only mode. */
  onOpenCreateGridModal?: () => void;
  /** Clippings dropped onto a row. */
  onDrop: (ids: string[], grid: string, folder?: string) => void;
  /** External URLs dragged from From Notes straight onto a category, nested category, or Library/Inbox. */
  onDropNoteLinks?: (urls: string[], grid: string, folder?: string) => void;
  /** Clippings dropped onto the plus: a new category to put them in. */
  onDropNew: (ids: string[]) => void;
  /** The same for links dragged from From Notes. */
  onDropNewNoteLinks: (urls: string[]) => void;
  /** A row dropped on another row: reordered, moved, or turned into the other kind. */
  onRailDrop: (drop: RailDrop) => void;
  /** A width the person dragged, to be remembered for this device. */
  onResize: (width: number) => void;
  /** Sidebar mode changed via drag-snap or double-click on the resize edge. */
  onModeChange?: (mode: SidebarMode) => void;
  /** The categories folded shut last time, by name. */
  foldedGrids?: () => readonly string[];
  /** A category was folded or unfolded: every folded one, to be remembered. */
  onFoldChange?: (folded: string[]) => void;
  /** The rail appearing or going, so the wall can be laid out again. */
  onLayout: () => void;
}

/** How near the left edge a carried card has to come for the shut drawer to open. */
const DRAWER_REACH = 44;
/** How near an end of the list a carried card scrolls it, and by how much a frame, in pixels. */
const LIFT_SCROLL_EDGE = 48;
const LIFT_SCROLL_STEP = 7;

export class Sidebar {
  private backdrop: HTMLElement;
  private root: HTMLElement;
  private drawerHead: HTMLElement;
  private list: HTMLElement;
  /** The tablet's fold button, in a strip under the list. */
  private foldBtn: HTMLElement;
  private handle: HTMLElement;
  private model: SidebarModel | null = null;
  private active = "";
  private activeFolder: string | null = null;
  /** Whether the wall is showing the whole library rather than one grid. */
  private showingAll = false;
  /** Whether the virtual "From Notes" link feed is active. */
  private showingFromNotes = false;
  /** Count of unsaved external links discovered in daily and regular notes. */
  private fromNotesCount = 0;
  /** Saved Bases filter views pinned in the sidebar (hidden when empty). */
  private savedViews: Array<{ id: string; name: string; count: number }> = [];
  private activeSavedViewId: string | null = null;
  /**
   * Whether a search is narrowing the wall. The counts are then counts of
   * matches, and a row with none is dimmed rather than dropped: it is still
   * somewhere the search can be narrowed to, and a list that changed shape
   * with every letter typed would be no way to find anything.
   */
  private searching = false;
  private width = 0;
  private mode: SidebarMode = "expanded";
  private shown = false;
  /** Mobile / narrow slide-over drawer state (never shifts layout width). */
  private drawerMode = false;
  private drawerOpen = false;
  /** The drawer was opened by a carried card, so it shuts when the card is let go. */
  private openedByLift = false;
  /** Where a carried card is over the rail, and the frame that scrolls for it. */
  private liftPoint: LiftPoint | null = null;
  private liftScrollFrame = 0;
  /** Categories folded shut, by name. Change it through setFolded, which remembers it. */
  private folded = new Set<string>();
  /** Spring-loaded drag-hover timer to auto-expand folded parent categories. */
  private springTimer = 0;
  private springGrid = "";
  /**
   * The row being dragged to a new place, if one is. Kept here because a
   * drag's data cannot be read until the drop, and every row it passes has
   * to know before then whether it may take it.
   */
  private moving: RailItem | null = null;
  /**
   * The row whose name is being typed over, if one is, and what has been
   * typed so far. Kept here because the rail is rebuilt on every wall
   * refresh, and a field that lived only in the DOM would be thrown away
   * mid-word by a card landing.
   */
  private renaming: { grid: string; folder: string | null; value: string; commit: (name: string) => Promise<boolean> } | null = null;
  /** The name typed into the New grid row, while it is a field. */
  private creating: { value: string } | null = null;
  /**
   * The rows that can be picked up and moved, by their element. Kept here
   * because the rail is rebuilt on every wall refresh: the gesture reads the
   * element under the finger, and this is what turns one back into an item.
   */
  private movableRows = new Map<HTMLElement, RailItem>();
  private liftGesture: LiftGesture | null = null;
  private liftGhost: LiftGhost | null = null;
  /** The row a finger has picked up, and where its drop would land. */
  private liftRow: { row: HTMLElement; item: RailItem } | null = null;
  private liftMarkRow: HTMLElement | null = null;
  private pendingRail: RailDrop | null = null;
  /** The row a carried card from the wall is over, if one is. */
  private targetMarkRow: HTMLElement | null = null;
  /** Eats the click a lifted row's finger leaves behind (see lift-gesture.ts). */
  private armClickSwallow: () => void = () => {};

  constructor(
    private container: HTMLElement,
    private handlers: SidebarHandlers,
    width: number
  ) {
    this.width = clampSidebarWidth(width);
    for (const name of handlers.foldedGrids?.() ?? []) this.folded.add(name);
    this.backdrop = container.createDiv({ cls: "goko-sidebar-backdrop" });
    this.backdrop.onclick = (e) => {
      e.stopPropagation();
      this.closeDrawer();
    };
    this.root = container.createDiv({ cls: "goko-sidebar" });
    this.drawerHead = this.root.createDiv({ cls: "goko-sidebar-drawer-head" });
    this.drawerHead.createSpan({ cls: "goko-sidebar-drawer-title", text: "Library" });
    const closeBtn = this.drawerHead.createEl("button", {
      cls: "goko-sidebar-drawer-close",
      attr: { type: "button", title: "Close sidebar" },
    });
    setIcon(closeBtn, "x");
    closeBtn.onclick = (e) => {
      e.stopPropagation();
      this.closeDrawer();
    };
    this.list = this.root.createDiv({ cls: "goko-sidebar-list" });
    // A finger has no handle to double-click and no tooltip to find the
    // toolbar's toggle by, so on a tablet the rail carries its own fold
    // button. It is shown by the tablet tier alone (see apply).
    const foot = this.root.createDiv({ cls: "goko-sidebar-foot" });
    this.foldBtn = foot.createEl("button", {
      cls: "goko-sidebar-fold",
      attr: { type: "button" },
    });
    this.foldBtn.onclick = (e) => {
      e.stopPropagation();
      const next = foldedRailMode(this.mode);
      this.setMode(next);
      this.handlers.onModeChange?.(next);
    };
    this.handle = this.root.createDiv({ cls: "goko-sidebar-handle" });
    this.handle.setAttribute("aria-hidden", "true");
    ignoreSwipe(this.handle);
    this.installResize();
    this.installDrawerSwipe();
    this.installLift();
    this.apply();
  }

  /** True when the sidebar operates as an overlay drawer (mobile or narrow pane). */
  get isDrawerMode(): boolean {
    return this.drawerMode;
  }

  get isDrawerOpen(): boolean {
    return this.drawerMode && this.drawerOpen;
  }

  openDrawer(): void {
    if (!this.drawerMode || this.drawerOpen) return;
    this.drawerOpen = true;
    this.apply();
  }

  closeDrawer(): void {
    // A row carried by a finger goes back where it came from: the list it
    // was being carried across is closing.
    this.liftGesture?.abort();
    if (!this.drawerOpen) return;
    this.drawerOpen = false;
    this.apply();
  }

  toggleDrawer(): void {
    if (this.drawerOpen) this.closeDrawer();
    else this.openDrawer();
  }

  private installDrawerSwipe(): void {
    let startX = 0;
    let startY = 0;
    this.root.addEventListener(
      "touchstart",
      (e: TouchEvent) => {
        if (!this.drawerMode || !this.drawerOpen || e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      },
      { passive: true }
    );
    this.root.addEventListener(
      "touchend",
      (e: TouchEvent) => {
        if (!this.drawerMode || !this.drawerOpen || e.changedTouches.length !== 1) return;
        // A row carried to the left is a reorder, not a swipe to dismiss.
        if (this.liftRow) return;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = Math.abs(e.changedTouches[0].clientY - startY);
        if (dx < -54 && Math.abs(dx) > dy * 1.3) {
          this.closeDrawer();
        }
      },
      { passive: true }
    );
  }

  /** Sets one of the three sidebar display states: expanded, icons-only, or collapsed. */
  setMode(mode: SidebarMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    if (mode !== "expanded") {
      this.creating = null;
      this.renaming = null;
    }
    this.apply();
  }

  get currentMode(): SidebarMode {
    return this.mode;
  }

  /** Hidden by the setting, whatever the pane is doing. */
  setHidden(hidden: boolean): void {
    this.setMode(hidden ? "collapsed" : "expanded");
  }

  get isHidden(): boolean {
    return this.mode === "collapsed";
  }

  /** Whether the rail is on screen right now, pane width included. */
  get isShowing(): boolean {
    return this.shown;
  }

  setWidth(width: number): void {
    this.width = clampSidebarWidth(width);
    this.apply();
  }

  /**
   * Redraws for a model and a selection. Called on every wall refresh, so it
   * rebuilds rather than diffs: a dozen rows of text is nothing to paint, and
   * a diff of a list that changes shape is where stale counts come from.
   */
  paint(
    model: SidebarModel,
    active: string,
    folder: string | null,
    all: boolean,
    searching = false,
    fromNotes: { active?: boolean; count?: number } = {}
  ): void {
    this.model = model;
    this.active = active;
    this.activeFolder = folder;
    this.showingAll = all;
    this.searching = searching;
    this.showingFromNotes = Boolean(fromNotes.active);
    this.fromNotesCount = fromNotes.count ?? this.fromNotesCount;
    this.apply();
  }

  /** The rail stands aside on a pane too narrow to give it room, switching to a slide-over drawer. */
  measure(knownWidth?: number): void {
    const paneWidth = knownWidth ?? this.container.getBoundingClientRect().width;
    // Background tab (display:none) measures 0px: keep current DOM intact so switching back is instant.
    if (paneWidth === 0) return;
    const nextDrawer = standsAside(paneTier(paneWidth), paneWidth, SIDEBAR_MIN_PANE);
    const nextShown = nextDrawer
      ? this.drawerOpen && !!this.model
      : sidebarModeVisible(paneWidth, this.mode) && !!this.model;
    if (nextDrawer !== this.drawerMode || nextShown !== this.shown) this.apply(paneWidth);
  }

  /**
   * Turns a row's name into a field, in place, the way a file is renamed in
   * the explorer. Enter or leaving the field commits, Escape puts the name
   * back. `commit` answers whether the name was taken, so one that was
   * refused stays in the field to be fixed. False when the row is not on
   * screen, for the caller to fall back on.
   */
  rename(grid: string, folder: string | null, commit: (name: string) => Promise<boolean>): boolean {
    if (!this.shown) return false;
    if (folder) this.setFolded(grid, false);
    this.renaming = { grid, folder, value: folder ? folderLeafName(folder) : grid, commit };
    this.render();
    return this.list.querySelector(".goko-sidebar-rename") !== null;
  }

  /** Unfolds a category so newly created nested categories are immediately visible. */
  expand(grid: string): void {
    if (this.setFolded(grid, false)) this.render();
  }

  /** Folds a category or opens it, and has it remembered. Returns whether that changed anything. */
  private setFolded(grid: string, folded: boolean): boolean {
    if (this.folded.has(grid) === folded) return false;
    if (folded) this.folded.add(grid);
    else this.folded.delete(grid);
    this.handlers.onFoldChange?.([...this.folded]);
    return true;
  }

  /** Carries a fold over to a category's new name, or forgets it when the category is gone. */
  moveFold(from: string, to: string | null): void {
    if (from === to || !this.folded.delete(from)) return;
    if (to !== null) this.folded.add(to);
    this.handlers.onFoldChange?.([...this.folded]);
  }

  /** Where a row is on screen, for a panel opened beside it. */
  rowRect(grid: string, folder: string | null = null): DOMRect | null {
    if (!this.shown) return null;
    const rows = this.list.querySelectorAll<HTMLElement>(".goko-sidebar-row");
    for (const row of Array.from(rows)) {
      if (row.dataset.grid === grid && (row.dataset.folder ?? null) === folder) return row.getBoundingClientRect();
    }
    return null;
  }

  /** A name field in place of a row's name; see rename. */
  private nameField(host: HTMLElement): void {
    const state = this.renaming;
    if (!state) return;
    const input = host.createEl("input", { cls: "goko-sidebar-rename", type: "text" });
    input.value = state.value;
    let settled = false;
    const finish = async (keep: boolean): Promise<void> => {
      if (settled) return;
      settled = true;
      const name = input.value.trim();
      if (keep && name && name !== (state.folder ?? state.grid)) {
        if (!(await state.commit(name))) {
          // Refused, with the reason already said: back into the field.
          settled = false;
          input.focus();
          return;
        }
      }
      this.renaming = null;
      this.render();
    };
    input.oninput = () => {
      state.value = input.value;
    };
    input.onkeydown = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === "Enter") void finish(true);
      else if (event.key === "Escape") void finish(false);
    };
    input.onblur = () => void finish(true);
    // A click in the field is the field's, not the row's.
    input.onclick = (event) => event.stopPropagation();
    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 0);
  }

  private apply(knownWidth?: number): void {
    const paneWidth = knownWidth ?? this.container.getBoundingClientRect().width;
    // Hidden background tab: keep open/closed rail width intact so switching back is instant,
    // while still updating counts/rows in place if data changed in the background.
    if (paneWidth === 0) {
      if (this.shown && this.model) this.render();
      return;
    }
    const drawer = standsAside(paneTier(paneWidth), paneWidth, SIDEBAR_MIN_PANE);
    if (!drawer && this.drawerOpen) this.drawerOpen = false;
    this.drawerMode = drawer;

    const shown = drawer
      ? this.drawerOpen && !!this.model
      : sidebarModeVisible(paneWidth, this.mode) && !!this.model;
    const compact = !drawer && this.mode === "icons";
    const effectiveWidth = drawer
      ? 0
      : !shown
        ? 0
        : compact
          ? SIDEBAR_ICONS_WIDTH
          : this.width;
    const prevWidth = this.root.style.width;
    const targetRootWidth = drawer ? "" : `${effectiveWidth}px`;
    const changed =
      shown !== this.shown ||
      this.root.hasClass("is-drawer") !== drawer ||
      this.root.hasClass("is-compact") !== compact ||
      prevWidth !== targetRootWidth;
    this.shown = shown;

    this.root.toggleClass("is-drawer", drawer);
    this.root.toggleClass("is-showing", shown);
    this.root.toggleClass("is-compact", compact);
    // Tablet only: a phone's rail is a drawer with its own close button, and a
    // desktop's has the toolbar toggle and the edge to double-click.
    const tablet = !drawer && paneTier(paneWidth) === "tablet";
    this.root.toggleClass("is-tablet", tablet);
    // The rail's own fold button is the only one while the rail is there; the
    // toolbar's is for getting back a rail that is not.
    this.container.toggleClass("has-rail-fold", tablet && shown);
    this.paintFold();
    this.backdrop.toggleClass("is-showing", drawer && shown);
    this.root.style.width = targetRootWidth;
    // What the wall/table is inset by. Zero when the rail is away or overlaid as a mobile drawer.
    this.container.style.setProperty("--goko-sidebar-w", `${effectiveWidth}px`);
    if (shown) this.render();
    else this.list.empty();
    if (changed && !drawer) this.handlers.onLayout();
  }

  /** Names the fold button for what it will do next. */
  private paintFold(): void {
    const icons = this.mode === "icons";
    const label = icons ? "Expand sidebar" : "Collapse sidebar to icons";
    this.foldBtn.empty();
    // The icon alone says what the button does: the panel closing toward the
    // left edge, or opening back out. The name lives in the label and tooltip.
    setIcon(this.foldBtn, icons ? "panel-left-open" : "panel-left-close");
    this.foldBtn.setAttribute("aria-label", label);
    this.foldBtn.setAttribute("title", label);
  }

  private render(): void {
    const model = this.model;
    if (!model) return;
    this.list.empty();
    // A row that is gone is gone: a lift in flight holds its own element, and
    // the map is about the rows that exist now.
    this.movableRows.clear();

    // The two rows that are not boards: everything there is, and what has
    // not been filed yet. Above the caption, because neither can be renamed,
    // reordered, deleted or dropped into — they are the two ways of looking
    // at the library rather than places inside it.
    //
    // Library first, and first is where the wall opens. A reference library
    // is a thing you sweep your eye across; the inbox is a chore. Putting the
    // chore at the top made the plugin open onto work to be done rather than
    // onto what it is for.
    this.libraryRow(model.all.count);
    this.row(model.home, { home: true });
    if (this.handlers.onPickFromNotes) this.fromNotesRow(this.fromNotesCount);

    if (model.grids.length > 0) this.caption("Categories");
    for (const grid of model.grids) this.row(grid, {});

    this.addRow();

    // Views last: they are rules rather than places, and a rule is a thing
    // you consult rather than a thing you file into.
    if (model.views.length > 0 || this.savedViews.length > 0) {
      this.caption("Views");
      for (const view of model.views) this.row(view, {});
      for (const saved of this.savedViews) this.savedViewRow(saved);
    }
  }

  /** Updates the saved Bases filter views shown in the rail. */
  setSavedViews(
    views: Array<{ id: string; name: string; count: number }>,
    activeId: string | null
  ): void {
    this.savedViews = views;
    this.activeSavedViewId = activeId;
    if (this.model) this.render();
  }

  /**
   * Whether a row carries its own More button.
   *
   * A pointer has the right click. A finger gets the button: in the drawer on
   * every row, since a tap there goes to the place and shuts the drawer, and
   * beside the wall on the row that is picked, as the table does it.
   */
  private showsMore(row: HTMLElement): boolean {
    if (this.drawerMode) return true;
    return this.root.hasClass("is-tablet") && this.mode !== "icons" && row.hasClass("is-on");
  }

  private savedViewRow(entry: { id: string; name: string; count: number }): void {
    const row = this.list.createEl("button", { cls: "goko-sidebar-row is-saved-view" });
    if (this.activeSavedViewId === entry.id && !this.showingFromNotes) {
      row.addClass("is-on");
    }
    if (this.mode === "icons") {
      row.setAttribute("title", entry.count > 0 ? `${entry.name} (${entry.count})` : entry.name);
    }
    const glyph = row.createSpan({ cls: "goko-sidebar-glyph" });
    setIcon(glyph, "funnel");
    row.createSpan({ cls: "goko-sidebar-name", text: entry.name });
    row.createSpan({ cls: "goko-sidebar-count", text: entry.count > 0 ? String(entry.count) : "" });
    if (this.showsMore(row) && this.handlers.onSavedViewMenu) {
      const more = row.createSpan({
        cls: "goko-sidebar-more",
        attr: { title: "Saved view options" },
      });
      setIcon(more, "more-horizontal");
      more.onclick = (event) => {
        event.stopPropagation();
        const rect = more.getBoundingClientRect();
        this.handlers.onSavedViewMenu?.(entry.id, rect.right, rect.bottom + 4);
      };
    }
    row.onclick = (event) => {
      event.stopPropagation();
      this.handlers.onPickSavedView?.(entry.id);
      if (this.drawerMode) this.closeDrawer();
    };
    row.oncontextmenu = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      this.handlers.onSavedViewMenu?.(entry.id, event.clientX, event.clientY);
    };
  }

  /**
   * The row that makes a grid. A click turns it into a field for the name,
   * where the grid is made on Enter: in place, in the list it will join,
   * rather than in a panel in the middle of the window. Its icon and colour
   * are the row's own menu afterwards.
   */
  private addRow(): void {
    const add = this.list.createEl("button", { cls: "goko-sidebar-add" });
    const glyph = add.createSpan({ cls: "goko-sidebar-glyph" });
    setIcon(glyph, "plus");
    if (!this.creating || this.mode === "icons") {
      // The plus says enough on screen; its name is for a pointer's tooltip
      // and a screen reader.
      add.setAttribute("title", "New category");
      add.setAttribute("aria-label", "New category");
      this.makeTarget(add, null);
      add.onclick = (event) => {
        event.stopPropagation();
        if (this.mode === "icons" && this.handlers.onOpenCreateGridModal) {
          this.handlers.onOpenCreateGridModal();
          return;
        }
        if (this.mode === "icons") {
          this.setMode("expanded");
          this.handlers.onModeChange?.("expanded");
        }
        const name = (): void => {
          this.creating = { value: "" };
          this.render();
        };
        if (!this.drawerMode) {
          name();
          return;
        }
        // A finger has no right click, which is where a pointer finds the other one.
        const menu = new Menu();
        menu.addItem((item) => item.setTitle("New category").setIcon("folder-plus").onClick(name));
        menu.addItem((item) =>
          item
            .setTitle("New smart view")
            .setIcon("wand-2")
            .onClick(() => this.handlers.onNewSmartView())
        );
        const rect = add.getBoundingClientRect();
        menu.showAtPosition({ x: rect.left, y: rect.bottom + 4 }, add.doc);
      };
      return;
    }

    const state = this.creating;
    const input = add.createEl("input", { cls: "goko-sidebar-rename", type: "text", placeholder: "Category name" });
    input.value = state.value;
    let settled = false;
    const finish = async (keep: boolean): Promise<void> => {
      if (settled) return;
      settled = true;
      const name = input.value.trim();
      if (keep && name && !(await this.handlers.onCreateGrid(name))) {
        settled = false;
        input.focus();
        return;
      }
      this.creating = null;
      this.render();
    };
    input.oninput = () => {
      state.value = input.value;
    };
    input.onkeydown = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === "Enter") void finish(true);
      else if (event.key === "Escape") void finish(false);
    };
    input.onblur = () => void finish(Boolean(input.value.trim()));
    input.onclick = (event) => event.stopPropagation();
    window.setTimeout(() => input.focus(), 0);
  }

  /** Every clipping in the vault. Not a grid: nothing is filed into it. */
  private libraryRow(count: number): void {
    const row = this.list.createEl("button", { cls: "goko-sidebar-row is-system" });
    if (this.showingAll && !this.showingFromNotes && !this.activeSavedViewId) row.addClass("is-on");
    if (this.mode === "icons") {
      row.setAttribute("title", count > 0 ? `Library (${count})` : "Library");
    }
    const glyph = row.createSpan({ cls: "goko-sidebar-glyph" });
    setIcon(glyph, "book-open");
    row.createSpan({ cls: "goko-sidebar-name", text: "Library" });
    row.createSpan({ cls: "goko-sidebar-count", text: count > 0 ? String(count) : "" });
    if (this.searching && count === 0) row.addClass("is-none");
    row.onclick = (event) => {
      event.stopPropagation();
      this.handlers.onPickAll();
      if (this.drawerMode) this.closeDrawer();
    };
    const homeName = this.model?.home.grid.name;
    if (homeName) {
      row.addClass("is-droppable");
      row.addEventListener("dragover", (event: DragEvent) => {
        if (!event.dataTransfer?.types.includes(NOTE_LINK_DRAG_TYPE)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        row.addClass("is-target");
      });
      row.addEventListener("dragleave", (event: DragEvent) => {
        if (event.relatedTarget instanceof Node && row.contains(event.relatedTarget)) return;
        row.removeClass("is-target");
      });
      row.addEventListener("drop", (event: DragEvent) => {
        row.removeClass("is-target");
        const raw = event.dataTransfer?.getData(NOTE_LINK_DRAG_TYPE);
        if (!raw) return;
        event.preventDefault();
        event.stopPropagation();
        const urls = raw.split("\n").filter(Boolean);
        if (urls.length > 0) this.handlers.onDropNoteLinks?.(urls, homeName);
      });
    }
  }

  /** Virtual feed of external URLs found across daily and regular notes. */
  private fromNotesRow(count: number): void {
    const row = this.list.createEl("button", { cls: "goko-sidebar-row is-system" });
    if (this.showingFromNotes) row.addClass("is-on");
    if (this.mode === "icons") {
      row.setAttribute("title", count > 0 ? `From vault (${count} unsaved)` : "From vault");
    }
    const glyph = row.createSpan({ cls: "goko-sidebar-glyph" });
    setIcon(glyph, "link");
    row.createSpan({ cls: "goko-sidebar-name", text: "From vault" });
    row.createSpan({ cls: "goko-sidebar-count", text: count > 0 ? String(count) : "" });
    row.onclick = (event) => {
      event.stopPropagation();
      this.handlers.onPickFromNotes?.();
      if (this.drawerMode) this.closeDrawer();
    };
  }

  private caption(text: string): void {
    this.list.createDiv({ cls: "goko-sidebar-caption", text });
  }

  private row(entry: SidebarGrid, options: { home?: boolean }): void {
    const name = entry.grid.name;
    const row = this.list.createEl("button", { cls: "goko-sidebar-row" });
    row.dataset.grid = name;
    if (
      name === this.active &&
      !this.activeFolder &&
      !this.showingAll &&
      !this.showingFromNotes &&
      !this.activeSavedViewId
    ) {
      row.addClass("is-on");
    } else if (
      name === this.active &&
      this.activeFolder &&
      !this.showingAll &&
      !this.showingFromNotes &&
      !this.activeSavedViewId
    ) {
      row.addClass("is-active-parent");
    }
    if (entry.smart) row.addClass("is-smart");
    if (options.home) row.addClass("is-system");

    const glyph = row.createSpan({ cls: "goko-sidebar-glyph" });
    setIcon(glyph, entry.grid.icon || "layout-grid");
    // Every grid has a colour, chosen or derived, so the rail and the chips
    // on the wall name the same board in the same hue. A folder takes its
    // grid's: a folder is a place inside a board, not another board. The
    // inbox is not a board, so it is drawn plain, as the library is.
    const color = options.home ? HOME_TINT : gridTint(entry.grid);
    glyph.style.color = color;
    if (!options.home && color) {
      row.style.setProperty("--hub-row-accent", color);
    }

    if (this.renaming && this.renaming.grid === name && this.renaming.folder === null) this.nameField(row);
    else row.createSpan({ cls: "goko-sidebar-name", text: name });
    row.createSpan({ cls: "goko-sidebar-count", text: entry.count > 0 ? String(entry.count) : "" });
    if (this.searching && entry.count === 0) row.addClass("is-none");
    // What the grid is for, under the pointer: the one place it is shown
    // outside the grid's own sheet, now that the wall carries no band for it.
    const about = entry.grid.description?.trim();
    if (this.mode === "icons") {
      const tip = entry.count > 0 ? `${name} (${entry.count})` : name;
      row.setAttribute("title", about ? `${tip} — ${about}` : tip);
    } else if (about) {
      setTooltip(row, about, { placement: "right" });
    }

    // The fold arrow shares the right edge with the count rather than taking
    // a gutter on the left: a gutter is paid for by every row in the list,
    // including the ones that never fold, and it pushed the whole rail in to
    // make room for two arrows. Only under the pointer, where the count
    // steps aside for it — a row is read for its name and its number, and
    // the arrow is for when you have decided to act on it. A finger has no
    // pointer to bring it up with, so on a touch screen it always shows, right
    // after the name (see the stylesheet).
    const folders = entry.folders;
    if (folders.length > 0) {
      const folded = this.folded.has(name);
      row.addClass("is-foldable");
      if (folded) row.addClass("is-folded");
      const label = `${folded ? "Expand" : "Collapse"} ${name}`;
      const twist = row.createSpan({
        cls: "goko-sidebar-twist",
        attr: { role: "button", title: label, "aria-label": label },
      });
      setIcon(twist, folded ? "chevron-right" : "chevron-down");
      twist.onclick = (event) => {
        event.stopPropagation();
        this.setFolded(name, !folded);
        this.render();
      };
    }

    if (this.showsMore(row)) {
      const more = row.createSpan({
        cls: "goko-sidebar-more",
        attr: { title: "Category options" },
      });
      setIcon(more, "more-horizontal");
      more.onclick = (event) => {
        event.stopPropagation();
        const rect = more.getBoundingClientRect();
        this.handlers.onGridMenu(name, rect.right, rect.bottom + 4);
      };
    }

    row.onclick = (event) => {
      event.stopPropagation();
      this.handlers.onPick(name);
      if (this.drawerMode) this.closeDrawer();
    };
    // A menu at the pointer, as a card's is. Home has one too, for its
    // name and its icon; the menu leaves out what it cannot do.
    row.oncontextmenu = (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.handlers.onGridMenu(name, event.clientX, event.clientY);
    };
    // Nothing is filed into a view: it shows whatever matches its rules, and a
    // card dropped on one would have to be given a value it never asked for.
    if (!entry.smart) this.makeTarget(row, name);
    // The inbox stays first, under the library: it is where the wall starts,
    // not one board among the others.
    if (!options.home) this.makeMovable(row, { kind: entry.smart ? "view" : "grid", grid: name });

    // The icons-only rail has no room for the arrow, so nothing is folded there:
    // a folded category's children would have no way back.
    if (this.folded.has(name) && !this.root.hasClass("is-compact")) return;
    const orderedFolders = orderFoldersTree(folders);
    for (const held of orderedFolders) {
      const depth = folderDepth(held.folder.name);
      const sub = this.list.createEl("button", { cls: "goko-sidebar-row is-folder" });
      sub.dataset.grid = name;
      sub.dataset.folder = held.folder.name;
      if (depth > 1) {
        sub.addClass("is-nested-deep");
        sub.style.setProperty("--hub-depth", String(depth));
      }
      if (
        name === this.active &&
        held.folder.name === this.activeFolder &&
        !this.showingAll &&
        !this.showingFromNotes &&
        !this.activeSavedViewId
      ) {
        sub.addClass("is-on");
      } else if (
        name === this.active &&
        this.activeFolder &&
        this.activeFolder.startsWith(`${held.folder.name}/`) &&
        !this.showingAll &&
        !this.showingFromNotes &&
        !this.activeSavedViewId
      ) {
        sub.addClass("is-active-parent");
      }
      // The elbow that says this row belongs to the one above it. A span
      // rather than a border on the row, so it can be an L rather than a
      // straight line down the side of every child.
      sub.createSpan({ cls: "goko-sidebar-elbow" });
      const folderGlyph = sub.createSpan({ cls: "goko-sidebar-glyph" });
      setIcon(folderGlyph, held.folder.icon || "folder");
      const folderColor = gridColorVar(held.folder.color) || color;
      folderGlyph.style.color = folderColor;
      if (folderColor && folderColor !== HOME_TINT) {
        sub.style.setProperty("--hub-row-accent", folderColor);
      }
      if (this.renaming && this.renaming.grid === name && this.renaming.folder === held.folder.name) {
        this.nameField(sub);
      } else {
        sub.createSpan({ cls: "goko-sidebar-name", text: folderLeafName(held.folder.name) });
      }
      sub.createSpan({
        cls: "goko-sidebar-count",
        text: held.count > 0 ? String(held.count) : "",
      });
      if (this.mode === "icons") {
        const subTip = `${name} / ${held.folder.name}`;
        sub.setAttribute("title", held.count > 0 ? `${subTip} (${held.count})` : subTip);
      }
      if (this.searching && held.count === 0) sub.addClass("is-none");
      if (this.showsMore(sub)) {
        const more = sub.createSpan({
          cls: "goko-sidebar-more",
          attr: { title: "Subcategory options" },
        });
        setIcon(more, "more-horizontal");
        more.onclick = (event) => {
          event.stopPropagation();
          const rect = more.getBoundingClientRect();
          this.handlers.onFolderMenu(held.folder.grid, held.folder.name, rect.right, rect.bottom + 4);
        };
      }
      sub.onclick = (event) => {
        event.stopPropagation();
        this.handlers.onPick(name, held.folder.name);
        if (this.drawerMode) this.closeDrawer();
      };
      sub.oncontextmenu = (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.handlers.onFolderMenu(held.folder.grid, held.folder.name, event.clientX, event.clientY);
      };
      this.makeTarget(sub, name, held.folder.name);
      this.makeMovable(sub, { kind: "folder", grid: held.folder.grid, folder: held.folder.name });
    }
  }

  /**
   * A row that can be dragged to a new place in the rail, and that takes
   * another row dropped on it: see railDrop for what each drop means. The
   * edges put the other just above or below; the middle of a grid's row,
   * when that means something, takes it in, and the row lights up whole to
   * say so rather than drawing a line.
   *
   * Its own data type, so the card drop on the same row ignores it and it
   * ignores cards. The type is checked as well as the row in hand, because
   * a drag that ended outside the window never tells the row it started on.
   */
  private makeMovable(row: HTMLElement, item: RailItem): void {
    // Not while its name is being typed over; see nameField.
    row.draggable = !row.querySelector(".goko-sidebar-rename");
    this.movableRows.set(row, item);
    const unmark = (): void => {
      row.removeClass("is-drop-before");
      row.removeClass("is-drop-after");
      row.removeClass("is-drop-into");
    };
    const dropAt = (event: DragEvent): RailDrop | null => {
      if (!event.dataTransfer?.types.includes(RAIL_TYPE) || this.moving === null) return null;
      const rect = row.getBoundingClientRect();
      const zone = dropZone(event.clientY - rect.top, rect.height, offersInto(this.moving, item));
      return railDrop(this.moving, item, zone);
    };

    row.addEventListener("dragstart", (event: DragEvent) => {
      if (!event.dataTransfer) return;
      event.dataTransfer.setData(RAIL_TYPE, JSON.stringify(item));
      event.dataTransfer.effectAllowed = "move";
      this.moving = item;
      row.addClass("is-moving");
    });
    row.addEventListener("dragend", () => {
      this.moving = null;
      row.removeClass("is-moving");
    });
    row.addEventListener("dragover", (event: DragEvent) => {
      const drop = dropAt(event);
      if (!drop) {
        unmark();
        return;
      }
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      const into = (drop.kind === "demote" && drop.beside === null) || drop.kind === "folder-move";
      const after = !into && "after" in drop && drop.after;
      row.toggleClass("is-drop-into", into);
      row.toggleClass("is-drop-before", !into && !after);
      row.toggleClass("is-drop-after", after);
    });
    row.addEventListener("dragleave", unmark);
    row.addEventListener("drop", (event: DragEvent) => {
      const drop = dropAt(event);
      unmark();
      if (!drop) return;
      event.preventDefault();
      this.moving = null;
      this.handlers.onRailDrop(drop);
    });
  }

  /**
   * The rail's own lift: a row held, picked up and put down somewhere else in
   * the list, which is the only way to reorder one on a touch screen.
   *
   * One gesture on the list rather than one per row, because the rail is
   * rebuilt on every wall refresh and a listener per row would be thrown away
   * with it. What was pressed is read from the element under the finger.
   *
   * A rail row's hold means nothing else here, so the row is picked up the
   * moment the hold lands and carries a pill under the finger from then on.
   */
  private installLift(): void {
    this.liftGhost = new LiftGhost(this.root.doc.body, (host, grabbed, ids) =>
      paintLiftPill(host, "grip-vertical", grabbed, ids.length)
    );
    this.armClickSwallow = swallowLiftClicks(this.list);
    this.liftGesture = new LiftGesture(this.list, {
      pick: (event) => {
        const target = event.target;
        const row = target instanceof HTMLElement ? target.closest<HTMLElement>(".goko-sidebar-row") : null;
        if (!row) return null;
        // Not the row's own controls, and not a name being typed over.
        if (target instanceof HTMLElement && target.closest(".goko-sidebar-more, .goko-sidebar-rename")) {
          return null;
        }
        const item = this.movableRows.get(row);
        if (!item) return null;
        this.liftRow = { row, item };
        return { grabbed: this.labelOf(row), ids: [this.labelOf(row)] };
      },
      lift: (lift) => {
        if (!this.liftRow) return;
        // The same state a dragged row keeps, so the row that is being moved
        // is the row that looks like it is being moved.
        this.moving = this.liftRow.item;
        this.liftRow.row.addClass("is-moving");
        this.liftGhost?.show(lift.grabbed, lift.ids, lift.at);
      },
      drag: (lift) => this.liftGhost?.move(lift.at),
      move: (lift) => {
        this.liftGhost?.move(lift.at);
        this.paintRowLift(lift.at);
      },
      drop: () => {
        const drop = this.pendingRail;
        this.pendingRail = null;
        if (drop) this.handlers.onRailDrop(drop);
      },
      // A row's hold has no other meaning, so there is nothing owed here.
      menu: () => {},
      end: (lift) => {
        // The finger coming off must not also pick the row it is over.
        if (lift.phase !== "pressing") this.armClickSwallow();
        this.endRowLift();
      },
    });
  }

  /** The words on a row, for the pill a carried row shows under the finger. */
  private labelOf(row: HTMLElement): string {
    return row.querySelector(".goko-sidebar-name")?.textContent ?? "";
  }

  /**
   * What letting go here would do with the row in the air, and the row it
   * would do it to, marked the way a dropped row marks it.
   */
  private paintRowLift(point: LiftPoint): void {
    const moving = this.moving;
    const under = moving ? this.movableRowAt(point) : null;
    let drop: RailDrop | null = null;
    if (under && moving) {
      const rect = under.getBoundingClientRect();
      const item = this.movableRows.get(under);
      if (item) {
        const zone = dropZone(point.y - rect.top, rect.height, offersInto(moving, item));
        drop = railDrop(moving, item, zone);
      }
    }
    this.markLiftRow(drop ? under : null, drop);
    this.pendingRail = drop;
  }

  private markLiftRow(row: HTMLElement | null, drop: RailDrop | null): void {
    if (this.liftMarkRow && this.liftMarkRow !== row) {
      this.liftMarkRow.removeClass("is-drop-before");
      this.liftMarkRow.removeClass("is-drop-after");
      this.liftMarkRow.removeClass("is-drop-into");
    }
    this.liftMarkRow = row;
    if (!row || !drop) return;
    const into = (drop.kind === "demote" && drop.beside === null) || drop.kind === "folder-move";
    const after = !into && "after" in drop && drop.after;
    row.toggleClass("is-drop-into", into);
    row.toggleClass("is-drop-before", !into && !after);
    row.toggleClass("is-drop-after", after);
  }

  private endRowLift(): void {
    this.liftRow?.row.removeClass("is-moving");
    this.liftRow = null;
    this.liftGhost?.hide();
    this.markLiftRow(null, null);
    this.pendingRail = null;
    this.moving = null;
    this.markTargetRow(null);
  }

  /**
   * The row a carried card off the wall is over, marked as somewhere it
   * would be filed. Answers whether the rail has the point at all: off the
   * rail, what the finger is over is the wall behind it.
   */
  markLiftTarget(point: LiftPoint): boolean {
    // Shut, the drawer has no rows to be carried to. Its edge shows while a
    // card is in the air, and reaching for it brings the rest.
    if (this.drawerMode && !this.drawerOpen) {
      const edge = this.container.getBoundingClientRect().left + DRAWER_REACH;
      if (point.x > edge) return false;
      this.openedByLift = true;
      this.openDrawer();
    }
    const row = this.dropRowAt(point);
    this.markTargetRow(row);
    this.scrollForLift(point);
    return row !== null;
  }

  /** Held near the end of the list, a carried card brings the rows past it. */
  private scrollForLift(point: LiftPoint | null): void {
    this.liftPoint = point;
    if (!point || this.liftScrollFrame) return;
    const win = this.root.win;
    const step = (): void => {
      this.liftScrollFrame = 0;
      const at = this.liftPoint;
      if (!at) return;
      const box = this.list.getBoundingClientRect();
      const by =
        at.x > box.right || at.x < box.left
          ? 0
          : at.y < box.top + LIFT_SCROLL_EDGE
            ? -LIFT_SCROLL_STEP
            : at.y > box.bottom - bottomInset(this.list) - LIFT_SCROLL_EDGE
              ? LIFT_SCROLL_STEP
              : 0;
      const before = this.list.scrollTop;
      if (by !== 0) this.list.scrollTop = before + by;
      if (this.list.scrollTop === before) return;
      this.markTargetRow(this.dropRowAt(at));
      this.liftScrollFrame = win.requestAnimationFrame(step);
    };
    this.liftScrollFrame = win.requestAnimationFrame(step);
  }

  /** What a carried card let go here would be filed into, if anything: "new" is the plus. */
  dropTargetAt(point: LiftPoint): { grid: string; folder: string } | "new" | null {
    const row = this.dropRowAt(point);
    if (row?.hasClass("goko-sidebar-add")) return "new";
    const grid = row?.dataset.grid;
    if (!grid) return null;
    return { grid, folder: row.dataset.folder ?? "" };
  }

  private markTargetRow(row: HTMLElement | null): void {
    if (this.targetMarkRow && this.targetMarkRow !== row) this.targetMarkRow.removeClass("is-target");
    this.targetMarkRow = row;
    row?.addClass("is-target");
  }

  /**
   * Rows that take a clipping: a grid, one of its folders, or the plus.
   *
   * "All clippings" is marked droppable too, but it is a way of looking at
   * the library rather than a place in it, and filing a card there means
   * nothing: a desktop drag over it leaves the card where it is, and so does
   * this.
   */
  private dropRows(): HTMLElement[] {
    const rows = Array.from(this.list.querySelectorAll<HTMLElement>(".is-droppable"));
    return rows.filter(
      (row) => (row.dataset.grid ?? "") !== "" || row.hasClass("goko-sidebar-add")
    );
  }

  private movableRowAt(point: LiftPoint): HTMLElement | null {
    const rows: HTMLElement[] = [];
    for (const row of this.movableRows.keys()) if (row.isConnected) rows.push(row);
    return this.rowAt(point, rows);
  }

  private dropRowAt(point: LiftPoint): HTMLElement | null {
    return this.rowAt(point, this.dropRows());
  }

  /**
   * Which of some rows a point is over.
   *
   * Measured from the rows themselves rather than counted from the model:
   * the rail has captions, a rule and an add-row in it, and a list whose
   * arithmetic disagreed with its own layout by one row would file a card
   * into its neighbour.
   */
  private rowAt(point: LiftPoint, rows: HTMLElement[]): HTMLElement | null {
    const targets: LiftTarget[] = rows.map((row, index) => {
      const rect = row.getBoundingClientRect();
      return { key: String(index), left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    });
    const key = liftTargetAt(targets, point);
    return key === null ? null : rows[Number(key)] ?? null;
  }

  /**
   * A row that takes clippings dragged off the wall. No grid is the plus.
   *
   * dragover has to cancel the event on every move rather than once, or the
   * browser goes back to refusing the drop halfway across the row — the same
   * rule the wall's own drop target is written against.
   */
  private makeTarget(row: HTMLElement, grid: string | null, folder?: string): void {
    // Marked as well as wired: while a card is in flight every row that can
    // take it says so, rather than each one waiting to be found.
    row.addClass("is-droppable");
    const clearSpring = (): void => {
      if (this.springTimer) {
        window.clearTimeout(this.springTimer);
        this.springTimer = 0;
        this.springGrid = "";
      }
    };
    row.addEventListener("dragover", (event: DragEvent) => {
      const types = event.dataTransfer?.types;
      if (!types || (!types.includes(DRAG_TYPE) && !types.includes(NOTE_LINK_DRAG_TYPE))) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      row.addClass("is-target");
      // Spring-loaded expand: hovering a dragged item over a folded parent category opens its subcategories after 450ms.
      if (grid !== null && !folder && this.folded.has(grid) && this.springGrid !== grid) {
        clearSpring();
        this.springGrid = grid;
        this.springTimer = window.setTimeout(() => {
          this.springTimer = 0;
          this.springGrid = "";
          if (this.setFolded(grid, false)) this.render();
        }, 450);
      }
    });
    row.addEventListener("dragleave", (event: DragEvent) => {
      if (event.relatedTarget instanceof Node && row.contains(event.relatedTarget)) return;
      row.removeClass("is-target");
      if (this.springGrid === grid) clearSpring();
    });
    row.addEventListener("drop", (event: DragEvent) => {
      row.removeClass("is-target");
      clearSpring();
      const clipRaw = event.dataTransfer?.getData(DRAG_TYPE);
      if (clipRaw) {
        event.preventDefault();
        event.stopPropagation();
        const ids = clipRaw.split("\n").filter(Boolean);
        if (ids.length === 0) return;
        if (grid === null) this.handlers.onDropNew(ids);
        else this.handlers.onDrop(ids, grid, folder);
        return;
      }
      const noteRaw = event.dataTransfer?.getData(NOTE_LINK_DRAG_TYPE);
      if (noteRaw) {
        event.preventDefault();
        event.stopPropagation();
        const urls = noteRaw.split("\n").filter(Boolean);
        if (urls.length === 0) return;
        if (grid === null) this.handlers.onDropNewNoteLinks(urls);
        else this.handlers.onDropNoteLinks?.(urls, grid, folder);
      }
    });
  }

  /**
   * Whether a card is in flight, and so whether the rows that can take it
   * should be showing that they can.
   *
   * The article's "revealed" state for a drop zone: today a row only admits
   * it is a target once you are over it, which is no help while you are
   * deciding where to aim.
   */
  setDropHint(lifted: boolean): void {
    if (!lifted) this.scrollForLift(null);
    this.root.toggleClass("is-dropping", lifted);
    if (!lifted && this.openedByLift) {
      this.openedByLift = false;
      this.closeDrawer();
    }
    // The hint going down is the card having been let go, wherever it was
    // let go: a row left lit under a gesture that ended elsewhere would go on
    // promising a drop nothing is going to deliver.
    if (!lifted) this.markTargetRow(null);
  }

  /** The right edge, dragged to set the width or snap into/out of icons-only mode. */
  private installResize(): void {
    let from = 0;
    let start = 0;
    let startMode: SidebarMode = this.mode;

    const move = (event: PointerEvent): void => {
      const raw = start + (event.clientX - from);
      if (raw < SIDEBAR_SNAP_ICONS) {
        if (this.mode !== "icons") {
          this.mode = "icons";
          this.root.addClass("is-compact");
          this.root.style.width = `${SIDEBAR_ICONS_WIDTH}px`;
          this.container.style.setProperty("--goko-sidebar-w", `${SIDEBAR_ICONS_WIDTH}px`);
          this.render();
          this.handlers.onLayout();
        }
        return;
      }
      const next = clampSidebarWidth(raw);
      const switchedBack = this.mode !== "expanded";
      this.mode = "expanded";
      this.width = next;
      this.root.removeClass("is-compact");
      this.root.style.width = `${next}px`;
      this.container.style.setProperty("--goko-sidebar-w", `${next}px`);
      if (switchedBack) this.render();
      this.handlers.onLayout();
    };
    const up = (): void => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      this.container.doc.body.removeClass("goko-resizing");
      if (this.mode !== startMode) {
        this.handlers.onModeChange?.(this.mode);
      }
      if (this.mode === "expanded") {
        this.handlers.onResize(this.width);
      }
    };

    this.handle.addEventListener("pointerdown", (event: PointerEvent) => {
      event.preventDefault();
      event.stopPropagation();
      from = event.clientX;
      startMode = this.mode;
      start = this.mode === "icons" ? SIDEBAR_ICONS_WIDTH : this.width;
      this.container.doc.body.addClass("goko-resizing");
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    });

    // Double-click toggles between icons-only rail and expanded sidebar.
    this.handle.addEventListener("dblclick", (event) => {
      event.stopPropagation();
      const next: SidebarMode = this.mode === "icons" ? "expanded" : "icons";
      this.setMode(next);
      this.handlers.onModeChange?.(next);
    });

    this.handle.setAttribute("title", "Drag to resize · double-click for icons only");
  }
}
