import { EditPropertiesModal } from "./properties-modal";
import type { PropertiesModalResult } from "./properties-modal";
import type { PropertySpec } from "./window-rows";
import { LIBRARY_ICON_ID } from "./core/icon";
import { DEFAULT_COLUMN_ORDER, DEFAULT_TABLE_COLUMNS } from "./core/table";
import {
  EMPTY_WALL_EYES_PATH,
  EMPTY_WALL_EYES_VIEWBOX,
  emptyWallCopy,
  searchEmptyCopy,
} from "./core/empty-wall";
import { keyIs } from "./core/keys";
import {
  ItemView,
  Menu,
  Notice,
  Platform,
  TFile,
  TFolder,
  WorkspaceLeaf,
  normalizePath,
  requestUrl,
  setIcon,
} from "obsidian";
import { absolutePath, droppedFilePath, vaultRoot } from "./convert";
import { exportFiles } from "./core/export-files";
import { copyToDownloads, revealInFinder, systemAvailable } from "./core/system";
import { SAVE_A_COPY, canShareFiles, shareFiles, shareNotice, shareType } from "./core/share";
import { ActionBar } from "./action-bar";
import { buildCommands, facetValueCommands } from "./core/commands";
import type { PaletteContext } from "./core/commands";
import { ConfirmDeleteModal, ConfirmRemovePlaceModal } from "./confirm";
import { todayISO } from "./core/dates";
import { settled } from "./core/settle";
import { Sheet } from "./sheet";
import type { SheetRow } from "./sheet";
import { holdingAcross, isEditable, toggleAcross, withValue } from "./core/editable";
import type { EditablePolicy } from "./core/editable";
import { ContextMenu } from "./context-menu";
import {
  openFolderEditor,
  openGridActions,
  openGridEditor,
  openGridsManager,
  openNewSmartGrid,
} from "./grid-sheets";
import { CategoryModal } from "./category-modal";
import { DetailView } from "./detail";
import { Inspector } from "./inspector";
import type { WallInspectorPaint } from "./wall-inline-inspector";
import { archiveNoteLinkKeys, unarchiveNoteLinkKeys } from "./core/note-links";
import type { NoteLinkEntry } from "./core/note-links";
import { HubTableView } from "./table-view";
import { openHubItem, openInWebViewer, openNoteAtLine } from "./reader-router";
import { readProgress, readStatus, readsInVault } from "./core/reading";
import type { ReadingStatus } from "./core/reading";
import { placeToShow, placesFor } from "./core/places";
import { classifyDrop, describeSkipped, titleForDropped, wantsDrop } from "./core/drop";
import { isCoverType } from "./core/cover-drop";
import type { LiftPoint } from "./core/lift";
import { kindForMime } from "./core/formats";
import { pdfPathOf } from "./core/pdf";
import { previewNotice } from "./core/preview-route";
import type { MenuItem } from "./context-menu";
import type { FoldersController, GridsController } from "./grid-sheets";
import {
  FOLDER_WIDTHS,
  folderDepth,
  folderLeafName,
  folderParentPath,
  folderTileId,
  liesWithin,
  newFolderName,
  orderFoldersTree,
  partitionWall,
  planFolderMove,
  validateFolderName,
  withNested,
} from "./core/folders";
import { resolveLook } from "./core/look";
import { slotCandidates, surveyProperties } from "./core/facet-catalog";
import type { GridLook, ResolvedLook } from "./core/look";
import { History } from "./core/history";
import type { HistoryEntry } from "./core/history";
import type { FolderSpace, FolderTileModel, FolderWidth } from "./core/folders";
import { GridRenderer } from "./grid";
import type { BoardMove } from "./grid";
import { writeBoardSpot } from "./core/board";
import type { BoardSpot } from "./core/board";
import type { Camera } from "./core/camera";
import { matchesSearch, narrowToHits, searchHits, searchTerms } from "./core/wall-search";
import type { SearchTerm, SearchTier } from "./core/wall-search";
import { groupedMenu } from "./core/layout";
import type GokoPlugin from "./main";
import { Palette } from "./palette";
import { resourceUrl } from "./convert";
import { PlaybackController } from "./core/playback";
import { isHttpUrl } from "./core/resolve";
import { ProgressBar } from "./core/progress";
import type { PropertyVocabulary } from "./core/filter";
import {
  activeCount,
  smartMembers,
  emptyFilter,
  facetDefs,
  facetLabel,
  facetsOf,
  heldFirst,
  isFilterEmpty,
  matchesFilter,
  propertyVocabulary,
  pruneFilter,
  toggleFacet,
  typedFacets,
  withHeldValues,
} from "./core/filter";
import type { FacetDef, FilterState } from "./core/filter";
import {
  activeBasesRuleCount,
  collectBasesFieldValues,
  emptyBasesFilter,
  isBasesFilterEmpty,
  isRuleActive,
  matchesBasesFilter,
  type BasesFilterGroup,
  type SavedBasesView,
  type ViewPlace,
} from "./core/bases-filter";
import { repointViews, standingPlace } from "./core/saved-views";
import { BasesFilterPopover } from "./bases-filter";
import { BulkTagModal } from "./bulk-tag-modal";
import { formatItemAnnotationsMarkdown } from "./core/export-annotations";
import { canonicalLinkKey } from "./core/note-links";
import { BulkExportModal, BulkImportModal } from "./import-export-modal";
import { RenameTextModal, ShortcutsModal } from "./shortcuts-modal";
import { buildItemIconColorCssVars, buildStatusColorCssVars } from "./core/status-colors";
import { TagManagerModal } from "./tag-manager-modal";
import { PENDING_RETRY_MS, PendingSources } from "./core/pending";
import { SpaceBar } from "./space-bar";
import { Sidebar } from "./sidebar";
import { moveBeside, nextSidebarMode, resolveSidebarMode, sidebarModel } from "./core/sidebar";
import type { RailDrop, SidebarMode } from "./core/sidebar";
import { demotedFolder, demotionRefusal, insertBeside, promotedGrid, promotionRefusal } from "./core/regrid";
import type { NarrowTarget } from "./core/palette-query";
import {
  isAutoReferenceDestination,
  defaultTagsForDestination,
  GRID_COLORS,
  MAX_GRID_DESCRIPTION,
  gridColorVar,
  gridTint,
  validateGridName,
} from "./core/spaces";
import { STAGES, expandStage, shrinkStage, stageLabel } from "./core/density";
import type { DensityStage } from "./core/density";
import { describeFiles } from "./core/media-refs";
import { orphansAfterDeleting, removeMedia } from "./sweep";
import { mimeForPath, pathInsideVault } from "./core/file-clip";
import { attachTip } from "./core/tip";
import { renderStill } from "./core/derive";
import { nodeRequire, openInDefaultBrowser } from "./core/system";
import {
  effectiveGrid,
  fileableGrid,
  filterByGrid,
  groupedGrids,
  hotkeyPosition,
  isSmartGrid,
  membersOf,
  orderedGrids,
} from "./core/spaces";
import type { GridSpace, ViewMode } from "./core/spaces";
import { picturesLabel } from "./core/detail-actions";
import { buildTiles, previewOf, savedPictures, tilesForRecord } from "./core/tile";
import { shuffleRecords } from "./index-store";
import { byTitle, byUpdated } from "./core/order";
import type { WallOrder } from "./core/order";
import { NOTE_KEY, domainOf } from "./core/scan";
import type { ClippingRecord } from "./core/scan";
import { validatePathName } from "./core/placement";
import { openIconPopover, openTextPopover } from "./popover";
import { GRID_ICONS } from "./core/icon-choices";
import { RuleStrip } from "./rule-strip";
import type { MoveResult, NoteMove } from "./placement-service";
import {
  LATER_DAYS,
  REMIND_KEY,
  isSnoozed,
  laterDate,
  partitionSnoozed,
  remindOf,
} from "./core/remind";
import {
  STRONG,
  appendRule,
  folderProfile,
  gridProfile,
  learnableRule,
  proposeGrids,
  proposeNewGrid,
} from "./core/magnets";
import type { GridIdea, GridProfile } from "./core/magnets";
import { parseRules } from "./core/rules";
import type { Proposal } from "./core/magnets";
import type { IslandModel, IslandPocketModel, Suggestion } from "./grid";
import type { TileModel } from "./core/tile";
import { NO_MODIFIERS, openChoice } from "./core/open-choice";
import { paneTier } from "./tier";
import type { LayoutTier } from "./core/tier";

export const VIEW_TYPE_GRID = "goko";

/** Dash and gap for the drop frame, in pixels, before they are rounded to fit
    the perimeter. Small: the frame is the size of the pane, and dashes big
    enough to count read as a barber's pole rather than a border. */

/**
 * Most clippings the palette lists at once. A cap rather than a scroll to
 * the horizon: past a handful you are not reading the list any more, you are
 * typing more of the query, and leaving room below them is what keeps the
 * commands reachable without scrolling.
 */
/**
 * Where a `#tag` token looks. Both, because the vault has two: `categories`
 * is the library's own taxonomy and `tags` is what the Web Clipper writes,
 * and a person typing `#` means either.
 */
const TAG_PROPERTIES = ["categories", "tags"] as const;

const PALETTE_CLIPPINGS = 8;

/** A query's words, for telling whether a new query asks anything new. */
function termsKey(terms: readonly SearchTerm[]): string {
  return terms.map((term) => term.text).join(" ");
}

/**
 * How long a just-clipped note stays worth flying to.
 *
 * The flight waits for the tile rather than firing on the spot, because a
 * fresh clipping often has no cover until the archiver resolves one. Some
 * never get a renderable cover at all, and without a deadline that clipping
 * would leave a reveal armed to go off on whatever unrelated repaint came
 * next, minutes later.
 */
const REVEAL_WINDOW_MS = 20000;
/** How long the pane has to hold still before the wall is laid out for it. */
const RESIZE_SETTLE_MS = 120;

/** Frontmatter of one note as it was before a change, for the keys it touches. */
interface KeysBefore {
  path: string;
  values: Record<string, unknown>;
}

/** Where the wall is: the whole library, or a grid and a folder on it. */
interface WallPlace {
  all: boolean;
  grid: string;
  folder: string | null;
}

/** Where a clipping was, and what a category may have changed on it since. */
interface PlacedClipping {
  path: string;
  grid: string;
  folder: string;
  had: { status?: unknown; progress?: unknown; tags?: unknown };
}

/** How long a message with an Undo button stays: long enough to notice a slip. */
const UNDO_OFFER_MS = 8000;

/** A search narrowing the wall, and what it needs to give the wall back. */
interface WallSearch {
  /** As typed, for the wall to quote back when nothing matches. */
  query: string;
  terms: SearchTerm[];
  /** Where the wall was when the search began, narrowed and framed as it was. */
  origin: WallPlace & { filter: FilterState; camera: Camera | null };
  /**
   * The place the count offers besides the whole library: where the search
   * began, or where it was last narrowed to. Null when that was the library.
   */
  lastPlace: WallPlace | null;
  /**
   * Whether the wall was moved by hand while searching. Clearing the search
   * then leaves it where it was taken, rather than taking it back: going
   * somewhere is a decision, and the clear button should not undo it.
   */
  moved: boolean;
}

export class GokoView extends ItemView {
  private grid: GridRenderer | null = null;
  private observer: ResizeObserver | null = null;
  private playback: PlaybackController | null = null;
  private progress: ProgressBar | null = null;
  private actionBar: ActionBar | null = null;
  private ruleStrip: RuleStrip | null = null;
  /** What a wall with nothing on it says, and its button to the guide. */
  private emptyWall: HTMLElement | null = null;
  /**
   * Where the grids say each inbox card belongs, worked out on every paint
   * of the inbox. A suggestion is a chip on the card and, grouped, an island
   * on the wall; both are agreed with by filing the card there, and nothing
   * is written until then.
   */
  private proposals = new Map<string, Proposal>();
  /** Suggestions you have waved away this session, by dropping the card on Undecided. */
  private dismissed = new Set<string>();
  /**
   * Where you have dragged a card in the grouped view, in place of what the
   * grids said. The islands are the plan and a drag edits the plan; nothing
   * is written until the island is accepted or the chip is tapped.
   */
  private overrides = new Map<string, { grid: string; folder: string }>();
  /** A grid the undecided pile is asking for, or null. Worked out with the proposals. */
  private gridIdea: GridIdea | null = null;
  /** Ideas already shown in the strip this session, so the flat inbox asks once. */
  private offeredIdeas = new Set<string>();
  /** Hosts already asked about this session, so one is never asked twice. */
  private askedRules = new Set<string>();
  /** Islands folded to their heading, by a click on it. */
  private folded = new Set<string>();
  /** Clippings waiting for a `remind` date, counted by the last paint. */
  private snoozedCount = 0;
  /** Whether the inbox is showing what it is holding back. */
  private showSnoozed = false;
  /**
   * Files read for a share the host would not count as a tap, kept so the
   * next tap on the same clippings shares them before anything is awaited.
   */
  private readyShare: { ids: string; files: File[] } | null = null;
  private menu: ContextMenu | null = null;
  private detail: DetailView | null = null;
  private spaceBar: SpaceBar | null = null;
  private sidebar: Sidebar | null = null;
  private inspector: Inspector | null = null;
  private tableView: HubTableView | null = null;
  private showingFromNotes = false;
  private tableSelectedIds: string[] = [];
  private tableModels: TileModel[] = [];
  private unsubNoteLinks: (() => void) | null = null;
  /**
   * The strip at the foot of the wall that holds both bars.
   *
   * One centred row rather than two bars placing themselves: the
   * selection bar arriving has to push the other one aside and leave the
   * pair centred, which neither of them can arrange alone.
   */
  private dock: HTMLElement | null = null;
  /** The title the header was last drawn with; see paintHeader. */
  private shownTitle = "";
  /**
   * Whether the wall is showing the whole library rather than one grid.
   *
   * Not a grid name in `activeGrid`: a sentinel there could collide with a
   * real folder, and this vault's clippings folder is called Library. A flag
   * beside it, per device, as the open grid already is — which of the two
   * you are looking at is a fact about this pane, not about the vault.
   *
   * On by default. A reference library is a thing you sweep your eye across,
   * and opening onto one board is opening onto a filing cabinet drawer: you
   * have to know what you are looking for before you can look. The library
   * shows everything there is, and every card says where it is filed, so the
   * boards are legible from it rather than instead of it.
   */
  private showAll = true;
  private palette: Palette | null = null;
  /** A clipping just made here, to fly to as soon as it has a tile. */
  private pendingReveal: { path: string; until: number; told?: boolean } | null = null;
  private onGridKey: ((event: KeyboardEvent) => void) | null = null;
  private refreshFrame = 0;
  /** A refresh that arrived while a menu, sheet or selection was up. */
  private refreshHeld = false;
  /**
   * The narrowing on the grid now showing. Dropped on a switch and never
   * written to disk: a filter hides things, and one that outlives the grid it
   * was set on becomes a wall that looks emptier than it is for a reason
   * nobody remembers. Each grid opens whole.
   */
  private filter: FilterState = emptyFilter();
  private basesFilter: BasesFilterGroup = emptyBasesFilter();
  private basesFilterPopover: BasesFilterPopover | null = null;
  private activeSavedViewId: string | null = null;
  /**
   * The folder open on the wall, or null for the grid whole. Session state
   * beside the filter: never saved, dropped on a grid switch.
   */
  private openFolder: string | null = null;
  /**
   * The search narrowing the wall, or null. Session state beside the filter
   * and never saved, for the filter's reason: a wall that came back narrowed
   * after a restart would look emptier than it is for a reason nobody
   * remembers. Where the wall is while it searches is the ordinary state,
   * showAll, the grid and openFolder; this holds only what a search adds.
   */
  private search: WallSearch | null = null;
  /**
   * The tiles in scope before the search narrowed them. The facets are
   * typed from these, since a date property sampled only among the matches
   * can read as text and quietly stop filtering, and a new query narrows
   * these, since a letter added can find more than the last query did.
   */
  private searchBase: TileModel[] = [];
  /** Every tile the last paint built, before folders and the search. */
  private paintedTiles: TileModel[] = [];
  /**
   * The library's matches for the query, kept while the index and the query
   * stay the same: the wall repaints every frame while media downloads, and
   * a word that is in nothing reads every haystack to the end to say so.
   */
  private searchCache: {
    records: readonly ClippingRecord[];
    key: string;
    hits: Map<string, SearchTier>;
  } | null = null;
  /** What the wall says when a search leaves nothing on it. */
  private searchEmpty: HTMLElement | null = null;
  /** The grid's folder tiles before filtering, beside `facets`. */
  private folderTiles: FolderTileModel[] = [];
  /**
   * Undo and redo for this wall's actions. Session state: an action from
   * an earlier session has nothing captured to restore.
   */
  private history = new History();
  /** The Undo button on the last message: it goes once it would undo something else. */
  private undoOffer: HTMLElement | null = null;
  private tagManager: TagManagerModal | null = null;
  /**
   * Shows or hides the wall's own drop frame. Built by installDropTarget,
   * which owns the dashes and the counting; a field rather than a local so a
   * card that has taken a drop as its cover can take the frame down.
   */
  private showDropFrame: (on: boolean) => void = () => {};
  /**
   * Stands the frame aside while the pointer is on a card's cover band, and
   * back up when it leaves. The frame promises a new clipping, and a drop on
   * the band would not be one.
   */
  private aimDropAtCover: (aimed: boolean) => void = () => {};
  /**
   * Covers that failed to load, keyed by note path and remembered by
   * signature. Recording the signature is what lets a clipping return once
   * archiving gives it a different, working cover.
   */
  private unloadable = new Map<string, string>();
  /**
   * How the wall is ordered: by date, or shuffled under a seed. Not persisted.
   * A shuffle is for coming across something forgotten, and a wall that came
   * back shuffled after a restart would just be a wall in the wrong order.
   */
  private order: WallOrder = "newest";
  private shuffleSeed = 1;
  /**
   * Covers waiting on a file the vault has not registered yet, kept apart
   * from `unloadable` because they are not failures: an attachment written a
   * moment ago resolves to nothing for a beat and then resolves fine.
   */
  private pending = new PendingSources();
  private sheet: Sheet | null = null;
  /**
   * Values set from the open menu, before the vault has confirmed them.
   *
   * The tick has to land on the click that caused it, and a write is a disk
   * round trip and a metadata event away. The menu therefore reads this first
   * and the note second. Dropped when a menu opens, and on a failed write, so
   * it can never disagree with the vault for longer than one menu.
   */
  private edited = new Map<string, string[]>();
  /**
   * One property's values, frozen for the life of an open menu.
   *
   * Recounting on every tick reordered the rows under the pointer, because
   * the list is ordered by how many clippings carry each value and ticking
   * one changes that. What a menu offers should not move while you are using
   * it.
   */
  private vocabularies = new Map<string, PropertyVocabulary>();

  constructor(leaf: WorkspaceLeaf, private plugin: GokoPlugin) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_GRID;
  }

  /**
   * Where the wall is: the grid, the folder inside it, or the library. The
   * view's header and its tab both say it, which is where a pane's name is
   * read, rather than a band laid over the top row of cards.
   */
  getDisplayText(): string {
    if (!this.plugin?.settings) return "Library";
    if (this.showAll) return "Library";
    const grid = this.activeGrid().name;
    return this.openFolder ? `${grid} / ${this.openFolder}` : grid;
  }

  getIcon(): string {
    return LIBRARY_ICON_ID;
  }

  async onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass("goko-view");
    this.applyStatusColors();

    this.progress = new ProgressBar(this.contentEl);
    this.plugin.capture.onProgress = (state) => {
      if (this.plugin.isFilingInBackground) return;
      this.progress?.set(state);
    };
    this.plugin.onFilingProgress = (state, finishedLabel) => {
      if (finishedLabel) {
        this.progress?.finish(finishedLabel);
      } else {
        this.progress?.set(state);
      }
    };
    const initialFiling = this.plugin.currentFilingProgress();
    if (initialFiling) this.progress.set(initialFiling);
    // A long describe is the job most in need of a count and a way out: at
    // several at once, a thousand clippings still take a while, and each one
    // is a Claude Code run or a request that is paid for.
    this.plugin.vision.onProgress = (done, total, running) => {
      if (total === 0) {
        this.progress?.set(null);
        return;
      }
      this.progress?.set({
        fraction: null,
        label: running > 1 ? `Describing, ${running} at once\u2026` : "Describing\u2026",
        done,
        total,
        onStop: () => this.plugin.vision.stop(),
      });
    };
    this.plugin.capture.onFinished = (label, path, chosen) => {
      this.progress?.finish(`Clipped ${label}`);
      // Armed, not flown: the tile does not exist until the index change
      // this capture is about to cause has been painted.
      this.pendingReveal = { path, until: performance.now() + REVEAL_WINDOW_MS };
      this.reportCaptureHome(path);
      // Clipped while a folder was open: it goes into the folder, which is
      // where you were looking. The note is the plugin's own and a minute
      // old, so a second frontmatter write here is not a rewrite of anything
      // clipped. Not when a place was chosen for it, the inbox included.
      if (this.openFolder && !chosen) void this.fileCaptured(path, this.openFolder);
    };

    this.grid = new GridRenderer(this.app, this.contentEl);
    this.grid.takesKeys = () => this.wallTakesKeys();
    this.grid.setDensity(this.stage());
    this.grid.setTileSlots(this.tileSlots());
    this.grid.setTileCaption(this.plugin.settings.wallShowTitle !== false);
    this.grid.reelFor = (model) => tilesForRecord(model.record, this.plugin.archiver.cache);
    this.grid.categoryColorOf = (record) => {
      const homeName = this.plugin.settings.homeGridName;
      const grids = this.plugin.settings.grids;
      const registered = new Set(grids.map((g) => g.name));
      const gridName = effectiveGrid(record, homeName, registered);
      const filed = gridName !== homeName;
      const gridDef = filed ? grids.find((g) => g.name === gridName) : undefined;
      const folderName = (record.folder || "").trim();
      const folderDef = folderName
        ? this.plugin.settings.folders.find(
            (f) => f.name === folderName && f.grid === (filed ? gridName : "")
          )
        : undefined;
      return (
        gridColorVar(folderDef?.color) ||
        gridColorVar(gridDef?.color) ||
        (filed ? gridTint(gridDef ?? { name: gridName }) : null)
      );
    };
    this.grid.folderColorOf = (folder) => {
      const explicit = gridColorVar(folder.color);
      if (explicit) return explicit;
      if (!folder.grid) return null;
      const parent = this.plugin.settings.grids.find((g) => g.name === folder.grid);
      return gridColorVar(parent?.color) || gridTint(parent ?? { name: folder.grid });
    };
    const wall = this.grid.viewportEl;
    this.registerDomEvent(wall, "scroll", () => this.tableView?.followScroll(wall), { passive: true });
    this.playback = new PlaybackController(this.grid.viewportEl, this.look().autoplayVideo);

    // Out of the pointer's way but for its buttons, so a drop, a pan or a
    // right-click on an empty wall still reaches the wall underneath.
    this.emptyWall = this.contentEl.createDiv({ cls: "goko-wall-empty" });
    const eyes = this.emptyWall.createSvg("svg", {
      cls: "goko-wall-empty-eyes",
      attr: { viewBox: EMPTY_WALL_EYES_VIEWBOX, "aria-hidden": "true" },
    });
    eyes.createSvg("path", { attr: { d: EMPTY_WALL_EYES_PATH, fill: "currentColor" } });
    const copy = emptyWallCopy(Platform.isMobile);
    const words = this.emptyWall.createDiv({ cls: "goko-wall-empty-words" });
    words.createDiv({ cls: "goko-wall-empty-title", text: copy.title });
    words.createDiv({ cls: "goko-wall-empty-hint", text: copy.hint });
    const actions = this.emptyWall.createDiv({ cls: "goko-wall-empty-actions" });
    // The same clip as the Clip row under the + at the foot of the wall,
    // offered where someone looking at a bare wall is already looking.
    const add = actions.createEl("button", { cls: "mod-cta goko-wall-empty-add" });
    setIcon(add.createSpan({ cls: "goko-wall-empty-glyph" }), "plus");
    add.createSpan({ text: "Add clip" });
    add.onclick = () => this.plugin.clip();
    const guide = actions.createEl("button", { cls: "goko-wall-empty-guide", text: "Open guide" });
    guide.onclick = () => void this.plugin.openGuide();

    // The same face for a search that found nothing, with words of its own
    // and, when there is one, the way to the matches it is not showing.
    this.searchEmpty = this.contentEl.createDiv({ cls: "goko-wall-empty goko-search-empty" });
    const lookingEyes = this.searchEmpty.createSvg("svg", {
      cls: "goko-wall-empty-eyes",
      attr: { viewBox: EMPTY_WALL_EYES_VIEWBOX, "aria-hidden": "true" },
    });
    lookingEyes.createSvg("path", { attr: { d: EMPTY_WALL_EYES_PATH, fill: "currentColor" } });
    const lookingWords = this.searchEmpty.createDiv({ cls: "goko-wall-empty-words" });
    lookingWords.createDiv({ cls: "goko-wall-empty-title" });
    lookingWords.createDiv({ cls: "goko-wall-empty-hint" });
    this.searchEmpty.createDiv({ cls: "goko-wall-empty-actions" });

    this.grid.onRendered = () => {
      this.playback?.prune();
      for (const media of this.grid?.mountedMedia() ?? []) {
        this.playback?.observe(media);
      }
    };

    // Hovering a card plays it even when autoplay is off, which is the only
    // way a video moves on such a wall.
    this.grid.onHoverMedia = (media) => this.playback?.hover(media);
    this.grid.onMediaSwapped = (media) => this.playback?.settle(media);

    this.grid.onOpenNoteRequested = (id: string) => this.openNote(id);
    this.grid.onQuickOpen = (model) => {
      // A card opened from a phone or a tablet goes the same way a row does:
      // to its source in a browser, since a finger has no modifier to hold.
      const choice = openChoice(this.currentTier(), NO_MODIFIERS, this.inVault(model));
      void openHubItem(this.app, model, this.plugin.archiver.cache, {
        preferWebViewer: !choice.externalBrowser && this.plugin.settings.openWebInViewer,
        readerModeDomains: this.plugin.settings.readerModeDomains ?? [],
        externalBrowser: choice.externalBrowser,
        preferMarkdown: choice.preferMarkdown,
        openLightbox: (tid) => this.openLightbox(tid),
      });
    };
    this.grid.onCoverDropped = (id: string, transfer: DataTransfer) => {
      // The same test the band was offered by, so a band that lit for a
      // picture takes that picture and not a document dragged along with it.
      const picture = Array.from(transfer.files).find((file) => isCoverType(file.type));
      if (!picture) return false;
      // Taken here, so the wall's own drop handler never runs to take its
      // frame down.
      this.showDropFrame(false);
      void this.setCoverFrom(id, picture);
      return true;
    };
    this.grid.onCoverAim = (aimed: boolean) => this.aimDropAtCover(aimed);
    this.grid.onDeleteRequested = (ids: string[]) => {
      const folders = this.selectedFolders();
      if (folders.length > 0) this.confirmRemoveFolders(folders);
      else this.confirmDelete(ids);
    };
    this.grid.onPropertiesRequested = (ids: string[]) => {
      this.openNativePropertiesModal(ids);
    };

    this.dock = this.contentEl.createDiv({ cls: "goko-dock" });
    this.actionBar = new ActionBar(this.dock, {
      onProperties: () => this.openNativePropertiesModal(this.grid?.selectedIds() ?? []),
      onDelete: () => this.removeSelection(),
      // Both routed by what is picked: the bar keeps one pair of handlers
      // whichever it is, and the kind is what they mean.
      onMoveToGrid: (x, y) => {
        const folders = this.selectedFolders();
        const rows =
          folders.length > 0
            ? this.folderGridMoveRows(folders)
            : this.gridMoveRows(this.grid?.selectedIds() ?? []);
        this.showNativeMenu(rows, x, y);
      },
      onMoveToFolder: (x, y) =>
        this.showNativeMenu(this.folderMoveRows(this.grid?.selectedIds() ?? []), x, y),
      onDone: () => this.grid?.clearSelection(),
      onFileSuggested: () => void this.fileSelectionAsSuggested(this.grid?.selectedIds() ?? []),
    });
    this.ruleStrip = new RuleStrip(this.contentEl);
    this.grid.onIslandAccepted = (key: string) => void this.acceptIsland(key);
    this.grid.onIslandFolded = (key: string) => this.foldIsland(key);
    this.grid.onIslandDropped = (ids: string[], key: string, folder: string) =>
      this.dropOnIsland(ids, key, folder);
    this.grid.onDragLifted = (lifted: boolean) => this.sidebar?.setDropHint(lifted);
    this.grid.onBoardMoved = (moves: BoardMove[]) => void this.placeOnBoard(moves);
    // A card carried by a finger, over the rail and then let go there: the
    // same two questions the browser's dragover and drop ask the rows, asked
    // about a point instead of a transfer.
    this.grid.onLiftOver = (point) => this.railLiftOver(point);
    this.grid.onLiftDrop = (ids, point) => this.railLiftDrop(ids, point);
    this.grid.onLiftCoverDropped = (id: string, picture: string) => void this.setCoverFromCard(id, picture);
    this.grid.onSuggestionTap = (id: string) => this.fileAsSuggested(id);
    this.grid.onSuggestionDismiss = (id: string) => this.dismissSuggestions([id]);
    this.grid.onIslandOffer = () => void this.createGridFromIdea();

    this.grid.onSelectionModeChanged = (active: boolean) => {
      if (active) this.inspector?.show([]);
      this.tableView?.setWallSelection(
        this.grid?.selectedIds().length ?? 0,
        this.shownTiles.length,
        active
      );
    };

    this.grid.onSelectionChanged = (ids: string[]) => {
      this.inspector?.show(this.inspectorSelection());
      this.tableView?.setWallSelection(
        ids.length,
        this.shownTiles.length,
        this.grid?.isSelectionMode ?? false
      );
      this.actionBar?.setSelection(
        ids,
        this.grid?.selectionKind() === "folders" ? "folders" : "clippings"
      );
      this.actionBar?.setFolderable(this.canFile());
      this.actionBar?.setSuggestible(
        this.isInbox() ? ids.filter((id) => this.suggestionOf(id) !== null).length : 0
      );
      if (ids.length === 0) this.releaseRefresh();
      // The wall's own controls give up the bottom to the selection bar,
      // there being room for only one of them across a phone. Both are told
      // either way rather than only on a phone: a pane that widens
      // mid-selection has the room back, and nothing else would say so.
      const phone = this.currentTier() === "phone";
      this.spaceBar?.setHidden(phone && ids.length > 0);
      // And the selection bar gives the bottom up to the panel when there is
      // one card, which says everything the bar does and more.
      this.actionBar?.setSuppressed(phone && ids.length === 1);
      if (!phone) this.spaceBar?.fitDock();
    };

    this.menu = new ContextMenu(this.contentEl);
    this.sheet = new Sheet(this.contentEl);
    this.menu.onClosed = () => this.releaseRefresh();
    this.sheet.onClosed = () => this.releaseRefresh();
    // The same rows as the wall's plus button: right-clicking the wall is
    // the other way of asking what can be made here.
    this.grid.onSpaceContextRequested = (x, y) => this.openCreate(x, y);

    this.grid.onContextRequested = (ids, x, y) => {
      this.openNativeRowMenu(ids, x, y);
    };

    // On the pane rather than in the dock: the dock is centred at the foot of
    // the wall and this belongs in the corner, where leaving a folder is the
    // same gesture as leaving a clipping.
    const back = this.contentEl.createEl("button", { cls: "goko-detail-back goko-folder-back" });

    this.spaceBar = new SpaceBar(this.dock, back, {
      onQuery: (text) => this.onQuery(text),
      onSearchScope: () => this.switchSearchScope(),
      onEndSearch: () => this.endSearch(),
      onCreate: (x, y) => this.openCreate(x, y),
      onSettings: (x, y) => this.openSettings(x, y),
      onFilter: (x, y) => this.openFilter(x, y),
      onBack: () => this.leaveFolder(),
    }, { center: this.plugin.notifications, host: this.contentEl });
    // Built second but drawn first: the selection bar arrives to the right of
    // this one, and the dock lays them out in document order.
    this.dock.prepend(this.spaceBar.el);
    this.actionBar?.setPartner(this.spaceBar.el);
    this.spaceBar.setActive(this.activeGrid());
    // Before the first resize, which arrives a frame later: the bar should
    // never be drawn in the wrong shape even for that frame.
    this.spaceBar.measure(this.contentEl.getBoundingClientRect().width);
    this.applyTier(this.contentEl.getBoundingClientRect().width);

    this.sidebar = new Sidebar(
      this.contentEl,
      {
        onPick: (grid, folder) => {
          this.showingFromNotes = false;
          if (this.activeSavedViewId) {
            this.activeSavedViewId = null;
            this.basesFilter = emptyBasesFilter();
          }
          // Picking the grid you are already on, from inside one of its
          // folders, means "show me the grid whole" — activate() returns
          // early when the name has not changed, so the folder has to be
          // left here or the row does nothing at all.
          const staying = this.activeGrid().name === grid;
          this.showAll = false;
          this.activate(grid);
          // Entering the folder that is already open does nothing, but From
          // vault or a saved view may be what is on screen over it.
          if (folder && staying && this.openFolder === folder) this.refresh({ replace: true });
          else if (folder) this.enterFolder(folder);
          else if (staying && this.openFolder) this.leaveFolder();
          else if (staying) this.refresh({ replace: true });
          // A search narrowed from the library onto the grid it started on
          // is a different set of cards, and starts from the top of it.
          if (staying && !folder && this.search) this.grid?.resetView(false);
        },
        onPickAll: () => this.showLibrary(),
        onPickFromNotes: () => this.showFromNotes(),
        onPickSavedView: (id) => this.activateSavedView(id),
        onSavedViewMenu: (id, x, y) => this.openSavedViewMenu(id, x, y),
        onGridMenu: (grid, x, y) => this.openRailGridMenu(grid, x, y),
        onFolderMenu: (grid, folder, x, y) => this.openRailFolderMenu(grid, folder, x, y),
        onCreateGrid: (name) => this.createGridNamed(name),
        onOpenCreateGridModal: () => this.promptNewGrid(),
        onDrop: (ids, grid, folder) => void this.moveTo(ids, grid, folder),
        onDropNoteLinks: (urls, grid, folder) =>
          void this.fileNoteLinksToCategory(urls, grid, folder ?? ""),
        onDropNew: (ids) => this.fileIntoNewCategory(ids),
        onDropNewNoteLinks: (urls) =>
          this.promptNewGrid((saved) => void this.fileNoteLinksToCategory(urls, saved.name, "")),
        onRailDrop: (drop) => void this.onRailDrop(drop),
        onResize: (width) => {
          this.plugin.settings.sidebarWidth = width;
          void this.plugin.saveSettings();
        },
        onModeChange: (mode) => this.persistSidebarMode(mode),
        foldedGrids: () => this.plugin.settings.foldedCategories,
        onFoldChange: (folded) => {
          this.plugin.settings.foldedCategories = folded;
          void this.plugin.saveSettings();
        },
        // The wall is inset by the rail, so its columns are recomputed from
        // the width that is left rather than from the whole pane.
        onLayout: () => this.grid?.relayout(),
      },
      this.plugin.settings.sidebarWidth
    );
    this.sidebar.setMode(
      resolveSidebarMode(this.plugin.settings.sidebarMode, this.plugin.settings.sidebarHidden)
    );

    this.inspector = new Inspector(
      this.contentEl,
      {
        onOpen: (id) => this.openLightbox(id),
        onReadInObsidian: (id) => {
          const model = this.findModel(id);
          if (model) {
            void openHubItem(this.app, model, this.plugin.archiver.cache, {
              preferWebViewer: this.plugin.settings.openWebInViewer,
              readerModeDomains: this.plugin.settings.readerModeDomains ?? [],
              forceReaderMode: true,
              openLightbox: (tid) => this.openLightbox(tid),
            });
          }
        },
        onOpenBrowser: (id, external) => {
          const model = this.findModel(id);
          if (model) {
            const inViewer = !external && this.plugin.settings.openWebInViewer;
            void openHubItem(this.app, model, this.plugin.archiver.cache, {
              preferWebViewer: inViewer,
              readerModeDomains: this.plugin.settings.readerModeDomains ?? [],
              externalBrowser: !inViewer,
              openLink: true,
              openLightbox: (tid) => this.openLightbox(tid),
            });
          }
        },
        onSaveOfflineCopy: (id) => void this.plugin.saveOfflineCopy(id),
        onEditTitle: (id, title) => void this.setTitle(id, title),
        onAddQuote: (id, quote, color, note) => void this.plugin.addQuoteToItem(id, quote, false, color, note),
        onUpdateQuote: (id, index, patch) => void this.plugin.updateQuoteOnItem(id, index, patch),
        onRemoveQuote: (id, index) =>
          void this.removeAnnotation("quote", () => this.plugin.removeQuoteFromItem(id, index)),
        onAddItemNote: (id, note) => void this.plugin.addNoteToItem(id, note),
        onUpdateItemNote: (id, index, note) => void this.plugin.updateNoteOnItem(id, index, note),
        onRemoveItemNote: (id, index) =>
          void this.removeAnnotation("note", () => this.plugin.removeNoteFromItem(id, index)),
        isReaderModeForDomain: (host) =>
          (this.plugin.settings.readerModeDomains ?? []).includes(host),
        onToggleReaderMode: (host) => this.toggleReaderModeDomain(host),
        onSetReading: (id, status, progress) => void this.setReadingState(id, status, progress),
        showDetailedProgress: () => Boolean(this.plugin.settings.showDetailedProgress),
        homeName: () => this.plugin.settings.homeGridName,
        // A frame later, when it is known whether the caret went to another field.
        onNoteWritten: () => window.requestAnimationFrame(() => this.refresh()),
        placeToShow: (model) =>
          placeToShow(
            model.record,
            this.plugin.settings.homeGridName,
            this.registered(),
            this.plugin.settings.folders,
            this.showAll || this.showingFromNotes || this.activeSavedViewId
              ? null
              : { grid: this.activeGrid().name, folder: this.openFolder }
          ),
        onOpenNote: (id) => this.openNote(id),
        onReveal: (id) => this.revealFirstFile(id),
        onDelete: (ids) => this.confirmDelete(ids),
        onEditProperty: (ids, key) => this.openNativePropertiesModal(ids, key),
        onEditText: (id, key, value) => void this.setProperty(id, key, value ? [value] : []),
        onMoveToGrid: (ids, x, y) => this.showNativeMenu(this.gridMoveRows(ids), x, y),
        onMoveToFolder: (ids, x, y) => this.showNativeMenu(this.folderMoveRows(ids), x, y),
        onClear: () => {
          this.tableSelectedIds = [];
          this.tableView?.setSelected([]);
          this.grid?.clearSelection();
          this.inspector?.show([]);
        },
        onResize: (width) => {
          this.plugin.settings.inspectorWidth = width;
          void this.plugin.saveSettings();
        },
        onLayout: () => {
          if (!this.showingFromNotes && this.plugin.settings.viewMode !== "table") {
            this.grid?.relayout();
          }
        },
        inVault: (model) => this.inVault(model),
        bytesOf: (model) => this.bytesOf(model),
        resource: (path) => resourceUrl(this.app.vault, path) || path,
        reelFor: (model) => tilesForRecord(model.record, this.plugin.archiver.cache),
        onSetCoverFrame: (id, frame) => void this.setCoverFrom(id, frame),
        properties: () => this.plugin.settings.cardProperties,
        openMuted: () => this.plugin.settings.openVideosMuted,
        resumeVideo: (video, file) => this.plugin.videoPlaces.follow(video, file),
        editable: (key) => isEditable(key, this.editPolicy()),
      },
      this.plugin.settings.inspectorWidth
    );
    this.inspector.setHidden(this.plugin.settings.inspectorHidden || this.sheetMode());

    this.tableView = new HubTableView(this.contentEl, {
      onSelect: (ids) => {
        this.tableSelectedIds = ids;
        const selecting = this.tableView?.isSelecting ?? false;
        const single = !selecting && ids.length === 1 ? this.findModel(ids[0]) : null;
        this.inspector?.show(single ? [single] : []);
      },
      // The block is drawn from the same Inspector, so it answers both
      // questions the same way: a hidden Inspector is no block either.
      getInspectorHidden: () => this.inspector?.isHidden ?? false,
      onInlineRelease: () => this.inspector?.releaseInline(),
      onInlineMore: (model, x, y) => this.inspector?.showInlineMore(model, x, y),
      onOpenAnnotations: (id, kind) => {
        this.tableSelectedIds = [id];
        const found = this.findModel(id);
        if (found) {
          this.inspector?.setHidden(false);
          this.inspector?.show([found]);
          this.inspector?.scrollToAnnotations(kind);
        }
      },
      getLayoutTier: () => this.currentTier(),
      onOpen: (model, opts) => {
        void openHubItem(this.app, model, this.plugin.archiver.cache, {
          preferWebViewer: this.plugin.settings.openWebInViewer,
          readerModeDomains: this.plugin.settings.readerModeDomains ?? [],
          preferMarkdown: opts?.preferMarkdown,
          externalBrowser: opts?.externalBrowser,
          openLightbox: (tid) => this.openLightbox(tid),
        });
      },
      onCycleStatus: (id, next) => {
        const pct = next === "done" ? 100 : next === "unread" || next === "reference" ? 0 : undefined;
        void this.setReadingState(id, next, pct);
      },
      onContextMenu: (ids, x, y) => this.openNativeRowMenu(ids, x, y),
      onSwitchMode: (mode) => this.setViewMode(mode),
      onClipClipboard: () => this.plugin.clip(),
      onSearch: (query) => this.onQuery(query),
      onOpenNoteLinkUrl: (url, external) => {
        if (external || !this.plugin.settings.openWebInViewer) {
          openInDefaultBrowser(url);
        } else {
          void openInWebViewer(this.app, url, this.plugin.settings.readerModeDomains ?? []).then((ok) => {
            if (!ok) openInDefaultBrowser(url);
          });
        }
      },
      onJumpToNote: (notePath, line) => void openNoteAtLine(this.app, notePath, line),
      onSaveNoteLink: (url) => {
        void this.fileNoteLinksToCategory([url], this.plugin.settings.homeGridName, "");
      },
      onNoteLinksContextMenu: (entries, x, y) => this.openNativeNoteLinksMenu(entries, x, y),
      getArchivedNoteLinks: () => this.plugin.settings.archivedNoteLinks ?? [],
      getPendingNoteLinks: () => this.plugin.pendingNoteLinks,
      onArchiveNoteLinks: (urls) => void this.archiveNoteLinks(urls),
      onUnarchiveNoteLinks: (urls) => void this.unarchiveNoteLinks(urls),
      onSelectSavedClipping: (clippingPath) => {
        this.showingFromNotes = false;
        this.showAll = true;
        this.tableSelectedIds = [clippingPath];
        this.refresh({ replace: true });
      },
      onRefreshNotes: () => void this.plugin.noteLinks.scanAll(),
      getScanFolders: () => this.plugin.settings.noteLinkFolders ?? [],
      onSetScanFolders: (folders) => {
        this.plugin.settings.noteLinkFolders = folders;
        void this.plugin.saveSettings();
        this.paintSidebar(this.paintedTiles);
      },
      getVaultFolders: () => this.listVaultScanFolders(),
      getTableColumns: () => this.plugin.settings.tableColumns ?? [...DEFAULT_TABLE_COLUMNS],
      onSetTableColumns: (columns) => {
        this.plugin.settings.tableColumns = columns;
        void this.plugin.saveSettings();
      },
      getTableColumnOrder: () => this.plugin.settings.tableColumnOrder ?? [...DEFAULT_COLUMN_ORDER],
      onSetTableColumnOrder: (order) => {
        this.plugin.settings.tableColumnOrder = order;
        void this.plugin.saveSettings();
      },
      getTableColumnWidths: () => this.plugin.settings.tableColumnWidths ?? {},
      onSetTableColumnWidths: (widths) => {
        this.plugin.settings.tableColumnWidths = widths;
        void this.plugin.saveSettings();
      },
      getShowDetailedProgress: () => Boolean(this.plugin.settings.showDetailedProgress),
      onSetShowDetailedProgress: (show) => {
        this.plugin.settings.showDetailedProgress = show;
        void this.plugin.saveSettings();
        this.refresh();
      },
      getShowStatusFilters: () => this.plugin.settings.showStatusFilters,
      onSetShowStatusFilters: (show) => {
        this.plugin.settings.showStatusFilters = show;
        void this.plugin.saveSettings();
      },
      getWallDisplay: () => ({
        title: this.plugin.settings.wallShowTitle !== false,
        tags: Boolean(this.plugin.settings.wallShowTags),
        category: Boolean(this.plugin.settings.wallShowCategory),
        groupSubfolders: this.plugin.settings.wallGroupSubfolders !== false,
        autoplayVideo: this.look().autoplayVideo,
        tileSize: this.stage(),
        order: this.order,
      }),
      onSetWallDisplay: (next) => {
        const sizeChanged = next.tileSize !== this.stage();
        const orderChanged = next.order !== this.order;
        const autoplayChanged = next.autoplayVideo !== this.look().autoplayVideo;
        this.plugin.settings.wallShowTitle = next.title;
        this.plugin.settings.wallShowTags = next.tags;
        this.plugin.settings.wallShowCategory = next.category;
        this.plugin.settings.wallGroupSubfolders = next.groupSubfolders;
        if (autoplayChanged) {
          void this.setLookKey("autoplayVideo", next.autoplayVideo);
        } else {
          void this.plugin.saveSettings();
        }
        if (sizeChanged) {
          this.setTileSize(next.tileSize);
        }
        if (orderChanged) {
          if (next.order === "shuffled") this.shuffle();
          else this.setOrder(next.order);
        }
        this.refreshTileProperties();
        this.refresh({ replace: true });
      },
      onOpenFilterMenu: (x, y, anchor) => this.openFilter(x, y, anchor),
      onClearAllFilters: () => {
        this.activeSavedViewId = null;
        this.setFilter(emptyFilter());
      },
      onOpenFromNotes: () => this.showFromNotes(),
      onOpenGuide: () => void this.plugin.openGuide(),
      inVault: (model) => this.inVault(model),
      getSidebarMode: () =>
        this.sidebar?.currentMode ??
        resolveSidebarMode(this.plugin.settings.sidebarMode, this.plugin.settings.sidebarHidden),
      onCycleSidebar: () => this.cycleSidebarMode(),
      onBarsHeight: (px) => this.grid?.setTopInset(px),
      onOpenMoreMenu: (x, y) => this.openMoreMenu(x, y),
      getActiveFilterCount: () =>
        activeCount(this.activeFilter()) + activeBasesRuleCount(this.basesFilter),
      onReadingFilterChanged: () => this.applyFilter({ silent: true }),
      onBulkMove: (ids, x, y) => this.showNativeMenu(this.gridMoveRows(ids), x, y),
      onBulkTag: (ids) => this.openBulkTagModal(ids),
      onBulkStatus: (ids, x, y) => {
        const statuses: Array<{ id: ReadingStatus; label: string; icon: string }> = [
          { id: "unread", label: "Unread", icon: "circle" },
          { id: "reading", label: "Reading", icon: "book-open" },
          { id: "seen", label: "Seen", icon: "eye" },
          { id: "done", label: "Done", icon: "check-circle-2" },
          { id: "reference", label: "Reference", icon: "bookmark" },
        ];
        const menu = new Menu();
        for (const st of statuses) {
          menu.addItem((item) =>
            item
              .setTitle(st.label)
              .setIcon(st.icon)
              .onClick(() => void this.setReadingStateBatch(ids, st.id))
          );
        }
        menu.addSeparator();
        menu.addItem((item) =>
          item
            .setTitle("Clear status")
            .setIcon("x")
            .onClick(() => void this.setReadingStateBatch(ids, "none", 0))
        );
        menu.showAtPosition({ x, y });
      },
      onBulkDelete: (ids) => this.confirmDelete(ids),
      onBulkAddNoteLinks: (urls, x, y) => this.openAddNoteLinksCategoryMenu(urls, x, y),
      onWallSelectionMode: (enabled) => {
        this.grid?.setSelectionMode(enabled);
        if (enabled) this.inspector?.show([]);
      },
      onWallSelectAll: () => this.grid?.selectAll(),
      onWallClearSelection: () => this.grid?.clearSelection(),
      getWallSelectedIds: () => this.grid?.selectedIds() ?? [],
      onDragLifted: (lifted) => this.sidebar?.setDropHint(lifted),
      onLiftOver: (point) => this.railLiftOver(point),
      onLiftDrop: (ids, point) => this.railLiftDrop(ids, point),
    });

    this.unsubNoteLinks = this.plugin.noteLinks.onChange(() => {
      if (this.showingFromNotes) {
        this.tableView?.showNoteLinks(this.plugin.noteLinks.list());
      }
      this.paintSidebar(this.paintedTiles);
    });
    this.watchBottomInset();

    /*
     * Wakes up :active on the wall's chrome, on touch.
     *
     * WebKit applies :active to an element only when a touch handler is
     * attached to it or to something above it. The plugin's one touch
     * handler is on the viewport, and every floating control, the space bar,
     * the selection bar, the detail view's own buttons,
     * is a sibling of the viewport rather than a descendant. So none of them
     * were ever in the active state, their press transitions had nothing to
     * animate, and every tap landed with no feedback at all.
     *
     * This handler exists to be attached and does nothing else, which is the
     * documented way to ask for the behaviour. Passive, so it cannot affect
     * scrolling by even the appearance of intent.
     */
    this.registerDomEvent(this.contentEl, "touchstart", () => {}, { passive: true });

    // The phone's folded bar closes when a tap lands anywhere else, which is
    // what every menu on the platform does. Capture, so it still fires for a
    // tap the wall will go on to handle as its own.
    this.registerDomEvent(
      this.contentEl,
      "pointerdown",
      (event: PointerEvent) => {
        const target = event.target;
        if (target instanceof Element && target.closest(".goko-spacebar")) return;
        this.spaceBar?.collapse();
      },
      true
    );

    this.palette = new Palette(this.contentEl, {
      pools: () => {
        // One context for both, for the reason paletteContext builds its defs
        // once: reading the wall is the expensive half of a keystroke.
        const context = this.paletteContext();
        return { commands: buildCommands(context), values: facetValueCommands(context) };
      },
      // Every clipping in the vault, not just this wall's: the whole point
      // of searching is to find the one you cannot remember filing.
      clippings: () => this.plugin.index.records(),
      options: () => ({
        limit: PALETTE_CLIPPINGS,
        activeGrid: this.activeGrid().name,
        homeGrid: this.plugin.settings.homeGridName,
        registered: this.registered(),
      }),
      // Every grid, every folder on every grid, and every tag the vault
      // uses: an `@` or `#` token is about the library rather than about the
      // wall in front of you, for the same reason the clippings are.
      narrowTargets: () => this.narrowTargets(),
      narrowWorld: () => ({
        homeGrid: this.plugin.settings.homeGridName,
        registered: this.registered(),
        tagProperties: TAG_PROPERTIES,
      }),
      onClipping: (path) => this.revealClipping(path),
      preview: (path) => this.previewUrl(path),
    });

    this.onGridKey = (event: KeyboardEvent) => {
      if (this.app.workspace.getActiveViewOfType(GokoView) !== this) return;
      // A window or a menu of Obsidian's leaves this view the active one, and
      // a Delete pressed there is not for the rows behind it.
      if (this.underObsidianOverlay()) return;
      // The detail view registers in the capture phase too and owns its keys
      // while it is up.
      if (this.detail?.isOpen) return;

      // Suggestions, on the inbox: Enter agrees and X declines, for the
      // selection or else for the card under the pointer. A hand on the
      // keyboard clears an inbox in seconds; the buttons stay for the other
      // hand and for the phone.
      const quiet =
        !this.palette?.isOpen &&
        !this.sheet?.isOpen &&
        !this.menu?.isOpen &&
        !this.basesFilterPopover?.isOpen;
      const typing = (event.target as HTMLElement | null)?.closest(
        "input, textarea, [contenteditable='true']"
      );
      if (
        quiet &&
        !typing &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        (event.key === "Enter" || keyIs(event, "x")) &&
        this.isInbox()
      ) {
        const selected = this.grid?.selectedIds() ?? [];
        const hovered = this.grid?.hoveredTile;
        const targets = selected.length > 0 ? selected : hovered ? [hovered] : [];
        const suggested = targets.filter((id) => this.suggestionOf(id) !== null);
        if (suggested.length > 0) {
          event.preventDefault();
          if (event.key === "Enter") void this.fileSelectionAsSuggested(suggested);
          else this.dismissSuggestions(suggested);
          return;
        }
      }

      if (event.key === "Escape" && !event.isComposing && this.sidebar?.isDrawerOpen) {
        event.preventDefault();
        event.stopPropagation();
        this.sidebar.closeDrawer();
        return;
      }

      // Escape ends a search once nothing else is up to close, and before it
      // backs out of a folder: the search is the layer on top of the place.
      if (event.key === "Escape" && !event.isComposing && this.escapeEndsSearch(event)) {
        event.preventDefault();
        event.stopPropagation();
        this.endSearch();
        return;
      }

      // Table & From Notes keyboard navigation: ↑/↓ step rows, Enter opens, / or Cmd+F searches,
      // Cmd+A selects all, Backspace/Delete deletes (Library) or archives/restores (From Notes).
      if (quiet && !typing && this.tableView?.isVisible) {
        const mod = event.metaKey || event.ctrlKey;
        if ((mod && event.key.toLowerCase() === "f") || (!mod && !event.altKey && event.key === "/")) {
          event.preventDefault();
          event.stopPropagation();
          this.tableView.focusSearch();
          return;
        }
        if (mod && event.key.toLowerCase() === "a") {
          event.preventDefault();
          event.stopPropagation();
          this.tableView.selectAllVisible();
          return;
        }
        if (!mod && !event.altKey && (event.key === "ArrowDown" || event.key === "j")) {
          event.preventDefault();
          event.stopPropagation();
          this.tableView.stepSelection(1, event.shiftKey);
          return;
        }
        if (!mod && !event.altKey && (event.key === "ArrowUp" || event.key === "k")) {
          event.preventDefault();
          event.stopPropagation();
          this.tableView.stepSelection(-1, event.shiftKey);
          return;
        }
        if (!event.isComposing && event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          event.stopPropagation();
          this.tableView.openFocused(mod || event.altKey);
          return;
        }
        if (
          (event.key === "Backspace" || event.key === "Delete") &&
          !this.showingFromNotes &&
          !mod &&
          this.tableSelectedIds.length > 0
        ) {
          event.preventDefault();
          event.stopPropagation();
          this.confirmDelete([...this.tableSelectedIds]);
          return;
        }
      }

      // Single-key power triage shortcuts across both Table and Wall views
      if (
        quiet &&
        !typing &&
        !this.showingFromNotes &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.isComposing
      ) {
        const lower = event.key.toLowerCase();
        const ids = this.activeSelectedIds();

        if (lower === "f") {
          event.preventDefault();
          event.stopPropagation();
          this.openBasesFilter();
          return;
        }
        if (lower === "v") {
          event.preventDefault();
          event.stopPropagation();
          this.toggleViewMode();
          return;
        }
        if (event.key === "[") {
          event.preventDefault();
          event.stopPropagation();
          this.cycleSidebarMode();
          return;
        }
        if (event.key === "?") {
          event.preventDefault();
          event.stopPropagation();
          this.openShortcutsModal();
          return;
        }
        if (ids.length > 0) {
          const statusMap: Record<string, ReadingStatus> = {
            "1": "unread",
            "2": "reading",
            "3": "seen",
            "4": "done",
            "5": "reference",
            "0": "none",
          };
          if (statusMap[lower]) {
            event.preventDefault();
            event.stopPropagation();
            const targetStatus = statusMap[lower];
            void this.setReadingStateBatch(ids, targetStatus, targetStatus === "none" ? 0 : undefined);
            return;
          }
          if (lower === "t") {
            event.preventDefault();
            event.stopPropagation();
            this.openBulkTagModal(ids);
            return;
          }
          if (lower === "m") {
            event.preventDefault();
            event.stopPropagation();
            const rect = this.contentEl.getBoundingClientRect();
            this.showNativeMenu(
              this.gridMoveRows(ids),
              Math.round(rect.left + rect.width / 2),
              Math.round(rect.top + 80)
            );
            return;
          }
          if (lower === "o") {
            event.preventDefault();
            event.stopPropagation();
            const model = this.findModel(ids[0]);
            if (model) {
              void openHubItem(this.app, model, this.plugin.archiver.cache, {
                preferWebViewer: false,
                externalBrowser: true,
                readerModeDomains: this.plugin.settings.readerModeDomains ?? [],
                openLightbox: (tid) => this.openLightbox(tid),
              });
            }
            return;
          }
        }
      }

      if (
        (event.key === "Backspace" || event.key === "Delete") &&
        this.showingFromNotes &&
        !event.isComposing &&
        !event.metaKey &&
        !event.ctrlKey &&
        !this.palette?.isOpen &&
        !this.sheet?.isOpen &&
        !this.menu?.isOpen
      ) {
        const target = event.target as HTMLElement | null;
        if (!target?.closest("input, textarea, [contenteditable='true']")) {
          const picked = this.tableView?.selectedNoteLinkUrls ?? [];
          if (picked.length > 0) {
            event.preventDefault();
            event.stopPropagation();
            if (this.tableView?.isViewingArchivedNotes) {
              void this.unarchiveNoteLinks(picked);
            } else {
              void this.archiveNoteLinks(picked);
            }
            return;
          }
        }
      }

      if (
        event.key === "Escape" &&
        !event.isComposing &&
        !this.palette?.isOpen &&
        !this.sheet?.isOpen &&
        !this.menu?.isOpen
      ) {
        if (this.tableView?.isVisible && this.tableView.isSelecting) {
          event.preventDefault();
          event.stopPropagation();
          this.tableView.exitSelectionMode();
          return;
        }
        if (!this.tableView?.isVisible && (this.grid?.isSelectionMode || (this.grid?.selectedIds().length ?? 0) > 1)) {
          event.preventDefault();
          event.stopPropagation();
          this.grid?.setSelectionMode(false);
          this.grid?.clearSelection();
          return;
        }
      }

      // Escape backs out of a folder once nothing else is up to close: the
      // palette, a sheet, a menu and the selection all take it first.
      if (
        (event.key === "Backspace" || event.key === "Delete") &&
        this.showingFromNotes &&
        !event.isComposing &&
        !event.metaKey &&
        !event.ctrlKey &&
        !this.palette?.isOpen &&
        !this.sheet?.isOpen &&
        !this.menu?.isOpen
      ) {
        const target = event.target as HTMLElement | null;
        if (!target?.closest("input, textarea, [contenteditable='true']")) {
          const picked = this.tableView?.selectedNoteLinkUrls ?? [];
          if (picked.length > 0) {
            event.preventDefault();
            event.stopPropagation();
            if (this.tableView?.isViewingArchivedNotes) {
              void this.unarchiveNoteLinks(picked);
            } else {
              void this.archiveNoteLinks(picked);
            }
            return;
          }
        }
      }

      if (
        event.key === "Escape" &&
        this.openFolder &&
        !this.palette?.isOpen &&
        !this.sheet?.isOpen &&
        !this.menu?.isOpen &&
        (this.grid?.selectedIds().length ?? 0) === 0
      ) {
        event.preventDefault();
        this.leaveFolder();
        return;
      }

      // Undo and redo, while the wall has the keyboard: a sheet, a menu or
      // a text field takes the chord for its own.
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        keyIs(event, "z") &&
        !this.palette?.isOpen &&
        !this.sheet?.isOpen &&
        !(event.target as HTMLElement | null)?.closest("input, textarea, [contenteditable='true']")
      ) {
        event.preventDefault();
        event.stopPropagation();
        void (event.shiftKey ? this.redo() : this.undo());
        return;
      }

      if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;

      // ⌘K, handled here whether or not something upstream has already
      // claimed the event. Obsidian binds the chord to Insert link by default;
      // over the wall that command declines, but the keymap marks the event
      // handled all the same, and a guard on defaultPrevented here made the
      // wall's own search bail out in silence — the fourth report of "⌘K
      // does nothing", and the one with the grid hotkeys in this same handler
      // confirmed working, which is what placed it. If our command in main.ts
      // also fires for the same press, togglePalette folds the two into one.
      if (keyIs(event, "k")) {
        event.preventDefault();
        event.stopPropagation();
        this.togglePalette();
        return;
      }

      // The palette has the keyboard while it is up, grid hotkeys included:
      // switching walls out from under a search would leave it answering
      // about a wall that is no longer there.
      if (this.palette?.isOpen) return;

      const position = hotkeyPosition(event.key);
      if (position === null) return;
      const grid = this.allGrids()[position];
      if (!grid) return;

      // Obsidian binds these to tab switching, so this only wins while the
      // wall has focus, the same bargain the zoom keys already make.
      event.preventDefault();
      event.stopPropagation();
      this.activate(grid.name);
    };
    this.contentEl.doc.addEventListener("keydown", this.onGridKey, true);
    this.grid.onExportRequested = (ids) => void this.exportToDownloads(ids);
    this.grid.onOpenFolder = (name) => this.enterFolder(name);
    this.grid.onFolderContextRequested = (name, x, y) => this.openFolderMenu(name, x, y);
    this.grid.onFolderResized = (name, width) => void this.resizeFolder(name, width);

    this.detail = new DetailView(this.app, this.contentEl, {
      onExport: (id) => void this.exportToDownloads([id]),
      onReveal: (id) => this.revealFirstFile(id),
      onDelete: (id) => this.confirmDelete([id]),
      onOpenNote: (id) => this.openNote(id),
      onEditProperties: (id, x, y) => this.editProperties([id], x, y),
      onEditProperty: (id, key, x, y) => this.editProperty([id], key, x, y),
      onEditText: (id, key, value) => void this.setProperty(id, key, value ? [value] : []),
      onMakeCover: (id, media) => void this.setCover(id, media),
      isMenuOpen: () => this.menu?.isOpen ?? false,
      isTouch: () => this.currentTier() !== "desktop",
      isSelected: (id) => this.grid?.isSelected(id) ?? false,
      onToggleSelect: (id) => this.grid?.toggleSelected(id),
      onCopyImage: (model) => void this.copyImage(model),
      onMediaMenu: (model, x, y) => this.openMediaMenu(model, x, y),
      resumeVideo: (video, file) => this.plugin.videoPlaces.follow(video, file),
    }, () => this.plugin.settings.cardProperties,
      () => this.plugin.settings.openVideosMuted,
      (model) => tilesForRecord(model.record, this.plugin.archiver.cache),
      (key) => isEditable(key, this.editPolicy()));
    this.detail.onClosed = () => {
      this.grid?.focusTile(null);
      this.playback?.setEnabled(this.look().autoplayVideo);
    };
    this.buildSheet();
    // The click opens the card in the sheet when that is how details are
    // shown; the side panel then has nothing to add and stays away.
    this.grid.openOnClick = () => this.sheetMode();
    this.grid.onOpenDetail = (model, origin) => {
      // A document opens as a document. The card is a picture of its first
      // page, which is what a wall needs; a lightbox around that picture is
      // not what anyone clicking a brand book wants, and Obsidian has a
      // reader for it two lines away.
      const pdf = this.pdfOf(model.record);
      if (pdf) {
        this.openVaultFile(pdf);
        return;
      }

      // Hidden when the stage appears, not on click: the media's true size
      // is resolved first, and hiding early leaves a hole in the meantime.
      const detail = this.detail;
      if (!detail) return;
      if (this.sheetMode() && this.sheetPanel) {
        detail.present(this.sheetPanel, true);
        detail.beforeClose = (done) => this.hideSheet(done);
        this.showSheet();
      } else {
        detail.present(this.contentEl, false);
        detail.beforeClose = null;
      }
      detail.onStageReady = () => {
        this.grid?.focusTile(model.id);
        // Nothing behind the backdrop is worth decoding. This mattered less
        // when only four tiles could play at once.
        this.playback?.setEnabled(false);
      };
      void detail.open(model, origin, () => this.grid?.tileRect(model.id) ?? null);
    };

    this.detail.onNavigate = (current, direction) => {
      const next = this.grid?.neighbor(current.id, direction);
      if (!next || !this.detail?.isOpen) return;
      // The wall follows behind the overlay, so the tile is mounted and the
      // eventual close flight has somewhere real to land.
      this.grid?.focusTile(next.id);
      this.grid?.reveal(next.id, { fit: false, select: false });
      void this.detail.show(next, () => this.grid?.tileRect(next.id) ?? null);
    };

    this.grid.onDropIntoFolder = (ids, folder) =>
      void this.moveTo(ids, this.activeGrid().name, folder);

    this.grid.onSourceFailed = (id: string, signature: string) => {
      if (this.unloadable.get(id) === signature) return;
      this.unloadable.set(id, signature);
      this.refresh();
      // A remote cover that will not load is usually a host refusing to be
      // hotlinked, and the archiver fetches without a referrer and gets it.
      // So rather than leaving the card gone until the background pass comes
      // round, that pass is asked for now, for this one. The archiver's own
      // change event brings the card back with the local file.
      // Not with downloads turned off: then nothing is fetched that was not
      // asked for, and the card waits for Download all clipping media.
      const record = this.plugin.index.get(id);
      if (record && this.plugin.settings.archiveOnCreate) void this.plugin.archiver.archiveRecord(record);
    };

    this.grid.onSourcePending = (id: string, signature: string) => {
      // Still worth waiting for: paint again shortly and see if the vault has
      // caught up. Only once its patience is spent does the cover count as
      // one that will never load.
      if (this.pending.wait(id, signature)) {
        window.setTimeout(() => {
          // The view can close inside the wait, and a repaint would then run
          // against a grid that is already gone.
          if (this.grid) this.refresh();
        }, PENDING_RETRY_MS);
        return;
      }
      if (this.unloadable.get(id) === signature) return;
      this.unloadable.set(id, signature);
      this.refresh();
    };

    this.plugin.index.onChange(() => this.refresh());
    this.plugin.archiver.onChange(() => this.refresh());

    // The stage is a fixed frame: the wall pans inside it, and nothing else
    // may move it. Overflow: hidden stops a user scrolling it but not the
    // browser doing so on someone's behalf, which focus, scrollIntoView and
    // an overscrolling child list all ask for. One rule, enforced here,
    // rather than a promise every new surface has to remember to keep.
    this.registerDomEvent(this.contentEl, "scroll", () => {
      if (this.contentEl.scrollTop !== 0) this.contentEl.scrollTop = 0;
      if (this.contentEl.scrollLeft !== 0) this.contentEl.scrollLeft = 0;
    });

    // The wall waits for the pane to stop moving. A sidebar toggle animates
    // its width over a couple of hundred milliseconds, and laying the wall
    // out on every frame of that rewrote every visible tile's size and
    // re-rasterized every video each time, which is what the toggle spent
    // its animation on. One layout at the end, restaged like a grid switch
    // rather than glided. The detail panel is a single element and keeps
    // following live.
    const relayoutSettled = settled(
      () => {
        if (!this.showingFromNotes && this.plugin.settings.viewMode !== "table") {
          this.grid?.relayout({ restage: true });
        }
      },
      RESIZE_SETTLE_MS,
      window
    );
    this.register(() => relayoutSettled.cancel());
    let lastPaneW = 0;
    let lastPaneH = 0;
    this.observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      const w = Math.round(entry?.contentRect.width ?? this.contentEl.getBoundingClientRect().width);
      const h = Math.round(entry?.contentRect.height ?? this.contentEl.getBoundingClientRect().height);
      // Background tab (display:none) measures 0x0 — do nothing so switching back is instant.
      if (w === 0 || h === 0) return;
      // Sync rail/inspector visibility in O(1) in case selection/model changed while hidden.
      this.spaceBar?.measure(w);
      this.sidebar?.measure(w);
      this.inspector?.measure(w);
      this.applyTier(w);
      // Tab became visible again at the exact same dimensions — nothing needs relayout.
      if (w === lastPaneW && h === lastPaneH) return;
      lastPaneW = w;
      lastPaneH = h;

      this.spaceBar?.fitDock();
      if (!this.showingFromNotes && this.plugin.settings.viewMode !== "table") {
        relayoutSettled.call();
      }
      this.detail?.relayout();
    });
    this.observer.observe(this.contentEl);

    // Paste a link anywhere in the grid to clip it, the way you would drop
    // a URL into a board app.
    this.registerDomEvent(this.contentEl.doc, "paste", (event: ClipboardEvent) => {
      if (this.app.workspace.getActiveViewOfType(GokoView) !== this) return;
      // Pasting into the palette's search box is typing, not clipping.
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      const data = event.clipboardData;
      if (!data) return;

      // Media data first: copying an image from a browser also puts its URL
      // on the clipboard, and the bytes in hand beat a link to fetch.
      const file = Array.from(data.files).find(
        (f) => f.type.startsWith("image/") || f.type.startsWith("video/")
      );
      if (file) {
        event.preventDefault();
        // One card selected means the picture is for that card. Copying a
        // picture and pasting it onto a clipping that has none is the
        // shortest answer to "this one has no picture", and making a second
        // clipping out of it instead would be answering a question nobody
        // asked. Nothing selected, or several, and it is a clipping of its
        // own, as it has always been. From vault covers the wall, and a card
        // still selected under it is not what the picture was meant for.
        const picked =
          !this.showingFromNotes && this.grid?.selectionKind() === "clippings"
            ? this.grid.selectedIds()
            : [];
        if (picked.length === 1) void this.setCoverFrom(picked[0], file);
        else void this.plugin.capture.captureMedia(file, "", { grid: this.clipTarget() });
        return;
      }

      const text = data.getData("text/plain")?.trim();
      if (!text) return;
      event.preventDefault();
      void this.plugin.capture.capture(text, this.clipTarget());
    });

    this.installDropTarget();

    this.refresh();
  }

  /**
   * Which category something clipped onto this pane goes to: "" for the inbox
   * while the whole Library or From vault is up, since neither is a place to
   * file into and the category left open behind them is not on screen.
   * Undefined with a category up, where a capture finds it for itself.
   */
  clipTarget(): string | undefined {
    return this.showAll || this.showingFromNotes ? "" : undefined;
  }

  /**
   * Dropping pictures, videos or a web link onto the wall clips them, the same
   * three things a paste can carry.
   *
   * dragover has to cancel the event on every single move, not merely once on
   * entry: the drop event never fires otherwise, and Obsidian takes the file
   * instead and imports it as an attachment beside the note you last had open.
   */
  private installDropTarget(): void {
    const el = this.contentEl;

    // Keep drag-and-drop of external files/URLs working cleanly without ever
    // covering the Library or From Notes list in a giant full-screen overlay.
    this.showDropFrame = () => {};
    this.aimDropAtCover = () => {};

    this.registerDomEvent(el, "dragover", (event: DragEvent) => {
      if (!wantsDrop(Array.from(event.dataTransfer?.types ?? []))) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    });

    this.registerDomEvent(el, "drop", (event: DragEvent) => {
      const data = event.dataTransfer;
      if (!data) return;
      const types = Array.from(data.types ?? []);
      if (!wantsDrop(types)) return;

      const plan = classifyDrop(
        Array.from(data.files).map((file) => ({ name: file.name, type: file.type })),
        data.getData("text/uri-list") || data.getData("text/plain") || ""
      );
      if (plan.kind === "ignore") return;

      event.preventDefault();

      if (plan.kind === "unsupported") {
        new Notice(`Library: ${describeSkipped(plan.skipped)}`);
        return;
      }

      if (plan.kind === "url") {
        void this.plugin.capture.capture(plan.url, this.clipTarget());
        return;
      }

      if (plan.skipped.length > 0) {
        new Notice(`Library: ${describeSkipped(plan.skipped)}`);
      }
      void this.captureDropped(
        data.files,
        plan.files.map((file) => file.name),
        plan.notes.map((file) => file.name)
      );
    });
  }

  /**
   * Saves dropped files one at a time.
   *
   * Sequential rather than in parallel: each capture writes an attachment and
   * a note and drives the one progress bar, and several racing each other
   * would fight over the bar and over the unique-name check that keeps two
   * files landing in the same second from overwriting one another.
   *
   * One file is a clip and answers like one. Several are a job: the bar
   * counts them, a Stop button ends it between files, and the model is not
   * started on any of them — that is offered once at the end, because
   * spending money on four hundred pictures is a decision a person makes,
   * not a loop.
   */
  /** The clipping a file dropped from the desktop already is, if it is one. */
  private ownClipping(file: File): string | null {
    const root = vaultRoot(this.app.vault);
    const path = root ? pathInsideVault(root, droppedFilePath(file)) : null;
    return path && this.plugin.index.get(path) ? path : null;
  }

  private async captureDropped(
    files: FileList,
    wanted: string[],
    notes: string[] = []
  ): Promise<void> {
    const taking = new Set(wanted);
    const asNotes = new Set(notes);
    const batch = Array.from(files).filter(
      (file) => taking.has(file.name) || asNotes.has(file.name)
    );
    if (batch.length === 0) return;
    // Taken once: a long batch goes where it was dropped, not where the wall
    // has been taken since.
    const target = this.clipTarget();

    // A markdown file is already a clipping in every way but where it lives,
    // so it is filed rather than archived. Which of the two a file is stays
    // core/drop.ts's decision; this only carries it out.
    const take = async (file: File, quiet: boolean, created?: string): Promise<void> => {
      if (asNotes.has(file.name)) {
        // Dragged from Finder out of this vault's own clippings, the note is
        // already a clipping: filed where it was dropped, not copied beside
        // itself as a second card.
        const own = this.ownClipping(file);
        if (own) {
          // With no category on screen there is nowhere to move it to, and
          // the inbox would take it out of the one it is filed in.
          if (target !== undefined) {
            if (!quiet) new Notice(`Library: ${titleForDropped(file.name)} is already in the Library`);
            return;
          }
          const settings = this.plugin.settings;
          const grid = fileableGrid(settings.activeGrid, settings.homeGridName, settings.grids);
          await this.moveTo([own], grid || settings.homeGridName);
          return;
        }
        await this.plugin.capture.captureNote(await file.text(), file.name, target, { quiet, created });
        return;
      }
      await this.plugin.capture.captureMedia(file, titleForDropped(file.name), {
        grid: target,
        quiet,
        created,
      });
    };

    if (batch.length === 1) {
      await take(batch[0], false);
      return;
    }

    let stopped = false;
    let done = 0;
    const show = (label: string): void =>
      this.progress?.set({
        fraction: null,
        label,
        done,
        total: batch.length,
        onStop: () => {
          stopped = true;
        },
      });

    // Every file's time is taken now, the first file's the newest, so the
    // batch stands on the wall in the order it was dropped in.
    const created = this.plugin.capture.reserveCreated(batch.length);
    show("Importing\u2026");
    for (const [i, file] of batch.entries()) {
      if (stopped) break;
      await take(file, true, created[i]);
      done++;
      show(titleForDropped(file.name));
    }

    this.progress?.finish(
      stopped ? `Stopped after ${done} of ${batch.length}` : `Imported ${done}`
    );
    this.offerToDescribe(done);
  }

  /**
   * Offers the model once, after a batch, instead of starting it per file.
   *
   * Only where it would do something: the setting is on, the provider is
   * ready, and something actually landed. A notice rather than a modal —
   * the work is finished either way, and this is an invitation, not a step.
   */
  private offerToDescribe(landed: number): void {
    if (landed === 0 || !this.plugin.settings.aiAutoDescribe || !this.plugin.vision.ready) return;
    const notice = new Notice(`Library: ${landed} imported. Describe them with AI?`, 12000);
    notice.messageEl.addClass("goko-notice-offer");
    const button = notice.messageEl.createEl("button", {
      cls: "goko-notice-action",
      text: "Describe",
    });
    button.onclick = () => {
      notice.hide();
      this.plugin.vision.describeUndescribed();
    };
  }

  /**
   * Public: the settings tab calls this when the property list changes, so an
   * open wall picks up a new facet without a reload. Filters left over from a
   * facet that has just been switched off are pruned by activeFilter on the
   * way through.
   */
  refreshFacets(): void {
    this.applyFilter({ replace: true });
  }

  /** Settings changed the tile's tag slot or Wall display toggles; the wall redraws its chrome. */
  refreshTileProperties(): void {
    this.grid?.setTileSlots(this.tileSlots());
    this.grid?.setTileCaption(this.plugin.settings.wallShowTitle !== false);
  }

  /**
   * Puts the four look settings onto the wall.
   *
   * Called on a grid switch, after an edit to a look, and after the settings
   * tab moves a shared value, since any of the three can change what is in
   * force here without a tile changing. Filter properties need no call: the
   * filter menu and the detail panel both read the accessor as they open.
   */
  applyLook(): void {
    const look = this.look();
    // stage(), not look.tileSize: the grouped inbox packs down over whatever
    // the wall itself resolves to.
    this.grid?.setDensity(this.stage());
    this.grid?.setTileSlots(this.tileSlots());
    this.grid?.setTileCaption(this.plugin.settings.wallShowTitle !== false);
    // The detail view restores playback on close, so obeying the setting
    // underneath it would set the wall playing behind the backdrop.
    if (!this.detail?.isOpen) this.playback?.setEnabled(look.autoplayVideo);
  }

  private tileSlots(): { property: string } {
    if (!this.plugin.settings.wallShowTags) return { property: "" };
    return { property: this.look().tileProperty || "tags" };
  }

  /** Public: the ⌘K command in main.ts drives the palette through this. */
  /** When the palette last toggled, to fold two arrivals of one keystroke into one. */
  private paletteToggledAt = 0;

  togglePalette(): void {
    // ⌘K reaches here twice per press: once from the wall's own keydown
    // listener, which is on the document in the capture phase and so runs
    // first, and once from the command Obsidian dispatches for the same
    // chord. Two toggles is open-then-close, which on screen is nothing at
    // all — and was, for three rounds of "⌘K does nothing". The guard on
    // defaultPrevented cannot catch it: the command's preventDefault comes
    // after the listener has already acted. So the second arrival within a
    // keystroke's worth of time is the same press, and is ignored.
    const now = performance.now();
    if (now - this.paletteToggledAt < 120) return;
    this.paletteToggledAt = now;

    // Each way this can do nothing says so.
    if (this.detail?.isOpen) {
      new Notice("Library: close the open clipping first");
      return;
    }
    if (!this.palette) {
      new Notice("Library: the wall did not finish loading — close this tab and open the wall again", 8000);
      return;
    }
    try {
      this.palette.toggle();
    } catch (error) {
      // A palette that fails to build fails on a keystroke, where nothing on
      // screen would say so. Reported as text: "⌘K does nothing" is not a
      // report anyone can act on, the exception is.
      console.error("Library: palette failed", error);
      new Notice(`Library: the palette failed to open (${String(error)})`, 8000);
    }
  }

  /**
   * Keeps the wall's floating controls clear of Obsidian's mobile navbar.
   *
   * The navbar is a bar of its own laid over the view, not something the
   * view is sized above, so the space bar and the action bar sit underneath
   * it and the filter and create buttons cannot be reached.
   *
   * There is no height to read: Obsidian publishes --safe-area-inset-bottom
   * and --mobile-toolbar-height, but the latter is the editor's toolbar and
   * neither describes the navbar. So the overlap is measured, which is more
   * honest than a constant anyway: it answers with nothing at all when the
   * navbar is hidden, on a phone that has none, and on desktop.
   */
  private syncBottomInset(): void {
    const navbar = this.contentEl.doc.body.querySelector<HTMLElement>(".mobile-navbar");
    if (!navbar || !navbar.isShown()) {
      this.contentEl.style.removeProperty("--goko-bottom-inset");
      return;
    }

    const content = this.contentEl.getBoundingClientRect();
    // A view in a background tab is display:none and measures as all
    // zeros, which would pin the inset to 0px until the next resize.
    // Skipped instead: onResize re-measures the moment the tab is shown.
    if (content.width === 0 && content.height === 0) return;

    const bar = navbar.getBoundingClientRect();
    // How much of our own bottom edge the navbar covers, rather than how
    // tall it is: the two differ whenever the view does not run to the
    // bottom of the window.
    const overlap = Math.max(0, content.bottom - bar.top);
    this.contentEl.style.setProperty("--goko-bottom-inset", `${Math.round(overlap)}px`);
  }

  /**
   * Obsidian calls this when the leaf's size changes, which includes going
   * from a hidden background tab to the visible one. That transition fires
   * no workspace resize, so without this a wall opened behind another tab
   * kept a stale inset until it was closed and reopened.
   */
  onResize(): void {
    if (Platform.isMobile) this.syncBottomInset();
  }

  /**
   * The navbar comes and goes, with the keyboard and with rotation, so the
   * measurement is repeated rather than taken once at open.
   */
  private watchBottomInset(): void {
    if (!Platform.isMobile) return;
    this.syncBottomInset();
    this.registerEvent(this.app.workspace.on("resize", () => this.syncBottomInset()));
    this.registerDomEvent(window, "orientationchange", () => this.syncBottomInset());
    // Layout settling after open can move the navbar under us a frame late.
    this.app.workspace.onLayoutReady(() => this.syncBottomInset());
  }

  async onClose(): Promise<void> {
    this.dropUndoOffer();
    this.cancelRefresh();
    this.search = null;
    this.searchCache = null;
    if (this.onGridKey) this.contentEl.doc.removeEventListener("keydown", this.onGridKey, true);
    this.onGridKey = null;
    this.palette?.close();
    this.palette = null;
    this.spaceBar?.destroy();
    this.spaceBar = null;
    this.observer?.disconnect();
    this.observer = null;
    this.playback?.destroy();
    this.playback = null;
    this.readyShare = null;
    this.plugin.capture.onProgress = null;
    this.plugin.capture.onFinished = null;
    this.plugin.onFilingProgress = null;
    this.plugin.vision.onProgress = null;
    this.progress?.destroy();
    this.progress = null;
    this.actionBar?.destroy();
    this.actionBar = null;
    this.unsubNoteLinks?.();
    this.unsubNoteLinks = null;
    this.tableView?.destroy();
    this.tableView = null;
    this.inspector?.destroy();
    this.inspector = null;
    this.ruleStrip?.destroy();
    this.ruleStrip = null;
    this.menu?.close();
    this.menu = null;
    this.basesFilterPopover?.close();
    this.basesFilterPopover = null;
    this.detail?.close(true);
    this.detail = null;
    this.grid?.destroy();
    this.grid = null;
  }

  /** The archived files a clipping leaves the vault as, originals only. */
  private filesFor(id: string): string[] {
    const record = this.plugin.index.get(id);
    if (!record) return [];
    return exportFiles(record, (key) => this.plugin.archiver.cache.get(key)?.file);
  }

  /**
   * The rows for editing every editable property of a selection.
   *
   * One clipping or many: each value row reads across the whole selection, a
   * tick where all hold it, a dash where some do, and a tap makes it
   * everywhere or nowhere (toggleAcross). Shared with the detail view's bar
   * and the action bar so every surface offers the same rows and reaches the
   * same single writer, one file at a time.
   */
  /** The write licence, read fresh: a setting changed mid-session takes effect
      on the next menu rather than on the next reload. */
  private editPolicy(): EditablePolicy {
    return { allowEditingTags: this.plugin.settings.allowEditingTags };
  }

  propertyRows(ids: string[]): MenuItem[] {
    const rows: MenuItem[] = [];
    const policy = this.editPolicy();
    for (const def of this.defs()) {
      if (def.source !== "property" || !def.key || !isEditable(def.key, policy)) continue;
      rows.push({
        icon: def.icon,
        label: def.label,
        submenu: this.propertyMenu(ids, def.key),
      });
    }
    return rows;
  }

  /**
   * Grouped by what a row acts on: reaching the clipping, changing it,
   * filing it, destroying it.
   *
   * Changing and filing are ruled apart because the code draws that line
   * too, and for the same reason: a property goes through setProperty behind
   * isEditable, while `grid` is excluded from it and has its own path in
   * assign. One is saying what a clipping is, the other is saying where it
   * lives.
   */
  protected menuItems(ids: string[]): MenuItem[] {
    const n = ids.length;
    const count = n === 1 ? "1 selected" : `${n} selected`;

    const reach: MenuItem[] = [];
    const change: MenuItem[] = this.propertyRows(ids);
    const file: MenuItem[] = [];
    const destroy: MenuItem[] = [];

    change.push(...this.coverRows(ids));

    if (n === 1) {
      // Touch has no modifier key, so this is the way into selecting more
      // than one thing. Only offered where that is true, and only for a
      // single card, since a menu opened on a selection is already in it.
      if (Platform.isMobile) {
        reach.push({
          icon: "check-circle",
          label: "Select",
          onSelect: () => this.grid?.beginTouchSelection(ids[0]),
        });
      }
      // Above the note, because it is what the card is: the note is the
      // record kept about it. Only when the file is actually in the vault,
      // which is what pdfOf answers.
      const pdf = this.pdfOf(this.plugin.index.get(ids[0]) ?? null);
      if (pdf) {
        reach.push({
          icon: "book-open",
          label: "Open PDF",
          onSelect: () => this.openVaultFile(pdf),
        });
      }
      reach.push({
        icon: "file-text",
        label: "Open note",
        onSelect: () => this.openNote(ids[0]),
      });
    }

    if (n === 1) {
      const source = this.plugin.index.get(ids[0])?.source ?? "";
      if (isHttpUrl(source)) {
        reach.push({
          icon: "globe",
          label: "Open in browser",
          onSelect: () => {
            window.open(source);
          },
        });
      }
    }

    // The picture itself, whole, for pasting into anything that takes one.
    const shown = n === 1 ? this.shownTiles.find((tile) => tile.id === ids[0]) : undefined;
    if (shown && shown.kind === "image") {
      reach.push({
        icon: "clipboard-copy",
        label: "Copy image",
        onSelect: () => void this.copyImage(shown),
      });
    }

    // Where the note actually is, for pasting somewhere outside Obsidian. The
    // whole path from the root of the disk where there is one, and the vault's
    // own path on a phone, which has no such thing to give.
    reach.push({
      icon: "copy",
      label: n === 1 ? "Copy path" : "Copy paths",
      onSelect: () => void this.copyPaths(ids),
    });

    // Downloads on a desktop, the share sheet on a phone, and the label says
    // which. The same method answers both.
    if (this.canExport()) {
      reach.push({
        icon: "download",
        label: systemAvailable() ? "Export to Downloads" : SAVE_A_COPY,
        detail: "⌘E",
        onSelect: () => void this.exportToDownloads(ids),
      });
    }

    // Revealing picks one file, so a selection of many has no single answer.
    if (n === 1) {
      reach.push({
        icon: systemAvailable() ? "folder" : "file",
        label: systemAvailable() ? "Show in system explorer" : "Open file",
        onSelect: () => this.revealFirstFile(ids[0]),
      });
    }

    if (this.canFile()) {
      file.push({
        icon: "folder",
        label: "Move to subcategory",
        submenu: this.folderMoveRows(ids),
      });
    }

    // No longer gated on there being a second grid: the submenu now ends in
    // New grid, so on a vault with one grid it is the row that makes the
    // second one rather than a list of nowhere to go.
    file.push({
      icon: "corner-up-right",
      label: "Move to category",
      submenu: this.gridMoveRows(ids),
    });

    // Later without entering the sort mode: the reminder is a property like
    // any other, and wanting one card back next month is not a reason to
    // start a pass over the whole inbox.
    file.push({
      icon: "clock",
      label: "Remind me",
      detail: this.remindDetail(ids),
      submenu: this.remindRows(ids),
    });

    // The suggestion's own no. A drag to the undecided pile says the same,
    // but a phone cannot drag and the flat inbox has no pile to drag to.
    if (this.isInbox() && ids.some((id) => this.suggestionOf(id) !== null)) {
      file.push({
        icon: "eye-off",
        label: "Dismiss suggestion",
        onSelect: () => this.dismissSuggestions(ids),
      });
    }

    destroy.push({
      icon: "trash-2",
      label: "Delete",
      detail: count,
      destructive: true,
      onSelect: () => this.confirmDelete(ids),
    });

    return groupedMenu([reach, change, file, destroy]);
  }

  /** The date already set, when every card in the selection shares one. */
  private remindDetail(ids: readonly string[]): string | undefined {
    const dates = new Set(ids.map((id) => remindOf(this.plugin.index.get(id) ?? { properties: {} })));
    const only = dates.size === 1 ? [...dates][0] : "";
    return only || undefined;
  }

  /**
   * When to bring these cards back.
   *
   * Presets rather than a date field: the answer is almost always "not this
   * week", and typing 2026-10-08 to say that is a worse way of saying it.
   * The date is still there in the note for anyone who wants an exact one.
   */
  private remindRows(ids: string[]): MenuItem[] {
    const set = (days: number): void => {
      const until = laterDate(days);
      for (const id of ids) void this.setProperty(id, REMIND_KEY, [until]);
      new Notice(
        ids.length === 1
          ? `Library: back on ${until}`
          : `Library: ${ids.length} clippings back on ${until}`
      );
    };

    const held = ids.some((id) => remindOf(this.plugin.index.get(id) ?? { properties: {} }));
    return [
      { icon: "clock", label: "Tomorrow", onSelect: () => set(1) },
      { icon: "clock", label: "In a week", onSelect: () => set(LATER_DAYS) },
      { icon: "clock", label: "In a month", onSelect: () => set(30) },
      {
        icon: "x",
        label: "Clear reminder",
        divider: true,
        disabled: !held,
        onSelect: () => {
          for (const id of ids) void this.setProperty(id, REMIND_KEY, []);
        },
      },
    ];
  }

  /** The grids a selection can be moved to, ending in New grid, which takes
      the selection with it. Folders offer the same, and a selection that has
      nowhere to go is the reason: the way out of a wall with one grid on it
      is to make the second one from here. */
  private gridMoveRows(ids: string[]): MenuItem[] {
    const homeName = this.plugin.settings.homeGridName;
    const manualGrids = this.plugin.settings.grids.filter((g) => !isSmartGrid(g));
    const rows: MenuItem[] = [];

    const appendTree = (gridName: string, gridKey: string, icon: string, color?: string): void => {
      rows.push({
        icon,
        label: gridName,
        tint: gridColorVar(color),
        onSelect: () => void this.moveTo(ids, gridName, ""),
      });
      const nested = orderFoldersTree(
        this.plugin.settings.folders
          .filter((f) => f.grid === gridKey)
          .map((folder) => ({ folder }))
      );
      for (const { folder } of nested) {
        const depth = folderDepth(folder.name);
        const indent = "\u00a0\u00a0".repeat(depth);
        rows.push({
          icon: folder.icon || "folder",
          label: `${indent}\u21b3 ${folderLeafName(folder.name)}`,
          tint: gridColorVar(folder.color) || gridColorVar(color),
          onSelect: () => void this.moveTo(ids, gridName, folder.name),
        });
      }
    };

    appendTree(homeName, "", this.plugin.settings.homeGridIcon || "inbox");
    for (const g of manualGrids) {
      appendTree(g.name, g.name, g.icon || "layout-grid", g.color);
    }

    rows.push({
      icon: "plus",
      label: "New category\u2026",
      divider: true,
      onSelect: () => this.fileIntoNewCategory(ids),
    });
    return rows;
  }

  /** The folders here, ending in New folder, which takes the selection with it. */
  private folderMoveRows(ids: string[]): MenuItem[] {
    const folders = this.foldersHere();
    return [
      ...folders.map((folder) => ({
        icon: folder.icon,
        label: folder.name,
        onSelect: () => void this.moveToFolder(ids, folder.name),
      })),
      {
        icon: "folder-plus",
        label: "New subcategory…",
        divider: folders.length > 0,
        onSelect: () => this.promptNewFolder(ids),
      },
    ];
  }

  /**
   * Opens the property rows from the detail view's bar, anchored at the button
   * that asked for them.
   *
   * Elevated, because the detail overlay outranks a menu in the normal stack
   * and the panel would otherwise open behind it. Given a rebuild on the same
   * terms as the wall's menu: these rows keep the panel open so several can be
   * ticked in a row, which only reads correctly if each click repaints them
   * from the state it just wrote.
   */
  private editProperties(ids: string[], x: number, y: number): void {
    if (ids.length === 0) return;
    // The cover above the properties and ruled off from them: it is the one
    // row here that writes a file rather than a value, and it is the only
    // way to a cover a phone has — there is no right-click to reach the
    // wall's menu with, and a card with no picture opens its note rather
    // than the detail view whose bar carries the rest.
    const rows = (): MenuItem[] => groupedMenu([this.coverRows(ids), this.propertyRows(ids)]);
    const items = rows();
    if (items.length === 0) {
      new Notice("Library: no editable properties are enabled in Settings");
      return;
    }
    this.showNativeMenu(items, x, y);
  }

  /**
   * Giving one clipping a picture by hand.
   *
   * One clipping at a time: a cover is a particular picture for a particular
   * thing, and the same one on five cards is not something anyone means.
   */
  private coverRows(ids: string[]): MenuItem[] {
    if (ids.length !== 1) return [];
    const held = this.coverOf(ids[0]);
    const rows: MenuItem[] = [
      {
        icon: "image",
        label: held ? "Replace cover\u2026" : "Set cover\u2026",
        onSelect: () => this.chooseCover(ids[0]),
      },
    ];
    if (held) {
      rows.push({
        icon: "x",
        label: "Clear cover",
        onSelect: () => void this.setCover(ids[0], ""),
      });
    }
    return rows;
  }

  /**
   * One property's value picker, opened where it was asked for.
   *
   * Guarded here rather than trusted: the caller is the detail pane, which
   * decides what to draw as editable from the same predicate, but the licence
   * to write has to be checked where the write is arranged.
   */
  private editProperty(ids: string[], key: string, x: number, y: number): void {
    if (ids.length === 0) return;
    if (!isEditable(key, this.editPolicy())) return;
    this.showNativeMenu(this.propertyMenu(ids, key), x, y);
  }

  private openNote(id: string): void {
    this.openVaultFile(id);
  }

  private openVaultFile(path: string): void {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(path));
    if (file instanceof TFile) void this.app.workspace.getLeaf(false).openFile(file);
  }

  /** The PDF this clipping is, as a vault path, or "" when it is not one. */
  private pdfOf(record: ClippingRecord | null): string {
    if (!record) return "";
    return pdfPathOf(record, (key) => this.plugin.archiver.cache.get(key)?.file ?? "");
  }

  /** Whether this clipping is a document read in the vault, link or no link. */
  private inVault(model: TileModel): boolean {
    return readsInVault(model, (key) => this.plugin.archiver.cache.get(key)?.file ?? "");
  }

  /**
   * Puts the notes' own paths on the clipboard, one per line.
   *
   * The absolute path where the vault is a folder on a disk, which is what
   * makes it useful outside Obsidian — a terminal, a file dialog, another
   * app's open box. A phone's vault has no such path, so the vault-relative
   * one goes instead and the notice says which it was, rather than quietly
   * copying something shorter than was asked for.
   */
  private async copyPaths(ids: string[]): Promise<void> {
    const paths: string[] = [];
    let absolute = true;
    for (const id of ids) {
      const record = this.plugin.index.get(id);
      if (!record) continue;
      const full = absolutePath(this.app.vault, normalizePath(record.path));
      if (!full) absolute = false;
      paths.push(full ?? record.path);
    }
    if (paths.length === 0) {
      new Notice("Library: nothing to copy");
      return;
    }

    try {
      await navigator.clipboard.writeText(paths.join("\n"));
    } catch {
      // A clipboard write can be refused outright on a window without focus,
      // and a silent failure here looks exactly like a successful copy.
      new Notice("Library: could not write to the clipboard");
      return;
    }

    const what = paths.length === 1 ? "path" : `${paths.length} paths`;
    new Notice(absolute ? `Library: copied the ${what}` : `Library: copied the vault ${what}`);
  }

  /** Whether a copy of a clipping's files can leave Obsidian here at all. */
  private canExport(): boolean {
    return systemAvailable() || canShareFiles(navigator);
  }

  /**
   * Shows the archived file itself.
   *
   * A desktop hands it to the file manager. A phone has none behind the app,
   * so it opens the file in a tab, which is the nearest thing to the same
   * answer: here is the file this clipping is made of. Obsidian shows a
   * picture, a video and a PDF in a tab on every platform.
   */
  private revealFirstFile(id: string): void {
    const file = this.filesFor(id)[0];
    if (!file) {
      new Notice("Library: nothing archived for this clipping yet");
      return;
    }
    if (!systemAvailable()) {
      const found = this.app.vault.getAbstractFileByPath(normalizePath(file));
      if (found instanceof TFile) void this.app.workspace.getLeaf(false).openFile(found);
      else new Notice("Library: that file is no longer in the vault");
      return;
    }
    const absolute = absolutePath(this.app.vault, normalizePath(file));
    if (!absolute || !revealInFinder(absolute)) {
      new Notice("Library: could not reveal the file");
    }
  }

  /**
   * Saves a copy of everything archived for these clippings out of Obsidian:
   * into ~/Downloads on a desktop, and on a phone wherever the share sheet is
   * pointed, which is the person's choice and not Goko's.
   */
  async exportToDownloads(ids: string[]): Promise<void> {
    if (!systemAvailable()) {
      await this.shareToDevice(ids);
      return;
    }
    let copied = 0;
    for (const id of ids) {
      for (const file of this.filesFor(id)) {
        const absolute = absolutePath(this.app.vault, normalizePath(file));
        if (!absolute) continue;
        const name = file.slice(file.lastIndexOf("/") + 1);
        if (copyToDownloads(absolute, name)) copied++;
      }
    }
    new Notice(
      copied === 0
        ? "Library: nothing archived to export yet"
        : `Library: exported ${copied} file${copied === 1 ? "" : "s"} to Downloads`
    );
  }

  /**
   * The phone's half of export: the files go to the share sheet, where iOS
   * offers Save Image, Save Video and Save to Files beside every app that
   * takes them.
   *
   * Read through the vault, since a phone has no disk path to read from, and
   * only after the host has said it can share files at all, so nothing is
   * held in memory to find out. The read comes between the tap and the
   * share, and WebKit only shares inside the moment a tap grants; when a read
   * outlasts it, the files stay ready and the next tap shares them before
   * anything is awaited.
   */
  private async shareToDevice(ids: string[]): Promise<void> {
    const key = ids.join("\n");
    let files = this.readyShare?.ids === key ? this.readyShare.files : null;
    this.readyShare = null;

    if (!files) {
      if (!canShareFiles(navigator)) {
        new Notice(shareNotice("unsupported") ?? "");
        return;
      }
      files = [];
      for (const id of ids) {
        for (const path of this.filesFor(id)) {
          const file = this.app.vault.getAbstractFileByPath(normalizePath(path));
          if (!(file instanceof TFile)) continue;
          try {
            const data = await this.app.vault.readBinary(file);
            files.push(new File([data], file.name, { type: shareType(file.name) }));
          } catch {
            // One unreadable file does not cost the others their sheet.
          }
        }
      }
    }

    const outcome = await shareFiles(navigator, files);
    if (outcome === "blocked") this.readyShare = { ids: key, files };
    const notice = shareNotice(outcome);
    if (notice) new Notice(notice);
  }

  private confirmDelete(ids: string[]): void {
    const titles = ids.map((id) => this.plugin.index.get(id)?.title ?? id);
    const media = this.doomedMedia(ids);
    new ConfirmDeleteModal(
      this.app,
      titles,
      () => void this.deleteClippings(ids, media.paths),
      media.paths.length > 0 ? describeFiles(media) : undefined
    ).open();
  }

  /** The archived files these clippings would leave behind, and their size. */
  private doomedMedia(ids: string[]) {
    return orphansAfterDeleting(
      this.app,
      this.plugin.index.records(),
      ids,
      this.plugin.archiver.cache,
      this.plugin.settings.attachmentFolder
    );
  }

  /**
   * @param media archived files worked out *before* the notes went, since
   * afterwards the records they were derived from no longer exist. Already
   * reference counted, so nothing a surviving clipping uses is in here.
   */
  private async deleteClippings(ids: string[], media: string[] = []): Promise<void> {
    let removed = 0;
    for (const id of ids) {
      const file = this.app.vault.getAbstractFileByPath(id);
      if (!(file instanceof TFile)) continue;
      try {
        // Obsidian's trash, so this stays recoverable.
        await this.app.fileManager.trashFile(file);
        removed++;
      } catch (error) {
        new Notice(`Library: could not delete ${file.basename} (${String(error)})`);
      }
    }

    // Only after the notes are gone: a failed trashFile leaves a clipping
    // pointing at media, and that media should still be there.
    const files = removed === ids.length ? media : [];
    const swept = await removeMedia(this.app, this.plugin.archiver.cache, files);
    if (swept > 0) await this.plugin.archiver.saveCache();

    this.grid?.clearSelection();
    const notes = removed === 1 ? "1 note" : `${removed} notes`;
    new Notice(
      swept > 0
        ? `Library: ${notes} and ${swept} media file${swept === 1 ? "" : "s"} moved to trash`
        : `Library: ${notes} moved to trash`
    );
  }

  /**
   * Coalesced to one repaint a frame.
   *
   * The archiver emits once per clipping it finishes, so a pass over a few
   * hundred used to run a few hundred full sorts, filters, tile builds and
   * relayouts, most of them landing in the same frame and all but the last
   * discarded. A switch is exempt: it is a direct answer to a click and has
   * to land now.
   */
  refresh(options: { replace?: boolean; immediate?: boolean } = {}): void {
    if (options.replace || options.immediate) {
      this.cancelRefresh();
      this.paint({ replace: options.replace });
      return;
    }
    // Held only while an ephemeral popup menu, sheet, or multi-selection bar is
    // open. A single selected card in the Inspector must still receive live updates
    // (quote add/remove, completion changes, reading progress, offline copies).
    if (this.holdingRefresh()) {
      this.refreshHeld = true;
      return;
    }
    if (this.refreshFrame) return;
    this.refreshFrame = window.requestAnimationFrame(() => {
      this.refreshFrame = 0;
      this.paint({});
    });
  }

  private cancelRefresh(): void {
    if (this.refreshFrame) window.cancelAnimationFrame(this.refreshFrame);
    this.refreshFrame = 0;
    this.refreshHeld = false;
  }

  private holdingRefresh(): boolean {
    return (
      (this.menu?.isOpen ?? false) ||
      (this.sheet?.isOpen ?? false) ||
      (this.grid?.selectedIds().length ?? 0) > 1
    );
  }

  /**
   * Runs a held refresh once nothing is holding it. A tick later rather than
   * now: the menu's New value row closes the menu and opens the sheet in the
   * same call, and the wall must not repaint in the gap between.
   */
  private releaseRefresh(): void {
    if (!this.refreshHeld) return;
    queueMicrotask(() => {
      if (!this.refreshHeld || this.holdingRefresh()) return;
      this.refreshHeld = false;
      this.refresh();
    });
  }

  /**
   * Settings the wall can adopt where it stands, pushed as they are saved.
   *
   * Only the ones that need nothing rebuilt: anything changing what a tile is
   * or which records are on screen is a refresh, not this. Autoplay qualifies
   * because the controller was always able to be told, and nothing was ever
   * telling it, so the toggle wrote a value the open wall went on ignoring
   * until the view was reopened.
   */
  /**
   * Takes on a grid list that changed outside this device, which is what a
   * sync delivering another device's configuration looks like from here.
   *
   * Re-activating rather than repainting, because the switcher, the hotkey
   * order and the wall all read the list: activeGrid already falls back to
   * home, so a grid deleted on the other device leaves this one on home
   * rather than staring at a wall that no longer has a name.
   */
  refreshGrids(): void {
    // Deliberately not activate(), which returns early when the name has not
    // changed, and after a sync it usually has not: the grid you are standing
    // in is still called what it was called. What changed is what is in it,
    // or its rules, or which other grids exist beside it, so the wall is
    // repainted outright.
    //
    // activeGrid falls back to home, so a grid deleted on the other device
    // leaves this one on home rather than staring at a wall with no name.
    const space = this.activeGrid();
    this.plugin.settings.activeGrid = space.name;
    this.spaceBar?.setActive(space);
    this.refresh({ replace: true });
  }

  /**
   * Called after every settings save, which is how an open wall hears about
   * one. Everything a wall is drawn with goes through the look, so there is
   * one thing to call and no way to add a setting that silently does not
   * take effect.
   */
  applyLiveSettings(): void {
    this.inspector?.setHidden(this.plugin.settings.inspectorHidden || this.sheetMode());
    // Not while the detail view is up. It turns playback off deliberately and
    // restores it on close, so obeying the setting here would set the wall
    // playing behind the backdrop.
    if (this.detail?.isOpen) return;
    this.applyLook();
    this.grid?.setTileCaption(this.plugin.settings.wallShowTitle !== false);
  }

  private paint(options: { replace?: boolean }): void {
    if (!this.grid) return;

    const space = this.activeGrid();
    // The library is everything even when the grid it was opened from is a
    // smart one: that grid's rules narrowed the library to its own members,
    // under a rail that said Library, and a search from there did too.
    const smart = !this.showAll && isSmartGrid(space);

    // A smart grid's rules run over the whole vault rather than over one
    // wall's slice, because home stays everything: a clipping filed in Manga
    // is still eligible for a smart grid, and would be missing from it if the
    // rules only ever saw the grid it happened to be filed in.
    const shown =
      smart || this.showAll
        ? this.plugin.index.records()
        : filterByGrid(
            this.plugin.index.records(),
            space.name,
            this.plugin.settings.homeGridName,
            this.registered()
          );
    // The inbox holds back what is waiting for a date. Only the inbox: a
    // clipping filed on a grid is somewhere on purpose, and hiding it there
    // would make a reminder a way of losing things. The library shows
    // everything by definition, so it is exempt too.
    const inbox = this.isInbox();
    const holdBack = inbox && !this.showSnoozed;
    const parted = holdBack ? partitionSnoozed(shown, Date.now()) : null;
    this.snoozedCount = inbox
      ? (parted?.snoozed.length ?? shown.filter((r) => isSnoozed(r, Date.now())).length)
      : 0;
    const due = parted ? parted.shown : [...shown];

    // Suggestions are the inbox's: a card on a grid is where you put it.
    if (inbox) {
      this.propose(due);
      this.gridIdea = this.ideaFor(due);
      // The flat inbox has no pile heading to carry the offer, so it is put
      // once, in the strip, and then left alone: an idea repeated on every
      // repaint would be nagging.
      const idea = this.gridIdea;
      if (idea && !this.plugin.settings.inboxGrouped && !this.offeredIdeas.has(idea.tag)) {
        this.offeredIdeas.add(idea.tag);
        const n = idea.paths.length;
        this.ruleStrip?.offer({
          text: `${n} cards share \u201c${idea.tag}\u201d. Make a ${idea.name} category for them?`,
          onYes: () => void this.createGridFromIdea(),
          onNo: () => undefined,
        });
      }
    } else {
      this.proposals = new Map();
      this.gridIdea = null;
    }

    const tiles = buildTiles(this.ordered(due), this.plugin.archiver.cache, this.unloadable);
    this.paintedTiles = tiles;

    this.paintHeader();
    // Applied here rather than only when something is toggled: grouping is
    // remembered between sessions, so the wall can arrive already grouped,
    // and the two views have different sizes. setDensity does nothing when
    // the size has not actually changed.
    this.grid?.setDensity(this.stage());
    // Grouping is for the inbox, and only while there is something in it.

    // The overlay shows one of these records too, and was painted from the
    // copy it had when it opened. A summary or a tag written since — by the
    // model, by a rule, by hand in the note — is on the wall behind it now;
    // hand the panel the fresh record so it says the same thing.
    if (this.detail?.isOpen) {
      const open = this.detail.currentId;
      const fresh = open ? tiles.find((tile) => tile.id === open) : undefined;
      if (fresh) this.detail.refreshMeta(fresh);
    }

    // Facets are counted from the whole grid, not from what survives the
    // filter: counting the result would make options disappear the moment
    // you used one, leaving no way back. For a smart grid the whole grid is
    // what its rules admitted, so its counts are counts within the rule.
    if (smart) {
      this.searchBase = space.rules ? smartMembers(tiles, space.rules, this.allDefs(tiles)) : tiles;
      this.folderTiles = [];
    } else if (
      !this.openFolder &&
      (this.search || this.plugin.settings.wallGroupSubfolders === false)
    ) {
      // Searching or dispersing subfolders flattens every item onto the parent wall as its own card.
      this.searchBase = tiles;
      this.folderTiles = [];
    } else {
      // A folder tile stands in for its members, so the wall is the loose
      // tiles plus the folders; inside a folder it is the members alone.
      const parts = partitionWall(tiles, this.plugin.settings.folders, this.folderGridKey());
      const open = this.openFolder
        ? parts.folders.find((f) => f.folder.name === this.openFolder)
        : undefined;
      if (this.openFolder && !open) {
        // Removed on another device, or renamed: the grid whole is the only
        // honest fallback, as home is for a grid that has gone.
        this.openFolder = null;
        this.spaceBar?.setFolder(null);
      }
      this.searchBase = open ? open.members : parts.loose;
      this.folderTiles = open ? [] : parts.folders;
    }
    this.facets = this.searched(this.searchBase);
    // After the facets, which a search in the library already counts from.
    this.paintSidebar(tiles);
    this.applyFilter(options);
    this.flyToPending();
  }

  /**
   * Moves to a clipping made from this wall, once it has a tile to move to.
   *
   * Left until after the tiles are set, so the layout it needs is the one
   * just computed. A pending that finds no tile is kept rather than dropped:
   * the cover may still be resolving, and the next repaint is the one that
   * will have it.
   */
  /**
   * Says where a clipping went when it could not go where you were looking.
   *
   * Nothing is filed into a smart grid, so clipping while one is on screen
   * saves to home. Whether that is worth saying depends on what happens next:
   * a clipping the rules do admit turns up on this very wall and the detour is
   * invisible, which is why it is not mentioned. One they do not simply never
   * appears, and a clip that looks like it did nothing is the thing worth a
   * word.
   */
  private reportCaptureHome(path: string): void {
    // Nor does it apply where the smart category is not what is on screen.
    if (this.clipTarget() !== undefined) return;
    const space = this.activeGrid();
    if (!isSmartGrid(space) || !space.rules) return;

    const home = this.plugin.settings.homeGridName;
    const record = this.plugin.index.records().find((entry) => entry.path === path);
    const [tile] = record ? buildTiles([record], this.plugin.archiver.cache) : [];

    // No tile yet means the cover is still resolving, so whether the rules
    // admit it cannot be judged. Where it went still can, and is the half of
    // the message that matters.
    if (!tile) {
      new Notice(`Library: saved to ${home}`);
      return;
    }

    if (matchesFilter(tile, space.rules, this.allDefs(this.facets))) return;

    new Notice(
      `Library: saved to ${home}. It does not match ${space.name}, so it is not on this wall.`
    );
  }

  private flyToPending(): void {
    const pending = this.pendingReveal;
    if (!pending) return;

    if (performance.now() > pending.until) {
      this.pendingReveal = null;
      return;
    }

    // A filter can hide what was just clipped. Nothing is cleared for it:
    // clipping something is not a request to undo the narrowing you set.
    if (!this.grid?.reveal(pending.path, { fit: false, select: false })) {
      // A search hides it the same way, and says so once, since a card that
      // went in and never showed up reads as a clip that failed. The flight
      // stays armed for when the search is cleared.
      const record = this.search && !pending.told ? this.plugin.index.get(pending.path) : undefined;
      if (record && this.search && !matchesSearch(record, this.search.terms)) {
        pending.told = true;
        new Notice("Library: clipped, and hidden by the search");
      }
      return;
    }
    this.pendingReveal = null;
  }

  /**
   * The cheap half of a repaint: the grid's tiles are already built, so
   * narrowing them is a single pass.
   *
   * Toggling a filter changes nothing about the records, so re-sorting them,
   * re-filtering by grid and rebuilding every tile was three passes and a
   * heap of per-record allocation to answer a question that only concerned
   * which of the existing tiles to show.
   */
  private applyFilter(options: { replace?: boolean; silent?: boolean }): void {
    const filter = this.activeFilter();
    const basesActive = !isBasesFilterEmpty(this.basesFilter);
    const anyFilterActive = !isFilterEmpty(filter) || basesActive;
    const homeGridName = this.plugin.settings.homeGridName;
    this.spaceBar?.setFilterCount(activeCount(filter) + activeBasesRuleCount(this.basesFilter));
    const defs = this.defs();
    const narrow = (tiles: TileModel[]): TileModel[] => {
      if (!anyFilterActive) return tiles;
      return tiles.filter(
        (tile) =>
          (isFilterEmpty(filter) || matchesFilter(tile, filter, defs)) &&
          (!basesActive || matchesBasesFilter(tile, this.basesFilter, homeGridName))
      );
    };
    const shown = narrow(this.facets);
    // A folder stays on a narrowed wall only while something in it matches,
    // and its collage shows the matches. An empty folder shows on a wall that
    // is not narrowed: it was just made, and has to be there to be filled.
    const folders = !anyFilterActive
      ? this.folderTiles
      : this.folderTiles
          .map((f) => ({ ...f, members: narrow(f.members) }))
          .filter((f) => f.members.length > 0);
    const useTable = this.showingFromNotes || this.plugin.settings.viewMode === "table";
    const board = this.boardOn();
    const grouped = this.isInbox() && this.plugin.settings.inboxGrouped && !board;
    this.shownTiles = shown;

    // Skip expensive masonry Wall layout, tile DOM mounting, and media decoding while in Table/From Notes mode.
    if (!useTable) {
      this.grid?.setBoard(board);
      const readingFilter = this.tableView?.currentReadingFilter ?? "all";
      const matchesReading = (t: TileModel): boolean =>
        readingFilter === "all" || readStatus(t.record, t.kind, t.isDocument) === readingFilter;
      const wallShown = readingFilter === "all" ? shown : shown.filter(matchesReading);
      const wallFolders =
        readingFilter === "all"
          ? folders
          : folders
              .map((f) => ({ ...f, members: f.members.filter(matchesReading) }))
              .filter((f) => f.members.length > 0);
      this.shownTiles = wallShown;
      this.grid?.setFolders(grouped ? [] : wallFolders);
      this.grid?.setTiles(wallShown, options);
      this.emptyWall?.toggleClass(
        "is-showing",
        !this.search &&
          wallShown.length === 0 &&
          wallFolders.length === 0 &&
          !anyFilterActive &&
          readingFilter === "all" &&
          this.snoozedCount === 0
      );
      this.paintSearchState();
      this.grid?.setIslands(grouped ? this.islandModels(wallShown) : null);
      this.grid?.setSuggestions(this.isInbox() ? this.suggestionsFor(wallShown) : new Map());
      this.grid?.setPlaces(
        this.plugin.settings.wallShowCategory && !this.openFolder
          ? placesFor(
              wallShown.map((tile) => tile.record),
              this.plugin.settings.grids,
              this.plugin.settings.folders,
              this.homeGrid(),
              this.showAll ? "library" : "grid"
            )
          : new Map()
      );
    }

    // Build unified table model list (loose items + folder items in the active view, deduped).
    const seenIds = new Set<string>();
    const combined: TileModel[] = [];
    for (const t of shown) {
      if (!seenIds.has(t.id)) {
        seenIds.add(t.id);
        combined.push(t);
      }
    }
    for (const f of folders) {
      for (const m of f.members) {
        if (!seenIds.has(m.id)) {
          seenIds.add(m.id);
          combined.push(m);
        }
      }
    }
    this.tableModels = combined;
    this.syncViewMode();

    const activeSaved = this.activeSavedViewId
      ? (this.plugin.settings.savedFilters ?? []).find((v) => v.id === this.activeSavedViewId)
      : undefined;
    const heading = activeSaved
      ? activeSaved.name
      : this.showAll
        ? "Library"
        : this.openFolder
          ? `${this.activeGrid().name} / ${this.openFolder}`
          : this.activeGrid().name;
    if (this.showingFromNotes) {
      this.tableView?.showNoteLinks(this.plugin.noteLinks.list());
      this.inspector?.show([]);
    } else if (useTable) {
      this.tableView?.showClippings(heading, combined, this.tableSelectedIds);
      const validIds = new Set(combined.map((m) => m.id));
      this.tableSelectedIds = this.tableSelectedIds.filter((id) => validIds.has(id));
      const selecting = this.tableView?.isSelecting ?? false;
      const selected =
        !selecting && this.tableSelectedIds.length === 1
          ? this.findModel(this.tableSelectedIds[0])
          : null;
      this.inspector?.show(selected ? [selected] : []);
    } else {
      this.tableView?.showWallHeader(heading, combined);
      this.inspector?.show(this.inspectorSelection());
      this.grid?.refreshWallInspector();
    }
    // The same list, so a filter narrows both and neither can drift.
  }

  /** The grid's tiles before filtering, which is what the facets count. */
  private facets: TileModel[] = [];
  /**
   * The tiles actually on the wall, after the filter.
   *
   * The islands are built from these rather than from the facets: a layout
   * that placed a card the filter had hidden would leave a hole in an island
   * where the wall has nothing to draw.
   */
  private shownTiles: TileModel[] = [];

  /**
   * The facets on offer, rebuilt from settings on each read. The list is four
   * or five items long, so caching it would cost more in staleness than it
   * saves; typedFacets samples the wall rather than reading all of it, so the
   * cost does not grow with the vault.
   *
   * Date.now() is read here rather than held, so a wall left open overnight
   * buckets against today when you next touch the filter.
   */
  private defs(): FacetDef[] {
    return typedFacets(
      facetDefs(this.look().filterProperties, this.gridRegistry()),
      this.search ? this.searchBase : this.facets,
      Date.now()
    );
  }

  /**
   * Defs for evaluating a smart grid's rules, typed against every tile rather
   * than against the grid's own.
   *
   * defs() samples this.facets, and for a smart grid this.facets is what the
   * rules produced, so using it here would ask the rules to be evaluated
   * against a typing that only exists once they have been. Circular, and it
   * fails quietly rather than loudly: a date property types as text, its
   * buckets stop matching, and the grid is subtly wrong instead of broken.
   */
  private allDefs(tiles: TileModel[]): FacetDef[] {
    return typedFacets(
      facetDefs(this.plugin.settings.filterProperties, this.gridRegistry()),
      tiles,
      Date.now()
    );
  }

  /** The session state the wall painted with, for the diagnostics command. */
  diagnosticState(): { grid: string; unloadable: Array<[string, string]>; filtered: boolean } {
    return {
      grid: this.activeGrid().name,
      unloadable: [...this.unloadable.entries()],
      filtered: !isFilterEmpty(this.activeFilter()) || !isBasesFilterEmpty(this.basesFilter),
    };
  }

  /** Pruned on the way out, so a property switched off in settings stops
      counting towards the badge instead of claiming a narrowing that
      matchesFilter is no longer applying. */
  private activeFilter(): FilterState {
    const pruned = pruneFilter(this.filter, this.defs());
    if (pruned !== this.filter) this.filter = pruned;
    return pruned;
  }

  private setFilter(next: FilterState): void {
    this.filter = next;
    if (isFilterEmpty(next)) {
      this.basesFilter = emptyBasesFilter();
    }
    // Straight to the narrowing pass without fading surviving cards to opacity 0.
    this.applyFilter({ silent: true });
    this.grid?.resetView(false);
  }

  private allScopeTiles(): TileModel[] {
    const seen = new Set<string>();
    const out: TileModel[] = [];
    for (const t of this.facets) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
      }
    }
    for (const f of this.folderTiles) {
      for (const m of f.members) {
        if (!seen.has(m.id)) {
          seen.add(m.id);
          out.push(m);
        }
      }
    }
    return out;
  }

  private configuredCategoryNames(): string[] {
    const home = this.plugin.settings.homeGridName;
    const out: string[] = [];
    if (home) out.push(home);
    for (const g of this.plugin.settings.grids) {
      if (g.name) out.push(g.name);
    }
    for (const f of this.plugin.settings.folders) {
      if (!f.name) continue;
      const parent = f.grid || home;
      out.push(parent ? `${parent} / ${f.name}` : f.name);
    }
    return out;
  }

  private openFilter(x: number, y: number, anchor?: HTMLElement): void {
    if (this.basesFilterPopover?.isOpen) {
      this.basesFilterPopover.close();
      return;
    }

    const anchorRect =
      anchor?.getBoundingClientRect() ??
      ({
        left: x,
        right: x,
        top: y - 4,
        bottom: y - 4,
        width: 0,
        height: 0,
        x,
        y: y - 4,
        toJSON: () => ({}),
      });

    const homeGridName = this.plugin.settings.homeGridName;
    const activeSaved = this.activeSavedViewId
      ? (this.plugin.settings.savedFilters ?? []).find((v) => v.id === this.activeSavedViewId)
      : undefined;

    this.basesFilterPopover = new BasesFilterPopover({
      doc: this.contentEl.doc,
      anchorRect,
      anchorEl: anchor,
      initial: this.basesFilter,
      activeSavedViewName: activeSaved?.name,
      onUpdateView: activeSaved
        ? (group) => void this.updateSavedFilterView(activeSaved.id, group)
        : undefined,
      getSuggestions: (field) =>
        collectBasesFieldValues(
          this.allScopeTiles(),
          field,
          homeGridName,
          field === "category" ? this.configuredCategoryNames() : []
        ),
      getMatchCount: (group) => {
        const legacy = this.activeFilter();
        const defs = this.defs();
        const tiles = this.allScopeTiles();
        return tiles.filter(
          (tile) =>
            (isFilterEmpty(legacy) || matchesFilter(tile, legacy, defs)) &&
            matchesBasesFilter(tile, group, homeGridName)
        ).length;
      },
      onChange: (next) => {
        const prevIds = this.shownTiles.map((t) => t.id).join("\n");
        const prevTableIds = this.tableModels.map((t) => t.id).join("\n");
        this.basesFilter = next;
        this.applyFilter({ silent: true });
        const nextIds = this.shownTiles.map((t) => t.id).join("\n");
        const nextTableIds = this.tableModels.map((t) => t.id).join("\n");
        if (
          this.plugin.settings.viewMode !== "table" &&
          !this.showingFromNotes &&
          nextIds !== prevIds
        ) {
          this.grid?.resetView(false);
        }
        if (nextIds === prevIds && nextTableIds === prevTableIds) {
          this.tableView?.refreshStatusBar();
        }
      },
      onSaveView: (name, group) => {
        void this.saveBasesFilterView(name, group);
      },
      onManageTags: () => this.openTagManager(),
      onClose: () => {
        this.basesFilter = {
          match: this.basesFilter.match,
          rules: this.basesFilter.rules.filter(isRuleActive),
        };
        this.basesFilterPopover = null;
        this.tableView?.refreshStatusBar();
      },
    });
  }

  /**
   * A thumbnail for any clipping in the vault, tile or no tile.
   *
   * The palette searches every grid, so most results have no tile on this
   * wall to borrow from. Building one for the record is cheap: picking a
   * cover is a handful of map lookups, and it means the list shows the same
   * picture the wall would.
   */
  private previewUrl(path: string): string {
    const record = this.plugin.index.get(path);
    if (!record) return "";
    const [tile] = buildTiles([record], this.plugin.archiver.cache);
    const preview = tile ? previewOf(tile) : null;
    return preview ? resourceUrl(this.app.vault, preview.path, preview.remote) : "";
  }

  // ---- Palette -----------------------------------------------------------

  /**
   * The wall as the palette sees it, rebuilt on every keystroke so its rows
   * describe the selection, filter and grids as they stand rather than as
   * they were when it opened.
   */
  private paletteContext(): PaletteContext {
    const selection = this.grid?.selectedIds() ?? [];
    // Once, not twice: typing the facets walks a sample of the wall.
    const defs = this.defs();

    return {
      selection,
      grids: this.allGrids(),
      activeGrid: this.activeGrid().name,
      homeGrid: this.plugin.settings.homeGridName,
      folders: this.foldersHere(),
      canFile: this.canFile(),
      undoLabel: this.history.undoLabel,
      redoLabel: this.history.redoLabel,
      facetDefs: defs,
      facets: facetsOf(this.facets, defs),
      filter: this.activeFilter(),
      hasSystem: systemAvailable(),
      canExport: this.canExport(),
      canGroup: this.isInbox(),
      grouped: this.plugin.settings.inboxGrouped,
      suggested: this.isInbox() ? selection.filter((id) => this.suggestionOf(id) !== null).length : 0,
      order: this.order,
      // Every row runs the method its context-menu equivalent runs. The two
      // surfaces list different things; neither reimplements the work.
      actions: {
        openNote: (id) => this.openNote(id),
        exportSelection: (ids) => void this.exportToDownloads(ids),
        reveal: (id) => this.revealFirstFile(id),
        move: (ids, grid) => void this.moveTo(ids, grid),
        remove: (ids) => this.confirmDelete(ids),
        switchGrid: (name) => this.activate(name),
        newGrid: () => this.promptNewGrid(),
        moveToFolder: (ids, folder) => void this.moveToFolder(ids, folder),
        newFolder: (seed) => this.promptNewFolder(seed),
        openFolder: (name) => this.enterFolder(name),
        undo: () => void this.undo(),
        redo: () => void this.redo(),
        editGrid: () => this.editActiveGrid(),
        deleteGrid: () => this.deleteActiveGrid(),
        manageGrids: () => this.manageGrids(),
        toggleFacet: (id, value) =>
          this.setFilter(toggleFacet(this.activeFilter(), id, value)),
        clearFilters: () => this.setFilter(emptyFilter()),
        clip: () => void this.plugin.clipFromClipboard(),
        archiveAll: () => this.plugin.archiveAllMedia(),
        selectAll: () => this.grid?.selectAll(),
        scrollToTop: () => this.grid?.resetView(),
        shuffle: () => this.shuffle(),
        newestFirst: () => this.setOrder("newest"),
        groupInbox: () => this.toggleGrouping(),
        fileSuggested: (ids) => void this.fileSelectionAsSuggested(ids),
        recentlyUpdated: () => this.setOrder("updated"),
        applyRules: () => void this.plugin.applyDomainRules(),
        describe: (ids) => this.plugin.vision.describe(ids, true),
        describeAll: () => this.plugin.vision.describeUndescribed(),
        readPdfs: () => void this.plugin.readEveryPdf(),
      },
    };
  }

  /**
   * The records in the order the wall is set to. Newest is what the index
   * already hands back, so it does no work of its own.
   */
  private ordered(records: ClippingRecord[]): ClippingRecord[] {
    if (this.order === "shuffled") return shuffleRecords(records, this.shuffleSeed);
    if (this.order === "updated") return byUpdated(records);
    if (this.order === "title") return byTitle(records);
    return records;
  }

  /** A fresh order every time: asking to shuffle a shuffled wall means again. */
  private shuffle(): void {
    this.shuffleSeed = (Date.now() ^ (this.shuffleSeed * 2654435761)) >>> 0 || 1;
    this.setOrder("shuffled");
  }

  private setOrder(order: WallOrder): void {
    // Always repaint, even for shuffled → shuffled: the seed just changed.
    this.order = order;
    this.refresh({ replace: true });
  }

  /**
   * Lands on a clipping the palette found, wherever it lives: switch grid
   * first if it is on another wall, then centre and select the tile.
   *
   * A filter can hide the very thing that was just searched for. Dropping it
   * is the right answer there, because asking for a clipping by name is a
   * more specific instruction than the narrowing that was left on earlier.
   * With no tile at all (nothing renderable in the note) the note itself is
   * the only place left to go.
   */
  private revealClipping(path: string): void {
    const record = this.plugin.index.get(path);
    if (!record) return;

    // Picking a row means that one card, not the narrowing, so a search
    // ends where it stands rather than going back. Repainted before the
    // grid switch below, which returns early when the grid is the one
    // already showing and would leave the reveal aimed at the results.
    if (this.search) {
      this.dropSearch();
      this.refresh({ replace: true });
    }

    const grid = effectiveGrid(record, this.plugin.settings.homeGridName, this.registered());
    this.activate(grid);
    if (this.grid?.reveal(path)) return;

    if (!isFilterEmpty(this.activeFilter())) {
      this.setFilter(emptyFilter());
      if (this.grid?.reveal(path)) {
        new Notice("Library: filter cleared to show that clipping");
        return;
      }
    }

    new Notice("Library: nothing to show on the wall, opening the note");
    this.openNote(path);
  }

  // ---- Search ------------------------------------------------------------

  /** What the search field holds, once typing pauses. */
  private onQuery(text: string): void {
    const terms = searchTerms(text);
    if (terms.length === 0) {
      // Emptied rather than cleared: the wall goes back to how it was, and
      // the field stays open for the next word.
      if (this.search) this.endSearch(true);
      return;
    }
    const search = this.search;
    if (!search) {
      this.beginSearch(text, terms);
      return;
    }
    search.query = text;
    if (termsKey(terms) === termsKey(search.terms)) {
      // The same words respelled, or a space added: nothing to narrow, but
      // an empty wall quotes the query as it now stands.
      this.paintSearchState();
      return;
    }
    search.terms = terms;
    // The selection is of cards the query may be about to hide, and a card
    // nobody can see must not be what Delete deletes.
    this.grid?.clearSelection();
    this.narrowSearch();
  }

  /**
   * Starts a search from wherever the wall is and takes it to the whole
   * library: the card you are looking for is usually not on the wall you
   * happen to be standing in, and a search that stayed there by default
   * would quietly miss it. Where it started is kept, to go back to.
   */
  private beginSearch(query: string, terms: SearchTerm[]): void {
    const here = this.currentPlace();
    this.search = {
      query,
      terms,
      origin: { ...here, filter: this.filter, camera: this.grid?.getCamera() ?? null },
      lastPlace: here.all ? null : here,
      moved: false,
    };
    this.goTo({ all: true, grid: here.grid, folder: null }, emptyFilter());
  }

  /**
   * The cheap half of a repaint, for a changed query: the tiles in scope are
   * built already, so they are only narrowed again. Nothing is redrawn when
   * the new words find the same cards, because a replace restages every
   * tile on screen and the wall would flicker as each word was finished.
   */
  private narrowSearch(): void {
    const next = this.searched(this.searchBase);
    const same =
      next.length === this.facets.length && next.every((tile, i) => tile.id === this.facets[i].id);
    this.facets = next;
    this.paintSidebar(this.paintedTiles);
    if (same) {
      this.paintSearchState();
      return;
    }
    this.applyFilter({ replace: true });
    this.grid?.resetView(false);
  }

  /**
   * The base narrowed to the query, best matches first. The card open in
   * full screen or the sheet stays, even when an edit made there took it
   * out of the query: stepping on from it needs its tile, and so does the
   * flight back to the wall when it closes.
   */
  private searched(base: TileModel[]): TileModel[] {
    if (!this.search) return base;
    const found = narrowToHits(base, this.searchHitsNow());
    const open = this.detail?.isOpen ? this.detail.currentId : null;
    if (open && !found.some((tile) => tile.id === open)) {
      const tile = base.find((candidate) => candidate.id === open);
      if (tile) {
        const was = this.shownTiles.findIndex((shown) => shown.id === open);
        found.splice(was < 0 ? found.length : Math.min(was, found.length), 0, tile);
      }
    }
    return found;
  }

  /** The library's matches for the query, from the cache while it holds. */
  private searchHitsNow(): Map<string, SearchTier> {
    const search = this.search;
    if (!search) return new Map();
    const records = this.plugin.index.records();
    const key = termsKey(search.terms);
    const cached = this.searchCache;
    if (cached && cached.records === records && cached.key === key) return cached.hits;
    const hits = searchHits(records, search.terms);
    this.searchCache = { records, key, hits };
    return hits;
  }

  /**
   * The library's matches as tiles, for counting. In the library they are
   * the wall's own tiles already; anywhere else they are built, from the
   * matches alone.
   */
  private libraryMatchTiles(): TileModel[] {
    if (this.showAll) return this.facets;
    const hits = this.searchHitsNow();
    const records = this.plugin.index.records().filter((record) => hits.has(record.path));
    return buildTiles(records, this.plugin.archiver.cache, this.unloadable);
  }

  private currentPlace(): WallPlace {
    return { all: this.showAll, grid: this.activeGrid().name, folder: this.openFolder };
  }

  /** A place as the wall's header names it. */
  private placeName(place: WallPlace): string {
    if (place.all) return "Library";
    return place.folder ? `${place.grid} / ${place.folder}` : place.grid;
  }

  /**
   * Puts the wall where a search takes it, or back where it was, in one
   * repaint.
   *
   * Not activate or showLibrary: both return early when the wall is already
   * where they would take it and leave it unpainted, both drop the filter
   * that going back has to restore, and both count as moving the wall by
   * hand. The place is checked on the way, because a grid or a folder can
   * be renamed, removed or undone while a search is up.
   */
  private goTo(place: WallPlace, filter: FilterState, camera: Camera | null = null): void {
    const grid = this.allGrids().find((candidate) => candidate.name === place.grid) ?? this.homeGrid();
    // Only when it changes. Every open wall reads this one setting, so
    // writing it back unchanged would still pull the others along.
    if (this.plugin.settings.activeGrid !== grid.name) {
      this.plugin.settings.activeGrid = grid.name;
      this.spaceBar?.setActive(grid);
      void this.plugin.saveSettings();
    }
    this.showAll = place.all;
    const folder =
      !place.all && place.folder && this.foldersHere().some((f) => f.name === place.folder)
        ? place.folder
        : null;
    this.openFolder = folder;
    this.spaceBar?.setFolder(folder);
    this.filter = filter;
    this.grid?.clearSelection();
    this.applyLook();
    this.refresh({ replace: true });
    // The camera last, once the wall it frames has been laid out. A flight
    // waiting for a card just clipped wins over it: that card is the news.
    if (camera && !this.pendingReveal) this.grid?.setCamera(camera);
    else this.grid?.resetView(false);
  }

  /** The count beside the query was pressed: the whole library, or back to the place. */
  private switchSearchScope(): void {
    const search = this.search;
    if (!search) return;
    if (!this.showAll) {
      this.goTo({ all: true, grid: this.activeGrid().name, folder: null }, emptyFilter());
    } else if (search.lastPlace) {
      this.goTo(search.lastPlace, emptyFilter());
    }
  }

  /**
   * Ends the search. The wall goes back to where the search began, framed
   * as it was there, unless it was moved by hand in the meantime: then it
   * stays where it was taken, only no longer narrowed.
   *
   * @param keepField the field was emptied rather than cleared, and stays
   * open for the next word.
   */
  private endSearch(keepField = false): void {
    const search = this.search;
    if (!search) {
      if (!keepField) this.spaceBar?.closeSearch();
      return;
    }
    this.dropSearch(!keepField);
    if (search.moved) {
      this.refresh({ replace: true });
      this.grid?.resetView(false);
    } else {
      this.goTo(search.origin, search.origin.filter, search.origin.camera);
    }
  }

  /** Lets go of the search without moving the wall. */
  private dropSearch(closeField = true): void {
    this.search = null;
    this.searchCache = null;
    this.grid?.clearSelection();
    if (closeField) {
      this.spaceBar?.closeSearch();
      this.tableView?.setSearchValue("");
    }
    this.spaceBar?.setSearchResult(null);
  }

  /** A move made by hand while searching; see WallSearch.moved. */
  private noteMoved(): void {
    if (this.search) this.search.moved = true;
  }

  /**
   * The count in the field and, when nothing matches, what the wall says
   * about it. After every narrowing, since both follow what is on the wall.
   */
  private paintSearchState(): void {
    const search = this.search;
    const empty = this.searchEmpty;
    if (!search) {
      this.spaceBar?.setSearchResult(null);
      empty?.removeClass("is-showing");
      return;
    }
    // Wherever the wall stands while searching is where the count offers to
    // come back to from the library.
    if (!this.showAll) search.lastPlace = this.currentPlace();
    const here = this.currentPlace();
    const other = this.showAll ? search.lastPlace : null;
    this.spaceBar?.setSearchResult({
      count: this.shownTiles.length,
      place: this.placeName(here),
      switchTo: this.showAll
        ? other
          ? `Search only ${this.placeName(other)}`
          : null
        : "Search the whole library",
    });

    if (!empty) return;
    const nothing = this.shownTiles.length === 0;
    empty.toggleClass("is-showing", nothing);
    if (!nothing) return;
    const hidden = isFilterEmpty(this.activeFilter()) ? 0 : this.facets.length;
    const elsewhere = this.showAll || hidden > 0 ? 0 : this.libraryMatchTiles().length;
    const copy = searchEmptyCopy(search.query, hidden, elsewhere);
    empty.querySelector(".goko-wall-empty-title")?.setText(copy.title);
    empty.querySelector(".goko-wall-empty-hint")?.setText(copy.hint);
    const actions = empty.querySelector<HTMLElement>(".goko-wall-empty-actions");
    actions?.empty();
    const action = copy.action;
    if (actions && action) {
      const button = actions.createEl("button", { cls: "goko-wall-empty-guide", text: action.label });
      button.onclick = () => {
        if (action.kind === "filter") this.setFilter(emptyFilter());
        else this.goTo({ all: true, grid: this.activeGrid().name, folder: null }, emptyFilter());
      };
    }
  }

  /**
   * Whether an Escape is the search's to take: the search is up, nothing
   * above it is open to close, and it was not pressed in some other field.
   * In the search field itself it is, whatever is selected on the wall.
   */
  private escapeEndsSearch(event: KeyboardEvent): boolean {
    const bar = this.spaceBar;
    if (!bar?.isSearching) return false;
    const target = event.target as HTMLElement | null;
    const inField = target === bar.searchField;
    if (!inField && target?.closest("input, textarea, [contenteditable='true']")) return false;
    if (this.palette?.isOpen || this.sheet?.isOpen || this.menu?.isOpen || bar.panelOpen) return false;
    // The rail's icon and description panels close on Escape themselves.
    if (this.contentEl.doc.body.querySelector(".goko-popover")) return false;
    // The selection takes it first, as it does from a folder.
    if (!inField && (this.grid?.selectedIds().length ?? 0) > 0) return false;
    return true;
  }

  // ---- Grids -------------------------------------------------------------

  private homeGrid(): GridSpace {
    return {
      name: this.plugin.settings.homeGridName,
      icon: this.plugin.settings.homeGridIcon,
    };
  }

  /** What the grid facet needs to tell a filed card from an orphaned one. */
  private gridRegistry(): {
    grids: ReadonlySet<string>;
    home: string;
    folders: ReadonlySet<string>;
  } {
    return {
      grids: this.registered(),
      home: this.plugin.settings.homeGridName,
      // The folders of the grid on screen, since a folder belongs to one grid
      // and the facet is about what is in front of you.
      folders: new Set(this.foldersHere().map((folder) => folder.name)),
    };
  }

  private registered(): Set<string> {
    return new Set(this.plugin.settings.grids.map((grid) => grid.name));
  }

  private allGrids(): GridSpace[] {
    return orderedGrids(this.homeGrid(), this.plugin.settings.grids);
  }

  /** Falls back to home, so a stale saved name cannot leave the wall empty. */
  private activeGrid(): GridSpace {
    const name = this.plugin.settings.activeGrid;
    return this.allGrids().find((grid) => grid.name === name) ?? this.homeGrid();
  }

  private activate(name: string): void {
    this.noteMoved();
    this.showAll = false;
    if (this.plugin.settings.activeGrid === name) return;
    this.plugin.settings.activeGrid = name;

    // Selection, filter and camera all describe tiles that are about to be
    // replaced, so none of them carries over.
    this.grid?.clearSelection();
    this.filter = emptyFilter();
    this.openFolder = null;
    this.spaceBar?.setFolder(null);
    // Before the repaint, so the arriving wall is laid out to the grid's own
    // density rather than to the last one's and reflowed a frame later.
    this.applyLook();
    // replace, not add: departing tiles go straight back to the pool so the
    // arrivals can recycle them, and the camera is placed rather than tweened.
    // The arrivals still pop.
    this.refresh({ replace: true });
    this.grid?.resetView(false);
    this.spaceBar?.setActive(this.activeGrid());

    // Persisting which grid you are in is a disk write. Awaiting it before
    // repainting put a file system round trip in front of every switch, which
    // is most of what the first switch felt like.
    void this.plugin.saveSettings();
  }

  /**
   * The only place the plugin writes to a note it did not create, and it
   * writes exactly one key. processFrontMatter rewrites the frontmatter block
   * alone, so the clipped body is never touched.
   */
  /**
   * Writes one property of one clipping.
   *
   * Guarded by isEditable rather than trusted: the caller is UI, and the keys
   * the Web Clipper owns are a contract this plugin does not get to break.
   * Refusing here means a future caller cannot widen the licence by accident.
   *
   * `updated` is bumped alongside, because the vault's clipping rules list it among
   * the properties parsing maintains and every other tool there keeps it
   * current.
   */
  /**
   * One property across a selection, from what they held to what they hold
   * now, recorded so ⌘Z puts the old values back. Recorded before the writes
   * and the writes are not waited on, as the menus that call this expect.
   */
  private writeProperty(
    paths: string[],
    key: string,
    before: string[][],
    next: string[][],
    record = true
  ): void {
    paths.forEach((path, index) => {
      this.edited.set(this.editKey(path, key), next[index]);
      void this.setProperty(path, key, next[index]);
    });
    if (!record) return;
    const was = before.map((values) => [...values]);
    const now = next.map((values) => [...values]);
    this.remember({
      label: `Edit ${key}`,
      undo: async () => this.writeProperty(paths, key, now, was, false),
      redo: async () => this.writeProperty(paths, key, was, now, false),
    });
  }

  /** The cover a clipping was given by hand, or "" for none. */
  private coverOf(path: string): string {
    return this.plugin.index.get(path)?.cover ?? "";
  }

  /**
   * The picture a clipping shows, chosen by hand.
   *
   * Its own door rather than writeProperty's, for the same reason `grid` has
   * one in assign: `cover` is a pointer at a file, not a value picked from a
   * list, and isEditable refuses it precisely so the property menus cannot
   * offer it as one. What arrives here is a vault path or a URL a caller has
   * already made or found.
   *
   * Into `cover:` rather than into the note's body, because `cover:` is the
   * first thing pickCover looks at: a picture chosen by hand beats anything
   * the page offered, and it cannot be lost later to an archiver that
   * re-fetches the page's own preview.
   *
   * The wall is not rebuilt from here; the vault's modify event reaches the
   * index by the path every other edit uses, and the tile repaints because
   * its signature changed.
   */
  private async setCover(path: string, value: string, record = true): Promise<boolean> {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(path));
    if (!(file instanceof TFile)) return false;
    const before = this.coverOf(path);
    if (before === value) return true;

    try {
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        if (value) fm.cover = value;
        else delete fm.cover;
        fm.updated = todayISO();
      });
    } catch (error) {
      new Notice(`Library: could not set the cover (${String(error)})`);
      return false;
    }

    if (record) {
      this.remember({
        label: value ? "Set cover" : "Clear cover",
        undo: async () => void (await this.setCover(path, before, false)),
        redo: async () => void (await this.setCover(path, value, false)),
      });
    }

    // Read back at once rather than waiting for the vault's own modify
    // event: the repaint below needs the record to already carry the cover
    // that was just written, and that event arrives a tick later.
    await this.plugin.index.handleModify(file);

    // The wall is asked for this one card rather than left to that event's
    // refresh. The refresh does come, but it is held back while anything is
    // selected — and every way of setting a cover except the drop acts on a
    // selected card, so the picture appeared only once you clicked the wall
    // to deselect it.
    this.repaintTile(path);
    return true;
  }

  /**
   * Where cards were let go on the board, written into their notes.
   *
   * On the drop and not while the card moves: one write per card that moved,
   * of exactly the two position keys, through the same frontmatter door every
   * other per-note setting uses. `updated` is left as it was, because moving
   * a card around a board is not an edit to what the note says.
   *
   * A write that does not land hands its card back to the position its note
   * still holds, so the board never shows a place that is not saved.
   */
  private async placeOnBoard(moves: BoardMove[], record = true): Promise<void> {
    const wanted = moves.map((move) => ({ path: move.id, spot: move.spot, was: move.previous }));
    const failed = await this.writeBoardSpots(wanted.map((entry) => ({ path: entry.path, spot: entry.spot })));
    if (failed.length > 0) {
      this.grid?.forgetBoardMoves(failed);
      new Notice(
        failed.length === 1
          ? "Library: could not save that card's place"
          : `Library: could not save the place of ${failed.length} cards`
      );
    }
    const kept = wanted.filter((entry) => !failed.includes(entry.path));
    if (!record || kept.length === 0) return;
    const ids = kept.map((entry) => entry.path);
    this.remember({
      label: kept.length === 1 ? "Move card" : `Move ${kept.length} cards`,
      undo: async () => {
        this.grid?.forgetBoardMoves(ids);
        await this.writeBoardSpots(kept.map((entry) => ({ path: entry.path, spot: entry.was })));
        this.refresh({ immediate: true });
      },
      redo: async () => {
        this.grid?.forgetBoardMoves(ids);
        await this.writeBoardSpots(kept.map((entry) => ({ path: entry.path, spot: entry.spot })));
        this.refresh({ immediate: true });
      },
    });
  }

  /**
   * One frontmatter write per note, a spot or none. Returns the paths that
   * could not be written. The index is told at once rather than waiting for
   * the vault's own event, so the next layout already reads what was saved.
   */
  private async writeBoardSpots(
    entries: Array<{ path: string; spot: BoardSpot | null }>
  ): Promise<string[]> {
    const failed: string[] = [];
    for (const { path, spot } of entries) {
      const file = this.app.vault.getAbstractFileByPath(normalizePath(path));
      if (!(file instanceof TFile)) {
        failed.push(path);
        continue;
      }
      try {
        await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
          writeBoardSpot(fm, spot);
        });
        await this.plugin.index.handleModify(file);
      } catch {
        failed.push(path);
      }
    }
    return failed;
  }

  /**
   * Rebuilds one card from the record as it stands now and puts it on the
   * wall, leaving the filter, the order and the selection exactly as they
   * are. The index has the new frontmatter by the time this runs: the write
   * above went through the vault, and the record is re-read from it.
   */
  private repaintTile(path: string): void {
    const record = this.plugin.index.get(path);
    if (!record) return;
    const [model] = buildTiles([record], this.plugin.archiver.cache);
    if (model) this.grid?.replaceTile(path, model);
  }

  /**
   * A picture given to a clipping by hand: into the vault first, then
   * pointed at from the note.
   *
   * The same attachments folder and the same pasted- prefix every other
   * picture the plugin writes goes to, so sweep.ts can still prove it made
   * the file and clean it up when the clipping goes.
   *
   * A picture the wall paints only through a preview — a HEIC, which is
   * every photo an iPhone takes — has it made before the cover is written,
   * so the card repaints once, with the picture. When this device cannot
   * make one, "cover set" would be a card that did not change, and it is
   * told so instead.
   */
  private async setCoverFrom(path: string, blob: Blob): Promise<void> {
    if (!kindForMime(blob.type)) {
      new Notice("Library: that is not a picture or a video");
      return;
    }
    const attachment = await this.plugin.capture.saveAttachment(blob);
    if (!attachment) return;
    const outcome = await this.plugin.archiver.previewFile(attachment);
    if (!(await this.setCover(path, attachment))) return;
    const unshown = previewNotice(attachment, outcome);
    if (unshown) new Notice(unshown, 8000);
    else new Notice("Library: cover set");
  }

  /**
   * Asks the system for a file to use as the cover.
   *
   * The only one of the three ways in that a phone has: there is no
   * right-click to drag from and no second window to copy a picture out of,
   * so on a phone this row is the feature.
   *
   * The input is put in the document and taken out again: a detached one
   * opens the picker in Chromium but not reliably in a webview, and this
   * runs in both.
   */
  private chooseCover(path: string): void {
    const input = this.contentEl.createEl("input", { type: "file", cls: "goko-file-input" });
    input.accept = "image/*,video/*";
    input.addEventListener(
      "change",
      () => {
        const file = input.files?.[0];
        input.remove();
        if (file) void this.setCoverFrom(path, file);
      },
      { once: true }
    );
    // A cancelled picker fires nothing in older engines, so the element is
    // also dropped when focus comes back to the window.
    window.addEventListener("focus", () => window.setTimeout(() => input.remove(), 2000), {
      once: true,
    });
    input.click();
  }

  private async setProperty(path: string, key: string, values: string[]): Promise<void> {
    if (!isEditable(key, this.editPolicy())) {
      new Notice(`Library: ${key} belongs to the clipper and is not editable`);
      return;
    }

    const file = this.app.vault.getAbstractFileByPath(normalizePath(path));
    if (!(file instanceof TFile)) return;

    try {
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        // An emptied property is removed rather than written as an empty
        // list, so the note reads the way one that never had the key reads.
        if (values.length === 0) delete fm[key];
        else if (values.length === 1 && !Array.isArray(fm[key])) fm[key] = values[0];
        else fm[key] = values;
        fm.updated = todayISO();
      });
      // The tile's pills say what the note says, so they are redrawn the
      // moment the note says something else. Here rather than in the caller,
      // so a key the gate above refused, or a write that threw, never paints
      // a value the note does not have. The tile id is the note's path.
      this.grid?.setRecordProperty(path, key, values);
      await this.plugin.index.handleModify(file);
      this.refresh({ immediate: true });
    } catch (error) {
      new Notice(`Library: could not update ${key} (${String(error)})`);
      // The menu is showing a value the note does not have. Drop it so the
      // next rebuild tells the truth.
      this.edited.delete(this.editKey(path, key));
    }
    // The wall is not rebuilt from here. The vault's own modify event reaches
    // the index and the wall by the path every other edit uses, and forcing
    // it rebuilt the whole grid on every tick. Redrawing the one tile's pills
    // above is not that: no filter re-runs and nothing moves.
  }

  /**
   * The rows for editing one property of one clipping.
   *
   * Values come from the wall rather than from a fixed vocabulary, so the
   * menu offers what the vault already uses and spelling stays consistent
   * without anything having to enforce it.
   */
  private editKey(path: string, key: string): string {
    return `${path}\u0000${key}`;
  }

  /** What the menu should show as set: this session's edit if there is one,
      otherwise what the note actually says. */
  private heldValues(path: string, key: string): string[] {
    return (
      this.edited.get(this.editKey(path, key)) ??
      this.plugin.index.get(path)?.properties[key] ??
      []
    );
  }

  private vocabularyFor(key: string, holdings: string[][]): PropertyVocabulary {
    const cached = this.vocabularies.get(key);
    if (cached) return cached;
    const wall = propertyVocabulary(this.facets, key);
    // Held-first, decided here and then frozen with the rest of the order.
    // Re-deciding it per rebuild would send a row to the top of the list the
    // instant you ticked it, which is the reordering under the pointer this
    // cache exists to prevent.
    const fresh = { ...wall, values: heldFirst(wall.values, holdings) };
    this.vocabularies.set(key, fresh);
    return fresh;
  }

  private propertyMenu(paths: string[], key: string): MenuItem[] {
    const holdings = paths.map((path) => this.heldValues(path, key));
    // Folded in on every build rather than into the cache, so a value created
    // one row up has a row of its own on the rebuild that follows. The cache
    // holds the wall's vocabulary, which cannot know about it yet: the note is
    // still being written, and the refresh that would rescan it is held down
    // while this menu is up.
    const { values, single } = withHeldValues(this.vocabularyFor(key, holdings), holdings);

    // Recorded before the writes, and the writes are not waited on. The menu
    // rebuilds from the record on the same tick as the click; the notes
    // catch up on their own, one processFrontMatter each.
    const write = (next: string[][]): void => this.writeProperty(paths, key, holdings, next);

    const rows: MenuItem[] = values.map((entry) => {
      const holding = holdingAcross(holdings, entry.value);
      return {
        icon: "",
        label: entry.value,
        detail: String(entry.count),
        // A dash for "some of these": not a tick, since it is not set
        // everywhere, and not blank, since it is not absent either.
        detailIcon: holding === "all" ? "check" : holding === "some" ? "minus" : undefined,
        keepOpen: true,
        onSelect: () => write(toggleAcross(holdings, entry.value, single)),
      };
    });

    // Never offered against a value that is already on the list: that row is
    // sitting one line up, and creating it again would create nothing. Matches
    // how the sheet's own Create row decides.
    const known = (typed: string): boolean =>
      values.some((entry) => entry.value === typed);

    rows.push({
      // No icon, or this one row would reserve the gutter for the whole
      // panel: the panel drops it only when nothing in it has one. The rule
      // above already separates this row from the values.
      icon: "",
      label: "New value…",
      // Names what was typed, so a search that found nothing reads as an offer
      // to make it rather than as a dead end beside the word "No matches".
      labelFor: (typed) => {
        const wanted = typed.trim();
        return wanted && !known(wanted) ? `Create “${wanted}”` : "New value…";
      },
      // Survives typing, so a search that finds nothing still offers to add
      // what was typed rather than leaving a dead end.
      alwaysShow: true,
      // Stays up like the value rows, so the tick it just set can be seen. The
      // branch that hands off to the sheet closes the menu itself.
      keepOpen: true,
      clearsQuery: true,
      divider: rows.length > 0,
      onSelect: (typed) => {
        const wanted = typed.trim();
        // Nothing typed, or typed something that already exists: there is no
        // value to create here, so the fuller prompt takes over.
        if (!wanted || known(wanted)) {
          this.menu?.close();
          this.promptPropertyValue(paths, key, single, holdings);
          return;
        }

        // A new value is held by nothing yet, so this is always an add.
        write(toggleAcross(holdings, wanted, single));
      },
    });

    return rows;
  }

  private promptPropertyValue(
    paths: string[],
    key: string,
    single: boolean,
    holdings: string[][]
  ): void {
    const options = heldFirst(propertyVocabulary(this.facets, key).values, holdings);

    const apply = (value: string): void => {
      this.sheet?.close();
      // Chosen from a list of what to add, so it is an add for every clipping
      // in the selection, including any that already hold it.
      const next = holdings.map((held) => (single ? [value] : withValue(held, value)));
      this.writeProperty(paths, key, holdings, next);
    };

    const mark = (value: string): string | undefined => {
      const holding = holdingAcross(holdings, value);
      return holding === "all" ? "check" : holding === "some" ? "minus" : undefined;
    };

    this.sheet?.open({
      title: facetLabel(key),
      placeholder: `Add to ${facetLabel(key).toLowerCase()}…`,
      filters: true,
      hints: [
        ["↑↓", "navigate"],
        ["↵", "select"],
        ["esc", "close"],
      ],
      rows: (query) => {
        const rows: SheetRow[] = options.map((entry) => ({
          label: entry.value,
          detail: String(entry.count),
          detailIcon: mark(entry.value),
          onChoose: () => apply(entry.value),
        }));

        // Offered only when it is not already there, so the list never shows
        // Create beside the very value it would duplicate.
        const typed = query.trim();
        if (typed && !options.some((entry) => entry.value === typed)) {
          rows.push({
            label: `Create “${typed}”`,
            icon: "plus",
            alwaysShow: true,
            onChoose: () => apply(typed),
          });
        }
        return rows;
      },
    });
  }

  /**
   * Puts a clipping just made into the folder that was open for it, and
   * keeps the flight to it pointed at the note.
   *
   * Where folders on disk are the grids, filing it is a rename, and the
   * flight was armed for the path the note was created at. It looked for a
   * tile there until it gave up, while the card stood in the folder under
   * its new path and the camera stayed where it was.
   */
  private async fileCaptured(path: string, folder: string): Promise<void> {
    const { paths } = await this.assign([path], this.activeGrid().name, folder);
    const pending = this.pendingReveal;
    if (!pending || pending.path !== path || paths[0] === path) return;
    pending.path = paths[0];
    // The repaint the rename caused may already have looked for the old path
    // and found nothing; the next may be a long way off.
    this.flyToPending();
  }

  /**
   * Files clippings onto a grid, and into a folder on it when one is named.
   *
   * The two keys are written in one call so they can never disagree after a
   * move: a folder belongs to one grid, and moving to a grid without naming
   * a folder takes the clipping out of whichever folder it was in.
   */
  private async assign(paths: string[], target: string, folder = ""): Promise<MoveResult> {
    const result = await this.plugin.placement.move(paths, target, folder);
    for (const movedPath of result.paths) {
      const file = this.app.vault.getAbstractFileByPath(normalizePath(movedPath));
      if (file instanceof TFile) await this.plugin.index.handleModify(file);
    }
    return result;
  }

  /** Whether the vault's folder tree is what says where a clipping is filed. */
  private get byFolders(): boolean {
    return this.plugin.placement.byFolders;
  }

  /**
   * The layout this pane is in: a phone's, a tablet's or a desktop's.
   *
   * Read from the pane each time rather than remembered: a rail toggle, a
   * split, a rotation and a window drag all change it without telling the
   * wall, and every one of them lands here as a new width.
   */
  private currentTier(): LayoutTier {
    return paneTier(this.contentEl.getBoundingClientRect().width);
  }

  /**
   * Marks the view as the phone's shape or not, for the stylesheet.
   *
   * The phone's type scale and its 44pt controls are set on `body.is-mobile`,
   * which Obsidian also sets on an iPad and which no selector can narrow. The
   * three rules below that were a phone's alone read this instead; the rest
   * of that block is the touch scale a tablet wants as well.
   */
  private applyTier(paneWidth: number): void {
    this.contentEl.toggleClass("is-tier-phone", paneTier(paneWidth) === "phone");
    // A rotation or a split changes the tier mid-session, and the block is
    // what the tier decides: the panel moves between the row and the column
    // without anything else being asked.
    this.syncInlineInspector(paneWidth);
  }

  /**
   * Who draws the inspector on this pane: the table's row block, the wall's
   * joined-blob inline inspector (both on touch), or the side column.
   */
  private syncInlineInspector(paneWidth?: number): void {
    const width = paneWidth ?? this.contentEl.getBoundingClientRect().width;
    const touch = paneTier(width) !== "desktop";
    const inTable =
      !this.showingFromNotes &&
      this.plugin.settings.viewMode === "table" &&
      touch;
    const inWall =
      !this.showingFromNotes &&
      this.plugin.settings.viewMode === "wall" &&
      touch &&
      !this.sheetMode();
    this.tableView?.setInlineInspector(inTable ? this.paintInlineInspector : null);
    this.grid?.setWallInlineInspector(inWall ? this.paintInlineWallInspector : null, {
      isHidden: () => this.inspector?.isHidden ?? false,
      signature: (model) => this.inspector?.signatureFor(model) ?? "",
      notesOpen: (model) => Boolean(this.inspector?.notesOpenFor(model)),
      onRelease: (host) => this.inspector?.releaseInline(host),
      onActiveChanged: (active) => {
        if (this.plugin.settings.viewMode === "wall" && touch && !this.sheetMode()) {
          // The grid says the blob is gone from inside `applySelection`, before
          // `onSelectionChanged` has told the panel what is selected now. Left
          // like that, a closing blob hands the panel back its side column while
          // it still holds the one card that was open: the column opens, the
          // wall shrinks to make room and relayouts, and a frame later the
          // empty selection arrives and all of it is undone. The panel gets the
          // selection first, so the column has nothing to show and never opens.
          this.inspector?.show(this.inspectorSelection());
          this.inspector?.setInline(active);
        }
      },
    });
    const wallOwns = inWall && (this.grid?.hasWallInlineInspector ?? false);
    this.inspector?.setInline(inTable || wallOwns);
  }

  /**
   * What the wall's selection gives the panel. Never anything in Select mode:
   * clicking cards there is for picking, not inspecting. On a touch screen's wall a
   * touch selection is for picking too, which is the test the wall's blob
   * already uses to stay shut; without it the panel's column would open for
   * the one card left selected while the blob stays closed.
   */
  private inspectorSelection(): TileModel[] {
    if (this.grid?.isSelectionMode) return [];
    if (this.grid?.isPickingCards && this.wallBlobIsTheInspector()) return [];
    return this.grid?.selectedTiles() ?? [];
  }

  /** Whether this pane is a touch screen's wall, where the blob stands in for the panel. */
  private wallBlobIsTheInspector(): boolean {
    return (
      !this.showingFromNotes &&
      this.plugin.settings.viewMode === "wall" &&
      paneTier(this.contentEl.getBoundingClientRect().width) !== "desktop" &&
      !this.sheetMode()
    );
  }

  /** The table's block, drawn by the panel the column is drawn by. */
  private paintInlineInspector = (host: HTMLElement, model: TileModel): void => {
    this.inspector?.paintInline(host, model);
  };

  /** The touch wall's joined-blob block, drawn by the same Inspector. */
  private paintInlineWallInspector: WallInspectorPaint = (detailHost, notesHost, model, meta) =>
    this.inspector?.paintInlineWall(detailHost, notesHost, model, meta) ?? null;

  /**
   * The rail, redrawn for the wall as it now stands.
   *
   * Given the tiles the paint just built, so a smart view's count is the same
   * number the wall would show for it rather than a second reckoning of the
   * same rules.
   */
  private paintSidebar(tiles: TileModel[]): void {
    if (!this.sidebar) return;
    // While searching, every count is a count of matches, so the rail says
    // where in the library they are. Counted from tiles rather than records,
    // so a count never includes a card whose cover cannot be drawn. A phone
    // has no rail to show them on, and a tablet has the rail.
    const matched = this.search && this.currentTier() !== "phone" ? this.libraryMatchTiles() : null;
    const model = sidebarModel({
      records: matched ? matched.map((tile) => tile.record) : this.plugin.index.records(),
      grids: this.plugin.settings.grids,
      folders: this.plugin.settings.folders,
      home: this.homeGrid(),
      tiles: matched ?? tiles,
      // Typed from everything in scope, never from the matches alone.
      defs: this.allDefs(tiles),
    });
    this.sidebar.paint(
      model,
      this.activeGrid().name,
      this.openFolder,
      this.showAll,
      this.search !== null,
      {
        active: this.showingFromNotes,
        count: this.plugin.noteLinks.unsavedCount(
          this.plugin.settings.noteLinkFolders ?? [],
          this.plugin.settings.archivedNoteLinks ?? [],
          this.plugin.pendingNoteLinks
        ),
      }
    );
    const savedDefs = this.plugin.settings.savedFilters ?? [];
    const homeName = this.plugin.settings.homeGridName;
    const records = matched ? matched.map((tile) => tile.record) : this.plugin.index.records();
    this.sidebar.setSavedViews(
      savedDefs.map((sv) => ({
        id: sv.id,
        name: sv.name,
        // Over where the view opens, whatever place is on the wall now.
        count: this.recordsAt(this.placeOfView(sv), records).filter((record) =>
          matchesBasesFilter({ record }, sv.filter, homeName)
        ).length,
      })),
      this.activeSavedViewId
    );
  }

  /** Where a saved view opens, as the wall says it. */
  private placeOfView(view: SavedBasesView): WallPlace {
    const { grids, folders } = this.plugin.settings;
    const place = standingPlace(view, grids, folders);
    if (!place) return { all: true, grid: this.activeGrid().name, folder: null };
    return { all: false, grid: this.gridNameFor(place.grid), folder: place.folder || null };
  }

  /** The clippings a place holds, its folders' included, or its rules admit. */
  private recordsAt(place: WallPlace, records: ClippingRecord[]): ClippingRecord[] {
    if (place.all) return records;
    const grid = this.allGrids().find((candidate) => candidate.name === place.grid);
    if (grid?.rules && isSmartGrid(grid)) {
      const tiles = buildTiles(records, this.plugin.archiver.cache, this.unloadable);
      return smartMembers(tiles, grid.rules, this.allDefs(tiles)).map((tile) => tile.record);
    }
    const here = filterByGrid(
      records,
      place.grid,
      this.plugin.settings.homeGridName,
      this.registered()
    );
    return place.folder ? here.filter((record) => record.folder.trim() === place.folder) : here;
  }

  /** Has the views saved in a category follow it where a rename or a move took it. */
  private repointSavedViews(from: ViewPlace, to: ViewPlace): void {
    const settings = this.plugin.settings;
    settings.savedFilters = repointViews(settings.savedFilters ?? [], from, to);
  }

  /**
   * Has the tab and the view's header say getDisplayText again, when the
   * place it names has changed. Neither hook is in the API's typings:
   * updateHeader is how a leaf redraws its tab, and titleEl is the header's
   * own title, which that redraw leaves as it was. Where either is missing,
   * that title catches up the next time Obsidian draws it.
   */
  private paintHeader(): void {
    const title = this.getDisplayText();
    if (title === this.shownTitle) return;
    this.shownTitle = title;
    (this.leaf as WorkspaceLeaf & { updateHeader?: () => void }).updateHeader?.();
    (this as { titleEl?: HTMLElement }).titleEl?.setText(title);
  }

  /**
   * What an `@` or `#` token in the search field can name.
   *
   * Grids first, then the folders under them so a folder reads as belonging
   * to one, then every tag value the vault holds. Home is offered too: "the
   * things I have not filed" is as much a scope as any board.
   */
  private narrowTargets(): NarrowTarget[] {
    const settings = this.plugin.settings;
    const out: NarrowTarget[] = [
      {
        kind: "grid",
        value: settings.homeGridName,
        label: settings.homeGridName,
        icon: settings.homeGridIcon,
      },
    ];
    const foldersOf = (key: string, gridName: string, color?: string): void => {
      for (const folder of settings.folders) {
        if (folder.grid !== key) continue;
        out.push({
          kind: "folder",
          value: folder.name,
          grid: gridName,
          label: `${gridName} / ${folder.name}`,
          icon: folder.icon,
          color,
        });
      }
    };
    for (const grid of settings.grids) {
      out.push({
        kind: "grid",
        value: grid.name,
        label: grid.name,
        icon: grid.icon,
        color: gridColorVar(grid.color),
      });
      foldersOf(grid.name, grid.name, gridColorVar(grid.color));
    }
    // A folder on home carries the empty key, as `grid:` does.
    foldersOf("", settings.homeGridName);

    const tags = new Set<string>();
    for (const record of this.plugin.index.records()) {
      for (const key of TAG_PROPERTIES) {
        for (const value of record.properties[key] ?? []) {
          const clean = value.trim();
          if (clean) tags.add(clean);
        }
      }
    }
    for (const tag of [...tags].sort((a, b) => a.localeCompare(b))) {
      out.push({ kind: "tag", value: tag, label: tag });
    }
    return out;
  }

  /**
   * Every clipping in the vault, whichever grid it is filed on.
   *
   * Home was this until a grid became a folder, and then the clippings
   * folder became the inbox: "show me everything" needs its own way in.
   * Filing is off while it is showing — a card dropped here has nowhere to
   * land, since the wall is not a place.
   */
  private showLibrary(): void {
    const wasFromNotes = this.showingFromNotes;
    const wasSaved = Boolean(this.activeSavedViewId);
    this.showingFromNotes = false;
    this.activeSavedViewId = null;
    if (wasSaved) this.basesFilter = emptyBasesFilter();
    if (this.showAll && !wasFromNotes && !wasSaved) return;
    this.noteMoved();
    this.showAll = true;
    this.grid?.clearSelection();
    this.filter = emptyFilter();
    this.openFolder = null;
    this.spaceBar?.setFolder(null);
    this.refresh({ replace: true });
    this.grid?.resetView(false);
  }

  /** Switches to the virtual "From Notes" feed of external links pasted in daily notes. */
  showFromNotes(): void {
    this.showingFromNotes = true;
    this.activeSavedViewId = null;
    this.tableSelectedIds = [];
    this.inspector?.show([]);
    this.syncViewMode();
    this.tableView?.showNoteLinks(this.plugin.noteLinks.list());
    this.paintSidebar(this.paintedTiles);
    void this.plugin.noteLinks.ensureScanned().then((entries) => {
      if (this.showingFromNotes) this.tableView?.showNoteLinks(entries);
    });
  }

  /** Returns the currently selected clipping IDs in whichever view (Table or Wall) is active. */
  private activeSelectedIds(): string[] {
    if (this.showingFromNotes) return [];
    if (this.plugin.settings.viewMode === "table") return [...this.tableSelectedIds];
    return this.grid?.selectionKind() === "clippings" ? (this.grid?.selectedIds() ?? []) : [];
  }

  /** Opens the Bases Filter popover anchored to the toolbar Filter button. */
  openBasesFilter(): void {
    if (this.showingFromNotes) this.showLibrary();
    const btn = this.contentEl.querySelector<HTMLElement>(".hub-filter-btn");
    if (btn) {
      const r = btn.getBoundingClientRect();
      this.openFilter(r.left, r.bottom + 4, btn);
    } else {
      const r = this.contentEl.getBoundingClientRect();
      this.openFilter(Math.round(r.right - 560), Math.round(r.top + 88));
    }
  }

  /** Saves the active Bases filter group as a pinned sidebar view. */
  private async saveBasesFilterView(name: string, group: BasesFilterGroup): Promise<void> {
    const clean = name.trim();
    if (!clean) return;
    const saved: SavedBasesView = {
      id: `sv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      filter: {
        match: group.match,
        rules: group.rules.filter(isRuleActive).map((r) => ({ ...r })),
      },
    };
    if (!this.showAll) saved.place = { grid: this.gridKey(), folder: this.openFolder ?? "" };
    this.plugin.settings.savedFilters = [...(this.plugin.settings.savedFilters ?? []), saved];
    await this.plugin.saveSettings();
    this.activeSavedViewId = saved.id;
    this.paintSidebar(this.paintedTiles);
    this.applyFilter({ silent: true });
    new Notice(`Library: saved view "${clean}"`);
  }

  /** Updates an existing saved Bases filter view in place. */
  private async updateSavedFilterView(id: string, group: BasesFilterGroup): Promise<void> {
    const list = this.plugin.settings.savedFilters ?? [];
    const target = list.find((v) => v.id === id);
    if (!target) return;
    target.filter = {
      match: group.match,
      rules: group.rules.filter(isRuleActive).map((r) => ({ ...r })),
    };
    await this.plugin.saveSettings();
    this.paintSidebar(this.paintedTiles);
    new Notice(`Library: updated view "${target.name}"`);
  }

  /** Opens a saved view in the category it was made in, or across the whole Library. */
  private activateSavedView(id: string): void {
    const found = (this.plugin.settings.savedFilters ?? []).find((v) => v.id === id);
    if (!found) return;
    this.showingFromNotes = false;
    this.activeSavedViewId = found.id;
    this.basesFilter = {
      match: found.filter.match,
      rules: found.filter.rules.map((r) => ({ ...r })),
    };
    this.noteMoved();
    this.goTo(this.placeOfView(found), emptyFilter());
  }

  /** Native context menu for a saved Bases filter view in the left rail. */
  private openSavedViewMenu(id: string, x: number, y: number): void {
    const found = (this.plugin.settings.savedFilters ?? []).find((v) => v.id === id);
    if (!found) return;
    const menu = new Menu();
    menu.addItem((item) =>
      item
        .setTitle("Edit filter")
        .setIcon("funnel")
        .onClick(() => {
          this.activateSavedView(id);
          window.requestAnimationFrame(() => this.openBasesFilter());
        })
    );
    menu.addItem((item) =>
      item
        .setTitle("Rename view")
        .setIcon("pencil")
        .onClick(() => {
          new RenameTextModal(this.app, {
            title: "Rename saved view",
            initial: found.name,
            placeholder: "View name…",
            onSubmit: async (nextName) => {
              found.name = nextName;
              await this.plugin.saveSettings();
              this.paintSidebar(this.paintedTiles);
              this.applyFilter({ silent: true });
              new Notice(`Library: renamed view to "${nextName}"`);
            },
          }).open();
        })
    );
    menu.addItem((item) =>
      item
        .setTitle("Delete view")
        .setIcon("trash-2")
        .onClick(() => void this.removeSavedView(id))
    );
    menu.showAtPosition({ x, y });
  }

  /** Takes a saved view out of the list. Undo puts it back in its place there. */
  private async removeSavedView(id: string, record = true): Promise<void> {
    const views = this.plugin.settings.savedFilters ?? [];
    const index = views.findIndex((v) => v.id === id);
    if (index === -1) return;
    const removed = views[index];
    this.plugin.settings.savedFilters = views.filter((v) => v.id !== id);
    if (this.activeSavedViewId === id) {
      this.activeSavedViewId = null;
      this.basesFilter = emptyBasesFilter();
    }
    await this.plugin.saveSettings();
    this.refresh({ replace: true });
    if (!record) return;
    this.remember(
      {
        label: `Delete ${removed.name}`,
        undo: async () => {
          // Read afresh: a sync may have replaced the list since.
          const now = (this.plugin.settings.savedFilters ?? []).filter((v) => v.id !== id);
          now.splice(Math.min(index, now.length), 0, removed);
          this.plugin.settings.savedFilters = now;
          await this.plugin.saveSettings();
          this.refresh();
        },
        redo: () => this.removeSavedView(id, false),
      },
      `Library: deleted view "${removed.name}"`
    );
  }

  /** Quiet toolbar overflow menu surfacing Import, Export, Tag Manager, and Keyboard Shortcuts. */
  private openMoreMenu(x: number, y: number): void {
    const menu = new Menu();
    menu.addItem((item) =>
      item
        .setTitle("Import links…")
        .setIcon("download")
        .onClick(() => this.openBulkImport())
    );
    menu.addItem((item) =>
      item
        .setTitle("Export Library…")
        .setIcon("upload")
        .onClick(() => this.openBulkExport())
    );
    menu.addItem((item) =>
      item
        .setTitle("Manage tags…")
        .setIcon("tags")
        .onClick(() => this.openTagManager())
    );
    menu.addSeparator();
    menu.addItem((item) =>
      item
        .setTitle("Keyboard shortcuts")
        .setIcon("keyboard")
        .onClick(() => this.openShortcutsModal())
    );
    menu.showAtPosition({ x, y });
  }

  /** Opens the Library keyboard shortcuts cheat sheet modal. */
  openShortcutsModal(): void {
    new ShortcutsModal(this.app).open();
  }

  /** Opens the batch Tag modal for one or more clippings. */
  openBulkTagModal(ids: string[]): void {
    if (ids.length === 0) return;
    const heldCounts = new Map<string, { tag: string; count: number }>();
    for (const id of ids) {
      const rec = this.plugin.index.get(id);
      if (!rec) continue;
      const seenItem = new Set<string>();
      for (const raw of [...(rec.properties.tags ?? []), ...rec.categories]) {
        const clean = raw.trim().replace(/^#+/, "");
        if (!clean) continue;
        const lower = clean.toLowerCase();
        if (seenItem.has(lower)) continue;
        seenItem.add(lower);
        const prev = heldCounts.get(lower);
        if (prev) prev.count++;
        else heldCounts.set(lower, { tag: clean, count: 1 });
      }
    }
    const allTags = this.collectAllLibraryTags().map((t) => t.tag);
    new BulkTagModal(this.app, {
      itemCount: ids.length,
      heldTags: [...heldCounts.values()].sort((a, b) => b.count - a.count),
      allTags,
      onSubmit: (res) => void this.applyBulkTags(ids, res.add, res.remove),
    }).open();
  }

  private async applyBulkTags(
    ids: string[],
    toAdd: string[],
    toRemove: string[],
    record = true
  ): Promise<void> {
    if (toAdd.length === 0 && toRemove.length === 0) return;
    const removeSet = new Set(toRemove.map((t) => t.trim().replace(/^#+/, "").toLowerCase()));
    const before: KeysBefore[] = [];
    let updated = 0;
    for (const id of ids) {
      const file = this.app.vault.getAbstractFileByPath(id);
      if (!(file instanceof TFile)) continue;
      try {
        await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
          before.push({ path: id, values: { tags: fm.tags } });
          const cur: string[] = Array.isArray(fm.tags)
            ? fm.tags.map((v) => String(v).trim()).filter(Boolean)
            : typeof fm.tags === "string" && fm.tags.trim()
              ? [fm.tags.trim()]
              : [];
          const next = cur.filter(
            (t) => !removeSet.has(t.replace(/^#+/, "").toLowerCase())
          );
          const seen = new Set(next.map((t) => t.replace(/^#+/, "").toLowerCase()));
          for (const add of toAdd) {
            const clean = add.trim().replace(/^#+/, "");
            if (!clean || seen.has(clean.toLowerCase())) continue;
            seen.add(clean.toLowerCase());
            next.push(clean);
          }
          if (next.length > 0) fm.tags = next;
          else delete fm.tags;
        });
        updated++;
      } catch {
        // Ignore individual note write errors
      }
    }
    if (record && updated > 0) {
      const items = `${updated} ${updated === 1 ? "item" : "items"}`;
      this.remember(
        {
          label: `Tag ${items}`,
          undo: () => this.restoreKeys(before),
          redo: () => this.applyBulkTags(ids, toAdd, toRemove, false),
        },
        `Library: updated tags on ${items}`
      );
    }
  }

  /** Puts frontmatter back as it was read; a key that was not there goes. */
  private async restoreKeys(before: readonly KeysBefore[]): Promise<void> {
    for (const { path, values } of before) {
      const file = this.app.vault.getAbstractFileByPath(path);
      if (!(file instanceof TFile)) continue;
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        for (const [key, value] of Object.entries(values)) {
          if (value === undefined) delete fm[key];
          else fm[key] = value;
        }
      });
      await this.plugin.index.handleModify(file);
    }
    this.refresh({ immediate: true });
  }

  private collectAllLibraryTags(): Array<{ tag: string; count: number }> {
    const counts = new Map<string, { tag: string; count: number }>();
    for (const rec of this.plugin.index.records()) {
      const seenItem = new Set<string>();
      for (const raw of [...(rec.properties.tags ?? []), ...rec.categories]) {
        const clean = raw.trim().replace(/^#+/, "");
        if (!clean) continue;
        const lower = clean.toLowerCase();
        if (seenItem.has(lower)) continue;
        seenItem.add(lower);
        const cur = counts.get(lower);
        if (cur) cur.count++;
        else counts.set(lower, { tag: clean, count: 1 });
      }
    }
    return [...counts.values()].sort(
      (a, b) => b.count - a.count || a.tag.localeCompare(b.tag, undefined, { sensitivity: "base" })
    );
  }

  /** Opens the Tag Browser / Rename / Merge modal. */
  openTagManager(): void {
    this.tagManager = new TagManagerModal(this.app, {
      getTags: () => this.collectAllLibraryTags(),
      onFilterByTag: (tag) => {
        this.showingFromNotes = false;
        this.activeSavedViewId = null;
        this.showAll = true;
        this.openFolder = null;
        this.basesFilter = {
          match: "all",
          rules: [{ id: `bf-tag-${Date.now()}`, field: "tags", op: "contains", value: tag }],
        };
        this.refresh({ replace: true });
        this.grid?.resetView(false);
      },
      onRenameTag: (fromTag, toTag) => this.renameOrDeleteTagAcrossLibrary(fromTag, toTag),
      onDeleteTag: (tag) => this.renameOrDeleteTagAcrossLibrary(tag, null),
    });
    this.tagManager.open();
  }

  private async renameOrDeleteTagAcrossLibrary(
    fromTag: string,
    toTag: string | null,
    record = true
  ): Promise<number> {
    const fromLower = fromTag.trim().replace(/^#+/, "").toLowerCase();
    const toClean = toTag ? toTag.trim().replace(/^#+/, "") : null;
    let changed = 0;
    const before: KeysBefore[] = [];

    for (const rec of this.plugin.index.records()) {
      const allTags = [...(rec.properties.tags ?? []), ...rec.categories];
      const hasMatch = allTags.some(
        (t) => t.trim().replace(/^#+/, "").toLowerCase() === fromLower
      );
      if (!hasMatch) continue;
      const file = this.app.vault.getAbstractFileByPath(rec.path);
      if (!(file instanceof TFile)) continue;
      try {
        await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
          before.push({ path: rec.path, values: { tags: fm.tags, categories: fm.categories } });
          const rewriteKey = (key: string): void => {
            const raw = fm[key];
            if (!raw) return;
            const list: string[] = Array.isArray(raw)
              ? raw.map((v) => String(v).trim()).filter(Boolean)
              : typeof raw === "string"
                ? [raw.trim()].filter(Boolean)
                : [];
            const next: string[] = [];
            const seen = new Set<string>();
            for (const entry of list) {
              const clean = entry.replace(/^#+/, "");
              const lower = clean.toLowerCase();
              const replacement = lower === fromLower ? toClean : clean;
              if (!replacement) continue;
              const repLower = replacement.toLowerCase();
              if (seen.has(repLower)) continue;
              seen.add(repLower);
              next.push(replacement);
            }
            if (next.length > 0) fm[key] = next;
            else delete fm[key];
          };
          rewriteKey("tags");
          if (fm.categories) rewriteKey("categories");
        });
        await this.plugin.index.handleModify(file);
        changed++;
      } catch {
        // Ignore individual note write errors
      }
    }
    if (record && changed > 0) {
      const items = `${changed} ${changed === 1 ? "item" : "items"}`;
      this.remember(
        {
          label: toClean ? `Rename #${fromTag}` : `Remove #${fromTag}`,
          undo: async () => {
            await this.restoreKeys(before);
            this.tagManager?.refresh();
          },
          redo: async () => void (await this.renameOrDeleteTagAcrossLibrary(fromTag, toTag, false)),
        },
        toClean
          ? `Library: renamed #${fromTag} to #${toClean} on ${items}`
          : `Library: removed #${fromTag} from ${items}`
      );
    }
    return changed;
  }

  /** Opens the Bulk Import modal (URL lists, Bookmarks HTML, Pocket/Raindrop/Readwise CSV). */
  openBulkImport(): void {
    const existingKeys = new Set<string>();
    for (const rec of this.plugin.index.records()) {
      if (rec.source) existingKeys.add(canonicalLinkKey(rec.source));
    }
    new BulkImportModal(this.app, {
      destinations: this.plugin.destinations(),
      knownTags: this.plugin.knownTags(),
      existingUrlKeys: existingKeys,
      onImport: async ({ urls, grid, folder, tags, status }) => {
        new Notice(`Library: importing ${urls.length} ${urls.length === 1 ? "link" : "links"} in the background…`);
        let done = 0;
        for (const url of urls) {
          const ok = await this.plugin.assignUrlToCategory(url, grid, folder, true);
          if (ok) {
            done++;
            if (tags.length > 0 || status !== "none") {
              const key = canonicalLinkKey(url);
              const rec =
                this.plugin.index.bySource(url) ??
                this.plugin.index.records().find((r) => r.source && canonicalLinkKey(r.source) === key);
              if (rec) await this.plugin.stampClipping(rec.path, tags, status);
            }
          }
        }
        new Notice(`Library: imported ${done} of ${urls.length} links`);
      },
    }).open();
  }

  /** Opens the Bulk Export modal (Markdown, CSV, BibTeX, CSL JSON). */
  openBulkExport(): void {
    const selectedIds = new Set(this.activeSelectedIds());
    const allRecords = this.plugin.index.records();
    const viewRecords = this.tableModels.map((t) => t.record);
    const selectedRecords =
      selectedIds.size > 0
        ? allRecords.filter((r) => selectedIds.has(r.path))
        : [];
    const activeSaved = this.activeSavedViewId
      ? (this.plugin.settings.savedFilters ?? []).find((v) => v.id === this.activeSavedViewId)
      : undefined;
    const viewLabel = activeSaved
      ? activeSaved.name
      : this.showAll
        ? "Library"
        : this.openFolder
          ? `${this.activeGrid().name} / ${this.openFolder}`
          : this.activeGrid().name;

    new BulkExportModal(this.app, {
      selectedRecords,
      viewRecords,
      allRecords,
      viewLabel,
      homeGridName: this.plugin.settings.homeGridName,
      annotationStyle: this.plugin.settings.annotationExportStyle ?? "blockquote",
      onSaveToVault: async (filename, content) => {
        let target = filename;
        let n = 2;
        const dot = filename.lastIndexOf(".");
        const stem = dot > 0 ? filename.slice(0, dot) : filename;
        const ext = dot > 0 ? filename.slice(dot) : "";
        while (this.app.vault.getAbstractFileByPath(target)) {
          target = `${stem} ${n++}${ext}`;
        }
        const created = await this.app.vault.create(target, content);
        await this.app.workspace.getLeaf("tab").openFile(created);
        new Notice(`Library: exported to ${target}`);
      },
    }).open();
  }

  /** Copies all quotes & notes from the currently selected Library item as Markdown. */
  async copySelectedAnnotations(): Promise<void> {
    const ids = this.activeSelectedIds();
    if (ids.length === 0) {
      new Notice("Library: select an item first");
      return;
    }
    const rec = this.plugin.index.get(ids[0]);
    if (!rec) return;
    const quotes = rec.quoteEntries ?? (rec.quotes ?? []).map((text) => ({ text }));
    const notes = rec.itemNoteEntries ?? (rec.itemNotes ?? []).map((text) => ({ text }));
    if (quotes.length === 0 && notes.length === 0) {
      new Notice("Library: this item has no quotes or notes yet");
      return;
    }
    const md = formatItemAnnotationsMarkdown({
      title: rec.title || "Untitled",
      source: rec.source,
      quotes,
      notes,
      style: this.plugin.settings.annotationExportStyle ?? "blockquote",
    });
    await navigator.clipboard.writeText(md);
    new Notice("Library: copied quotes & notes as Markdown");
  }

  /** Applies configured status & item-icon colors as CSS variables on the view root. */
  applyStatusColors(): void {
    const vars = {
      ...buildStatusColorCssVars(
        this.plugin.settings.statusColorMode ?? "custom",
        this.plugin.settings.statusColors
      ),
      ...buildItemIconColorCssVars(
        this.plugin.settings.itemIconColorMode ?? "gray",
        this.plugin.settings.itemIconColors
      ),
    };
    for (const [k, v] of Object.entries(vars)) {
      this.contentEl.style.setProperty(k, v);
    }
  }

  /** Opens any clipping record directly (used by Quick-open command). */
  openRecordDirectly(record: ClippingRecord, external: boolean): void {
    const model =
      this.findModel(record.path) ??
      tilesForRecord(record, this.plugin.archiver.cache)[0];
    if (!model) return;
    void openHubItem(this.app, model, this.plugin.archiver.cache, {
      preferWebViewer: !external && this.plugin.settings.openWebInViewer,
      externalBrowser: external,
      readerModeDomains: this.plugin.settings.readerModeDomains ?? [],
      openLightbox: (tid) => this.openLightbox(tid),
    });
  }

  /**
   * Switches between Zotero compact Table mode, Goko Masonry Wall mode and
   * the freeform board, preserving active selection and Select mode.
   *
   * The wall and the board are one renderer drawing the same cards, so
   * moving between them keeps the selection where it is; only a move to or
   * from the table has to carry it across.
   *
   * From vault is a list of links and has no wall, so there the mode stays as
   * it is: switching it would have to leave From vault to show anything.
   */
  setViewMode(mode: ViewMode): void {
    if (this.showingFromNotes) return;
    const prevMode = this.plugin.settings.viewMode;
    const toWall = mode !== "table";
    const fromWall = prevMode !== "table";

    let carriedIds: string[] = [];
    let carriedSelectMode = false;
    if (toWall !== fromWall) {
      if (toWall) {
        carriedIds = [...this.tableSelectedIds];
        carriedSelectMode = this.tableView?.isSelecting ?? false;
      } else {
        carriedIds =
          this.grid?.selectionKind() === "clippings" ? (this.grid?.selectedIds() ?? []) : [];
        carriedSelectMode = (this.grid?.isSelectionMode ?? false) || carriedIds.length > 1;
      }
    }

    if (prevMode !== mode) {
      this.plugin.settings.viewMode = mode;
      void this.plugin.saveSettings();
    }

    if (!toWall && fromWall) {
      this.tableSelectedIds = carriedIds;
      this.tableView?.setSelectionMode(carriedSelectMode);
    }

    this.syncViewMode();
    this.refresh({ replace: true });

    if (toWall) {
      if (!fromWall) {
        this.grid?.setSelectionMode(carriedSelectMode);
        if (carriedIds.length > 0) {
          this.grid?.setSelectedIds(carriedIds);
        } else if (carriedSelectMode) {
          this.inspector?.show([]);
        }
        this.tableView?.setWallSelection(
          this.grid?.selectedIds().length ?? 0,
          this.shownTiles.length,
          carriedSelectMode
        );
      }
      this.grid?.relayout();
      window.requestAnimationFrame(() => this.grid?.relayout());
    }
  }

  /** Whether what is on screen can be shown as a wall as well as a table. */
  get canSwitchMode(): boolean {
    return !this.showingFromNotes;
  }

  toggleViewMode(): void {
    this.setViewMode(this.plugin.settings.viewMode === "table" ? "wall" : "table");
  }

  private openLightbox(id: string): void {
    if (!this.showingFromNotes && this.plugin.settings.viewMode !== "table") {
      this.grid?.openTile(id);
      return;
    }
    const model = this.findModel(id);
    if (!model) return;
    if (model.kind === "note") {
      this.openNote(model.id);
      return;
    }
    const box = this.contentEl.getBoundingClientRect();
    this.grid?.onOpenDetail(model, {
      rect: { x: box.left, y: box.top, w: box.width, h: box.height },
      at: { x: 0.5, y: 0.5 },
    });
  }

  /**
   * Whether the wall is drawn as a board: the board layout is chosen, and what
   * is on screen is one category's own cards. The library, a smart view and
   * From Notes gather cards from several categories, whose positions were
   * each made against a canvas of their own, so there they stay a wall.
   */
  private boardOn(): boolean {
    return (
      this.plugin.settings.viewMode === "board" &&
      !this.showingFromNotes &&
      !this.showAll &&
      !isSmartGrid(this.activeGrid())
    );
  }

  /** Whether one of Obsidian's own windows or menus is open over this pane. */
  private underObsidianOverlay(): boolean {
    return this.contentEl.doc.querySelector(".modal-container, .menu") !== null;
  }

  /** Whether the wall is on screen, in use, and has nothing open over it. */
  private wallTakesKeys(): boolean {
    if (this.showingFromNotes || this.plugin.settings.viewMode === "table") return false;
    if (
      this.detail?.isOpen ||
      this.palette?.isOpen ||
      this.sheet?.isOpen ||
      this.menu?.isOpen ||
      this.basesFilterPopover?.isOpen ||
      this.underObsidianOverlay()
    ) {
      return false;
    }
    return (
      this.contentEl.isShown() &&
      (this.app.workspace.getActiveViewOfType(GokoView) === this ||
        this.contentEl.contains(this.contentEl.doc.activeElement))
    );
  }

  private syncViewMode(): void {
    const tableActive = this.showingFromNotes || this.plugin.settings.viewMode === "table";
    this.contentEl.toggleClass("is-hub-table", tableActive);
    this.tableView?.setVisible(true);
    this.tableView?.setLayoutMode(tableActive ? "table" : this.plugin.settings.viewMode);
    this.tableView?.setWallAvailable(this.canSwitchMode);
    this.contentEl.toggleClass("is-board-mode", this.boardOn());
    this.syncInlineInspector();
  }

  /** Archives From Notes URLs so they leave the inbox count without modifying the source notes. */
  private async archiveNoteLinks(urls: string[], record = true): Promise<void> {
    const unique = [...new Set(urls.filter(Boolean))];
    if (unique.length === 0) return;
    const prev = this.plugin.settings.archivedNoteLinks ?? [];
    const next = archiveNoteLinkKeys(prev, unique);
    const added = next.length - prev.length;
    this.plugin.settings.archivedNoteLinks = next;
    await this.plugin.saveSettings();
    this.tableView?.clearNoteLinkSelection(true);
    this.tableView?.refreshNoteLinksView();
    this.paintSidebar(this.paintedTiles);
    if (added > 0) {
      const message =
        added === 1 ? "Library: archived 1 link" : `Library: archived ${added} links`;
      if (!record) new Notice(message);
      else {
        this.remember(
          {
            label: added === 1 ? "Archive link" : `Archive ${added} links`,
            undo: () => this.unarchiveNoteLinks(unique, false),
            redo: () => this.archiveNoteLinks(unique, false),
          },
          message
        );
      }
    }
  }

  /** Restores archived From Notes URLs back into the active From Notes feed. */
  private async unarchiveNoteLinks(urls: string[], record = true): Promise<void> {
    const unique = [...new Set(urls.filter(Boolean))];
    if (unique.length === 0) return;
    const prev = this.plugin.settings.archivedNoteLinks ?? [];
    const next = unarchiveNoteLinkKeys(prev, unique);
    const removed = prev.length - next.length;
    this.plugin.settings.archivedNoteLinks = next;
    await this.plugin.saveSettings();
    this.tableView?.clearNoteLinkSelection(true);
    this.tableView?.refreshNoteLinksView();
    this.paintSidebar(this.paintedTiles);
    if (removed > 0) {
      const message =
        removed === 1 ? "Library: restored 1 link" : `Library: restored ${removed} links`;
      if (!record) new Notice(message);
      else {
        this.remember(
          {
            label: removed === 1 ? "Restore link" : `Restore ${removed} links`,
            undo: () => this.archiveNoteLinks(unique, false),
            redo: () => this.unarchiveNoteLinks(unique, false),
          },
          message
        );
      }
    }
  }

  /** Refreshes From Notes table and sidebar badge after background filing changes. */
  refreshFromNotesState(): void {
    this.tableView?.refreshNoteLinksView();
    this.paintSidebar(this.paintedTiles);
  }

  /**
   * Optimistically removes From Notes URLs from the list immediately and queues
   * the actual clipping/category conversion in the background so the user can
   * keep organizing without waiting.
   */
  private async fileNoteLinksToCategory(
    urls: string[],
    gridName: string,
    folderName = ""
  ): Promise<void> {
    const unique = [...new Set(urls.filter(Boolean))];
    if (unique.length === 0) return;

    // Filing an archived link straight into a category also removes it from Archive.
    const prevArchived = this.plugin.settings.archivedNoteLinks ?? [];
    const nextArchived = unarchiveNoteLinkKeys(prevArchived, unique);
    if (nextArchived.length !== prevArchived.length) {
      this.plugin.settings.archivedNoteLinks = nextArchived;
      void this.plugin.saveSettings();
    }

    // Remove from From Notes instantly and run conversion in the background queue.
    this.plugin.enqueueNoteLinksToCategory(unique, gridName, folderName);
    this.tableView?.clearNoteLinkSelection(true);
    this.tableView?.refreshNoteLinksView();
    this.paintSidebar(this.paintedTiles);
  }

  /** Native category picker menu for filing one or more From Notes URLs directly. */
  private openAddNoteLinksCategoryMenu(urls: string[], x: number, y: number): void {
    const homeName = this.plugin.settings.homeGridName;
    const manualGrids = this.plugin.settings.grids.filter((g) => !isSmartGrid(g));
    const menu = new Menu();
    const addTarget = (
      gridName: string,
      gridKey: string,
      icon: string,
      color?: string
    ): void => {
      menu.addItem((s) => {
        s.setTitle(gridName)
          .setIcon(icon)
          .onClick(() => void this.fileNoteLinksToCategory(urls, gridName, ""));
        const tint = gridColorVar(color);
        if (tint) {
          const iconEl = (s as unknown as { iconEl?: HTMLElement }).iconEl;
          if (iconEl) iconEl.style.color = tint;
        }
      });
      const nested = orderFoldersTree(
        this.plugin.settings.folders
          .filter((f) => f.grid === gridKey)
          .map((folder) => ({ folder }))
      );
      for (const { folder } of nested) {
        const depth = folderDepth(folder.name);
        const indent = "\u00a0\u00a0".repeat(depth);
        menu.addItem((s) => {
          s.setTitle(`${indent}\u21b3 ${folderLeafName(folder.name)}`)
            .setIcon(folder.icon || "folder")
            .onClick(() => void this.fileNoteLinksToCategory(urls, gridName, folder.name));
          const tint = gridColorVar(folder.color) || gridColorVar(color);
          if (tint) {
            const iconEl = (s as unknown as { iconEl?: HTMLElement }).iconEl;
            if (iconEl) iconEl.style.color = tint;
          }
        });
      }
    };

    addTarget(homeName, "", this.plugin.settings.homeGridIcon || "inbox");
    for (const g of manualGrids) {
      addTarget(g.name, g.name, g.icon || "layout-grid", g.color);
    }
    menu.addSeparator();
    menu.addItem((s) =>
      s
        .setTitle("New category\u2026")
        .setIcon("plus")
        .onClick(() =>
          this.promptNewGrid((saved) => void this.fileNoteLinksToCategory(urls, saved.name, ""))
        )
    );
    menu.showAtPosition({ x, y });
  }

  /** Native Obsidian right-click Menu for single or multi-selected From Notes links. */
  private openNativeNoteLinksMenu(entries: NoteLinkEntry[], x: number, y: number): void {
    if (entries.length === 0) return;
    const single = entries.length === 1;
    const first = entries[0];
    const urls = entries.map((e) => e.url);
    const menu = new Menu();

    if (single) {
      menu.addItem((item) =>
        item
          .setTitle("Open in Obsidian")
          .setIcon("book-open")
          .onClick(() => {
            if (!this.plugin.settings.openWebInViewer) {
              openInDefaultBrowser(first.url);
              return;
            }
            void openInWebViewer(
              this.app,
              first.url,
              this.plugin.settings.readerModeDomains ?? []
            ).then((ok) => {
              if (!ok) openInDefaultBrowser(first.url);
            });
          })
      );

      menu.addItem((item) =>
        item
          .setTitle("Open in default browser")
          .setIcon("external-link")
          .onClick(() => openInDefaultBrowser(first.url))
      );

      const firstOcc = first.occurrences[0];
      if (firstOcc) {
        menu.addItem((item) =>
          item
            .setTitle(`Open source note (${firstOcc.noteTitle})`)
            .setIcon("file-text")
            .onClick(() => void openNoteAtLine(this.app, firstOcc.notePath, firstOcc.line))
        );
      }

      if (first.savedPath) {
        const savedPath = first.savedPath;
        menu.addItem((item) =>
          item
            .setTitle("View in Library")
            .setIcon(LIBRARY_ICON_ID)
            .onClick(() => {
              this.showingFromNotes = false;
              this.showAll = true;
              this.tableSelectedIds = [savedPath];
              this.refresh({ replace: true });
            })
        );
      }

      menu.addItem((item) =>
        item
          .setTitle("Copy URL")
          .setIcon("copy")
          .onClick(() => {
            void navigator.clipboard.writeText(first.url);
            new Notice("Library: URL copied");
          })
      );

      menu.addSeparator();
    }

    // Unified Add to category submenu: Inbox + all categories + nested subcategories + New category…
    const homeName = this.plugin.settings.homeGridName;
    const manualGrids = this.plugin.settings.grids.filter((g) => !isSmartGrid(g));
    menu.addItem((item) => {
      item
        .setTitle(single ? "Add to category" : `Add ${entries.length} links to category`)
        .setIcon("folder-input");
      const sub = (item as unknown as { setSubmenu?: () => Menu }).setSubmenu?.();
      const populate = (targetMenu: Menu): void => {
        const addTarget = (
          gridName: string,
          gridKey: string,
          icon: string,
          color?: string
        ): void => {
          targetMenu.addItem((s) => {
            s.setTitle(gridName)
              .setIcon(icon)
              .onClick(() => void this.fileNoteLinksToCategory(urls, gridName, ""));
            const tint = gridColorVar(color);
            if (tint) {
              const iconEl = (s as unknown as { iconEl?: HTMLElement }).iconEl;
              if (iconEl) iconEl.style.color = tint;
            }
          });
          const nested = orderFoldersTree(
            this.plugin.settings.folders
              .filter((f) => f.grid === gridKey)
              .map((folder) => ({ folder }))
          );
          for (const { folder } of nested) {
            const depth = folderDepth(folder.name);
            const indent = "\u00a0\u00a0".repeat(depth);
            targetMenu.addItem((s) => {
              s.setTitle(`${indent}\u21b3 ${folderLeafName(folder.name)}`)
                .setIcon(folder.icon || "folder")
                .onClick(() => void this.fileNoteLinksToCategory(urls, gridName, folder.name));
              const tint = gridColorVar(folder.color) || gridColorVar(color);
              if (tint) {
                const iconEl = (s as unknown as { iconEl?: HTMLElement }).iconEl;
                if (iconEl) iconEl.style.color = tint;
              }
            });
          }
        };

        addTarget(homeName, "", this.plugin.settings.homeGridIcon || "inbox");
        for (const g of manualGrids) {
          addTarget(g.name, g.name, g.icon || "layout-grid", g.color);
        }
        targetMenu.addSeparator();
        targetMenu.addItem((s) =>
          s
            .setTitle("New category\u2026")
            .setIcon("plus")
            .onClick(() =>
              this.promptNewGrid((saved) => void this.fileNoteLinksToCategory(urls, saved.name, ""))
            )
        );
      };

      if (sub) {
        populate(sub);
      } else {
        item.onClick(() => {
          const fallback = new Menu();
          populate(fallback);
          fallback.showAtPosition({ x, y });
        });
      }
    });

    const inArchive = this.tableView?.isViewingArchivedNotes ?? false;
    menu.addSeparator();
    if (inArchive) {
      menu.addItem((item) =>
        item
          .setTitle(single ? "Restore to From vault" : `Restore ${entries.length} links`)
          .setIcon("rotate-ccw")
          .onClick(() => void this.unarchiveNoteLinks(urls))
      );
    } else {
      menu.addItem((item) =>
        item
          .setTitle(single ? "Archive" : `Archive ${entries.length} links`)
          .setIcon("trash-2")
          .onClick(() => void this.archiveNoteLinks(urls))
      );
    }

    if (!single) {
      menu.addSeparator();
      menu.addItem((item) =>
        item
          .setTitle(`Copy ${entries.length} URLs`)
          .setIcon("copy")
          .onClick(() => {
            void navigator.clipboard.writeText(urls.join("\n"));
            new Notice(`Library: copied ${entries.length} URLs`);
          })
      );
      menu.addItem((item) =>
        item
          .setTitle("Clear selection")
          .setIcon("x")
          .onClick(() => this.tableView?.clearNoteLinkSelection())
      );
    }

    menu.showAtPosition({ x, y });
  }

  /** Native Obsidian right-click Menu for single or multi-selected table rows. */
  private openNativeRowMenu(ids: string[], x: number, y: number): void {
    const models = ids
      .map((id) => this.findModel(id))
      .filter((m): m is TileModel => m !== null);
    if (models.length === 0) return;

    const validIds = models.map((m) => m.id);
    const single = models.length === 1;
    const first = models[0];
    const rec = first.record;
    const menu = new Menu();

    if (single) {
      menu.addItem((item) =>
        item
          .setTitle("Read in Obsidian")
          .setIcon("book-open")
          .onClick(() => {
            void openHubItem(this.app, first, this.plugin.archiver.cache, {
              preferWebViewer: this.plugin.settings.openWebInViewer,
              readerModeDomains: this.plugin.settings.readerModeDomains ?? [],
              openLightbox: (tid) => this.openLightbox(tid),
            });
          })
      );

      menu.addItem((item) =>
        item
          .setTitle("Open clipped note")
          .setIcon("file-text")
          .onClick(() => this.openNote(first.id))
      );

      const pictures = this.inVault(first)
        ? 0
        : savedPictures(first, tilesForRecord(rec, this.plugin.archiver.cache));
      if (pictures > 0) {
        menu.addItem((item) =>
          item
            .setTitle(picturesLabel(pictures))
            .setIcon("image")
            .onClick(() => this.openLightbox(first.id))
        );
      }

      if (rec.source) {
        menu.addItem((item) =>
          item
            .setTitle("Open in default browser")
            .setIcon("external-link")
            .onClick(() => openInDefaultBrowser(rec.source))
        );
        const host = domainOf(rec.source);
        if (host) {
          const opted = (this.plugin.settings.readerModeDomains ?? []).includes(host);
          menu.addItem((item) =>
            item
              .setTitle(`Always use Reader Mode for ${host}`)
              .setIcon("glasses")
              .setChecked(opted)
              .onClick(() => this.toggleReaderModeDomain(host))
          );
        }
        const hasOffline =
          (rec.properties.offline ?? []).includes("true") || rec.excerpt.length >= 400;
        if (hasOffline) {
          menu.addItem((item) =>
            item
              .setTitle("Read offline copy")
              .setIcon("book-open")
              .onClick(() => this.openNote(first.id))
          );
          menu.addItem((item) =>
            item
              .setTitle("Refresh offline copy")
              .setIcon("refresh-cw")
              .onClick(() => void this.plugin.saveOfflineCopy(first.id))
          );
        } else {
          menu.addItem((item) =>
            item
              .setTitle("Save offline copy")
              .setIcon("download")
              .onClick(() => void this.plugin.saveOfflineCopy(first.id))
          );
        }
      }

      menu.addSeparator();
    } else {
      menu.addItem((item) => {
        item.setTitle(`${validIds.length} items selected`).setDisabled(true);
        (item as unknown as { setIsLabel?: (v: boolean) => void }).setIsLabel?.(true);
      });
      menu.addSeparator();
    }

    // Status choices (works for 1 or N items)
    const statusSet = new Set(models.map((m) => readStatus(m.record, m.kind, m.isDocument)));
    const sharedStatus = statusSet.size === 1 ? [...statusSet][0] : null;
    const statuses: Array<{ id: ReadingStatus; label: string; icon: string }> = [
      { id: "unread", label: "Unread", icon: "circle" },
      { id: "reading", label: "Reading", icon: "clock" },
      { id: "seen", label: "Seen", icon: "eye" },
      { id: "done", label: "Done", icon: "check-circle" },
      { id: "reference", label: "Reference", icon: "bookmark" },
    ];
    menu.addItem((item) => {
      item.setTitle("Status").setIcon("check-square");
      const sub = (item as unknown as { setSubmenu?: () => Menu }).setSubmenu?.();
      if (sub) {
        for (const st of statuses) {
          sub.addItem((s) =>
            s
              .setTitle(st.label)
              .setIcon(st.icon)
              .setChecked(sharedStatus === st.id)
              .onClick(() => {
                if (sharedStatus === st.id) {
                  void this.setReadingStateBatch(validIds, "none", 0);
                  return;
                }
                const pct =
                  st.id === "done"
                    ? 100
                    : st.id === "unread" || st.id === "seen" || st.id === "reference"
                      ? 0
                      : undefined;
                void this.setReadingStateBatch(validIds, st.id, pct);
              })
          );
        }
        sub.addSeparator();
        sub.addItem((s) =>
          s
            .setTitle("Clear status")
            .setIcon("x")
            .setChecked(sharedStatus === "none")
            .onClick(() => void this.setReadingStateBatch(validIds, "none", 0))
        );
      } else {
        const nextSt = sharedStatus === "done" ? "none" : "done";
        item.onClick(() => void this.setReadingStateBatch(validIds, nextSt));
      }
    });

    // Unified Move to menu: Inbox + all categories and nested subcategories in one tree
    const homeName = this.plugin.settings.homeGridName;
    const manualGrids = this.plugin.settings.grids.filter((g) => !isSmartGrid(g));
    const placeSet = new Set(
      models.map((m) => `${m.record.grid || homeName}::${m.record.folder || ""}`)
    );
    const sharedPlace = placeSet.size === 1 ? [...placeSet][0] : null;
    menu.addItem((item) => {
      item.setTitle("Move to").setIcon("folder-input");
      const sub = (item as unknown as { setSubmenu?: () => Menu }).setSubmenu?.();
      if (sub) {
        const addTarget = (
          gridName: string,
          gridKey: string,
          icon: string,
          color?: string
        ): void => {
          sub.addItem((s) => {
            s.setTitle(gridName)
              .setIcon(icon)
              .setChecked(sharedPlace === `${gridName}::`)
              .onClick(() => void this.moveTo(validIds, gridName, ""));
            const tint = gridColorVar(color);
            if (tint) {
              const iconEl = (s as unknown as { iconEl?: HTMLElement }).iconEl;
              if (iconEl) iconEl.style.color = tint;
            }
          });
          const nested = orderFoldersTree(
            this.plugin.settings.folders
              .filter((f) => f.grid === gridKey)
              .map((folder) => ({ folder }))
          );
          for (const { folder } of nested) {
            const depth = folderDepth(folder.name);
            const indent = "\u00a0\u00a0".repeat(depth);
            sub.addItem((s) => {
              s.setTitle(`${indent}\u21b3 ${folderLeafName(folder.name)}`)
                .setIcon(folder.icon || "folder")
                .setChecked(sharedPlace === `${gridName}::${folder.name}`)
                .onClick(() => void this.moveTo(validIds, gridName, folder.name));
              const tint = gridColorVar(folder.color) || gridColorVar(color);
              if (tint) {
                const iconEl = (s as unknown as { iconEl?: HTMLElement }).iconEl;
                if (iconEl) iconEl.style.color = tint;
              }
            });
          }
        };

        addTarget(homeName, "", this.plugin.settings.homeGridIcon || "inbox");
        for (const g of manualGrids) {
          addTarget(g.name, g.name, g.icon || "layout-grid", g.color);
        }
        sub.addSeparator();
        sub.addItem((s) =>
          s
            .setTitle("New category\u2026")
            .setIcon("plus")
            .onClick(() => this.promptNewGrid((saved) => void this.moveTo(validIds, saved.name)))
        );
      } else {
        item.onClick(() => this.showNativeMenu(this.gridMoveRows(validIds), x, y));
      }
    });

    menu.addItem((item) =>
      item
        .setTitle("Edit properties")
        .setIcon("pencil")
        .onClick(() => this.openNativePropertiesModal(validIds))
    );

    if (!single) {
      const hosts = [...new Set(models.map((m) => domainOf(m.record.source)).filter(Boolean))];
      if (hosts.length === 1) {
        const host = hosts[0];
        const opted = (this.plugin.settings.readerModeDomains ?? []).includes(host);
        menu.addItem((item) =>
          item
            .setTitle(`Always use Reader Mode for ${host}`)
            .setIcon("glasses")
            .setChecked(opted)
            .onClick(() => this.toggleReaderModeDomain(host))
        );
      }
    }

    menu.addSeparator();

    const urls = models.map((m) => m.record.source).filter(Boolean);
    if (urls.length > 0) {
      menu.addItem((item) =>
        item
          .setTitle(urls.length === 1 ? "Copy URL" : `Copy ${urls.length} URLs`)
          .setIcon("link")
          .onClick(() => {
            void navigator.clipboard.writeText(urls.join("\n"));
            new Notice(urls.length === 1 ? "Copied URL" : `Copied ${urls.length} URLs`);
          })
      );
    }

    menu.addItem((item) =>
      item
        .setTitle(single ? "Copy note path" : `Copy ${validIds.length} note paths`)
        .setIcon("copy")
        .onClick(() => void this.copyPaths(validIds))
    );

    if (single && first.filePath && !first.remote) {
      menu.addItem((item) =>
        item
          .setTitle(systemAvailable() ? "Show in Finder" : "Open file")
          .setIcon("folder-open")
          .onClick(() => this.revealFirstFile(first.id))
      );
    }

    menu.addSeparator();

    menu.addItem((item) => {
      item
        .setTitle(single ? "Delete" : `Delete ${validIds.length} items`)
        .setIcon("trash-2")
        .onClick(() => this.confirmDelete(validIds));
      (item as unknown as { dom?: HTMLElement }).dom?.addClass("is-warning");
    });

    menu.showAtPosition({ x, y });
  }

  private toggleReaderModeDomain(host: string): void {
    const list = new Set(this.plugin.settings.readerModeDomains ?? []);
    const opted = list.has(host);
    if (opted) list.delete(host);
    else list.add(host);
    this.plugin.settings.readerModeDomains = [...list].sort();
    void this.plugin.saveSettings();
    new Notice(opted ? `Reader Mode off for ${host}` : `Reader Mode enabled for ${host}`);
  }

  private listVaultScanFolders(): string[] {
    const clip = normalizePath(this.plugin.settings.clippingsFolder).replace(/\/+$/, "");
    const att = normalizePath(this.plugin.settings.attachmentFolder).replace(/\/+$/, "");
    const out: string[] = [];
    for (const entry of this.app.vault.getAllLoadedFiles()) {
      if (!(entry instanceof TFolder) || !entry.path || entry.path === "/") continue;
      const p = entry.path;
      if (clip && (p === clip || p.startsWith(`${clip}/`))) continue;
      if (att && (p === att || p.startsWith(`${att}/`))) continue;
      out.push(p);
    }
    return out.sort((a, b) => a.localeCompare(b));
  }

  private findModel(id: string): TileModel | null {
    return (
      this.tableModels.find((m) => m.id === id) ??
      this.shownTiles.find((m) => m.id === id) ??
      this.paintedTiles.find((m) => m.id === id) ??
      null
    );
  }

  /**
   * Renames one item. Recorded for Cmd-Z and not announced, the same as its
   * status: the change is in front of whoever made it.
   */
  private async setTitle(id: string, title: string, record = true): Promise<void> {
    const clean = title.trim();
    if (!clean) return;
    const file = this.app.vault.getAbstractFileByPath(normalizePath(id));
    if (!(file instanceof TFile)) return;
    const before: KeysBefore[] = [];
    try {
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        before.push({ path: file.path, values: { title: fm.title, updated: fm.updated } });
        fm.title = clean;
        fm.updated = todayISO();
      });
      await this.plugin.index.handleModify(file);
      this.refresh({ immediate: true });
    } catch {
      new Notice("Library: could not update title");
      return;
    }
    if (!record) return;
    this.remember({
      label: `Rename to ${clean}`,
      undo: () => this.restoreKeys(before),
      redo: () => this.setTitle(id, clean, false),
    });
  }

  /** Deletes a note or a quote of a card; `remove` returns what puts it back. */
  private async removeAnnotation(
    kind: "note" | "quote",
    remove: () => Promise<(() => Promise<unknown>) | null>
  ): Promise<void> {
    let putBack = await remove();
    if (!putBack) return;
    this.remember(
      {
        label: `Delete ${kind}`,
        undo: async () => {
          await putBack?.();
        },
        redo: async () => {
          putBack = await remove();
        },
      },
      `Library: deleted 1 ${kind}`
    );
  }

  private openNativePropertiesModal(ids: string[], focusKey: string | null = null): void {
    const models = ids
      .map((id) => this.findModel(id))
      .filter((m): m is TileModel => m !== null);
    if (models.length === 0) return;

    const policy = this.editPolicy();
    const keys = [
      ...new Set([
        "tags",
        ...this.plugin.settings.cardProperties,
        ...this.plugin.settings.filterProperties,
      ]),
    ].filter(
      (k) =>
        k !== "categories" &&
        k !== NOTE_KEY &&
        k !== "title" &&
        k !== "source" &&
        k !== "created" &&
        isEditable(k, policy)
    );

    const allRecords = this.plugin.index.records();
    const specs: PropertySpec[] = keys.map((key) => {
      const counts = new Map<string, number>();
      for (const rec of allRecords) {
        for (const v of rec.properties[key] ?? []) {
          counts.set(v, (counts.get(v) ?? 0) + 1);
        }
      }
      // A tag belongs to the whole vault, so every note's are offered.
      if (key === "tags") {
        for (const [tag, count] of this.plugin.vaultTags()) {
          counts.set(tag, Math.max(count, counts.get(tag) ?? 0));
        }
      }
      const known = [...counts].map(([value, count]) => ({ value, count }));
      return { key, label: facetLabel(key), known };
    });

    new EditPropertiesModal(this.app, models, specs, focusKey, (result) =>
      this.applyPropertiesModalResult(models, result)
    ).open();
  }

  private async applyPropertiesModalResult(
    models: TileModel[],
    result: PropertiesModalResult,
    record = true
  ): Promise<void> {
    const touched = [
      "title",
      "source",
      NOTE_KEY,
      "updated",
      ...Object.keys(result.replaced ?? {}),
      ...Object.keys(result.delta ?? {}),
    ];
    const before: KeysBefore[] = [];
    const keep = (path: string, fm: Record<string, unknown>): void => {
      before.push({ path, values: Object.fromEntries(touched.map((key) => [key, fm[key]])) });
    };
    const entry: HistoryEntry = {
      label: "Edit properties",
      undo: () => this.restoreKeys(before),
      redo: () => this.applyPropertiesModalResult(models, result, false),
    };

    if (models.length === 1) {
      const id = models[0].id;
      const file = this.app.vault.getAbstractFileByPath(normalizePath(id));
      if (!(file instanceof TFile)) return;
      try {
        await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
          keep(file.path, fm);
          if (result.title !== undefined) fm.title = result.title;
          if (result.source !== undefined) {
            if (result.source) fm.source = result.source;
            else delete fm.source;
          }
          if (result.note !== undefined) {
            if (result.note) fm[NOTE_KEY] = result.note;
            else delete fm[NOTE_KEY];
          }
          if (result.replaced) {
            for (const [key, values] of Object.entries(result.replaced)) {
              if (values.length === 0) delete fm[key];
              else if (values.length === 1 && !Array.isArray(fm[key]) && key !== "categories" && key !== "tags") {
                fm[key] = values[0];
              } else {
                fm[key] = values;
              }
            }
          }
          fm.updated = todayISO();
        });
        await this.plugin.index.handleModify(file);
        this.refresh({ immediate: true });
      } catch {
        new Notice("Library: could not save properties");
        return;
      }
      if (record) this.remember(entry);
      return;
    }

    if (!result.delta || Object.keys(result.delta).length === 0) return;
    let updated = 0;
    for (const model of models) {
      const file = this.app.vault.getAbstractFileByPath(normalizePath(model.id));
      if (!(file instanceof TFile)) continue;
      try {
        await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
          keep(file.path, fm);
          for (const [key, change] of Object.entries(result.delta ?? {})) {
            const raw = fm[key];
            const current = new Set<string>(
              Array.isArray(raw)
                ? raw.map((x) => String(x)).filter(Boolean)
                : typeof raw === "string" && raw.trim()
                  ? [raw.trim()]
                  : []
            );
            for (const v of change.add) current.add(v);
            for (const v of change.remove) current.delete(v);
            const next = [...current];
            if (next.length === 0) delete fm[key];
            else fm[key] = next;
          }
          fm.updated = todayISO();
        });
        await this.plugin.index.handleModify(file);
        updated++;
      } catch {
        // continue with remaining items
      }
    }
    if (updated > 0) {
      this.refresh({ immediate: true });
      if (record) this.remember(entry, `Library: updated properties on ${updated} items`);
    }
  }

  private async setReadingState(
    id: string,
    status: ReadingStatus,
    progress?: number
  ): Promise<void> {
    await this.setReadingStateBatch([id], status, progress);
  }

  private async setReadingStateBatch(
    ids: string[],
    status: ReadingStatus,
    progress?: number,
    record = true
  ): Promise<void> {
    const before: Array<{ id: string; status: ReadingStatus; progress: number }> = [];
    for (const id of ids) {
      const rec = this.plugin.index.get(id);
      if (rec) {
        const st = readStatus(rec);
        before.push({ id, status: st, progress: readProgress(rec, st) });
      }
    }

    const applyOne = async (
      id: string,
      st: ReadingStatus,
      pct?: number
    ): Promise<boolean> => {
      const file = this.app.vault.getAbstractFileByPath(normalizePath(id));
      if (!(file instanceof TFile)) return false;
      try {
        await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
          if (st === "none") {
            delete fm.status;
            delete fm.progress;
            return;
          }
          fm.status = st;
          if (st === "seen" || st === "reference") {
            delete fm.progress;
          } else if (pct !== undefined) {
            fm.progress = Math.max(0, Math.min(100, Math.round(pct)));
          } else if (st === "done") {
            fm.progress = 100;
          } else if (st === "unread") {
            fm.progress = 0;
          }
        });
        await this.plugin.index.handleModify(file);
        return true;
      } catch {
        return false;
      }
    };

    let updated = 0;
    for (const id of ids) {
      if (await applyOne(id, status, progress)) updated++;
    }
    if (updated > 0) {
      this.refresh({ immediate: true });
      const message = ids.length > 1 ? `Library: updated ${updated} items to ${status}` : undefined;
      if (!record || before.length === 0) {
        if (message) new Notice(message);
      } else {
        this.remember(
          {
            label: `Set status to ${status}`,
            undo: async () => {
              for (const prev of before) await applyOne(prev.id, prev.status, prev.progress);
              this.refresh({ immediate: true });
            },
            redo: async () => {
              await this.setReadingStateBatch(ids, status, progress, false);
            },
          },
          message
        );
      }
    } else if (ids.length > 0) {
      new Notice("Library: could not update reading status");
    }
  }

  private persistSidebarMode(mode: SidebarMode): void {
    this.plugin.settings.sidebarMode = mode;
    this.plugin.settings.sidebarHidden = mode === "collapsed";
    this.tableView?.setSidebarMode(mode);
    void this.plugin.saveSettings();
  }

  /** Cycles the left sidebar (desktop: Expanded → Icons only → Collapsed; mobile/narrow: slide-over drawer). */
  cycleSidebarMode(): void {
    if (!this.sidebar) return;
    if (this.sidebar.isDrawerMode) {
      this.sidebar.toggleDrawer();
      return;
    }
    const next = nextSidebarMode(this.sidebar.currentMode);
    this.sidebar.setMode(next);
    this.persistSidebarMode(next);
  }

  private toggleSidebar(): void {
    this.cycleSidebarMode();
  }

  /**
   * Whether a picked card opens as a sheet over the wall rather than being
   * described in the side panel. A desktop's choice: a phone's panel is
   * already a sheet along the bottom.
   */
  private sheetMode(): boolean {
    return false;
  }

  private sheetHost: HTMLElement | null = null;
  private sheetPanel: HTMLElement | null = null;
  private sheetBackdrop: HTMLElement | null = null;

  /**
   * The sheet a card opens in when details are set to open as one: a panel
   * that slides up from the bottom and stops short of the top, so a band of
   * the wall stays in sight above it, with the close in that band. The
   * detail view draws inside the panel exactly as it draws over the wall.
   */
  private buildSheet(): void {
    const host = this.contentEl.createDiv({ cls: "goko-cardsheet" });
    const backdrop = host.createDiv({ cls: "goko-cardsheet-backdrop" });
    backdrop.onclick = () => this.detail?.close();
    const close = host.createEl("button", { cls: "goko-cardsheet-close" });
    setIcon(close, "x");
    attachTip(close, "Close", "\u238b");
    close.onclick = () => this.detail?.close();
    this.sheetPanel = host.createDiv({ cls: "goko-cardsheet-panel" });
    this.sheetHost = host;
    this.sheetBackdrop = backdrop;
  }

  private showSheet(): void {
    const host = this.sheetHost;
    const panel = this.sheetPanel;
    if (!host || !panel) return;
    host.addClass("is-open");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rise = panel.animate([{ transform: "translateY(100%)" }, { transform: "translateY(0)" }], {
      duration: reduce ? 0 : 340,
      easing: "cubic-bezier(0.32, 0.72, 0, 1)",
    });
    this.sheetBackdrop?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduce ? 0 : 240 });
    // The details were laid out while the panel was still below the pane,
    // and the zoom works from where the picture is on screen, so they are
    // measured again once it has arrived.
    rise.onfinish = () => this.detail?.relayout();
  }

  private hideSheet(done: () => void): void {
    const host = this.sheetHost;
    const panel = this.sheetPanel;
    if (!host || !panel) {
      done();
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fall = panel.animate([{ transform: "translateY(0)" }, { transform: "translateY(100%)" }], {
      duration: reduce ? 0 : 260,
      easing: "cubic-bezier(0.4, 0, 1, 1)",
      fill: "forwards",
    });
    this.sheetBackdrop?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduce ? 0 : 240, fill: "forwards" });
    const finish = (): void => {
      host.removeClass("is-open");
      fall.cancel();
      this.sheetBackdrop?.getAnimations().forEach((animation) => animation.cancel());
      done();
    };
    fall.onfinish = finish;
    fall.oncancel = () => undefined;
  }

  /**
   * The whole picture to the clipboard, as a PNG, which is the one image
   * format every clipboard takes: a JPEG or a WebP is decoded and drawn out
   * again rather than handed over in a form the thing pasted into may not
   * read. From the archived file where there is one, and from its address
   * when the clipping has not been archived yet.
   */
  private async copyImage(model: TileModel): Promise<void> {
    try {
      let blob: Blob;
      if (model.remote) {
        const response = await requestUrl({ url: model.filePath, method: "GET" });
        blob = new Blob([response.arrayBuffer]);
      } else {
        const data = await this.app.vault.adapter.readBinary(normalizePath(model.filePath));
        blob = new Blob([data], { type: mimeForPath(model.filePath) ?? "" });
      }
      const still = await renderStill(blob);
      if (!still) throw new Error("the picture could not be read");
      // Electron's own clipboard on a desktop, which takes the picture as
      // it is. The web clipboard asks for the window to have focus and for
      // permission, and a menu row clicked a moment after the window came
      // forward can have neither. A phone has only the web one.
      const electron = nodeRequire("electron") as {
        clipboard?: { writeImage: (image: unknown) => void };
        nativeImage?: { createFromBuffer: (buffer: Uint8Array) => { isEmpty: () => boolean } };
      } | null;
      const native = electron?.nativeImage?.createFromBuffer(new Uint8Array(still.data));
      if (electron?.clipboard && native && !native.isEmpty()) {
        electron.clipboard.writeImage(native);
      } else {
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": new Blob([still.data], { type: "image/png" }) }),
        ]);
      }
      new Notice("Library: image copied");
    } catch (error) {
      new Notice(`Library: could not copy the image (${error instanceof Error ? error.message : String(error)})`);
    }
  }

  /** What a right click on the picture in the full screen offers. */
  private openMediaMenu(model: TileModel, x: number, y: number): void {
    const items: MenuItem[] = [];
    if (model.kind === "image") {
      items.push({ icon: "clipboard-copy", label: "Copy image", detail: "\u2318C", onSelect: () => void this.copyImage(model) });
    }
    const selected = this.grid?.isSelected(model.id) ?? false;
    items.push({
      icon: "check-circle",
      label: selected ? "Deselect" : "Select",
      detail: "Space",
      onSelect: () => {
        this.grid?.toggleSelected(model.id);
        this.detail?.refreshMeta(model);
      },
    });
    this.showNativeMenu(items, x, y);
  }

  private toggleInspector(): void {
    if (!this.inspector) return;
    const hidden = !this.inspector.isHidden;
    this.inspector.setHidden(hidden);
    this.plugin.settings.inspectorHidden = hidden;
    this.grid?.refreshWallInspector();
    void this.plugin.saveSettings();
    // Hidden is hidden in the table as well: the block is the same panel.
    this.syncInlineInspector();
  }

  /**
   * What a clipping's archived media weighs, or zero when it is still
   * someone else's URL. Keyed by file first: a note that names the file it
   * was archived to is the common case, and the URL key only answers for one
   * the archiver has not been round to yet.
   */
  private bytesOf(model: TileModel): number {
    const cache = this.plugin.archiver.cache;
    const entry = cache.byFile(model.filePath) ?? cache.get(model.filePath);
    return entry?.bytes ?? 0;
  }

  /**
   * A grid's own menu, from a right click on its row in the rail: name and
   * icon, colour, description, order, delete. The manager's list of actions
   * for that grid, opened where the grid is rather than in another corner.
   */
  /**
   * A grid's menu in the rail, at the pointer: every change to a grid made
   * where the grid is, the name in its row, the icon and the description in
   * a panel beside it, the colour in a submenu. The grid sheet in the middle
   * of the window is left for a phone, which has no rail to do it in.
   */
  /** Renders any MenuItem[] tree using Obsidian's native Menu (zero dark dim, native submenus). */
  private showNativeMenu(
    items: MenuItem[],
    x: number,
    y: number,
    onDismiss?: () => void
  ): void {
    let picked = false;
    const populate = (menu: Menu, list: MenuItem[]): void => {
      list.forEach((entry, idx) => {
        if ((entry.divider || entry.heading) && idx > 0) menu.addSeparator();
        menu.addItem((item) => {
          const title =
            entry.detail && entry.detailIcon !== "check"
              ? `${entry.label} (${entry.detail})`
              : entry.label;
          item.setTitle(title);
          if (entry.icon) item.setIcon(entry.icon);
          if (entry.disabled) item.setDisabled(true);
          if (entry.detailIcon === "check") item.setChecked(true);
          const itemInternal = item as unknown as {
            dom?: HTMLElement;
            iconEl?: HTMLElement;
            setSubmenu?: () => Menu;
          };
          if (entry.destructive) {
            itemInternal.dom?.addClass("is-warning");
          }
          if (entry.tint && itemInternal.iconEl) {
            itemInternal.iconEl.style.color = entry.tint;
            const svg = itemInternal.iconEl.querySelector("svg");
            if (svg && entry.icon === "circle") svg.style.fill = entry.tint;
          }
          if (entry.submenu && entry.submenu.length > 0) {
            const sub = itemInternal.setSubmenu?.();
            if (sub) populate(sub, entry.submenu);
          } else if (entry.onSelect) {
            item.onClick(() => {
              picked = true;
              void entry.onSelect?.("");
            });
          }
        });
      });
    };
    const menu = new Menu();
    populate(menu, items);
    if (onDismiss) {
      menu.onHide(() => {
        if (!picked) onDismiss();
      });
    }
    menu.showAtPosition({ x, y });
  }

  private openRailGridMenu(name: string, x: number, y: number): void {
    const settings = this.plugin.settings;
    const home = name === settings.homeGridName;
    const grid = home ? this.homeGrid() : settings.grids.find((entry) => entry.name === name);
    if (!grid) return;
    const smart = isSmartGrid(grid);
    const gridKey = home ? "" : name;

    const items: MenuItem[] = [
      { icon: "arrow-right", label: "Open", onSelect: () => this.openGridFromRail(name) },
    ];
    if (!smart) {
      items.push({
        icon: "folder-plus",
        label: "New subcategory\u2026",
        divider: true,
        onSelect: () => this.openNestedCategoryModal(gridKey, ""),
      });
    }
    if (!home && !smart) {
      const targets = this.demoteTargetRows(name);
      items.push({
        icon: "folder-input",
        label: "Nest inside\u2026",
        disabled: targets.length === 0,
        submenu: targets.length > 0 ? targets : undefined,
      });
    }
    items.push(
      ...this.gridEditItems(name).map((item, i) => (i === 0 ? { ...item, divider: true } : item))
    );
    if (!smart) {
      items.push({
        icon: "scissors",
        label: "Export Web Clipper template",
        divider: true,
        onSelect: () => this.plugin.exportWebClipperTemplate(home ? undefined : { grid: name }),
      });
    }
    if (!home) {
      items.push({
        icon: "trash-2",
        label: smart ? "Delete view" : "Delete category",
        divider: true,
        destructive: true,
        onSelect: () => this.confirmDeleteGrid(name),
      });
    }
    this.showNativeMenu(items, x, y);
  }

  /**
   * The changes to a grid that are made where the grid is: its name in its
   * row, its icon and description in a panel beside the row, its colour in a
   * submenu. Where the rail is not showing, on a phone or in a pane too
   * narrow for it, the name and the panels fall back to the grid's sheet.
   */
  private gridEditItems(name: string): MenuItem[] {
    const settings = this.plugin.settings;
    const home = name === settings.homeGridName;
    const grid = home ? this.homeGrid() : settings.grids.find((entry) => entry.name === name);
    if (!grid) return [];
    const doc = this.contentEl.doc;
    const beside = (): DOMRect | null => this.sidebar?.rowRect(name) ?? null;
    const save = (next: GridSpace): Promise<void> => this.renameGridDef(name, next);

    const items: MenuItem[] = [
      {
        icon: "pencil",
        label: "Rename",
        onSelect: () => {
          if (!this.sidebar?.rename(name, null, (next) => this.renameGridTo(grid, next))) this.manageGrid(name);
        },
      },
      {
        icon: grid.icon || "layout-grid",
        label: "Icon",
        onSelect: () => {
          const rect = beside();
          if (!rect) return this.manageGrid(name);
          openIconPopover(doc, rect, grid.icon, (icon) => void save({ ...grid, icon }));
        },
      },
    ];
    if (home) return items;

    const colours: MenuItem[] = [
      {
        icon: "circle-off",
        label: "None",
        detailIcon: grid.color ? undefined : "check",
        onSelect: () => {
          const next: GridSpace = { ...grid };
          delete next.color;
          void save(next);
        },
      },
      ...GRID_COLORS.map((color) => ({
        icon: "circle",
        label: color.charAt(0).toUpperCase() + color.slice(1),
        tint: gridColorVar(color),
        detailIcon: grid.color === color ? "check" : undefined,
        onSelect: () => void save({ ...grid, color }),
      })),
      {
        icon: "pipette",
        label: "Custom color\u2026",
        divider: true,
        onSelect: () => this.openCategoryModal(grid),
      },
    ];
    items.push({ icon: "palette", label: "Color", submenu: colours });
    items.push({
      icon: "bookmark",
      label: "Mark new items as Reference",
      detailIcon: grid.autoReference ? "check" : undefined,
      onSelect: () => {
        const next: GridSpace = { ...grid };
        if (next.autoReference) delete next.autoReference;
        else next.autoReference = true;
        void save(next);
      },
    });
    items.push({
      icon: "sliders-horizontal",
      label: "Edit category\u2026",
      onSelect: () => this.openCategoryModal(grid),
    });
    items.push({
      icon: "text",
      label: "Description",
      detail: grid.description ? undefined : "none",
      onSelect: () => {
        const rect = beside();
        if (!rect) return this.manageGrid(name);
        openTextPopover(doc, rect, {
          value: grid.description ?? "",
          placeholder: "What this category is for",
          maxLength: MAX_GRID_DESCRIPTION,
          onSave: (value) => {
            const next: GridSpace = { ...grid };
            if (value) next.description = value;
            else delete next.description;
            void save(next);
          },
        });
      },
    });
    // A view's rules are a form of their own, which stays in the sheet.
    if (isSmartGrid(grid)) {
      items.push({ icon: "filter", label: "Edit rules", onSelect: () => this.manageGrid(name) });
    }
    return items;
  }

  /** A nested category's menu in the rail, at the pointer (unified with top-level categories). */
  private openRailFolderMenu(gridKey: string, folder: string, x: number, y: number): void {
    const settings = this.plugin.settings;
    const entry = settings.folders.find((f) => f.grid === gridKey && f.name === folder);
    if (!entry) return;
    const gridName = this.gridNameFor(gridKey);
    const save = (next: FolderSpace): Promise<void> => this.renameFolderDef(entry.name, next);

    const nestTargets: MenuItem[] = [
      {
        icon: "arrow-up-left",
        label: "Top level",
        onSelect: () => void this.promoteNestedCategory(entry),
      },
      ...this.nestedMoveTargetRows(entry).map((row, idx) =>
        idx === 0 ? { ...row, divider: true } : row
      ),
    ];

    const colours: MenuItem[] = [
      {
        icon: "circle-off",
        label: "Inherit parent",
        detailIcon: entry.color ? undefined : "check",
        onSelect: () => {
          const next: FolderSpace = { ...entry };
          delete next.color;
          void save(next);
        },
      },
      ...GRID_COLORS.map((color) => ({
        icon: "circle",
        label: color.charAt(0).toUpperCase() + color.slice(1),
        tint: gridColorVar(color),
        detailIcon: entry.color === color ? "check" : undefined,
        onSelect: () => void save({ ...entry, color }),
      })),
      {
        icon: "pipette",
        label: "Custom color\u2026",
        divider: true,
        onSelect: () => this.openNestedCategoryModal(gridKey, folderParentPath(entry.name), entry),
      },
    ];

    const items: MenuItem[] = [
      {
        icon: "arrow-right",
        label: "Open",
        onSelect: () => {
          this.openGridFromRail(gridName);
          this.enterFolder(folder);
        },
      },
      {
        icon: "folder-plus",
        label: "New subcategory\u2026",
        divider: true,
        onSelect: () => this.openNestedCategoryModal(gridKey, entry.name),
      },
      {
        icon: "folder-input",
        label: "Nest inside\u2026",
        submenu: nestTargets,
      },
      {
        icon: "pencil",
        label: "Rename",
        divider: true,
        onSelect: () => this.renameFolderInRail(entry),
      },
      {
        icon: "bookmark",
        label: "Mark new items as Reference",
        detailIcon: entry.autoReference ? "check" : undefined,
        onSelect: () => {
          const next: FolderSpace = { ...entry };
          if (next.autoReference) delete next.autoReference;
          else next.autoReference = true;
          void save(next);
        },
      },
      {
        icon: "sliders-horizontal",
        label: "Edit subcategory\u2026",
        onSelect: () => this.openNestedCategoryModal(gridKey, folderParentPath(entry.name), entry),
      },
      {
        icon: "palette",
        label: "Color",
        submenu: colours,
      },
      {
        icon: "scissors",
        label: "Export Web Clipper template",
        divider: true,
        onSelect: () =>
          this.plugin.exportWebClipperTemplate({
            grid: gridKey || undefined,
            folder: entry.name,
          }),
      },
      {
        icon: "trash-2",
        label: "Delete subcategory",
        divider: true,
        destructive: true,
        onSelect: () => this.confirmRemoveFolders([entry]),
      },
    ];
    this.showNativeMenu(items, x, y);
  }

  /** Opens the native CategoryModal to create or edit a nested category inside `gridKey` / `parentPath`. */
  private openNestedCategoryModal(
    gridKey: string,
    parentPath: string,
    existing?: FolderSpace
  ): void {
    const existingNames = this.plugin.settings.folders
      .filter((f) => f.grid === gridKey)
      .map((f) => f.name);
    const seed: GridSpace | undefined = existing
      ? {
          name: folderLeafName(existing.name),
          icon: existing.icon || "folder",
          color: existing.color,
          autoReference: existing.autoReference,
          defaultTags: existing.defaultTags,
        }
      : undefined;

    new CategoryModal(this.app, {
      knownTags: this.plugin.knownTags(),
      existing: seed,
      validateName: (raw) => {
        const clean = raw.trim();
        if (!clean) return "A category needs a name";
        if (clean.includes("/")) return "Category names cannot contain /";
        const fullPath = parentPath ? `${parentPath}/${clean}` : clean;
        return (
          validateFolderName(fullPath, existingNames, existing?.name) ??
          (this.byFolders ? validatePathName(clean, [], "category name") : null)
        );
      },
      onSubmit: async (saved) => {
        const fullPath = parentPath ? `${parentPath}/${saved.name}` : saved.name;
        if (existing) {
          const next: FolderSpace = {
            ...existing,
            name: fullPath,
            icon: saved.icon || "folder",
          };
          if (saved.color) next.color = saved.color;
          else delete next.color;
          if (saved.autoReference) next.autoReference = true;
          else delete next.autoReference;
          if (saved.defaultTags && saved.defaultTags.length > 0) next.defaultTags = saved.defaultTags;
          else delete next.defaultTags;
          await this.renameFolderDef(existing.name, next);
        } else {
          const created: FolderSpace = {
            name: fullPath,
            icon: saved.icon || "folder",
            grid: gridKey,
            width: 1,
          };
          if (saved.color) created.color = saved.color;
          if (saved.autoReference) created.autoReference = true;
          if (saved.defaultTags && saved.defaultTags.length > 0) created.defaultTags = saved.defaultTags;
          await this.createFolderDef(created);
          this.sidebar?.expand(this.gridNameFor(gridKey));
        }
        this.refresh();
      },
    }).open();
  }

  /** Builds target choices for nesting an existing nested category under another category or nested category. */
  private nestedMoveTargetRows(entry: FolderSpace): MenuItem[] {
    const home = this.plugin.settings.homeGridName;
    const { manual } = groupedGrids(this.allGrids());
    const rows: MenuItem[] = [];
    const selfPrefix = `${entry.name}/`;
    const currentParent = folderParentPath(entry.name);

    for (const { grid } of manual) {
      const targetKey = grid.name === home ? "" : grid.name;
      const isCurrentParent = targetKey === entry.grid && currentParent === "";
      rows.push({
        icon: grid.icon || "layout-grid",
        label: grid.name,
        tint: gridColorVar(grid.color),
        disabled: isCurrentParent,
        onSelect: () => void this.reparentNestedCategory(entry, targetKey, ""),
      });
      const nested = orderFoldersTree(
        this.plugin.settings.folders
          .filter((f) => f.grid === targetKey)
          .map((folder) => ({ folder }))
      );
      for (const { folder } of nested) {
        if (
          targetKey === entry.grid &&
          (folder.name === entry.name || folder.name.startsWith(selfPrefix))
        ) {
          continue;
        }
        const depth = folderDepth(folder.name);
        const indent = "\u00a0\u00a0".repeat(depth);
        rows.push({
          icon: folder.icon || "folder",
          label: `${indent}\u21b3 ${folderLeafName(folder.name)}`,
          tint: gridColorVar(folder.color) || gridColorVar(grid.color),
          disabled: targetKey === entry.grid && folder.name === currentParent,
          onSelect: () => void this.reparentNestedCategory(entry, targetKey, folder.name),
        });
      }
    }
    return rows;
  }

  /** Promotes a nested category (and any descendants) to a top-level category. */
  private async promoteNestedCategory(entry: FolderSpace): Promise<void> {
    const leaf = folderLeafName(entry.name);
    const oldGridKey = entry.grid;
    const oldPrefix = `${entry.name}/`;
    const descendants = this.plugin.settings.folders.filter(
      (f) => f.grid === oldGridKey && f.name.startsWith(oldPrefix)
    );
    if (descendants.length === 0 && !entry.name.includes("/")) {
      await this.promoteFolder(entry.grid, entry.name);
      return;
    }

    const settings = this.plugin.settings;
    const reason = validateGridName(
      leaf,
      settings.grids.map((g) => g.name),
      settings.homeGridName
    );
    if (reason) {
      new Notice(`Library: ${reason}`);
      return;
    }

    const newGrid: GridSpace = { name: leaf, icon: entry.icon || "folder" };
    if (entry.color) newGrid.color = entry.color;
    settings.grids.push(newGrid);

    const movedPaths: Array<{ from: string; to: string }> = [];
    for (const child of descendants) {
      const prev = child.name;
      const nextName = prev.slice(oldPrefix.length);
      child.grid = leaf;
      child.name = nextName;
      movedPaths.push({ from: prev, to: nextName });
    }
    const idx = settings.folders.indexOf(entry);
    if (idx !== -1) settings.folders.splice(idx, 1);
    this.repointSavedViews({ grid: oldGridKey, folder: entry.name }, { grid: leaf, folder: "" });

    await this.plugin.saveSettings();

    const oldGridName = this.gridNameFor(oldGridKey);
    const directMembers = this.membersIn(oldGridName, entry.name);
    if (directMembers.length > 0) await this.assign(directMembers, leaf, "");
    for (const pair of movedPaths) {
      const m = this.membersIn(oldGridName, pair.from);
      if (m.length > 0) await this.assign(m, leaf, pair.to);
    }

    if (this.openFolder === entry.name) {
      this.openFolder = null;
      this.activate(leaf);
    } else {
      this.refresh();
    }
    new Notice(`Moved ${leaf} to top level`);
  }

  /** Moves/nests a nested category (and any descendants) under `targetGridKey` / `targetParentPath`. */
  private async reparentNestedCategory(
    entry: FolderSpace,
    targetGridKey: string,
    targetParentPath: string
  ): Promise<void> {
    const leaf = folderLeafName(entry.name);
    const nextPath = targetParentPath ? `${targetParentPath}/${leaf}` : leaf;
    const oldGridKey = entry.grid;
    const oldPath = entry.name;
    if (oldGridKey === targetGridKey && oldPath === nextPath) return;

    const existing = this.plugin.settings.folders
      .filter((f) => f.grid === targetGridKey && !(oldGridKey === targetGridKey && f.name === oldPath))
      .map((f) => f.name);
    const reason = validateFolderName(nextPath, existing);
    if (reason) {
      new Notice(`Library: ${reason}`);
      return;
    }

    const oldPrefix = `${oldPath}/`;
    const descendants = this.plugin.settings.folders.filter(
      (f) => f.grid === oldGridKey && f.name.startsWith(oldPrefix)
    );
    const pairs: Array<{ from: string; to: string }> = [{ from: oldPath, to: nextPath }];

    entry.grid = targetGridKey;
    entry.name = nextPath;
    for (const child of descendants) {
      const from = child.name;
      const to = `${nextPath}/${from.slice(oldPrefix.length)}`;
      child.grid = targetGridKey;
      child.name = to;
      pairs.push({ from, to });
    }
    this.repointSavedViews(
      { grid: oldGridKey, folder: oldPath },
      { grid: targetGridKey, folder: nextPath }
    );

    await this.plugin.saveSettings();

    const oldGridName = this.gridNameFor(oldGridKey);
    const targetGridName = this.gridNameFor(targetGridKey);
    for (const pair of pairs) {
      const members = this.membersIn(oldGridName, pair.from);
      if (members.length > 0) await this.assign(members, targetGridName, pair.to);
    }

    if (this.openFolder === oldPath) {
      this.openFolder = nextPath;
      this.spaceBar?.setFolder(nextPath);
    }
    this.sidebar?.expand(targetGridName);
    this.refresh();
    const destLabel = targetParentPath ? `${targetGridName} / ${targetParentPath}` : targetGridName;
    new Notice(`Nested ${leaf} inside ${destLabel}`);
  }

  /** Clipping paths currently filed under exact (gridName, folderPath). */
  private membersIn(gridName: string, folderPath: string): string[] {
    const home = this.plugin.settings.homeGridName;
    return this.plugin.index
      .records()
      .filter((rec) => (rec.grid || home) === gridName && rec.folder === folderPath)
      .map((rec) => rec.path);
  }

  /** The wall onto a grid chosen in the rail, as a click on its row does. */
  private openGridFromRail(name: string): void {
    this.showAll = false;
    this.activate(name);
    if (this.openFolder) this.leaveFolder();
  }

  /**
   * A grid renamed from its row. The same checks the grid editor makes,
   * said in a notice; false keeps the field open to fix the name.
   */
  private async renameGridTo(grid: GridSpace, next: string): Promise<boolean> {
    const settings = this.plugin.settings;
    const others = settings.grids.map((g) => g.name).filter((n) => n !== grid.name);
    const isHome = grid.name === settings.homeGridName;
    const reason =
      validateGridName(next, others, isHome ? "" : settings.homeGridName, grid.name) ??
      (this.byFolders && !isSmartGrid(grid) && !isHome ? validatePathName(next, [], "category name") : null);
    if (reason) {
      new Notice(`Library: ${reason}`);
      return false;
    }
    await this.renameGridDef(grid.name, { ...grid, name: next.trim() });
    return true;
  }

  /** A nested category renamed from its row; preserves any parent path prefix. */
  private async renameFolderTo(folder: FolderSpace, next: string): Promise<boolean> {
    const clean = next.trim();
    if (clean.includes("/")) {
      new Notice("Library: category names cannot contain /");
      return false;
    }
    const parent = folderParentPath(folder.name);
    const fullNext = parent ? `${parent}/${clean}` : clean;
    const others = this.plugin.settings.folders
      .filter((f) => f.grid === folder.grid && f.name !== folder.name)
      .map((f) => f.name);
    const reason =
      validateFolderName(fullNext, others, folder.name) ??
      (this.byFolders ? validatePathName(clean, [], "category name") : null);
    if (reason) {
      new Notice(`Library: ${reason}`);
      return false;
    }
    await this.renameFolderDef(folder.name, { ...folder, name: fullNext });
    return true;
  }

  /** A grid made from the rail's New grid field, plain until its menu says otherwise. */
  private async createGridNamed(name: string): Promise<boolean> {
    const settings = this.plugin.settings;
    const reason =
      validateGridName(name, settings.grids.map((g) => g.name), settings.homeGridName) ??
      (this.byFolders ? validatePathName(name, [], "category name") : null);
    if (reason) {
      new Notice(`Library: ${reason}`);
      return false;
    }
    await this.createGridDef({ name: name.trim(), icon: GRID_ICONS[0] });
    return true;
  }

  private manageGrid(name: string): void {
    if (!this.sheet) return;
    const grid = this.plugin.settings.grids.find((entry) => entry.name === name);
    if (!grid) return;
    openGridActions(this.sheet, this.gridsController(), grid, () => this.refresh());
  }

  /**
   * Asks which grid a shared clip goes to, then files it there.
   *
   * Home and the manual grids only: a smart grid cannot be filed into
   * (fileableGrid), so offering it would be a row that lands somewhere else.
   * Dismissing the menu files to home rather than dropping the share: the
   * link was sent here to be kept, and a tap away is not a change of mind
   * about that.
   */
  pickGridAndClip(url: string): void {
    const home = this.plugin.settings.homeGridName;
    const { manual } = groupedGrids(this.allGrids());
    const items: MenuItem[] = manual.map((placed, index) => ({
      icon: placed.grid.icon,
      label: placed.grid.name,
      heading: index === 0 ? "Clip to" : undefined,
      onSelect: () => {
        const target = placed.grid.name === home ? "" : placed.grid.name;
        void this.plugin.capture.capture(url, target);
      },
    }));
    const anchor = this.spaceBar?.switcherAnchor() ?? { x: 0, y: 0 };
    this.showNativeMenu(items, anchor.x, anchor.y, () => {
      new Notice(`Library: saved to ${home}`);
      void this.plugin.capture.capture(url, "");
    });
  }

  /** Where the active grid sits in settings.grids, or -1 for home. */
  private activeGridIndex(): number {
    const active = this.activeGrid().name;
    return this.plugin.settings.grids.findIndex((grid) => grid.name === active);
  }

  private editActiveGrid(): void {
    const active = this.activeGrid();
    if (!isSmartGrid(active)) {
      this.openCategoryModal(active);
      return;
    }
    if (!this.sheet) return;
    const index = this.activeGridIndex();
    openGridEditor(
      this.sheet,
      this.gridsController(),
      active,
      index === -1 ? undefined : index,
      () => this.refresh()
    );
  }

  private deleteActiveGrid(): void {
    const index = this.activeGridIndex();
    // Home is where an unknown grid falls back to, so it always has to exist.
    if (index === -1) return;
    this.confirmDeleteGrid(this.activeGrid().name);
  }

  /**
   * Asks about deleting a grid, and whether its clippings go too.
   *
   * Unticked, the clippings return to the inbox, as deleting a grid always
   * did. Ticked, they are trashed first, with the media nothing else uses,
   * and then the grid goes, which in folder mode leaves its folder empty for
   * the trash.
   */
  private confirmDeleteGrid(name: string): void {
    const settings = this.plugin.settings;
    const grid = settings.grids.find((entry) => entry.name === name);
    if (!grid) return;
    const smart = isSmartGrid(grid);
    const members = smart ? [] : membersOf(this.plugin.index.records(), name).map((record) => record.path);
    const media = members.length > 0 ? this.doomedMedia(members) : null;
    new ConfirmRemovePlaceModal(
      this.app,
      {
        kind: "grid",
        name,
        smart,
        members: members.length,
        returnsTo: settings.homeGridName,
        media: media && media.paths.length > 0 ? describeFiles(media) : undefined,
      },
      (withClippings) => {
        const remove = (): Promise<void> => this.removeGridDef(settings.grids.indexOf(grid));
        if (withClippings && members.length > 0) {
          void this.deleteClippings(members, media?.paths ?? []).then(remove);
        } else {
          void remove();
        }
      }
    ).open();
  }

  private manageGrids(): void {
    if (!this.sheet) return;
    openGridsManager(this.sheet, this.gridsController(), () => this.refresh());
  }

  /**
   * Settings for the pane and the grid on screen, with the whole set one step
   * further in. Rebuilt on each tick because the tile size rows are keepOpen,
   * and the check has to move as you step through them.
   */
  private openSettings(x: number, y: number): void {
    this.showNativeMenu(this.settingsItems(), x, y);
  }

  private settingsItems(): MenuItem[] {
    const active = this.activeGrid();
    const isHome = this.activeGridIndex() === -1;
    const look = this.look();
    const perGrid = this.plugin.settings.gridLookScope === "grid";
    const own = perGrid ? this.lookOf(active) : undefined;
    const sizedHere = perGrid && this.plugin.settings.gridTileSizes[this.gridKey()] !== undefined;

    return [
      {
        icon: "layout-dashboard",
        label: "Tile size",
        // The grid's name captions the group, once, rather than every row
        // repeating whose settings these are.
        heading: perGrid ? active.name : undefined,
        detail: this.isGrouped()
          ? stageLabel(this.stage())
          : this.mark(stageLabel(look.tileSize), sizedHere),
        submenu: this.tileSizeItems(),
      },
      // Always, whatever the scope. These four were shown only while each
      // grid kept its own look, on the reasoning that otherwise they are not
      // about this grid — but they are about the wall in front of you either
      // way, and the button that opens this menu is the only one near it.
      // Hidden, the way to stop every video on the wall playing at once was
      // two levels into the plugin's settings, which is where it was looked
      // for and not found. setLookKey already writes to the right place.
      ...this.gridLookItems(look, own),
      {
        icon: "pencil",
        label: "Edit category\u2026",
        divider: true,
        detail: active.name,
        onSelect: () => this.editActiveGrid(),
      },
      {
        icon: "folder-input",
        label: "Nest inside category",
        disabled: isHome || isSmartGrid(active) || this.demoteTargetRows(active.name).length === 0,
        submenu: isHome || isSmartGrid(active) ? undefined : this.demoteTargetRows(active.name),
      },
      {
        icon: "trash-2",
        label: "Delete category",
        // Shown rather than hidden, so the row does not appear and vanish
        // depending on where you are.
        detail: isHome ? "Home category" : undefined,
        disabled: isHome,
        destructive: !isHome,
        onSelect: () => this.deleteActiveGrid(),
      },
      // The rail is where grids are managed when it is showing: each row has
      // its menu, and dragging orders them. The manager is for where it is not.
      ...(this.sidebar?.isShowing
        ? []
        : [
            {
              icon: "layers",
              label: "Manage categories",
              divider: true,
              detail: `${this.allGrids().length} categories`,
              onSelect: () => this.manageGrids(),
            },
          ]),
      // What the pane shows. These were buttons on the bar until the bar
      // became two toolbars with four errands between them; they are settings
      // consulted now and then, not errands, and a menu is where those live.
      ...(this.isInbox() && this.shownTiles.length > 0
        ? [
            {
              icon: "list-checks",
              label: "Group by suggestion",
              heading: "View",
              detailIcon: this.plugin.settings.inboxGrouped ? "check" : undefined,
              onSelect: () => this.toggleGrouping(),
            } as MenuItem,
          ]
        : []),
      {
        icon: "panel-left",
        label: "Categories rail",
        heading: this.isInbox() && this.shownTiles.length > 0 ? undefined : "View",
        detailIcon: this.sidebar && !this.sidebar.isHidden ? "check" : undefined,
        onSelect: () => this.toggleSidebar(),
      },
      {
        icon: "panel-right",
        label: "Details panel",
        detailIcon: this.inspector && !this.inspector.isHidden ? "check" : undefined,
        onSelect: () => this.toggleInspector(),
      },
      // The wall as a whole. These lived only in the palette, which is to say
      // behind a chord; a button that opens this menu is on every device.
      {
        icon: "shuffle",
        label: this.order === "shuffled" ? "Shuffle again" : "Shuffle",
        // The caption is the separator: a rule as well would be two of them.
        heading: "Order",
        detailIcon: this.order === "shuffled" ? "check" : undefined,
        onSelect: () => this.shuffle(),
      },
      {
        icon: "history",
        label: "Recently updated",
        detailIcon: this.order === "updated" ? "check" : undefined,
        onSelect: () => this.setOrder("updated"),
      },
      {
        icon: "arrow-down-wide-narrow",
        label: "Newest first",
        detailIcon: this.order === "newest" ? "check" : undefined,
        // Not disabled when already newest: three rows that are one choice
        // read as a choice, and a greyed row in the middle of them reads as
        // an order that is unavailable rather than one you are already in.
        onSelect: () => this.setOrder("newest"),
      },
      // Only when there is something being held back. A row that says
      // "0 waiting" is a row that teaches you to ignore this menu.
      ...(this.snoozedCount > 0
        ? [
            {
              icon: "clock",
              label: "Show snoozed",
              heading: "Inbox" as const,
              detail: `${this.snoozedCount} waiting`,
              detailIcon: this.showSnoozed ? "check" : undefined,
              onSelect: () => {
                this.showSnoozed = !this.showSnoozed;
                this.refresh({ replace: true });
              },
            },
          ]
        : []),
      {
        icon: "wand-sparkles",
        label: "Apply domain rules to all",
        divider: true,
        onSelect: () => void this.plugin.applyDomainRules(),
      },
      {
        icon: "sparkles",
        label: "Describe all undescribed with AI",
        onSelect: () => this.plugin.vision.describeUndescribed(),
      },
    ];
  }

  /**
   * Two steppers, then the stages by name with the current one ticked. The
   * steppers are for a pane you are squeezing down a stage at a time while
   * watching it; the names are for going straight to the one you want. Every
   * row keeps the menu open, since one press is rarely the last.
   */
  /**
   * The rest of the look, shown only while each grid keeps its own.
   *
   * On All grids these stay in the settings tab: there is one answer there
   * and putting it on every wall's menu as well would be two doors onto one
   * value. Per grid the wall is where the answer belongs, because the answer
   * is about the wall you are looking at.
   */
  private gridLookItems(look: ResolvedLook, own: GridLook | undefined): MenuItem[] {
    return [
      {
        icon: "tag",
        // No longer a corner: the tags and the name are one block now, and
        // the corner this used to name belongs to the reel's dots.
        label: "Tile tags",
        detail: this.slotLabel(look.tileProperty, own?.tileProperty !== undefined),
        submenu: this.slotItems(
          "tileProperty",
          look.tileProperty,
          own?.tileProperty !== undefined
        ),
      },
      {
        icon: "sliders-horizontal",
        label: "Filter properties",
        detail: this.mark(String(look.filterProperties.length), own?.filterProperties !== undefined),
        submenu: this.filterPropertyItems(look, own),
      },
      {
        icon: "play",
        label: "Autoplay videos",
        // A submenu rather than a row that flips, so this one has the same
        // way back to All grids the other three have.
        detail: this.mark(look.autoplayVideo ? "On" : "Off", own?.autoplayVideo !== undefined),
        submenu: [
          {
            icon: "",
            label: "On",
            detailIcon: look.autoplayVideo ? "check" : undefined,
            onSelect: () => void this.setLookKey("autoplayVideo", true),
          },
          {
            icon: "",
            label: "Off",
            detailIcon: look.autoplayVideo ? undefined : "check",
            onSelect: () => void this.setLookKey("autoplayVideo", false),
          },
          ...this.inheritRow("autoplayVideo", own?.autoplayVideo !== undefined),
        ],
      },
    ];
  }

  private slotLabel(value: string, overridden: boolean): string {
    return this.mark(value ? facetLabel(value) : "None", overridden);
  }

  /**
   * Marks a value this grid set for itself, so the menu answers whose answer
   * it is showing without being opened. Nothing is marked while the switch
   * is on All grids: there is only one answer to show.
   */
  private mark(value: string, overridden: boolean): string {
    return overridden ? `${value} \u00b7 this category` : value;
  }

  /** The properties a tile's tags can be drawn from, the one in force ticked,
      and the way back to the shared setting when this grid has set its own. */
  private slotItems(
    key: "tileProperty",
    current: string,
    overridden: boolean
  ): MenuItem[] {
    const keys = slotCandidates(this.plugin.index.records(), false, current);
    const rows: MenuItem[] = [
      {
        icon: "",
        label: "None",
        detailIcon: current === "" ? "check" : undefined,
        onSelect: () => void this.setLookKey(key, ""),
      },
      ...keys.map((candidate, i) => ({
        icon: "",
        label: facetLabel(candidate),
        detailIcon: candidate === current ? "check" : undefined,
        divider: i === 0,
        onSelect: () => void this.setLookKey(key, candidate),
      })),
    ];
    return [...rows, ...this.inheritRow(key, overridden)];
  }

  /** The filter facets this grid offers, each a toggle. */
  private filterPropertyItems(look: ResolvedLook, own: GridLook | undefined): MenuItem[] {
    const enabled = look.filterProperties;
    const candidates = [
      ...enabled,
      ...surveyProperties(this.plugin.index.records())
        .filter((stat) => stat.suggested && !enabled.includes(stat.key))
        .map((stat) => stat.key),
    ];

    return [
      ...candidates.map((key) => ({
        icon: "",
        label: facetLabel(key),
        detailIcon: enabled.includes(key) ? "check" : undefined,
        keepOpen: true,
        onSelect: () =>
          void this.setLookKey(
            "filterProperties",
            enabled.includes(key) ? enabled.filter((k) => k !== key) : [...enabled, key]
          ),
      })),
      ...this.inheritRow("filterProperties", own?.filterProperties !== undefined),
    ];
  }

  /**
   * The way back, on a submenu whose grid has set a value of its own. Named
   * for the switch's other setting, so the two read as the pair they are.
   * Shown and inert otherwise, so the row does not come and go as you touch
   * the thing above it.
   */
  private inheritRow(key: keyof GridLook, overridden: boolean): MenuItem[] {
    // There is nothing to fall back to while every grid shares one value, and
    // a row that can only ever be greyed out is furniture rather than a
    // choice.
    if (this.plugin.settings.gridLookScope !== "grid") return [];
    return [
      {
        icon: "undo-2",
        label: "Follow all categories",
        divider: true,
        disabled: !overridden,
        onSelect: () => void this.clearLookKey(key),
      },
    ];
  }

  /**
   * Writes one look value where the scope says it belongs: onto this grid
   * while each keeps its own, and onto the shared setting otherwise. One
   * function, because the menu rows are the same rows either way and only
   * the destination moves.
   */
  private async setLookKey<K extends keyof GridLook>(
    key: K,
    value: NonNullable<GridLook[K]>
  ): Promise<void> {
    const settings = this.plugin.settings;
    if (settings.gridLookScope !== "grid") {
      (settings as unknown as Record<string, unknown>)[key] = value;
    } else {
      this.writeLook(key, value);
    }
    await this.plugin.saveSettings();
    this.applyLook();
  }

  /** Drops this grid's own value for one setting, back onto the shared one. */
  private async clearLookKey(key: keyof GridLook): Promise<void> {
    this.writeLook(key, undefined);
    await this.plugin.saveSettings();
    this.applyLook();
  }

  /** Home keeps its look on settings; every other grid keeps it on itself. */
  private writeLook<K extends keyof GridLook>(key: K, value: GridLook[K]): void {
    const settings = this.plugin.settings;
    const active = this.activeGrid();
    let slot: GridLook | undefined;
    if (active.name === settings.homeGridName) {
      slot = settings.homeGridLook ??= {};
    } else {
      const grid = settings.grids.find((g) => g.name === active.name);
      if (grid) slot = grid.look ??= {};
    }
    if (!slot) return;
    if (value === undefined) delete slot[key];
    else slot[key] = value;
  }

  private tileSizeItems(): MenuItem[] {
    const current = this.stage();
    const first = STAGES[0];
    const last = STAGES[STAGES.length - 1];
    const stages: MenuItem[] = STAGES.map((stage, i) => ({
      icon: "",
      label: stageLabel(stage),
      detailIcon: stage === current ? "check" : undefined,
      divider: i === 0,
      keepOpen: true,
      onSelect: () => this.setTileSize(stage),
    }));
    return [
      {
        icon: "minimize-2",
        label: "Shrink",
        disabled: current === first,
        keepOpen: true,
        onSelect: () => this.setTileSize(shrinkStage(current)),
      },
      {
        icon: "maximize-2",
        label: "Expand",
        disabled: current === last,
        keepOpen: true,
        onSelect: () => this.setTileSize(expandStage(current)),
      },
      ...stages,
      // The way back, on the same terms as the rest of the look: shown and
      // inert unless this grid has set a size of its own.
      ...(this.plugin.settings.gridLookScope === "grid"
        ? [
            {
              icon: "undo-2",
              label: "Follow all categories",
              divider: true,
              disabled: this.plugin.settings.gridTileSizes[this.gridKey()] === undefined,
              onSelect: () => void this.clearTileSize(),
            },
          ]
        : []),
    ];
  }

  /**
   * Where a tile size lands: on the grouped inbox while that is what you are
   * looking at, on this grid while each keeps its own, and on the shared
   * setting otherwise. Neither of the first two is the grid's `look`, because
   * a stage is a pixel width and does not travel to a phone.
   */
  private setTileSize(stage: DensityStage): void {
    if (stage === this.stage()) return;
    const settings = this.plugin.settings;
    if (this.isGrouped()) settings.groupedTileSize = stage;
    else if (settings.gridLookScope === "grid") settings.gridTileSizes[this.gridKey()] = stage;
    else settings.tileSize = stage;
    void this.plugin.saveSettings();
    this.grid?.setDensity(stage);
  }

  /** Drops this grid's own tile size, back onto the shared one. */
  private async clearTileSize(): Promise<void> {
    delete this.plugin.settings.gridTileSizes[this.gridKey()];
    await this.plugin.saveSettings();
    this.applyLook();
  }

  private openCreate(x: number, y: number): void {
    this.showNativeMenu(
      [
        {
          icon: "clipboard-paste",
          label: "Clip",
          // Whatever is on the clipboard: a picture, a video, or a link.
          detail: "\u2318\u21e7V",
          onSelect: () => this.plugin.clip(),
        },
        {
          icon: "layers",
          label: "New category",
          divider: true,
          onSelect: () => this.promptNewGrid(),
        },
        {
          icon: "wand-2",
          label: "New smart view",
          onSelect: () => this.promptNewSmartGrid(),
        },
        {
          icon: "folder-plus",
          label: "New subcategory",
          divider: true,
          // Inert on a smart grid, so the row does not come and go by where
          // you are; a folder needs a grid that can be filed into.
          disabled: !this.canFile(),
          detail: this.canFile() ? undefined : "Smart view",
          onSelect: () => this.promptNewFolder([]),
        },
      ],
      x,
      y
    );
  }

  /**
   * Opens the editor for a new grid, and hands the finished grid to `then`.
   *
   * That is how the move rows file onto a grid that did not exist when the
   * menu was opened: clippings and folders each pass their own move, and
   * neither has to know the other exists.
   */
  private promptNewGrid(then?: (saved: GridSpace) => void): void {
    this.openCategoryModal(undefined, then);
  }

  private openCategoryModal(existing?: GridSpace, then?: (saved: GridSpace) => void): void {
    const settings = this.plugin.settings;
    const isHome = existing ? existing.name === settings.homeGridName : false;
    const others = settings.grids
      .map((g) => g.name)
      .filter((n) => !existing || n !== existing.name);

    new CategoryModal(this.app, {
      knownTags: this.plugin.knownTags(),
      existing,
      validateName: (raw) =>
        validateGridName(
          raw,
          others,
          isHome ? "" : settings.homeGridName,
          existing?.name
        ) ??
        (this.byFolders && !isHome && !(existing && isSmartGrid(existing))
          ? validatePathName(raw, [], "category name")
          : null),
      onSubmit: async (next) => {
        if (existing) {
          await this.renameGridDef(existing.name, next);
        } else {
          await this.createGridDef(next);
        }
        then?.(next);
        this.refresh();
      },
    }).open();
  }

  /** Empty rules rather than none: it is what tells the editor which kind of
      grid it is making, before any of them have been chosen. */
  private promptNewSmartGrid(): void {
    if (!this.sheet) return;
    openNewSmartGrid(this.sheet, this.gridsController(), {}, () => this.refresh());
  }

  private async moveTo(ids: string[], target: string, folder = ""): Promise<void> {
    // Read before the move: the wall repaints as the notes leave.
    const fromInbox = this.isInbox();
    const before = this.placementOf(ids);
    const result = await this.assign(ids, target, folder);
    const moved = result.moved;
    // Where the notes are now. In folder mode a move is a rename, so the ids
    // this was called with stop naming anything the moment it returns, and
    // undo and redo have to follow the notes rather than the paths.
    let current = result.paths;
    this.grid?.clearSelection();
    // Named by where they landed, which for a drop onto a folder's row is the
    // folder rather than the grid it sits on.
    const where = folder || target;
    this.remember(
      {
        label: `Move to ${where}`,
        undo: async () => {
          current = await this.restorePlacement(before, current);
        },
        redo: async () => {
          current = (await this.assign(current, target, folder)).paths;
        },
      },
      moved === 1
        ? `Library: moved 1 item to ${where}`
        : `Library: moved ${moved} items to ${where}`
    );
    // Filing from the inbox is the moment a rule can be learned: you have just
    // said where something from that site goes.
    if (fromInbox) this.offerRule(ids, target, folder);
  }

  /** Where each clipping sits now, raw, so a move can be taken back. */
  private placementOf(ids: string[]): PlacedClipping[] {
    return ids.map((path) => {
      const record = this.plugin.index.get(path);
      const fm: PlacedClipping["had"] = this.app.metadataCache.getCache(path)?.frontmatter ?? {};
      return {
        path,
        grid: record?.grid ?? "",
        folder: record?.folder ?? "",
        had: structuredClone({ status: fm.status, progress: fm.progress, tags: fm.tags }),
      };
    });
  }

  /**
   * Puts clippings back where placementOf found them, one write each.
   *
   * `current` is where each of them is now, in the same order: the paths in
   * `placement` are where they were, which in folder mode no longer names a
   * file. Returns where they are after this, for the redo that may follow.
   *
   * A category can mark and tag what is moved into it, on the way there and
   * on the way back alike, so where either does, that is put back as well.
   */
  private async restorePlacement(
    placement: PlacedClipping[],
    current: readonly string[]
  ): Promise<string[]> {
    const { grids, folders, homeGridName: home } = this.plugin.settings;
    const marks = (grid: string, folder: string): boolean =>
      isAutoReferenceDestination(grid, folder, grids, folders, home) ||
      defaultTagsForDestination(grid, folder, grids, folders, home).length > 0;
    const now = [...current];
    let rewritten = false;
    for (let i = 0; i < placement.length; i++) {
      const { grid, folder, had } = placement[i];
      const from = this.plugin.index.get(now[i]);
      const marked = marks(grid, folder) || !from || marks(from.grid, from.folder);
      const result = await this.assign([now[i]], grid.trim() || home, folder.trim());
      now[i] = result.paths[0] ?? now[i];
      const file = marked ? this.app.vault.getFileByPath(now[i]) : null;
      if (!file) continue;
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        for (const key of ["status", "progress", "tags"] as const) {
          if (had[key] === undefined) delete fm[key];
          else fm[key] = had[key];
        }
      });
      await this.plugin.index.handleModify(file);
      rewritten = true;
    }
    if (rewritten) this.refresh();
    return now;
  }

  /** Whether the wall on screen is the inbox rather than a grid or a view. */
  private isHomeGrid(): boolean {
    return this.activeGrid().name === this.plugin.settings.homeGridName;
  }

  /**
   * The inbox proper: home, whole, not the library. The one wall that
   * suggests. Not while a search is up, even on home: the matches are what
   * was asked for, so nothing is held back until its date, grouped into
   * islands or offered a grid to go to.
   */
  private isInbox(): boolean {
    return (
      !this.search &&
      this.isHomeGrid() &&
      !this.showAll &&
      !this.openFolder &&
      !isSmartGrid(this.activeGrid())
    );
  }

  // ---- Suggestions -------------------------------------------------------

  /**
   * Where the grids say each inbox card belongs.
   *
   * Every grid that can be filed into is profiled from the cards already on
   * it, every folder on it likewise, and every card in the inbox is scored
   * against all of them. Nothing is written and nothing is decided.
   *
   * Recomputed on each paint of the inbox rather than cached, because the
   * inputs move under it: a tag the model has just written, a card just
   * filed on a grid, a grid just made. The cost is a few hundred string
   * comparisons. What you have waved away stays waved away for the session.
   */
  private propose(inbox: readonly ClippingRecord[]): void {
    const home = this.plugin.settings.homeGridName;
    const registered = this.registered();
    const records = this.plugin.index.records();

    // Every grid, and every folder on it as a place of its own: a folder is
    // a grid inside a grid, and its cards say what it is about the same way.
    const profiles: GridProfile[] = [];
    for (const grid of this.plugin.settings.grids) {
      if (isSmartGrid(grid)) continue;
      const members = records.filter((record) => effectiveGrid(record, home, registered) === grid.name);
      profiles.push(gridProfile(grid.name, members, TAG_PROPERTIES));
      for (const folder of this.plugin.settings.folders) {
        if (folder.grid !== grid.name) continue;
        profiles.push(
          folderProfile(
            grid.name,
            folder.name,
            members.filter((record) => record.folder.trim() === folder.name),
            TAG_PROPERTIES
          )
        );
      }
    }

    const { rules } = parseRules(this.plugin.settings.domainRules);
    this.proposals = proposeGrids(inbox, profiles, rules).placed;
  }

  /** The suggestion standing for a card: yours if you moved it, else the grids', or null once waved away. */
  private suggestionOf(path: string): Proposal | null {
    const override = this.overrides.get(path);
    // Score zero, so an island's heading keeps giving the grids' reason
    // rather than "moved here by you" for every island you touched.
    if (override) return { ...override, score: 0, why: "moved here by you" };
    if (this.dismissed.has(path)) return null;
    return this.proposals.get(path) ?? null;
  }

  /** Waves a card's suggestion away for the session, wherever it came from. */
  private dismissSuggestions(ids: readonly string[]): void {
    for (const id of ids) {
      this.dismissed.add(id);
      this.overrides.delete(id);
    }
    this.refresh({ replace: true });
  }

  /** The chips: one per card with a suggestion, naming where it would go. */
  private suggestionsFor(tiles: TileModel[]): Map<string, Suggestion> {
    const icons = new Map(this.allGrids().map((grid) => [grid.name, grid.icon]));
    const folders = this.plugin.settings.folders;
    const out = new Map<string, Suggestion>();
    for (const tile of tiles) {
      const proposal = this.suggestionOf(tile.id);
      if (!proposal) continue;
      const folder = proposal.folder
        ? folders.find((f) => f.grid === proposal.grid && f.name === proposal.folder)
        : undefined;
      out.set(tile.id, {
        label: folder ? `${proposal.grid} \u203a ${folder.name}` : proposal.grid,
        icon: folder?.icon ?? icons.get(proposal.grid) ?? "layout-grid",
        why: proposal.why,
        // What you dragged somewhere yourself is as sure as it gets.
        strength: proposal.score >= STRONG || this.overrides.has(tile.id) ? "strong" : "fair",
      });
    }
    return out;
  }

  /**
   * The wall in islands: the undecided pile first, then the proposals,
   * biggest first.
   *
   * The pile leads because it is the work. Every card in it needs a decision
   * from you, and the islands under it need one glance each; a wall that
   * opened on the glances and buried the work at the bottom had the order
   * of effort backwards. Within an island the cards keep the wall's order.
   */
  private islandModels(tiles: TileModel[]): IslandModel[] {
    const byKey = new Map<string, string[]>();
    for (const tile of tiles) {
      const key = this.suggestionOf(tile.id)?.grid ?? "";
      const held = byKey.get(key);
      if (held) held.push(tile.id);
      else byKey.set(key, [tile.id]);
    }

    const models: IslandModel[] = [];
    const undecided = byKey.get("") ?? [];
    // The pile is always there, empty or not: it is where a card is dropped
    // to say "not there", and a target that only exists while something is
    // already in it cannot be found the first time it is needed.
    const idea = this.gridIdea;
    models.push({
      key: "",
      label: "Undecided",
      icon: "inbox",
      collapsed: undecided.length === 0,
      ids: undecided,
      // What the pile has to say, in this order: what its cards share, if
      // anything; that the grids had nothing to say, when a wall of one pile
      // would otherwise look like nothing happened; else what it is for.
      why: idea
        ? `${idea.paths.length} cards share \u201c${idea.tag}\u201d`
        : this.proposals.size === 0
          ? "No suggestions yet. Categories learn from what you file on them."
          : "Drop a card here to dismiss its suggestion",
      pockets: [],
      offer: idea ? { label: `New category ${idea.name}` } : undefined,
    });

    const folders = this.plugin.settings.folders;
    const icons = new Map(this.allGrids().map((grid) => [grid.name, grid.icon]));
    const grids = [...byKey.entries()]
      .filter(([key]) => key !== "")
      .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    for (const [key, ids] of grids) {
      // The grid's folders are pockets inside the island: a card going into
      // one is shown there, under the folder's name, rather than loose among
      // the cards going onto the grid itself.
      const loose: string[] = [];
      const byFolder = new Map<string, string[]>();
      for (const id of ids) {
        const folder = this.suggestionOf(id)?.folder ?? "";
        if (!folder) {
          loose.push(id);
          continue;
        }
        const held = byFolder.get(folder);
        if (held) held.push(id);
        else byFolder.set(folder, [id]);
      }
      const pockets: IslandPocketModel[] = [...byFolder.entries()].map(([name, held]) => ({
        key: name,
        label: name,
        icon: folders.find((f) => f.grid === key && f.name === name)?.icon ?? "folder",
        ids: held,
        why: this.whyFor(key, held, name),
      }));
      models.push({
        key,
        label: key,
        icon: icons.get(key) ?? "layout-grid",
        collapsed: this.folded.has(key),
        ids: loose,
        why: this.whyFor(key, loose),
        pockets,
      });
    }
    return models;
  }

  /** The reason the strongest proposal in an island or a pocket gives, or nothing. */
  private whyFor(key: string, ids: readonly string[], folder = ""): string {
    let best: Proposal | null = null;
    for (const id of ids) {
      const proposal = this.suggestionOf(id);
      if (!proposal || proposal.grid !== key || proposal.folder !== folder) continue;
      if (!best || proposal.score > best.score) best = proposal;
    }
    return best?.why ?? "";
  }

  /** Lays the inbox out by suggestion, or flat again. Remembered. */
  private toggleGrouping(): void {
    this.plugin.settings.inboxGrouped = !this.plugin.settings.inboxGrouped;
    void this.plugin.saveSettings();
    this.refresh({ replace: true });
  }

  /** Whether the wall on screen is the inbox, grouped into islands. */
  private isGrouped(): boolean {
    return this.isInbox() && this.plugin.settings.inboxGrouped;
  }

  /**
   * The size cards are on the wall as it now stands.
   *
   * The grouped view keeps a size of its own, small by default: it is read
   * by the shape of its islands rather than card by card, and that means
   * seeing all of them at once. Resting the cursor on a card there grows it
   * back to full size, so nothing is lost by packing them down.
   */
  private stage(): DensityStage {
    // The grouped inbox overrides whatever the wall itself resolves to,
    // whether that is the shared setting or this grid's own. It answers a
    // different question: a grid's look says what this wall is, and this
    // says how you are looking at it.
    if (this.isGrouped()) return this.plugin.settings.groupedTileSize;
    return this.look().tileSize;
  }

  /**
   * Accept an island: every card in it goes where the island says, the loose
   * ones onto the grid and each pocket's into its folder, as one step in the
   * history. The island is gone with them; that is what accepting looks like.
   */
  private async acceptIsland(key: string): Promise<void> {
    if (!key) return;
    const island = this.islandModels(this.shownTiles).find((model) => model.key === key);
    if (!island) return;
    const groups = [
      { paths: [...island.ids], grid: key, folder: "" },
      ...island.pockets.map((pocket) => ({ paths: [...pocket.ids], grid: key, folder: pocket.key })),
    ].filter((group) => group.paths.length > 0);
    const moved = await this.fileMany(groups, `File to ${key}`);
    this.folded.delete(key);
    new Notice(moved === 1 ? `Library: 1 clipping filed to ${key}` : `Library: ${moved} clippings filed to ${key}`);
    // A card you dragged into this island before accepting it was a
    // correction, and now it has been carried out: the moment to ask.
    for (const group of groups) {
      this.offerRule(group.paths, key, group.folder);
      for (const path of group.paths) {
        this.overrides.delete(path);
        this.dismissed.delete(path);
      }
    }
  }

  /**
   * Files several groups of clippings, each to its own place, as one entry
   * in the history: one undo brings the whole island back.
   */
  private async fileMany(
    groups: Array<{ paths: string[]; grid: string; folder: string }>,
    label: string
  ): Promise<number> {
    const all = groups.flatMap((group) => group.paths);
    if (all.length === 0) return 0;
    const before = this.placementOf(all);
    // Where each note is now, by the path it had. A move in folder mode
    // renames the note, so undo and redo have to look where the last pass
    // left it.
    const current = new Map(all.map((path) => [path, path]));
    const carryOut = async (): Promise<number> => {
      let moved = 0;
      for (const group of groups) {
        const from = group.paths.map((path) => current.get(path) ?? path);
        const result = await this.assign(from, group.grid, group.folder);
        group.paths.forEach((path, i) => current.set(path, result.paths[i] ?? from[i]));
        moved += result.moved;
      }
      return moved;
    };
    const moved = await carryOut();
    this.grid?.clearSelection();
    this.remember({
      label,
      undo: async () => {
        const now = await this.restorePlacement(before, all.map((path) => current.get(path) ?? path));
        all.forEach((path, i) => current.set(path, now[i]));
      },
      redo: async () => void (await carryOut()),
    });
    return moved;
  }

  /** Fold an island to its heading, or open it again. */
  private foldIsland(key: string): void {
    if (!key) return;
    if (this.folded.has(key)) this.folded.delete(key);
    else this.folded.add(key);
    this.grid?.setIslands(this.islandModels(this.shownTiles));
  }

  /**
   * Cards dropped on an island or in one of its pockets move into it: the
   * islands are the plan, and a drag edits the plan. Nothing is written —
   * Accept does that, and the rail files directly for anyone who wants a
   * drop to be final. Dropped on the undecided pile, cards keep their place
   * and lose their suggestion, which is the way to say "no, not there"
   * without saying where instead. Dropped back where they already were,
   * nothing happens, as nothing should.
   */
  private dropOnIsland(ids: string[], key: string, folder: string): void {
    if (!key) {
      this.dismissSuggestions(ids);
      return;
    }
    let changed = false;
    for (const id of ids) {
      const current = this.suggestionOf(id);
      if (current && current.grid === key && current.folder === folder) continue;
      this.overrides.set(id, { grid: key, folder });
      this.dismissed.delete(id);
      changed = true;
    }
    if (changed) this.refresh({ replace: true });
  }

  /**
   * A card carried by a finger, over the rail.
   *
   * The rail is not the wall's to paint, so it answers for itself: it marks
   * the row under the point and says whether it has it at all. Off the rail
   * the wall behind the finger is what the card is over, and the islands
   * take over.
   */
  private railLiftOver(point: LiftPoint): boolean {
    return this.sidebar?.markLiftTarget(point) ?? false;
  }

  /** Asks for a category, and files these in it once it is made. Cancelled, they stay. */
  private fileIntoNewCategory(ids: string[]): void {
    this.promptNewGrid((saved) => void this.moveTo(ids, saved.name));
  }

  /**
   * The same reading of the same point at the moment the finger lets go.
   *
   * Answers whether the rail took the card, so the wall knows not to file it
   * anywhere as well: two drops from one gesture would be a card filed twice.
   */
  private railLiftDrop(ids: string[], point: LiftPoint): boolean {
    const target = this.sidebar?.dropTargetAt(point);
    if (!target) return false;
    if (target === "new") this.fileIntoNewCategory(ids);
    else void this.moveTo(ids, target.grid, target.folder);
    return true;
  }

  /**
   * One card's picture given to another card as its cover, which is the one
   * cover gesture a finger has: there is no file to drag in from outside, so
   * the picture carried is the one already on the wall.
   */
  private async setCoverFromCard(id: string, picture: string): Promise<void> {
    if (!picture || !this.plugin.index.get(id)) return;
    if (!(await this.setCover(id, picture))) return;
    new Notice("Library: cover set");
  }

  /** The chip tapped: the card goes where it was suggested. */
  private fileAsSuggested(id: string): void {
    const proposal = this.suggestionOf(id);
    if (!proposal) return;
    void this.moveTo([id], proposal.grid, proposal.folder);
  }

  /**
   * Every one of these cards to its own suggested place, in one step.
   *
   * The one filing gesture the rail cannot make: a drag has one destination,
   * and a selection of eight cards bound for four grids is eight drags there
   * and one press here.
   */
  private async fileSelectionAsSuggested(ids: readonly string[]): Promise<void> {
    const groups = new Map<string, { paths: string[]; grid: string; folder: string }>();
    for (const id of ids) {
      const proposal = this.suggestionOf(id);
      if (!proposal) continue;
      const key = `${proposal.grid}/${proposal.folder}`;
      const held = groups.get(key);
      if (held) held.paths.push(id);
      else groups.set(key, { paths: [id], grid: proposal.grid, folder: proposal.folder });
    }
    if (groups.size === 0) return;
    const moved = await this.fileMany([...groups.values()], "File as suggested");
    new Notice(moved === 1 ? "Library: 1 clipping filed as suggested" : `Library: ${moved} clippings filed as suggested`);
    for (const group of groups.values()) {
      this.offerRule(group.paths, group.grid, group.folder);
      for (const path of group.paths) {
        this.overrides.delete(path);
        this.dismissed.delete(path);
      }
    }
  }

  /**
   * A grid the undecided cards are asking for.
   *
   * Only names that can be a folder are offered: in folder mode the grid is a
   * directory, and a tag with a slash in it is not one.
   */
  private ideaFor(inbox: readonly ClippingRecord[]): GridIdea | null {
    const undecided = inbox.filter((record) => this.suggestionOf(record.path) === null);
    const settings = this.plugin.settings;
    const taken = [
      settings.homeGridName,
      ...settings.grids.map((grid) => grid.name),
      ...settings.folders.map((folder) => folder.name),
    ];
    const idea = proposeNewGrid(undecided, this.plugin.index.records(), taken, TAG_PROPERTIES);
    if (!idea || validatePathName(idea.name, taken) !== null) return null;
    return idea;
  }

  /**
   * Makes the grid the pile asked for and files those cards on it: one
   * decision in place of one per card, and a piece of structure grown out
   * of what was actually saved rather than planned in advance.
   */
  private async createGridFromIdea(): Promise<void> {
    const idea = this.gridIdea;
    if (!idea) return;
    this.gridIdea = null;
    const space: GridSpace = { name: idea.name, icon: "layout-grid" };
    await this.createGridDef(space);
    const moved = await this.fileMany(
      [{ paths: [...idea.paths], grid: idea.name, folder: "" }],
      `File to ${idea.name}`
    );
    new Notice(`Library: ${idea.name} made, ${moved} clipping${moved === 1 ? "" : "s"} filed on it`);
  }

  /**
   * Offers to remember where a card from some site was just filed, as a rule.
   *
   * Asked when the filing said something the grids did not already know: it
   * went against the suggestion, or there was none and the site turns up more
   * than once in the vault. Agreeing with a suggestion teaches nothing, and a
   * site seen once is not yet a habit. Once per host per session, and never
   * for a host that already has a rule, since the first match is the one
   * applyRules uses and a second would be dead text in the settings field.
   */
  private offerRule(paths: readonly string[], grid: string, folder = ""): void {
    if (!grid) return;
    const where = folder ? `${grid} \u203a ${folder}` : grid;
    for (const path of paths) {
      const record = this.plugin.index.get(path);
      if (!record) continue;
      const rule = learnableRule(record, grid, folder);
      if (!rule || this.askedRules.has(rule.host)) continue;
      const rules = this.plugin.settings.domainRules;
      if (appendRule(rules, rule.line) === rules) continue;

      const proposal = this.proposals.get(path);
      const against = proposal ? proposal.grid !== grid || proposal.folder !== folder : false;
      const recurring =
        this.plugin.index.records().filter((other) => domainOf(other.source) === rule.host).length > 1;
      if (!against && !recurring) continue;

      this.askedRules.add(rule.host);
      this.ruleStrip?.offer({
        text: `Always file ${rule.host} in ${where}?`,
        onYes: () => {
          this.plugin.settings.domainRules = appendRule(
            this.plugin.settings.domainRules,
            rule.line
          );
          void this.plugin.saveSettings();
          new Notice(`Library: ${rule.host} will file in ${where} from now on`);
        },
        onNo: () => undefined,
      });
      return;
    }
  }

  // ---- Folders -----------------------------------------------------------

  /** A stored folder's grid key as a grid name: "" is home. */
  private gridNameFor(key: string): string {
    return key || this.plugin.settings.homeGridName;
  }

  /** The key the grid on screen is written as: "" for home, its name
      otherwise, which is how `grid:` and FolderSpace.grid both spell it. */
  private gridKey(): string {
    const active = this.activeGrid().name;
    return active === this.plugin.settings.homeGridName ? "" : active;
  }

  /** Kept for the folder code, which asks the same question of the same grid. */
  private folderGridKey(): string {
    return this.gridKey();
  }

  /** A grid's own look, wherever that grid keeps it. Home is not in `grids`,
      so its slot is on settings beside the name and icon it also keeps there. */
  private lookOf(grid: GridSpace): GridLook | undefined {
    return grid.name === this.plugin.settings.homeGridName
      ? this.plugin.settings.homeGridLook
      : this.plugin.settings.grids.find((g) => g.name === grid.name)?.look;
  }

  /**
   * The four look settings in force on the wall.
   *
   * The one place the scope is read. On "all" no override is passed and every
   * grid resolves to the shared settings; on "grid" the active grid's own are
   * handed over and anything it has not set still falls back. Every read of
   * the four goes through here so the two cannot drift.
   */
  private look(): ResolvedLook {
    const settings = this.plugin.settings;
    if (settings.gridLookScope !== "grid") return resolveLook(settings, undefined, undefined);
    return resolveLook(
      settings,
      this.lookOf(this.activeGrid()),
      settings.gridTileSizes[this.gridKey()]
    );
  }

  /** Whether the grid on screen can be filed into, and so can hold folders. */
  private canFile(): boolean {
    // Nor while the library is showing: it is every clipping there is, not a
    // place, so there is nothing for a card to be moved into.
    return !this.showAll && !isSmartGrid(this.activeGrid());
  }

  private foldersHere(): FolderSpace[] {
    if (!this.canFile()) return [];
    // A folder on home would be a directory beside the grids, which reads
    // back as a grid — the two cannot be told apart by a path. So in folder
    // mode home has no folders: grouping something is filing it.
    if (this.byFolders && this.activeGrid().name === this.plugin.settings.homeGridName) return [];
    const key = this.folderGridKey();
    return this.plugin.settings.folders.filter((folder) => folder.grid === key);
  }

  /** Paths of the clippings carrying this folder's name on the grid on screen. */
  private folderMembers(name: string): string[] {
    return filterByGrid(
      this.plugin.index.records(),
      this.activeGrid().name,
      this.plugin.settings.homeGridName,
      this.registered()
    )
      .filter((record) => record.folder.trim() === name)
      .map((record) => record.path);
  }

  private enterFolder(name: string): void {
    if (!this.foldersHere().some((folder) => folder.name === name)) return;
    if (this.openFolder === name) return;
    this.noteMoved();
    this.openFolder = name;
    this.grid?.clearSelection();
    this.refresh({ replace: true });
    this.grid?.resetView(false);
    this.spaceBar?.setFolder(name);
  }

  private leaveFolder(): void {
    if (this.openFolder === null) return;
    this.noteMoved();
    this.openFolder = null;
    this.grid?.clearSelection();
    this.refresh({ replace: true });
    this.grid?.resetView(false);
    this.spaceBar?.setFolder(null);
  }

  private async moveToFolder(ids: string[], name: string): Promise<void> {
    const folder = this.foldersHere().find((f) => f.name === name);
    if (!folder) return;
    // Already there is not a move, and not a write.
    const paths = ids.filter((id) => this.plugin.index.get(id)?.folder.trim() !== name);
    const before = this.placementOf(paths);
    const grid = this.activeGrid().name;
    const result = paths.length > 0 ? await this.assign(paths, grid, name) : null;
    const moved = result?.moved ?? 0;
    let current = result?.paths ?? [];
    this.grid?.clearSelection();
    const message =
      moved === 1
        ? `Library: 1 clipping moved to ${name}`
        : `Library: ${moved} clippings moved to ${name}`;
    if (paths.length === 0) {
      new Notice(message);
      return;
    }
    this.remember(
      {
        label: `Move to ${name}`,
        undo: async () => {
          current = await this.restorePlacement(before, current);
        },
        redo: async () => {
          current = (await this.assign(current, grid, name)).paths;
        },
      },
      message
    );
  }

  /**
   * The folders the selection holds, in wall order, or none when it holds
   * clippings. Read from the wall's own list rather than from the ids, so a
   * folder that has since gone cannot come back through a stale selection.
   */
  private selectedFolders(): FolderSpace[] {
    if (this.grid?.selectionKind() !== "folders") return [];
    const picked = new Set(this.grid.selectedIds());
    return this.foldersHere().filter((folder) => picked.has(folderTileId(folder)));
  }

  /**
   * The grids a folder can move to, ending in New grid.
   *
   * Manual grids only. A smart view computes its membership and nothing is
   * filed into one, so a folder on it would hold clippings that no wall
   * reads: the same reason fileableGrid refuses. The grid it is already on
   * is shown and inert, so the set reads whole.
   */
  private folderGridMoveRows(folders: FolderSpace[]): MenuItem[] {
    const home = this.plugin.settings.homeGridName;
    const { manual } = groupedGrids(this.allGrids());
    const here = this.folderGridKey();

    return [
      ...manual.map(({ grid }) => ({
        icon: grid.icon,
        label: grid.name,
        disabled: (grid.name === home ? "" : grid.name) === here,
        onSelect: () => void this.moveFoldersTo(folders, grid.name),
      })),
      {
        icon: "plus",
        label: "New category\u2026",
        divider: true,
        onSelect: () =>
          this.promptNewGrid((saved) => void this.moveFoldersTo(folders, saved.name)),
      },
    ];
  }

  /** The grids a grid can become a folder on: every other manual grid. */
  private demoteTargetRows(name: string): MenuItem[] {
    return this.plugin.settings.grids
      .filter((grid) => !isSmartGrid(grid) && grid.name !== name)
      .map((grid) => ({
        icon: grid.icon,
        label: grid.name,
        onSelect: () => void this.demoteGrid(name, grid.name),
      }));
  }

  /**
   * Moves folders to another grid, definitions and members together.
   *
   * Both halves have to move or the folder is left holding clippings that
   * are somewhere else: the definition's `grid` and each member's `grid:`
   * say the same thing, and assign writes `grid` and `folder` in one call so
   * they cannot come apart mid-move. A name the target already uses stays
   * where it is and the rest go, rather than the whole move failing over one
   * of them.
   */
  private async moveFoldersTo(folders: FolderSpace[], target: string): Promise<void> {
    const settings = this.plugin.settings;
    const key = target === settings.homeGridName ? "" : target;
    const { moved, blocked } = planFolderMove(folders, key, settings.folders);

    if (blocked.length > 0) {
      new Notice(
        blocked.length === 1
          ? `Library: ${target} already has a subcategory called ${blocked[0]}`
          : `Library: ${target} already has subcategories called ${blocked.join(", ")}`
      );
    }
    if (moved.length === 0) return;

    /*
     * Read before anything is written, afterwards the members answer to the
     * grid they have just been moved to. `origin` is copied out for the same
     * reason: a FolderSpace here is the registry's own object, so writing
     * the new key into it also rewrites what `folder.grid` says, and a redo
     * would then go looking on the grid it had already left.
     */
    const carried = moved.map((folder) => ({
      name: folder.name,
      origin: folder.grid,
      // By the folder's own grid rather than the one on screen: a folder
      // dropped on another grid in the rail can be from any of them.
      members: this.membersOfFolder(folder.grid, folder.name),
    }));
    const all = carried.flatMap((entry) => entry.members);
    const placement = this.placementOf(all);
    // Where each note is now, by the path it had when the move began. In
    // folder mode a move renames the note, so undo and redo have to look
    // where the last pass left it rather than where it started.
    const current = new Map(all.map((path) => [path, path]));

    const apply = async (): Promise<void> => {
      for (const { name, origin, members } of carried) {
        const entry = settings.folders.find((f) => f.grid === origin && f.name === name);
        if (entry) entry.grid = key;
        this.repointSavedViews({ grid: origin, folder: name }, { grid: key, folder: name });
        // In folder mode the directory goes whole. Moving its notes one by
        // one left it behind empty, and the registry, which reads the tree,
        // put the folder straight back on the grid it had just left.
        if (this.byFolders) {
          await this.plugin.placement.relocate(
            { grid: this.gridNameFor(origin), folder: name },
            { grid: target, folder: name }
          );
          continue;
        }
        if (members.length === 0) continue;
        const from = members.map((path) => current.get(path) ?? path);
        const result = await this.assign(from, target, name);
        members.forEach((path, i) => current.set(path, result.paths[i] ?? from[i]));
      }
      await this.plugin.saveSettings();
      this.refresh();
    };

    await apply();
    this.grid?.clearSelection();
    this.remember(
      {
        label: moved.length === 1 ? `Move ${moved[0].name}` : `Move ${moved.length} subcategories`,
        undo: async () => {
          for (const { name, origin } of carried) {
            const entry = settings.folders.find((f) => f.grid === key && f.name === name);
            if (entry) entry.grid = origin;
            this.repointSavedViews({ grid: key, folder: name }, { grid: origin, folder: name });
            if (this.byFolders) {
              await this.plugin.placement.relocate(
                { grid: target, folder: name },
                { grid: this.gridNameFor(origin), folder: name }
              );
            }
          }
          await this.plugin.saveSettings();
          if (this.byFolders) {
            this.refresh();
            return;
          }
          const now = await this.restorePlacement(
            placement,
            all.map((path) => current.get(path) ?? path)
          );
          all.forEach((path, i) => current.set(path, now[i]));
          this.refresh();
        },
        redo: apply,
      },
      moved.length === 1
        ? `Library: ${moved[0].name} moved to ${target}`
        : `Library: ${moved.length} subcategories moved to ${target}`
    );
  }

  /** The bar's trash, which means two different things by what is picked. */
  private removeSelection(): void {
    const folders = this.selectedFolders();
    if (folders.length > 0) this.confirmRemoveFolders(folders);
    else this.confirmDelete(this.grid?.selectedIds() ?? []);
  }

  /**
   * Asks what removing folders should take with it.
   *
   * Removing a folder deletes a definition and nothing else, which is not
   * what everyone means by it, so the clippings inside are the question
   * rather than an assumption. Deleting goes through the same path a
   * clipping's own delete does, reference-counted media included.
   *
   * Folders nested in them go too, so what is in those is counted with them.
   */
  private confirmRemoveFolders(folders: FolderSpace[]): void {
    const going = withNested(folders, this.plugin.settings.folders);
    const members = going.flatMap((folder) => this.membersOfFolder(folder.grid, folder.name));
    const media = members.length > 0 ? this.doomedMedia(members) : null;
    const name = folders.length === 1 ? folders[0].name : `${folders.length} subcategories`;
    new ConfirmRemovePlaceModal(
      this.app,
      {
        kind: "folder",
        name,
        smart: false,
        members: members.length,
        nested: going.length - folders.length,
        returnsTo: this.gridNameFor(folders[0]?.grid ?? ""),
        media: media && media.paths.length > 0 ? describeFiles(media) : undefined,
      },
      (withClippings) => {
        const remove = (): Promise<unknown> => this.removeFolderDefs(folders);
        if (withClippings && members.length > 0) {
          void this.deleteClippings(members, media?.paths ?? []).then(remove);
        } else {
          void remove();
        }
      }
    ).open();
  }

  /**
   * Takes folder definitions out, one or several, as one step of history,
   * and every folder nested in them. What they held goes loose onto the grid.
   *
   * By frontmatter the members are not rewritten: they keep a key that reads
   * as loose while the folder is gone and as the folder again the moment it
   * is back. In folder mode the directories go and the notes come out of them
   * first, so undo makes the directories again and puts the notes back in.
   *
   * Returns the notes that came out, for the undo of a redo.
   */
  private async removeFolderDefs(folders: FolderSpace[], record = true): Promise<NoteMove[]> {
    const settings = this.plugin.settings;
    let moved: NoteMove[] = [];
    const removed = withNested(folders, settings.folders).map((folder) => ({
      folder,
      index: settings.folders.indexOf(folder),
    }));
    if (removed.length === 0) return moved;

    // Back to front, so the indices ahead of each one still hold.
    for (const { index } of [...removed].reverse()) settings.folders.splice(index, 1);
    if (this.byFolders) {
      for (const { folder } of removed) {
        // A nested directory goes with the one it is in.
        if (removed.some((other) => liesWithin(folder, other.folder))) continue;
        moved.push(
          ...(await this.plugin.placement.removeGrid(this.gridNameFor(folder.grid), folder.name))
        );
      }
    }
    const key = this.gridKey();
    if (removed.some(({ folder }) => folder.grid === key && folder.name === this.openFolder)) {
      this.openFolder = null;
      this.spaceBar?.setFolder(null);
    }
    await this.plugin.saveSettings();
    this.grid?.clearSelection();
    // A plain refresh, so the members glide back out onto the wall and the
    // camera holds on whatever it was anchored to.
    this.refresh();
    if (!record) return moved;

    const name = folders.length === 1 ? folders[0].name : `${folders.length} subcategories`;
    const nested = removed.length - folders.length;
    this.remember(
      {
        label: `Remove ${name}`,
        undo: async () => {
          for (const { folder, index } of removed) {
            settings.folders.splice(Math.min(index, settings.folders.length), 0, folder);
          }
          await this.plugin.saveSettings();
          for (const { folder } of removed) {
            await this.plugin.placement.createGrid(this.gridNameFor(folder.grid), folder.name);
          }
          await this.plugin.placement.putBack(moved);
          this.refresh();
        },
        redo: async () => {
          moved = await this.removeFolderDefs(folders, false);
        },
      },
      nested <= 0
        ? `Library: removed ${name}`
        : `Library: removed ${name} and ${nested} ${nested === 1 ? "subcategory" : "subcategories"}`
    );
    return moved;
  }

  /** Opens the editor for a new folder; `seed` is moved in once it is made. */
  private promptNewFolder(seed: string[]): void {
    if (!this.canFile()) return;
    // In the rail when it is showing: made at once as New folder, with the
    // cards moved in, and its name then typed over in its row. The folder's
    // sheet is for where there is no rail.
    if (this.sidebar?.isShowing) {
      void this.newFolderInRail(seed);
      return;
    }
    if (!this.sheet) return;
    openFolderEditor(
      this.sheet,
      this.foldersController(),
      { name: "", icon: "folder", grid: this.folderGridKey(), width: 1 },
      true,
      (saved) => {
        if (seed.length > 0) void this.moveToFolder(seed, saved.name);
        this.refresh();
        // Folders lead the wall, so a new one is at the top; go there, or
        // it was made somewhere you cannot see, and light it as it lands.
        // After the repaint, which is the frame after this one.
        this.grid?.spotlight(folderTileId(saved));
        window.requestAnimationFrame(() => this.grid?.resetView());
      }
    );
  }

  /** A folder's name typed over in its rail row, or its sheet without a rail. */
  private renameFolderInRail(folder: FolderSpace): void {
    const grid = this.gridNameFor(folder.grid);
    if (!this.sidebar?.rename(grid, folder.name, (next) => this.renameFolderTo(folder, next))) this.editFolder(folder);
  }

  /** A folder's icon from the panel beside its rail row, or its sheet without a rail. */
  private pickFolderIcon(folder: FolderSpace): void {
    const rect = this.sidebar?.rowRect(this.gridNameFor(folder.grid), folder.name);
    if (!rect) return this.editFolder(folder);
    openIconPopover(this.contentEl.doc, rect, folder.icon, (icon) => void this.renameFolderDef(folder.name, { ...folder, icon }));
  }

  private async newFolderInRail(seed: string[]): Promise<void> {
    const key = this.folderGridKey();
    const name = newFolderName(this.plugin.settings.folders.filter((f) => f.grid === key).map((f) => f.name));
    const folder: FolderSpace = { name, icon: "folder", grid: key, width: 1 };
    await this.createFolderDef(folder);
    if (seed.length > 0) await this.moveToFolder(seed, name);
    this.refresh();
    this.grid?.spotlight(folderTileId(folder));
    const made = this.plugin.settings.folders.find((f) => f.grid === key && f.name === name) ?? folder;
    this.renameFolderInRail(made);
  }

  private editFolder(folder: FolderSpace): void {
    if (!this.sheet) return;
    openFolderEditor(this.sheet, this.foldersController(), folder, false, () => this.refresh());
  }

  private async resizeFolder(name: string, width: FolderWidth, record = true): Promise<void> {
    const key = this.folderGridKey();
    const entry = this.plugin.settings.folders.find((f) => f.grid === key && f.name === name);
    if (!entry || entry.width === width) return;
    const was = entry.width;
    entry.width = width;
    await this.plugin.saveSettings();
    // The drag already laid the wall out at this width, so the repaint moves
    // nothing and the camera stays where the hand left it.
    this.refresh();
    if (!record) return;
    this.remember({
      label: `Resize ${name}`,
      undo: () => this.resizeFolder(name, was, false),
      redo: () => this.resizeFolder(name, width, false),
    });
  }

  /**
   * Takes an action into the history. With a message it is told as well, with
   * a button that takes it back: a tablet has no keys to press for that.
   */
  private remember(entry: HistoryEntry, message?: string): void {
    this.dropUndoOffer();
    this.history.push(entry);
    if (!message) return;
    const notice = new Notice(message, UNDO_OFFER_MS);
    notice.messageEl.addClass("goko-notice-offer");
    const button = notice.messageEl.createEl("button", {
      cls: "goko-notice-action",
      text: "Undo",
      attr: { type: "button" },
    });
    this.undoOffer = button;
    button.onclick = () => {
      notice.hide();
      void this.undo();
    };
  }

  private dropUndoOffer(): void {
    this.undoOffer?.remove();
    this.undoOffer = null;
  }

  private async undo(): Promise<void> {
    this.dropUndoOffer();
    try {
      const label = await this.history.undo();
      if (label) new Notice(`Library: undid ${label}`);
    } catch (error) {
      new Notice(`Library: could not undo (${String(error)})`);
    }
  }

  private async redo(): Promise<void> {
    this.dropUndoOffer();
    try {
      const label = await this.history.redo();
      if (label) new Notice(`Library: redid ${label}`);
    } catch (error) {
      new Notice(`Library: could not redo (${String(error)})`);
    }
  }

  private openFolderMenu(name: string, x: number, y: number): void {
    const folder = this.foldersHere().find((f) => f.name === name);
    if (!folder) return;

    /*
     * What the menu acts on: the whole selection when this folder is part of
     * it, and this folder alone when it is not. The rows below that name one
     * folder stay on this one either way, because opening, editing and
     * resizing are things you do to a folder rather than to a pile of them.
     */
    const picked = this.selectedFolders();
    const batch = picked.some((f) => f.name === name) ? picked : [folder];
    const many = batch.length > 1;

    const labels: Record<string, string> = { 1: "Small", 2: "Wide", 3: "Extra wide" };
    const items: MenuItem[] = [
      { icon: "folder-open", label: "Open", onSelect: () => this.enterFolder(name) },
      {
        icon: "pencil",
        label: "Rename",
        divider: true,
        onSelect: () => this.renameFolderInRail(folder),
      },
      {
        icon: folder.icon || "folder",
        label: "Icon",
        onSelect: () => this.pickFolderIcon(folder),
      },
      {
        icon: "corner-up-right",
        label: many ? `Move ${batch.length} subcategories to category` : "Move to category",
        submenu: this.folderGridMoveRows(batch),
      },
      {
        icon: "layout-grid",
        label: "Make it a category",
        // One folder at a time: each becomes a grid of its own, and a batch
        // would be a dozen grids from one click that nobody asked to line up.
        disabled: many,
        onSelect: () => void this.promoteFolder(folder.grid, folder.name),
      },
      {
        icon: "move-horizontal",
        label: "Size",
        detail: labels[String(folder.width)],
        submenu: FOLDER_WIDTHS.map((width) => ({
          icon: "",
          label: labels[String(width)],
          detailIcon: width === folder.width ? "check" : undefined,
          onSelect: () => void this.resizeFolder(name, width),
        })),
      },
      {
        icon: "trash-2",
        label: many ? `Remove ${batch.length} subcategories` : "Remove subcategory",
        divider: true,
        destructive: true,
        // One question for one folder or several: what happens to the
        // clippings inside, with a box to take them too.
        onSelect: () => this.confirmRemoveFolders(batch),
      },
    ];
    this.showNativeMenu(items, x, y);
  }

  private foldersController(): FoldersController {
    return {
      folders: () => this.foldersHere(),
      byFolders: () => this.byFolders,
      memberCount: (name) => this.folderMembers(name).length,
      create: (folder) => this.createFolderDef(folder),
      rename: (from, next) => this.renameFolderDef(from, next),
      remove: (name) => this.removeFolderDef(name),
    };
  }

  /**
   * The three definition changes, each recording its own reverse. Members
   * are never rewritten by create or remove: a folder's members keep their
   * key, which reads as loose while the folder is gone and as the folder
   * again the moment it is back. Only a rename touches notes.
   */
  private async createFolderDef(folder: FolderSpace, record = true): Promise<void> {
    this.plugin.settings.folders.push(folder);
    if (this.byFolders) {
      await this.plugin.placement.createGrid(this.gridNameFor(folder.grid), folder.name);
    }
    await this.plugin.saveSettings();
    if (!record) return;
    this.remember({
      label: `New subcategory ${folder.name}`,
      undo: () => this.removeFolderDef(folder.name, false, folder.grid),
      redo: () => this.createFolderDef(folder, false),
    });
  }

  private async renameFolderDef(from: string, next: FolderSpace, record = true): Promise<void> {
    const key = next.grid;
    const entry = this.plugin.settings.folders.find((f) => f.grid === key && f.name === from);
    if (!entry) return;
    const was: FolderSpace = { ...entry };
    const gridName = this.gridNameFor(key);
    const members = next.name !== from ? this.membersIn(gridName, from) : [];
    const oldPrefix = `${from}/`;
    const childRenames: Array<{ child: FolderSpace; prev: string; nextName: string }> =
      next.name !== from
        ? this.plugin.settings.folders
            .filter((f) => f.grid === key && f.name.startsWith(oldPrefix))
            .map((child) => ({
              child,
              prev: child.name,
              nextName: `${next.name}/${child.name.slice(oldPrefix.length)}`,
            }))
        : [];

    entry.name = next.name;
    entry.icon = next.icon;
    if (next.color) entry.color = next.color;
    else delete entry.color;
    if (next.autoReference) entry.autoReference = true;
    else delete entry.autoReference;
    if (next.defaultTags) entry.defaultTags = next.defaultTags;
    else delete entry.defaultTags;

    for (const c of childRenames) c.child.name = c.nextName;
    if (next.name !== from) {
      this.repointSavedViews({ grid: key, folder: from }, { grid: key, folder: next.name });
    }

    if (this.openFolder === from) {
      this.openFolder = next.name;
      this.spaceBar?.setFolder(next.name);
    } else if (this.openFolder && this.openFolder.startsWith(oldPrefix) && next.name !== from) {
      this.openFolder = `${next.name}/${this.openFolder.slice(oldPrefix.length)}`;
      this.spaceBar?.setFolder(this.openFolder);
    }
    await this.plugin.saveSettings();
    if (next.name !== from && this.byFolders) {
      await this.plugin.placement.renameFolder(gridName, from, next.name);
    } else {
      if (members.length > 0) await this.assign(members, gridName, next.name);
      for (const c of childRenames) {
        const cm = this.membersIn(gridName, c.prev);
        if (cm.length > 0) await this.assign(cm, gridName, c.nextName);
      }
    }
    this.refresh();
    if (!record) return;
    this.remember({
      label: next.name !== from ? `Rename ${from}` : `Edit ${from}`,
      undo: () => this.renameFolderDef(next.name, was, false),
      redo: () => this.renameFolderDef(from, next, false),
    });
  }

  private async removeFolderDef(name: string, record = true, grid?: string): Promise<void> {
    const key = grid ?? this.folderGridKey();
    const folder = this.plugin.settings.folders.find((f) => f.grid === key && f.name === name);
    if (folder) await this.removeFolderDefs([folder], record);
  }

  private gridsController(): GridsController {
    const settings = this.plugin.settings;

    return {
      home: () => this.homeGrid(),
      byFolders: () => this.byFolders,
      grids: () => settings.grids,
      memberCount: (name) => membersOf(this.plugin.index.records(), name).length,

      // Every tile, typed and tallied together. A rule is written against the
      // whole vault, so the active grid's vocabulary would be the wrong one,
      // and its counts would not survive switching to the grid being made.
      ruleWorld: () => {
        const tiles = buildTiles(
          this.plugin.index.records(),
          this.plugin.archiver.cache,
          this.unloadable
        );
        const defs = this.allDefs(tiles);
        return {
          defs,
          facets: facetsOf(tiles, defs),
          matches: (rules) => smartMembers(tiles, rules, defs).length,
        };
      },

      create: (space) => this.createGridDef(space),
      rename: (from, next) => this.renameGridDef(from, next),
      reorder: (index, delta) => this.reorderGridDef(index, delta),
      remove: (index) => this.removeGridDef(index),
      demote: (name, into) => this.demoteGrid(name, into),
      confirmRemove: (name) => this.confirmDeleteGrid(name),
    };
  }

  /** The grid definition changes, each recording its own reverse. */
  private async createGridDef(space: GridSpace, record = true): Promise<void> {
    const settings = this.plugin.settings;
    settings.grids.push(space);
    // In folder mode the directory is what makes the grid exist at all: the
    // registry is read back off the tree, and an entry with no folder would
    // be dropped the next time it is.
    if (this.byFolders && !isSmartGrid(space)) await this.plugin.placement.createGrid(space.name);
    await this.plugin.saveSettings();
    // Stay where you are. Switching to the new grid put you on an empty wall
    // (or, for a view, a wall you did not ask to see) with the wall you were
    // working on gone from under you; the switcher has it when you want it.
    this.refresh();
    if (!record) return;
    this.remember(
      {
        label: `New category ${space.name}`,
        undo: () => this.removeGridDef(settings.grids.indexOf(space), false),
        redo: () => this.createGridDef(space, false),
      },
      `Library: created ${space.name}`
    );
  }

  private async renameGridDef(from: string, next: GridSpace, record = true): Promise<void> {
    const settings = this.plugin.settings;
    const members = membersOf(this.plugin.index.records(), from).map((r) => r.path);
    let was: GridSpace;
    // Read before the branch below moves it. Home's key is "" whatever it is
    // called, so a home rename has no tile size to carry.
    const renamingHome = from === settings.homeGridName;

    if (from === settings.homeGridName) {
      was = { name: settings.homeGridName, icon: settings.homeGridIcon };
      settings.homeGridName = next.name;
      settings.homeGridIcon = next.icon;
    } else {
      const entry = settings.grids.find((grid) => grid.name === from);
      if (!entry) return;
      was = { ...entry };
      entry.name = next.name;
      entry.icon = next.icon;
      // Absent means none, for both: the colour picker and the description
      // screen say so by leaving the key off what they hand in, and an
      // assignment would put `undefined` in the file instead of nothing.
      if ("color" in next) entry.color = next.color;
      else delete entry.color;
      if ("description" in next) entry.description = next.description;
      else delete entry.description;
      if (next.autoReference) entry.autoReference = true;
      else delete entry.autoReference;
      if (next.defaultTags) entry.defaultTags = next.defaultTags;
      else delete entry.defaultTags;
      if (next.rules !== undefined) entry.rules = next.rules;
      if (next.name !== from) {
        this.repointSavedViews({ grid: from, folder: "" }, { grid: next.name, folder: "" });
      }
    }
    if (settings.activeGrid === from) settings.activeGrid = next.name;
    this.sidebar?.moveFold(from, next.name);
    /*
     * The look itself rides on the grid object and needs nothing here. Tile
     * size is the exception: it is kept in a map by name, because it is the
     * one part of a look that does not travel to another device, and a map
     * keyed by name is what a rename can orphan.
     */
    if (!renamingHome && next.name !== from) {
      const stage = settings.gridTileSizes[from];
      if (stage !== undefined) {
        settings.gridTileSizes[next.name] = stage;
        delete settings.gridTileSizes[from];
      }
    }
    await this.plugin.saveSettings();

    if (next.name !== from) {
      if (this.byFolders) {
        // One rename, and Obsidian carries every note and every link with
        // it. Home is the clippings folder itself, which is a setting rather
        // than a grid: renaming it renames the label, not the directory, and
        // the service leaves it alone.
        await this.plugin.placement.renameGrid(from, next.name);
      } else if (members.length > 0) {
        // Renaming home rewrites only the notes that spell it out; the rest
        // belong to it by absence and need no touching. assign() then drops
        // their key entirely, since the target is home.
        await this.assign(members, next.name);
      }
    }

    this.spaceBar?.setActive(this.activeGrid());
    this.refresh();
    if (!record) return;
    this.remember({
      label: next.name !== from ? `Rename ${from}` : `Edit ${from}`,
      undo: () => this.renameGridDef(next.name, was, false),
      redo: () => this.renameGridDef(from, next, false),
    });
  }

  private async reorderGridDef(index: number, delta: number, record = true): Promise<void> {
    const settings = this.plugin.settings;
    const target = index + delta;
    if (target < 0 || target >= settings.grids.length) return;
    const [moved] = settings.grids.splice(index, 1);
    settings.grids.splice(target, 0, moved);
    await this.plugin.saveSettings();
    if (!record) return;
    this.remember({
      label: `Move ${moved.name}`,
      undo: () => this.reorderGridDef(target, -delta, false),
      redo: () => this.reorderGridDef(index, delta, false),
    });
  }

  /**
   * A grid dragged in the rail to just before or after another. Undo puts
   * the whole list back as it was, which is simpler than working out the
   * reverse move and cannot drift from it.
   */
  private async moveGridBeside(name: string, beside: string, after: boolean): Promise<void> {
    const grids = this.plugin.settings.grids;
    const from = grids.findIndex((grid) => grid.name === name);
    const to = grids.findIndex((grid) => grid.name === beside);
    if (from < 0 || to < 0) return;
    await this.putInOrder(grids, moveBeside(grids, from, to, after), `Move ${name}`);
  }

  /** The same for a folder, among its own grid's folders. */
  private async moveFolderBeside(
    grid: string,
    name: string,
    beside: string,
    after: boolean
  ): Promise<void> {
    const folders = this.plugin.settings.folders;
    const from = folders.findIndex((folder) => folder.grid === grid && folder.name === name);
    const to = folders.findIndex((folder) => folder.grid === grid && folder.name === beside);
    if (from < 0 || to < 0) return;
    await this.putInOrder(folders, moveBeside(folders, from, to, after), `Move ${name}`);
  }

  /** A drop on the rail, whichever of its five meanings it has. */
  private async onRailDrop(drop: RailDrop): Promise<void> {
    switch (drop.kind) {
      case "grid-order":
        return this.moveGridBeside(drop.grid, drop.beside, drop.after);
      case "folder-order":
        return this.moveFolderBeside(drop.grid, drop.folder, drop.beside, drop.after);
      case "folder-move": {
        const folder = this.plugin.settings.folders.find(
          (f) => f.grid === drop.grid && f.name === drop.folder
        );
        if (folder) await this.moveFoldersTo([folder], drop.into);
        return;
      }
      case "promote":
        return this.promoteFolder(drop.grid, drop.folder, { grid: drop.beside, after: drop.after });
      case "demote":
        return this.demoteGrid(drop.grid, drop.into, { folder: drop.beside, after: drop.after });
    }
  }

  /** The clippings in one folder of one grid, whichever grid is on screen. */
  private membersOfFolder(gridKey: string, name: string): string[] {
    return filterByGrid(
      this.plugin.index.records(),
      this.gridNameFor(gridKey),
      this.plugin.settings.homeGridName,
      this.registered()
    )
      .filter((record) => record.folder.trim() === name)
      .map((record) => record.path);
  }

  /**
   * A folder made a grid of its own, with every clipping in it.
   *
   * The definitions change first and the clippings follow: in folder mode the
   * directory's move is what the registry sync hears, and by then the new
   * grid is already in the list, where the sync keeps it with its look rather
   * than adding it plain at the end. Placed beside `beside` when it was
   * dropped there, and just after the grid it came off otherwise.
   */
  private async promoteFolder(
    gridKey: string,
    name: string,
    beside?: { grid: string; after: boolean },
    record = true
  ): Promise<void> {
    const settings = this.plugin.settings;
    const folder = settings.folders.find((f) => f.grid === gridKey && f.name === name);
    if (!folder) return;
    const refusal =
      promotionRefusal(folder, settings.grids, settings.homeGridName) ??
      ((await this.plugin.placement.isFree(name)) ? null : `there is already a folder called ${name} beside the categories`);
    if (refusal) {
      new Notice(`Library: ${refusal}`);
      return;
    }

    const from = settings.grids.find((g) => g.name === gridKey);
    const grid = promotedGrid(folder, from);
    const members = this.membersOfFolder(gridKey, name);
    const placement = this.placementOf(members);
    const wasGrids = [...settings.grids];
    const wasFolders = [...settings.folders];
    const inside = this.openFolder === name && this.gridKey() === gridKey;

    const nextGrids = insertBeside(
      settings.grids,
      grid,
      (g) => g.name === (beside?.grid ?? gridKey),
      beside?.after ?? true
    );
    settings.grids.splice(0, settings.grids.length, ...nextGrids);
    settings.folders.splice(settings.folders.indexOf(folder), 1);
    const asFolder = { grid: gridKey, folder: name };
    const asGrid = { grid: name, folder: "" };
    this.repointSavedViews(asFolder, asGrid);
    await this.plugin.saveSettings();

    if (this.byFolders) {
      const moved = await this.plugin.placement.relocate({ grid: this.gridNameFor(gridKey), folder: name }, { grid: name });
      if (!moved) {
        this.repointSavedViews(asGrid, asFolder);
        settings.grids.splice(0, settings.grids.length, ...wasGrids);
        settings.folders.splice(0, settings.folders.length, ...wasFolders);
        await this.plugin.saveSettings();
        this.refresh();
        return;
      }
    } else if (members.length > 0) {
      await this.assign(members, name);
    }

    if (inside) this.activate(name);
    else this.refresh();
    if (!record) return;
    this.remember(
      {
        label: `Make ${name} a category`,
        undo: async () => {
          settings.grids.splice(0, settings.grids.length, ...wasGrids);
          settings.folders.splice(0, settings.folders.length, ...wasFolders);
          this.repointSavedViews(asGrid, asFolder);
          const following = settings.activeGrid === name;
          if (following) settings.activeGrid = this.gridNameFor(gridKey);
          await this.plugin.saveSettings();
          if (this.byFolders) {
            await this.plugin.placement.relocate({ grid: name }, { grid: this.gridNameFor(gridKey), folder: name });
          } else {
            await this.restorePlacement(placement, members);
          }
          if (following) this.spaceBar?.setActive(this.activeGrid());
          this.refresh();
        },
        redo: () => this.promoteFolder(gridKey, name, beside, false),
      },
      `Library: ${name} is a category now`
    );
  }

  /**
   * A grid made a folder on another, with every clipping on it.
   *
   * Refused, with the reason, for anything demotionRefusal refuses: a view, a
   * grid with folders of its own, a name the target's folders already use.
   * Placed beside `beside` among the target's folders, or after the last.
   */
  private async demoteGrid(
    name: string,
    into: string,
    beside?: { folder: string | null; after: boolean },
    record = true
  ): Promise<void> {
    const settings = this.plugin.settings;
    const grid = settings.grids.find((g) => g.name === name);
    if (!grid) return;
    const target = settings.grids.find((g) => g.name === into);
    const refusal =
      demotionRefusal(grid, target, settings.folders) ??
      ((await this.plugin.placement.isFree(into, name)) ? null : `${into} already has a folder called ${name}`);
    if (refusal) {
      new Notice(`Library: ${refusal}`);
      return;
    }

    const folder = demotedFolder(grid, into);
    const members = membersOf(this.plugin.index.records(), name).map((r) => r.path);
    const placement = this.placementOf(members);
    const wasGrids = [...settings.grids];
    const wasFolders = [...settings.folders];
    const wasStage = settings.gridTileSizes[name];
    const wasActive = settings.activeGrid;

    const last = settings.folders.filter((f) => f.grid === into).at(-1)?.name ?? null;
    const anchor = beside?.folder ?? last;
    const nextFolders = insertBeside(
      settings.folders,
      folder,
      (f) => f.grid === into && f.name === anchor,
      beside?.folder ? beside.after : true
    );
    settings.folders.splice(0, settings.folders.length, ...nextFolders);
    settings.grids.splice(settings.grids.indexOf(grid), 1);
    delete settings.gridTileSizes[name];
    const inside = settings.activeGrid === name;
    if (inside) settings.activeGrid = into;
    const asGrid = { grid: name, folder: "" };
    const asFolder = { grid: into, folder: name };
    this.repointSavedViews(asGrid, asFolder);
    await this.plugin.saveSettings();

    if (this.byFolders) {
      const moved = await this.plugin.placement.relocate({ grid: name }, { grid: into, folder: name });
      if (!moved) {
        this.repointSavedViews(asFolder, asGrid);
        settings.grids.splice(0, settings.grids.length, ...wasGrids);
        settings.folders.splice(0, settings.folders.length, ...wasFolders);
        if (wasStage !== undefined) settings.gridTileSizes[name] = wasStage;
        settings.activeGrid = wasActive;
        await this.plugin.saveSettings();
        this.refresh();
        return;
      }
    } else if (members.length > 0) {
      await this.assign(members, into, name);
    }

    if (inside) {
      this.spaceBar?.setActive(this.activeGrid());
      this.enterFolder(name);
    }
    this.refresh();
    if (!record) return;
    this.remember(
      {
        label: `Make ${name} a subcategory`,
        undo: async () => {
          settings.grids.splice(0, settings.grids.length, ...wasGrids);
          settings.folders.splice(0, settings.folders.length, ...wasFolders);
          if (wasStage !== undefined) settings.gridTileSizes[name] = wasStage;
          this.repointSavedViews(asFolder, asGrid);
          // Back onto the grid itself if the wall had followed it into the
          // folder it became, rather than left inside a folder that is gone.
          const following = settings.activeGrid === into && this.openFolder === name;
          if (following) {
            settings.activeGrid = name;
            this.openFolder = null;
            this.spaceBar?.setFolder(null);
          }
          await this.plugin.saveSettings();
          if (this.byFolders) {
            await this.plugin.placement.relocate({ grid: into, folder: name }, { grid: name });
          } else {
            await this.restorePlacement(placement, members);
          }
          if (following) this.spaceBar?.setActive(this.activeGrid());
          this.refresh();
        },
        redo: () => this.demoteGrid(name, into, beside, false),
      },
      `Library: ${name} is a subcategory of ${into} now`
    );
  }

  /**
   * Rewrites a list in place, so everything holding the settings' own array
   * sees the new order, and records the old order as its undo.
   */
  private async putInOrder<T>(list: T[], next: readonly T[], label: string, record = true): Promise<void> {
    const was = [...list];
    list.splice(0, list.length, ...next);
    await this.plugin.saveSettings();
    this.refresh();
    if (!record) return;
    this.remember({
      label,
      undo: () => this.putInOrder(list, was, label, false),
      redo: () => this.putInOrder(list, next, label, false),
    });
  }

  private async removeGridDef(index: number, record = true): Promise<void> {
    const settings = this.plugin.settings;
    const removed = settings.grids[index];
    if (!removed) return;
    // A note that still names a board brings it straight back (see
    // adoptUsedGrids), so deleting one files its notes home first, while the
    // board is still registered. Folder mode has no key to clear: removeGrid
    // below takes the folder's notes home itself.
    const members =
      !this.byFolders && !isSmartGrid(removed)
        ? membersOf(this.plugin.index.records(), removed.name).map((r) => r.path)
        : [];
    const placement = this.placementOf(members);
    if (members.length > 0) await this.assign(members, settings.homeGridName);
    settings.grids.splice(settings.grids.indexOf(removed), 1);
    this.sidebar?.moveFold(removed.name, null);
    // In folder mode there is a directory to take away, and clippings inside
    // it to bring home first. Never a delete of the clippings: a board is a
    // way of looking at them, not a container that owns them.
    if (this.byFolders && !isSmartGrid(removed)) {
      await this.plugin.placement.removeGrid(removed.name);
    }
    if (settings.activeGrid === removed.name) {
      settings.activeGrid = settings.homeGridName;
      // Home arrives whole, as it would through activate().
      this.filter = emptyFilter();
    }
    await this.plugin.saveSettings();
    this.spaceBar?.setActive(this.activeGrid());
    this.refresh();
    if (!record) return;
    this.remember(
      {
        label: `Delete ${removed.name}`,
        undo: async () => {
          settings.grids.splice(Math.min(index, settings.grids.length), 0, removed);
          await this.plugin.saveSettings();
          if (members.length > 0) await this.restorePlacement(placement, members);
          this.refresh();
        },
        redo: () => this.removeGridDef(settings.grids.indexOf(removed), false),
      },
      `Library: deleted ${removed.name}`
    );
  }
}
