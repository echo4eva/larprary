import { appName, useBoringName } from "./core/app-name";
import {
  ItemView,
  MarkdownView,
  Notice,
  ObsidianProtocolData,
  Platform,
  Plugin,
  addIcon,
  getAllTags,
  TAbstractFile,
  TFile,
  WorkspaceLeaf,
  normalizePath,
  parseYaml,
  requestUrl,
} from "obsidian";
import { readArticle } from "./article";
import { todayISO } from "./core/dates";
import { splitFrontmatter } from "./core/scan";
import { editNoteInMarkdown, editQuoteInMarkdown, entryAt } from "./core/annotations";
import type { EntryPlace } from "./core/annotations";
import {
  appendNoteToMarkdown,
  extractNoteEntriesFromMarkdown,
  insertNoteInMarkdown,
  normalizeItemNote,
  removeNoteFromMarkdown,
} from "./core/notes";
import {
  appendQuoteToMarkdown,
  extractQuoteEntriesFromMarkdown,
  insertQuoteInMarkdown,
  normalizeQuoteText,
  removeQuoteFromMarkdown,
} from "./core/quotes";
import type { QuoteColor } from "./core/quotes";
import { buildDiagnostics } from "./core/diagnose";
import { setToolOverrides } from "./convert";
import { ArchiveService } from "./archive-service";
import { CaptureService } from "./capture";
import { AnnotateService } from "./annotate-service";
import { PlacementService } from "./placement-service";
import { mergeByName, mergeFolders } from "./core/placement";
import type { Retired } from "./core/placement";
import type { GridSpace } from "./core/spaces";
import { orderFoldersTree } from "./core/folders";
import type { FolderSpace } from "./core/folders";
import { mimeForPath, pathFromFileUrl, titleFromPath } from "./core/file-clip";
import { nodeRequire } from "./core/system";
import { VisionService } from "./vision-service";
import { ArrivalCheck } from "./arrival-check";
import { NotificationCenter } from "./notifications";
import { ClippingIndex } from "./index-store";
import { QuickOpenClippingModal } from "./quick-open-modal";
import { openHubItem } from "./reader-router";
import { tilesForRecord } from "./core/tile";
import { GokoSettings, DEFAULT_SETTINGS, LEGACY_KEY_SECRET } from "./core/settings";
import { guideMarkdown, guideOwed, guidePath, guideStep } from "./core/guide";
import { isStage } from "./core/density";
import { settledRules } from "./core/rules";
import { describesOnLanding, isArrivalMode } from "./core/arrivals";
import {
  PLAIN_FOLDER_ICON,
  PLAIN_GRID_ICON,
  SHARED_CONFIG_KEYS,
  SHARED_FILE,
  configHash,
  defaultShared,
  descendsFrom,
  extractLegacyLocalShared,
  extractShared,
  lineageOf,
  mergeLegacyLocalShared,
  nextLineage,
  publishesShared,
  parseShared,
  rebaseShared,
  serializeShared,
  sharedOf,
  withShared,
} from "./core/shared-config";
import type { SharedConfig } from "./core/shared-config";
import { describeFiles, downloadedVideos, humanBytes, notesToReread, planFileDeletion } from "./core/media-refs";
import type { Sweepable } from "./core/media-refs";
import { pdfReadReport } from "./core/pdf";
import { installRepair } from "./repair";
import { classifyDrop, describeSkipped, describeUnsaved, titleForDropped } from "./core/drop";
import { ClipUrlModal } from "./clip-url-modal";
import type { ClipOrder } from "./clip-url-modal";
import { VideoPlaces } from "./core/video-place";
import type { Destination } from "./window-rows";
import { cleanUrl, isHttpUrl, sharedHttpUrl } from "./core/resolve";
import type { ReadingStatus } from "./core/reading";
import { withTags } from "./core/tag-suggest";
import type { KnownValue } from "./core/tag-suggest";
import { adoptUsedGrids, isSmartGrid, sharedClipGrid } from "./core/spaces";
import { LIBRARY_ICON_ID, LIBRARY_ICON_SVG } from "./core/icon";
import { ConfirmSweepModal, ConfirmVideosModal } from "./confirm";
import { findOrphans, removeMedia, staleKeys } from "./sweep";
import { GokoSettingTab } from "./settings-tab";
import type { ClippingRecord } from "./core/scan";
import { buildWebClipperTemplate, webClipperFilename } from "./core/web-clipper";
import { GokoView, VIEW_TYPE_GRID } from "./view";
import { NoteLinksService } from "./note-links-service";
import { ProgressTracker } from "./progress-tracker";
import { WebViewerCategoryBar } from "./webviewer-category-bar";
import { canonicalLinkKey } from "./core/note-links";
import type { ProgressState } from "./core/progress";
import { EpubReaderView, VIEW_TYPE_EPUB } from "./epub-view";
import { settled } from "./core/settle";
import { offerUndo } from "./undo-notice";
import { PdfNotesDock } from "./reader-notes-dock";
import type { ReaderAnnotationActions } from "./reader-notes-dock";

interface FilingJob {
  url: string;
  key: string;
  gridName: string;
  folderName: string;
}

const MAX_FILING_CONCURRENCY = 2;

/**
 * How long the library must have been still before a board is registered for
 * a `grid:` value that has none. Long enough for a rename to finish
 * rewriting its notes; short enough that a note saved with a new value has
 * its board before anyone looks for it.
 */
const USED_GRIDS_SETTLE_MS = 600;

/**
 * Set on this device while the videos of older items are still being fetched:
 * true when the deleted ones are wanted back as well, "missing" when not.
 */
const CATCHING_UP = "goko-videos-catching-up";
/** Set on this device once they have been, or the fetch was stopped. */
const CAUGHT_UP = "goko-videos-caught-up";

export default class GokoPlugin extends Plugin {
  settings: GokoSettings = DEFAULT_SETTINGS;
  index!: ClippingIndex;
  archiver!: ArchiveService;
  /** Where videos were left, on this device. */
  readonly videoPlaces = new VideoPlaces(
    () => this.app.loadLocalStorage("goko-video-places") as unknown,
    (places) => this.app.saveLocalStorage("goko-video-places", places)
  );
  capture!: CaptureService;
  annotator!: AnnotateService;
  placement!: PlacementService;
  vision!: VisionService;
  noteLinks!: NoteLinksService;
  progressTracker!: ProgressTracker;
  webViewerCategoryBar!: WebViewerCategoryBar;
  pdfNotesDock!: PdfNotesDock;
  /** What the bell on every open wall shows. The session's, never saved. */
  notifications = new NotificationCenter();
  private arrivals!: ArrivalCheck;
  /** The last shared file this device wrote, to recognise its own echo. */
  private wroteShared = "";
  /**
   * The config this device last read from or wrote to the shared file, by
   * fingerprint, and the lineage it came with. What its next write is
   * written on top of.
   */
  private sharedBase: { hash: string; lineage: string[] } = { hash: "", lineage: [] };
  /** The fingerprint of the config in the shared file as this device last
      saw it, so a save that would write the same config again does not. */
  private fileHash = "";
  /** Pre-migration vault-shared keys found at the top level of data.json on load. */
  private legacyLocalShared: Partial<SharedConfig> | null = null;
  private hadLegacyLocalSharedKeys = false;
  /**
   * Grids and folders the registry dropped this session because their folder
   * was not there, so one whose folder comes back returns as it was; see
   * mergeByName. For the session only: a folder deleted for good is gone
   * from the shared file too, and its look with it.
   */
  private retiredGrids: Retired<GridSpace> = new Map();
  /** Set once the launch has read the shared file and the library; see syncUsedGrids. */
  private usedGridsReady = false;
  private retiredFolders: Retired<FolderSpace> = new Map();
  private archiveTimer = 0;
  /**
   * Notes that appeared in the folder since the last archive pass and have
   * not yet had the rules and the model run over them. Capture announces its
   * own notes through onCreated the moment they exist; everything else — the
   * Web Clipper, a file synced in from the phone — is only known to have
   * arrived, and is dealt with once the pass that downloads its pictures is
   * done, since the model needs those pictures and the Web Clipper writes
   * its note in stages.
   *
   * Each path is kept with whether it arrived while the session was open.
   * The notes Obsidian announces while it loads the vault are the library
   * itself: they get the rules, as they always have, but not the model.
   */
  private landed = new Map<string, boolean>();
  /** The mode as it was at the last save, so a change to it can be noticed. */
  private savedFollowFolders = DEFAULT_SETTINGS.gridsFollowFolders;
  /** Paths capture has already run the rules and the model over, so the pass skips them. */
  private handledByCapture = new Set<string>();
  private filingQueue: FilingJob[] = [];
  private filingPendingKeys = new Set<string>();
  private filingActive = 0;
  private filingDone = 0;
  private filingTotal = 0;
  private filingFailed = 0;
  onFilingProgress: ((state: ProgressState | null, finishedLabel?: string) => void) | null = null;
  /**
   * Whether this launch owes the vault the start-here note. Decided from
   * data.json as it was read, since by the time the layout is ready the
   * defaults have been laid over it and a new vault looks like any other.
   */
  private guideDue = false;

  /**
   * Schedules the background archive pass, debounced: a sync storm of
   * created files coalesces into one pass instead of stacking timers, and
   * the pending timer is cleared on unload so nothing fires afterwards.
   */
  private scheduleArchive(delayMs: number): void {
    window.clearTimeout(this.archiveTimer);
    this.archiveTimer = window.setTimeout(
      () => void this.archiver.archiveMissing(this.settings.archiveOnCreate).then(() => this.settleLanded()),
      delayMs
    );
  }

  /**
   * Reads every PDF clipping's words into its note, so search can find them.
   *
   * Announced at both ends, because it opens every document in the library
   * and that is not instant. Notes already read are skipped without being
   * opened, so running it again costs a read of each note and nothing more.
   */
  async readEveryPdf(): Promise<void> {
    new Notice(`${appName()}: reading PDFs\u2026`);
    new Notice(pdfReadReport(await this.capture.readEveryPdf()));
  }

  /**
   * Rules, then the model, for every note that arrived from outside since
   * the last pass; the model only for those that came while the session was
   * open, as the field above explains. After the archive pass on purpose: by
   * now the Web Clipper has finished writing and the pictures are on disk. A
   * pass that was already running when this one asked has not finished those
   * downloads, so the notes wait for the next turn rather than being
   * described without their pictures.
   */
  private async settleLanded(): Promise<void> {
    if (this.landed.size === 0 && !this.arrivals.pending) return;
    if (this.archiver.busy) {
      this.scheduleArchive(3000);
      return;
    }
    // What arrived while this computer was closed waits for the same pass,
    // for the same reason.
    this.arrivals.settle();
    if (this.landed.size === 0) return;
    const landed = [...this.landed];
    this.landed.clear();
    for (const [path, arrivedWhileOpen] of landed) {
      if (this.handledByCapture.delete(path)) continue;
      // Its pictures are still coming, and capture runs the rules after them.
      if (this.capture.awaitsMedia(path)) {
        this.landed.set(path, arrivedWhileOpen);
        continue;
      }
      const record = this.index.get(path);
      if (!record) continue;
      await this.applyCategoryDefaultsOnArrival(record);
      const outcome = await this.annotator.applyRulesTo(record);
      if (outcome?.written.length) await this.revealProperties(outcome.written);
      if (describesOnLanding(arrivedWhileOpen, this.settings.aiAutoDescribe) && this.vision.ready) {
        this.vision.describe([path], false, true);
      }
    }
    // Whatever capture announced but the folder never reported is not coming.
    this.handledByCapture.clear();
  }

  async onload(): Promise<void> {
    addIcon(LIBRARY_ICON_ID, LIBRARY_ICON_SVG);
    this.register(() => window.clearTimeout(this.archiveTimer));
    await this.loadSettings();
    // What Obsidian puts in front of each command, and over the settings.
    this.manifest.name = appName();
    // After the settings, because it needs the clippings folder to know where
    // to look, and before anything reads a grid.
    await this.syncShared();

    // Before the index, which asks it where a path files a clipping.
    this.placement = new PlacementService(this.app, () => this.settings);
    this.index = new ClippingIndex(
      this.app,
      () => this.settings.clippingsFolder,
      parseYaml,
      (path) => (this.placement.byFolders ? this.placement.placementOf(path) : null)
    );
    this.archiver = new ArchiveService(
      this.app,
      this.index,
      () => this.settings,
      this.manifest.dir ?? `${this.app.vault.configDir}/plugins/${this.manifest.id}`
    );
    await this.archiver.loadCache();
    this.capture = new CaptureService(
      this.app,
      () => this.settings,
      this.archiver,
      this.index,
      (grid) => this.placement.folderFor(grid)
    );
    this.annotator = new AnnotateService(this.app, () => this.settings);
    // Rules run the moment a clipping lands, from here rather than from the
    // wall, so they run whether or not the wall is open.
    this.vision = new VisionService(
      this.app,
      () => this.settings,
      this.index,
      this.archiver,
      this.annotator
    );
    this.arrivals = new ArrivalCheck(this, () => this.settings, this.index, this.vision, this.notifications);
    this.noteLinks = new NoteLinksService(
      this.app,
      () => this.settings.clippingsFolder,
      this.index
    );
    this.progressTracker = new ProgressTracker(this.app, this.index, () => this.settings.clippingsFolder);
    this.register(() => this.progressTracker.dispose());
    this.webViewerCategoryBar = new WebViewerCategoryBar(this.app, this.index, {
      getSettings: () => this.settings,
      knownTags: () => this.knownTags(),
      onCreateCategory: (space) => this.createCategory(space),
      onAssignUrlToCategory: async (url, gridName, folderName) => {
        await this.assignUrlToCategory(url, gridName, folderName);
      },
      onToggleDoneForUrl: async (url) => {
        await this.toggleDoneForUrl(url);
      },
      onSaveQuoteForUrl: async (url, quote, color, note) => {
        await this.saveQuoteForUrl(url, quote, color, note);
      },
      onUpdateQuoteForUrl: async (url, index, patch) => {
        await this.updateQuoteForUrl(url, index, patch);
      },
      onRemoveQuoteForUrl: async (url, index) => {
        await this.removeQuoteForUrl(url, index);
      },
      onAddNoteForUrl: (url, note) => this.addNoteForUrl(url, note),
      onUpdateNoteForUrl: async (url, index, note) => {
        await this.updateNoteForUrl(url, index, note);
      },
      onRemoveNoteForUrl: async (url, index) => {
        await this.removeNoteForUrl(url, index);
      },
      onResizeSidebar: (width) => {
        this.settings.webViewerSidebarWidth = width;
        void this.saveSettings();
      },
    });
    this.register(() => this.webViewerCategoryBar.dispose());

    const readerAnnotationActions: ReaderAnnotationActions = {
      getSettings: () => this.settings,
      onAddQuote: (path, quote, color, note) => this.addQuoteToItem(path, quote, false, color, note),
      onUpdateQuote: (path, idx, patch) => this.updateQuoteOnItem(path, idx, patch),
      onRemoveQuote: (path, idx) => this.deleteFromReader("quote", path, idx),
      onAddNote: (path, note) => this.addNoteToItem(path, note),
      onUpdateNote: (path, idx, note) => this.updateNoteOnItem(path, idx, note),
      onRemoveNote: (path, idx) => this.deleteFromReader("note", path, idx),
      onResizeSidebar: (width) => {
        this.settings.webViewerSidebarWidth = width;
        void this.saveSettings();
      },
    };
    this.pdfNotesDock = new PdfNotesDock(
      this.app,
      this.index,
      this.progressTracker,
      readerAnnotationActions
    );
    this.register(() => this.pdfNotesDock.destroy());
    const adoptWhenQuiet = settled(() => void this.syncUsedGrids(), USED_GRIDS_SETTLE_MS, window);
    this.register(() => adoptWhenQuiet.cancel());
    this.index.onChange(() => {
      adoptWhenQuiet.call();
      this.webViewerCategoryBar.refreshStates();
      this.pdfNotesDock.refreshAll();
    });
    // A re-clip of something already saved: the rules may have changed since
    // it was first kept, and either way the encounter is stamped so the
    // recently-updated order can carry it to the top.
    this.capture.onDuplicate = async (path) => {
      const record = this.index.get(path);
      const outcome = record ? await this.annotator.applyRulesTo(record) : null;
      if (outcome?.written.length) await this.revealProperties(outcome.written);
      // A write of its own already stamped it; this is for the common case
      // where the rules had nothing left to add.
      if (!outcome?.changed) await this.annotator.touch(path);
    };
    this.archiver.videoAddress = (source) => this.capture.videoAddress(source);
    this.archiver.leaveAlone = (path) => this.capture.awaitsMedia(path);
    this.capture.onCreated = (path, quiet) => {
      this.handledByCapture.add(path);
      const record = this.index.get(path);
      if (!record) return;
      void this.annotator.applyRulesTo(record).then((outcome) => {
        // The reveal is an animation on one card. In a batch it would be
        // five hundred of them, over cards nobody is looking at yet.
        if (!quiet && outcome?.written.length) void this.revealProperties(outcome.written);
        // After the rules, so the model is offered a vocabulary the rules
        // have already added to, and only when asked to spend the money.
        //
        // Never from a batch. Auto-describe is a per-clip convenience, and a
        // five-hundred-file import would turn it into five hundred paid
        // calls started by a loop rather than by a person. What a batch does
        // instead is offer, once, when it is finished.
        if (!quiet && this.settings.aiAutoDescribe && this.vision.ready) {
          this.vision.describe([path]);
        }
      });
    };

    this.registerView(
      VIEW_TYPE_GRID,
      (leaf: WorkspaceLeaf) => new GokoView(leaf, this)
    );
    this.registerView(
      VIEW_TYPE_EPUB,
      (leaf: WorkspaceLeaf) =>
        new EpubReaderView(
          leaf,
          this.index,
          this.progressTracker,
          () => this.settings,
          () => this.saveSettings(),
          readerAnnotationActions
        )
    );
    // Obsidian throws when another plugin already opens .epub files, which
    // would stop this one from loading at all. That plugin keeps the files.
    try {
      this.registerExtensions(["epub"], VIEW_TYPE_EPUB);
    } catch (error) {
      console.warn("Larprary: another plugin already opens EPUB files.", error);
    }
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        this.progressTracker.attachToLeaf(leaf);
        this.webViewerCategoryBar.attachToLeaf(leaf);
        this.pdfNotesDock.syncWorkspace();
      })
    );
    // Freshly opened tabs fire active-leaf-change while still "empty", before
    // setViewState turns them into "webviewer" / "pdf" / "markdown".
    this.registerEvent(
      this.app.workspace.on("layout-change", () => {
        this.progressTracker.attachToLeaf(
          this.app.workspace.getActiveViewOfType(ItemView)?.leaf ?? null
        );
        this.webViewerCategoryBar.syncAll();
        this.pdfNotesDock.syncWorkspace();
      })
    );
    this.app.workspace.onLayoutReady(() => {
      this.webViewerCategoryBar.syncAll();
      this.pdfNotesDock.syncWorkspace();
    });
    // obsidian://larprary?url=… — the share-sheet route in. An iOS Shortcut
    // hands the shared link straight here, so clipping from another app
    // never touches the clipboard. Prose around the link is tolerated
    // because share sheets send captions, not bare URLs.
    const handleClipUri = (params: ObsidianProtocolData): void => {
      const raw = params.url ?? params.text ?? "";
      const url = sharedHttpUrl(raw);
      if (!url) {
        // The received text is shown so a broken Shortcut diagnoses itself:
        // empty means nothing arrived, %3A soup means over-encoding.
        new Notice(
          raw
            ? `${appName()}: no link in the shared text (got "${raw.slice(0, 80)}")`
            : `${appName()}: the share arrived empty`
        );
        return;
      }
      // The view first, so the capture's progress bar has a wall to sit on
      // and the clipped tile has somewhere to fly in.
      void this.activateView().then((view) => {
        const s = this.settings;
        const grid = sharedClipGrid(s.sharedClipTarget, s.activeGrid, s.homeGridName, s.grids);
        // The last opened one is filed as a clip made in the app is, into the
        // subcategory too when one is open.
        if (s.sharedClipTarget === "last-opened" || (grid === null && !view)) {
          return this.capture.capture(url);
        }
        if (grid !== null) return this.capture.capture(url, grid);
        view?.pickGridAndClip(url);
      });
    };
    this.registerObsidianProtocolHandler("larprary", handleClipUri);

    this.addSettingTab(new GokoSettingTab(this.app, this));
    installRepair(this);

    this.addRibbonIcon(LIBRARY_ICON_ID, `Open ${appName()}`, () => {
      void this.activateView();
    });

    this.addCommand({
      id: "open",
      name: "Open",
      callback: () => void this.activateView(),
    });

    this.addCommand({
      id: "toggle-view-mode",
      name: "Toggle Table / Wall view",
      checkCallback: (checking: boolean) => {
        const view = this.app.workspace.getActiveViewOfType(GokoView);
        if (!view?.canSwitchMode) return false;
        if (!checking) view.toggleViewMode();
        return true;
      },
    });

    this.addCommand({
      id: "cycle-sidebar",
      name: "Cycle left sidebar (Expanded / Icons only / Collapsed)",
      checkCallback: (checking: boolean) => {
        const view = this.app.workspace.getActiveViewOfType(GokoView);
        if (!view) return false;
        if (!checking) view.cycleSidebarMode();
        return true;
      },
    });

    this.addCommand({
      id: "show-from-notes",
      name: "Show links from vault",
      callback: () => {
        void this.activateView().then((view) => view?.showFromNotes());
      },
    });

    // Registered as a command rather than left to the view's own key
    // listener: ⌘K is a core default (Insert Markdown link), so Obsidian's
    // dispatcher claims the chord before a DOM listener ever sees it. Going
    // through the command system is what puts the wall's search on the key,
    // and it makes the binding reassignable in Settings → Hotkeys like
    // everything else.
    this.addCommand({
      id: "open-search",
      name: "Search",
      checkCallback: (checking: boolean) => {
        const view = this.app.workspace.getActiveViewOfType(GokoView);
        if (!view) return false;
        if (!checking) view.togglePalette();
        return true;
      },
    });

    this.addCommand({
      id: "quick-open",
      name: "Quick-open item",
      callback: () => {
        const records = this.index.records();
        if (records.length === 0) {
          new Notice(`${appName()}: no items saved yet`);
          return;
        }
        new QuickOpenClippingModal(this.app, records, (rec, external) => {
          const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)[0];
          const view = leaf?.view instanceof GokoView ? leaf.view : null;
          if (view) {
            view.openRecordDirectly(rec, external);
          } else {
            const model = tilesForRecord(rec, this.archiver.cache)[0];
            if (model) {
              void openHubItem(this.app, model, this.archiver.cache, {
                preferWebViewer: !external && this.settings.openWebInViewer,
                externalBrowser: external,
                readerModeDomains: this.settings.readerModeDomains ?? [],
              });
            }
          }
        }).open();
      },
    });

    this.addCommand({
      id: "open-filter",
      name: "Open filter",
      checkCallback: (checking: boolean) => {
        const view = this.app.workspace.getActiveViewOfType(GokoView);
        if (!view) return false;
        if (!checking) view.openBasesFilter();
        return true;
      },
    });

    this.addCommand({
      id: "manage-tags",
      name: "Manage tags",
      callback: () => {
        void this.activateView().then((view) => view?.openTagManager());
      },
    });

    this.addCommand({
      id: "bulk-import",
      name: "Import links or bookmarks",
      callback: () => {
        void this.activateView().then((view) => view?.openBulkImport());
      },
    });

    this.addCommand({
      id: "bulk-export",
      name: "Export",
      callback: () => {
        void this.activateView().then((view) => view?.openBulkExport());
      },
    });

    this.addCommand({
      id: "webviewer-clip-page",
      name: "Clip current Web Viewer page",
      checkCallback: (checking: boolean) => {
        if (!this.webViewerCategoryBar?.hasActiveWebViewer()) return false;
        if (!checking) void this.webViewerCategoryBar.clipActivePage();
        return true;
      },
    });

    this.addCommand({
      id: "webviewer-highlight-selection",
      name: "Highlight selection in Web Viewer",
      checkCallback: (checking: boolean) => {
        if (!this.webViewerCategoryBar?.hasActiveWebViewer()) return false;
        if (!checking) void this.webViewerCategoryBar.highlightActiveSelection();
        return true;
      },
    });

    this.addCommand({
      id: "webviewer-toggle-sidebar",
      name: "Toggle Web Viewer notes sidebar",
      checkCallback: (checking: boolean) => {
        if (!this.webViewerCategoryBar?.hasActiveWebViewer()) return false;
        if (!checking) this.webViewerCategoryBar.toggleActiveSidebar();
        return true;
      },
    });

    this.addCommand({
      id: "copy-annotations",
      name: "Copy quotes & notes as Markdown",
      checkCallback: (checking: boolean) => {
        const view = this.app.workspace.getActiveViewOfType(GokoView);
        const hasWv = this.webViewerCategoryBar?.hasActiveWebViewer() ?? false;
        if (!view && !hasWv) return false;
        if (!checking) {
          if (view) void view.copySelectedAnnotations();
          else void this.webViewerCategoryBar.copyActiveAnnotations();
        }
        return true;
      },
    });

    // One command for whatever is on the clipboard, as paste is: a picture
    // or a video is saved as itself, text is taken as a link.
    //
    // No default chord, and none of the commands here has one. A plugin that
    // ships bindings takes them from whatever the person already put there,
    // which is why the directory asks not to; the plus button in the dock and
    // this row in the palette are how the action is reached, and Settings →
    // Hotkeys is where anyone who wants a chord picks their own.
    this.addCommand({
      id: "clip-from-clipboard",
      name: "Clip from clipboard",
      checkCallback: (checking: boolean) => {
        const view = this.app.workspace.getActiveViewOfType(GokoView);
        if (!view) return false;
        if (!checking) void this.clipFromClipboard();
        return true;
      },
    });

    // The way back to the start-here note once it has been closed or deleted.
    // The empty wall offers the same thing as a button.
    this.addCommand({
      id: "open-guide",
      name: "Open guide",
      callback: () => void this.openGuide(),
    });

    this.addCommand({
      id: "describe-undescribed",
      name: "Describe every clipping without a summary (AI)",
      callback: () => this.vision.describeUndescribed(),
    });

    this.addCommand({
      id: "apply-domain-rules",
      name: "Apply domain rules to all clippings",
      callback: () => void this.applyDomainRules(),
    });

    // For the PDFs that were in the library before it could read them. New
    // ones are read as they are clipped; this is the way back over the rest.
    this.addCommand({
      id: "read-pdf-text",
      name: "Read the text out of every PDF",
      callback: () => void this.readEveryPdf(),
    });

    this.addCommand({
      id: "migrate-grids-to-folders",
      name: "Move clippings into their category folders",
      checkCallback: (checking: boolean) => {
        if (!this.placement.byFolders) return false;
        if (!checking) void this.migratePlacement();
        return true;
      },
    });

    this.addCommand({
      id: "rescan-clippings",
      name: "Rescan clippings folder",
      callback: () => {
        void this.index.rebuild().then(() => {
          new Notice(`${appName()}: clippings rescanned`);
        });
      },
    });

    this.addCommand({
      id: "sweep-orphan-media",
      name: "Remove orphaned media",
      callback: () => this.sweepOrphanMedia(),
    });

    // The wall's whole pipeline runs blind on mobile, where there is no
    // console to ask; this puts the paint's own arithmetic on the clipboard
    // so a phone can answer "why is this tile missing" by pasting.
    this.addCommand({
      id: "copy-diagnostics",
      name: "Copy diagnostics",
      callback: async () => {
        const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)[0];
        const view = leaf?.view instanceof GokoView ? leaf.view : null;
        const state = view?.diagnosticState();
        const report = buildDiagnostics({
          version: this.manifest.version,
          platform: Platform.isMobile ? "mobile" : "desktop",
          activeGrid: state?.grid ?? this.settings.activeGrid,
          home: this.settings.homeGridName,
          registered: this.settings.grids.map((grid) => grid.name),
          records: this.index.records(),
          cache: this.archiver.cache,
          unloadable: state?.unloadable ?? [],
          filtered: state?.filtered ?? false,
        });
        const text = [report, ...(state?.playback ?? [])].join("\n");
        await navigator.clipboard.writeText(text);
        new Notice(`${appName()}: diagnostics copied to the clipboard`);
      },
    });

    this.addCommand({
      id: "archive-clipping-media",
      name: "Download all clipping media",
      callback: () => this.archiveAllMedia(),
    });

    // Updating the plugin or switching it on loads it too, long after the start.
    const starting = !this.app.workspace.layoutReady;
    this.app.workspace.onLayoutReady(() => {
      // Not at load. While Obsidian is still listing the vault it reports
      // every folder and file as created, one at a time, and a registry
      // reconciled on each of those saw a tree with only some of the grids
      // in it: it dropped the rest, then brought each back plain as its
      // folder was listed, and saved that. Every launch of a large vault cost
      // it its icons and colours. The tree is whole from here.
      this.watchFolders();
      this.watchShared();
      // A sync may have delivered the shared file while the vault was loading,
      // which is before anything was listening for it.
      const sharedRead = this.rereadShared();
      // Here and not at load: whether the note is already there is a
      // question for the vault index, and a new tab needs a workspace to go in.
      void this.handOverGuide().then(() => {
        const when = this.settings.openAtStart;
        if (starting && (when === "always" || (when === "mobile" && Platform.isMobile))) void this.activateView();
      });
      // The folder tree is only readable once the vault index is up, so the
      // registry is reconciled here rather than at load, and before the
      // clippings are read: a card's grid comes from its path either way,
      // but the wall needs the grid to be registered to show it as one.
      //
      // The rebuild is waited for, since what arrived while this computer was
      // closed is counted from the finished library.
      const rebuilt = this.syncRegistry().then(() => this.index.rebuild());
      // Boards are adopted only once both halves of what they are measured
      // against are here: the shared file's grids, so a board it already has is
      // not made again plain, and the finished library, so none is made from a
      // half-read one.
      void Promise.all([sharedRead, rebuilt]).then(() => {
        this.usedGridsReady = true;
        return this.syncUsedGrids();
      });
      void rebuilt.then(() => {
        // Also once where videos were kept before older ones were fetched at all.
        const left: unknown = this.app.loadLocalStorage(CATCHING_UP);
        if (this.settings.downloadVideos && (left || !this.app.loadLocalStorage(CAUGHT_UP))) {
          void this.catchUpVideos(left === true);
        }
        this.arrivals.count();
        void this.noteLinks.scanAll();
        // Archiving runs behind the grid, which is already showing remote
        // covers, and tiles swap to local files as they arrive. With
        // downloads off the pass still runs, for the previews of files
        // already in the vault, and fetches nothing.
        this.scheduleArchive(1500);
      });
    });

    // When the folder is not being watched, only files already on the wall
    // keep tracking their edits; a new arrival waits for a rescan or the
    // next launch. Explicit clips are unaffected: capture feeds the index
    // directly rather than through these events.
    const admits = (path: string): boolean =>
      this.settings.watchClippings || this.index.get(path) !== undefined;

    this.registerEvent(
      this.app.vault.on("create", (f: TAbstractFile) => {
        if (!(f instanceof TFile)) return;
        void this.followMedia(f, null);
        if (this.app.workspace.layoutReady) void this.noteLinks.onFileChanged(f);
        if (!admits(f.path)) return;
        const isNew = this.index.get(f.path) === undefined;
        // Read now, not once the note is indexed: by then the layout may be
        // ready for a file that was announced while the vault was loading.
        const arrivedWhileOpen = this.app.workspace.layoutReady;
        void this.index.handleModify(f).then(() => {
          // A note the folder gained, whoever wrote it, gets the rules and,
          // if it came while the session was open, the model, once its
          // pictures are down — see settleLanded.
          if (isNew && this.index.get(f.path)) this.landed.set(f.path, arrivedWhileOpen);
          // The Web Clipper writes the body and frontmatter in stages, so
          // give it a moment before scanning for media to download.
          this.scheduleArchive(this.settings.archiveOnCreate ? 2000 : 4000);
        });
      })
    );
    this.registerEvent(
      this.app.vault.on("modify", (f: TAbstractFile) => {
        if (!(f instanceof TFile)) return;
        void this.noteLinks.onFileChanged(f);
        if (!admits(f.path)) return;
        void this.index.handleModify(f).then(() => {
          // A note given a video, a GIF or a HEIC after it was written gets
          // its still now rather than on the next launch: see adoptEmbeds.
          const record = this.index.get(f.path);
          if (record) void this.archiver.adoptEmbeds(record);
        });
      })
    );
    this.registerEvent(
      this.app.vault.on("delete", (f: TAbstractFile) => {
        this.index.handleDelete(f.path);
        this.noteLinks.onFileDeleted(f.path);
        if (f instanceof TFile) void this.followDeletedMedia(f);
      })
    );
    this.registerEvent(
      this.app.vault.on("rename", (f: TAbstractFile, oldPath: string) => {
        if (!(f instanceof TFile)) return;
        void this.followMedia(f, oldPath);
        this.noteLinks.onFileRenamed(oldPath, f);
        if (!admits(oldPath)) return;
        void this.index.handleRename(f, oldPath).then(() => {
          // A note written elsewhere, where Obsidian puts a new one, and
          // moved into the folder with its video already in it: no edit
          // follows to give that video its still. See adoptEmbeds.
          const record = this.index.get(f.path);
          if (record) void this.archiver.adoptEmbeds(record);
        });
      })
    );

    // Frontmatter arrives through the metadata cache, which resolves after
    // the file write. Without this the first scan of a fresh clipping sees
    // no categories or status.
    this.registerEvent(
      this.app.metadataCache.on("changed", (f: TFile) => {
        if (admits(f.path)) void this.index.handleModify(f);
      })
    );
  }

  /**
   * Reads again the clippings that embed a file which has just appeared in
   * the vault or moved, and gives each what it embeds now: see
   * notesToReread for which those are, and adoptEmbeds for what they get.
   *
   * Not while Obsidian lists the vault at start-up, when every file is
   * announced as created and the index is read whole once the layout is
   * ready.
   */
  private async followMedia(file: TFile, oldPath: string | null): Promise<void> {
    if (file.extension === "md" || !this.app.workspace.layoutReady) return;
    const exists = (path: string): boolean =>
      this.app.vault.getFileByPath(normalizePath(path)) !== null;
    // Taken before anything is awaited, while the index still has the old path.
    const covered =
      oldPath === null ? [] : this.index.records().filter((record) => record.cover === oldPath);
    // First, so that the notes read below find the entry, and its still, at
    // the new place and have nothing to draw.
    if (oldPath !== null) await this.archiver.followMove(oldPath, file.path);
    // Obsidian keeps links up to date when a file moves, but `cover:` is a
    // plain path to it, so that one is ours to correct.
    for (const { path } of covered) {
      const note = this.app.vault.getFileByPath(path);
      if (!note) continue;
      try {
        await this.app.fileManager.processFrontMatter(note, (fm: Record<string, unknown>) => {
          fm.cover = file.path;
        });
      } catch (error) {
        new Notice(`${appName()}: could not update the cover of ${note.basename} (${String(error)})`);
      }
    }
    for (const path of notesToReread(this.index.records(), file, oldPath, exists)) {
      const note = this.app.vault.getFileByPath(path);
      if (!note) continue;
      await this.index.handleModify(note);
      const record = this.index.get(path);
      if (record) await this.archiver.adoptEmbeds(record);
    }
  }

  /**
   * Lets go of a video, a GIF or a picture that has left the vault: the
   * cache stops describing it, the clippings that embed it are read again,
   * so a card that stood on a video moves on to what else the note embeds
   * and becomes a title only when nothing is left, and its derived still
   * goes to the trash after it. See planFileDeletion.
   *
   * Not while Obsidian lists the vault at start-up, as with followMedia.
   * Harmless when Goko itself deleted the file, in the orphan sweep or with
   * a clipping: the entries are then already gone, and a still that went
   * with it is skipped below because it is no longer there.
   */
  private async followDeletedMedia(file: TFile): Promise<void> {
    if (file.extension === "md" || !this.app.workspace.layoutReady) return;
    const exists = (path: string): boolean =>
      this.app.vault.getFileByPath(normalizePath(path)) !== null;
    const plan = planFileDeletion(this.archiver.cache.entries(), this.index.records(), file, exists);
    if (plan.drop.length > 0 || plan.unthumb.length > 0 || plan.keep.length > 0) {
      await this.archiver.forget(plan.drop, plan.unthumb, plan.keep);
    }
    for (const path of plan.trash) {
      const still = this.app.vault.getFileByPath(normalizePath(path));
      if (!still) continue;
      try {
        await this.app.fileManager.trashFile(still);
      } catch (error) {
        if (this.app.vault.getFileByPath(still.path)) {
          new Notice(`${appName()}: could not remove ${still.name} (${String(error)})`);
        }
      }
    }
    for (const path of plan.reread) {
      const note = this.app.vault.getFileByPath(path);
      if (note) await this.index.handleModify(note);
    }
  }

  /**
   * Offers up everything in the attachment folder that no clipping points
   * at any more: media left behind by deletions that predate reference
   * counting, and captures whose note was removed before it was written.
   *
   * Asks first, always, and moves to Obsidian's trash rather than deleting,
   * because the plugin is guessing about files it did not just create.
   */
  sweepOrphanMedia(): void {
    const orphans = findOrphans(
      this.app,
      this.index.records(),
      this.archiver.cache,
      this.settings.attachmentFolder
    );

    // Rows pointing at files that are already gone cost nothing to keep but
    // make the archiver skip a re-download it should do, so they go either
    // way, sweep or no sweep.
    const stale = staleKeys(this.app, this.archiver.cache);

    if (orphans.paths.length === 0) {
      if (stale.length > 0) {
        for (const key of stale) this.archiver.cache.delete(key);
        void this.archiver.saveCache();
      }
      new Notice(`${appName()}: no orphaned media to remove`);
      return;
    }

    new ConfirmSweepModal(this.app, orphans, describeFiles(orphans), () => {
      void (async () => {
        const removed = await removeMedia(this.app, this.archiver.cache, orphans.paths);
        for (const key of stale) this.archiver.cache.delete(key);
        await this.archiver.saveCache();
        new Notice(
          `${appName()}: ${removed} media file${removed === 1 ? "" : "s"} moved to trash`
        );
      })();
    }).open();
  }

  /**
   * Applies category/subcategory defaults (`autoReference`, `defaultTags`) when a note
   * lands from Obsidian Web Clipper already carrying a `grid` / `folder`.
   */
  private async applyCategoryDefaultsOnArrival(record: ClippingRecord): Promise<void> {
    const gridName = record.grid.trim();
    const folderName = record.folder.trim();
    if (!gridName && !folderName) return;

    const gridDef = gridName
      ? this.settings.grids.find((g) => g.name.toLowerCase() === gridName.toLowerCase())
      : undefined;
    const gridKey = gridDef ? gridDef.name : gridName === this.settings.homeGridName ? "" : gridName;
    const folderDef = folderName
      ? this.settings.folders.find(
          (f) => f.grid === gridKey && f.name.toLowerCase() === folderName.toLowerCase()
        )
      : undefined;

    const autoRef = Boolean(folderDef?.autoReference || gridDef?.autoReference);
    const wantedTags = Array.from(
      new Set([
        ...(gridDef?.defaultTags ?? []),
        ...(folderDef?.defaultTags ?? []),
      ].map((t) => t.trim().replace(/^#+/, "")).filter(Boolean))
    );
    const hasStatus = (record.properties.status?.[0] ?? "").trim().length > 0;
    const needsRef = autoRef && !hasStatus;
    if (!needsRef && wantedTags.length === 0) return;

    const file = this.app.vault.getAbstractFileByPath(normalizePath(record.path));
    if (!(file instanceof TFile)) return;
    try {
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        if (needsRef && !fm.status) fm.status = "reference";
        if (wantedTags.length > 0 && this.settings.allowEditingTags) {
          const existing = Array.isArray(fm.tags)
            ? fm.tags.map((v) => String(v).trim().replace(/^#+/, "")).filter(Boolean)
            : typeof fm.tags === "string"
              ? fm.tags.split(",").map((v) => v.trim().replace(/^#+/, "")).filter(Boolean)
              : [];
          const merged = [...existing];
          for (const tag of wantedTags) {
            if (!merged.some((e) => e.toLowerCase() === tag.toLowerCase())) {
              merged.push(tag);
            }
          }
          if (merged.length !== existing.length) fm.tags = merged;
        }
      });
      await this.index.handleModify(file);
    } catch {
      // Safe to skip if file is mid-sync.
    }
  }

  /**
   * Exports a ready-to-import Obsidian Web Clipper `.json` template for Inbox
   * (when `target` is omitted) or for a specific category / subcategory.
   */
  exportWebClipperTemplate(target?: { grid?: string; folder?: string }): void {
    const s = this.settings;
    const gridName = target?.grid?.trim() || "";
    const folderName = target?.folder?.trim() || "";
    const gridDef = gridName ? s.grids.find((g) => g.name === gridName) : undefined;
    const gridKey = gridName ? gridName : "";
    const folderDef = folderName
      ? s.folders.find((f) => f.grid === gridKey && f.name === folderName)
      : undefined;

    const tpl = buildWebClipperTemplate({
      clippingsFolder: s.clippingsFolder,
      homeName: s.homeGridName,
      grid: gridName || undefined,
      folder: folderName || undefined,
      gridsFollowFolders: s.gridsFollowFolders,
      autoReference: Boolean(folderDef?.autoReference || gridDef?.autoReference),
      defaultTags: [...(gridDef?.defaultTags ?? []), ...(folderDef?.defaultTags ?? [])],
    });

    const json = JSON.stringify(tpl, null, 2);
    const filename = webClipperFilename(tpl.name);
    const label = [gridName || s.homeGridName, folderName].filter(Boolean).join(" / ");

    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(json).catch(() => {});
    }

    if (!Platform.isMobile) {
      try {
        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = activeDocument.body.createEl("a");
        a.href = url;
        a.download = filename;
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        new Notice(`${appName()}: exported Web Clipper template for "${label}" (.json downloaded & copied)`);
        return;
      } catch {
        // Fall through to clipboard-only notice.
      }
    }

    new Notice(`${appName()}: copied Web Clipper template for "${label}" to clipboard`);
  }

  /** Lifted out of its command so the grid's palette can call it too. */
  async applyDomainRules(): Promise<void> {
    const written = await this.annotator.applyRulesToAll(this.index.records());
    await this.revealProperties(written);
  }

  /**
   * Moves clippings still filed by frontmatter into the folders their keys
   * name, for a vault switching to folder mode.
   *
   * Only what would actually move: a clipping already in the right folder,
   * or one with no key at all, is left alone. The keys themselves are not
   * stripped — turning the mode back off must give the vault its old
   * arrangement back, and a key nothing reads is harmless meanwhile.
   */
  async migratePlacement(): Promise<void> {
    const pending = this.placement.pendingMigration(this.index.records());
    if (pending.length === 0) {
      new Notice(`${appName()}: every clipping is already in its category's folder`);
      return;
    }

    let moved = 0;
    for (const { path, placement } of pending) {
      const result = await this.placement.move(
        [path],
        placement.grid || this.settings.homeGridName,
        placement.folder
      );
      moved += result.moved;
    }
    await this.syncRegistry();
    await this.index.rebuild();
    const notes = moved === 1 ? "1 clipping" : `${moved} clippings`;
    new Notice(`${appName()}: moved ${notes} into their category folders`);
  }

  /**
   * Puts a property a rule or the model has just written into the filter
   * menu, so it can be seen. A rule that wrote source-type to fifty notes and
   * showed it nowhere looked like a rule that did nothing: the value was in
   * the frontmatter and in no pane. Additive only, and only for new keys.
   */
  private async revealProperties(keys: Iterable<string>): Promise<void> {
    const missing = [...new Set(keys)].filter(
      (key) => key && !this.settings.filterProperties.includes(key)
    );
    if (missing.length === 0) return;
    this.settings.filterProperties = [...this.settings.filterProperties, ...missing];
    await this.saveSettings();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
      if (leaf.view instanceof GokoView) leaf.view.refreshFacets();
    }
  }

  /**
   * Whether videos are kept. Turning it on fetches the ones already saved
   * without theirs, once and by itself.
   */
  async setDownloadVideos(on: boolean): Promise<void> {
    const was = this.settings.downloadVideos;
    this.settings.downloadVideos = on;
    await this.saveSettings();
    if (on && !was) void this.catchUpVideos(true);
    else if (!on) this.stopCatchingUp();
  }

  private stopCatchingUp(): void {
    this.app.saveLocalStorage(CATCHING_UP, null);
    this.app.saveLocalStorage(CAUGHT_UP, true);
    this.archiver.stopCatchingUp();
  }

  /** Kept in this device's storage until it is done, so closing Obsidian half way is no loss. */
  private async catchUpVideos(again: boolean): Promise<void> {
    this.app.saveLocalStorage(CATCHING_UP, again || "missing");
    const result = await this.archiver.catchUpVideos(again, (done, total) =>
      this.capture.onProgress?.({
        fraction: total > 0 ? done / total : null,
        label: "Downloading videos\u2026",
        done,
        total,
        onStop: () => this.stopCatchingUp(),
      })
    );
    if (!result) return;
    this.capture.onProgress?.(null);
    if (result.finished) {
      this.app.saveLocalStorage(CATCHING_UP, null);
      this.app.saveLocalStorage(CAUGHT_UP, true);
    }
    if (result.videos > 0) {
      new Notice(`${appName()}: downloaded ${result.videos} ${result.videos === 1 ? "video" : "videos"}`);
    }
  }

  /** The downloaded videos of these items, or of every item. */
  videosOf(records: readonly ClippingRecord[] = this.index.records()): Sweepable {
    const paths = [...new Set(downloadedVideos(records, this.archiver.cache.entries()).map((entry) => entry.file))];
    const sizes = paths.map((path) => this.app.vault.getFileByPath(normalizePath(path))?.stat.size ?? 0);
    return { paths, bytes: sizes.reduce((sum, size) => sum + size, 0) };
  }

  /** Asks, then deletes the videos and leaves each item its thumbnail. */
  confirmDeleteVideos(records?: readonly ClippingRecord[], done?: () => void): void {
    const found = this.videosOf(records);
    if (found.paths.length === 0) return;
    new ConfirmVideosModal(this.app, found.paths.length, humanBytes(found.bytes), () => {
      void this.deleteVideos(records).then(done);
    }).open();
  }

  private async deleteVideos(records: readonly ClippingRecord[] = this.index.records()): Promise<void> {
    const { cache } = this.archiver;
    const found = downloadedVideos(records, cache.entries());
    // The thumbnail is what stays, so a video without one has it drawn first.
    await this.archiver.deriveAssets(new Set(found.filter((entry) => !entry.thumb).map((entry) => entry.key)));
    let deleted = 0;
    let bytes = 0;
    let kept = 0;
    for (const { key, file: path } of found) {
      const file = this.app.vault.getFileByPath(normalizePath(path));
      if (!file) continue;
      if (!cache.get(key)?.thumb) {
        kept++;
        continue;
      }
      const { size } = file.stat;
      try {
        await this.app.fileManager.trashFile(file);
        for (const entry of found) if (entry.file === path) cache.removeVideo(entry.key);
        deleted++;
        bytes += size;
      } catch (error) {
        new Notice(`${appName()}: could not remove ${file.name} (${String(error)})`);
      }
    }
    await this.archiver.forget([], []);
    const left = kept > 0 ? ` ${kept} stayed: no thumbnail could be made here.` : "";
    new Notice(`${appName()}: deleted ${deleted} ${deleted === 1 ? "video" : "videos"}, ${humanBytes(bytes)} freed.${left}`);
  }

  /** Lifted out of its command so the grid's palette can call it too. */
  archiveAllMedia(): void {
    new Notice(`${appName()}: downloading media…`);
    void this.archiver.archiveEverything().then((r) => this.archiver.notifyResult(r));
  }

  /**
   * What a Clip button does. A phone or a tablet asks before a page may read
   * the clipboard, with a Paste bubble of its own to tap, so there the window
   * opens straight away and the link is pasted into it.
   */
  clip(): void {
    if (Platform.isMobile) this.openClipWindow();
    else void this.clipFromClipboard();
  }

  private openClipWindow(): void {
    new ClipUrlModal(
      this.app,
      { destinations: this.destinations(), knownTags: this.knownTags() },
      (order) => this.clipOrder(order),
      (files, order) => this.clipFiles(files, order)
    ).open();
  }

  /** Clips a link, and files and tags it as asked. A link already saved is filed and tagged too. */
  private async clipOrder({ url, destination, tags }: ClipOrder): Promise<void> {
    const saved = Boolean(this.findClippingByUrl(url));
    let filed = false;
    const path = await this.capture.capture(url, destination?.grid ?? "", {
      onSaved: async (early) => {
        filed = true;
        await this.finishClip(early, destination, tags, saved);
      },
    });
    if (path && !filed) await this.finishClip(path, destination, tags, saved);
  }

  /**
   * The same for files chosen in the window or pasted into it.
   *
   * One after another, as a drop does it: each writes a file and a note and
   * drives the one progress bar.
   */
  private async clipFiles(
    files: File[],
    { destination, tags }: Omit<ClipOrder, "url">
  ): Promise<void> {
    const plan = classifyDrop(files, "");
    if (plan.kind !== "media" && plan.kind !== "unsupported") return;
    if (plan.skipped.length > 0) new Notice(`${appName()}: ${describeSkipped(plan.skipped)}`);
    if (plan.kind === "unsupported") return;

    const grid = destination?.grid ?? "";
    const quiet = files.length > 1;
    const notes = new Set(plan.notes.map((file) => file.name));
    const skipped = new Set(plan.skipped);
    const batch = files.filter((file) => !skipped.has(file.name));
    const created = this.capture.reserveCreated(batch.length);
    let done = 0;
    const unsaved: string[] = [];
    for (const [i, file] of batch.entries()) {
      const options = { quiet, created: created[i], grid };
      const path = notes.has(file.name)
        ? await this.capture.captureNote(file, grid, options)
        : await this.capture.captureMedia(file, titleForDropped(file.name), options);
      if (!path) {
        unsaved.push(file.name);
        continue;
      }
      await this.finishClip(path, destination, tags, false);
      done++;
    }
    // A single file has said for itself how it went.
    if (!quiet) return;
    new Notice(`${appName()}: ${done} saved`);
    if (unsaved.length > 0) new Notice(`${appName()}: ${describeUnsaved(unsaved)}`);
  }

  private async finishClip(
    path: string,
    destination: Destination | null,
    tags: readonly string[],
    saved: boolean
  ): Promise<void> {
    if (destination && (saved || destination.folder)) {
      const moved = await this.placement.move([path], destination.grid, destination.folder);
      path = moved.paths[0] ?? path;
    }
    await this.stampClipping(path, tags);
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
      if (leaf.view instanceof GokoView) leaf.view.refresh();
    }
  }

  /** Adds tags to a clipping, and sets its status when there is one to set. */
  async stampClipping(
    path: string,
    tags: readonly string[],
    status: ReadingStatus = "none"
  ): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(path));
    if (!(file instanceof TFile)) return;
    if (tags.length > 0 || status !== "none") {
      try {
        await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
          if (status !== "none") {
            fm.status = status;
            fm.progress = status === "done" ? 100 : 0;
          }
          if (tags.length > 0) fm.tags = withTags(fm.tags, tags);
        });
      } catch (error) {
        new Notice(`${appName()}: saved, but could not add its tags (${String(error)})`);
      }
    }
    await this.index.handleModify(file);
  }

  /** Everywhere a clipping can be filed, the inbox first. */
  destinations(): Destination[] {
    const { homeGridName: home, grids, folders } = this.settings;
    const all: Destination[] = [{ label: home, grid: home, folder: "" }];
    for (const { name, rules } of grids) {
      if (rules) continue;
      all.push({ label: name, grid: name, folder: "" });
      const inside = folders.filter((f) => f.grid === name).map((folder) => ({ folder }));
      for (const { folder } of orderFoldersTree(inside)) {
        all.push({ label: `${name} / ${folder.name}`, grid: name, folder: folder.name });
      }
    }
    return all;
  }

  /** Every tag in the vault, without its #, and how many notes have it. */
  vaultTags(): Map<string, number> {
    const counts = new Map<string, number>();
    for (const file of this.app.vault.getMarkdownFiles()) {
      const cache = this.app.metadataCache.getFileCache(file);
      const tags = cache ? getAllTags(cache) : null;
      if (!tags) continue;
      for (const tag of new Set(tags)) {
        const name = tag.replace(/^#/, "");
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
    return counts;
  }

  knownTags(): KnownValue[] {
    return [...this.vaultTags()].map(([value, count]) => ({ value, count }));
  }

  /**
   * Clips whatever the clipboard holds, deciding as the paste handler does:
   * a picture or a video is saved as itself, anything else is read as text
   * and taken as a link.
   */
  async clipFromClipboard(): Promise<void> {
    const grid = this.app.workspace.getActiveViewOfType(GokoView)?.clipTarget();
    let items: ClipboardItems = [];
    try {
      items = await navigator.clipboard.read();
    } catch {
      // Clipboard API unavailable or denied; fall through to text / URL prompt
    }
    for (const item of items) {
      const type = item.types.find((t) => t.startsWith("image/") || t.startsWith("video/"));
      if (!type) continue;
      await this.capture.captureMedia(await item.getType(type), "", { grid });
      return;
    }
    if (await this.clipCopiedFile(grid)) return;

    let text = "";
    try {
      text = await navigator.clipboard.readText();
    } catch {
      text = "";
    }
    const url = cleanUrl(text);
    if (isHttpUrl(url)) {
      await this.capture.capture(url, grid);
      return;
    }

    this.openClipWindow();
  }

  /**
   * A file copied in Finder, which the web clipboard cannot see.
   *
   * ⌘C on a file puts a file:// URL on the pasteboard and no bytes, so
   * navigator.clipboard finds nothing and the gesture used to be refused as
   * "not a link". Electron's clipboard reads the URL, the file is on disk,
   * and the wall gets it exactly as a drop would have delivered it. Desktop
   * only, by nature: there is no Finder and no pasteboard on a phone.
   */
  private async clipCopiedFile(grid: string | undefined): Promise<boolean> {
    if (!Platform.isDesktopApp) return false;
    const electron = nodeRequire("electron") as {
      clipboard?: { read?: (format: string) => string; readText?: () => string };
    } | null;
    const fs = nodeRequire("fs") as {
      readFileSync?: (path: string) => { buffer: ArrayBuffer; byteOffset: number; byteLength: number };
    } | null;
    if (!electron?.clipboard || !fs?.readFileSync) return false;

    let raw = "";
    try {
      // macOS names the pasteboard type; the generic text often carries the
      // same URL on other platforms.
      raw = electron.clipboard.read?.("public.file-url") || "";
      if (!raw) {
        const text = electron.clipboard.readText?.() ?? "";
        if (/^file:\/\//i.test(text.trim())) raw = text;
      }
    } catch {
      return false;
    }

    const path = pathFromFileUrl(raw);
    if (!path) return false;
    const mime = mimeForPath(path);
    if (!mime) {
      new Notice(`${appName()}: ${titleFromPath(path)} is not a picture or a video`);
      return true;
    }

    try {
      const data = fs.readFileSync(path);
      const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      await this.capture.captureMedia(new Blob([bytes], { type: mime }), titleFromPath(path), { grid });
    } catch (error) {
      new Notice(`${appName()}: could not read ${titleFromPath(path)} (${String(error)})`);
    }
    return true;
  }

  /**
   * Opens the Library on the launch that owes the guide, once, with the
   * start-here note in a tab behind it.
   *
   * Marked as shown before the note is written, so a vault where the write
   * fails is not asked again on every launch; Open guide is always there
   * to try once more. The Library is opened last because the tab opened last
   * is the one in front, whatever Obsidian does with a tab opened quietly.
   */
  private async handOverGuide(): Promise<void> {
    const exists = this.app.vault.getFileByPath(normalizePath(guidePath())) !== null;
    if (guideStep(this.guideDue, exists) === "none") return;
    this.guideDue = false;
    this.settings.guideShown = true;
    await this.saveSettings();
    await this.openGuide();
    await this.activateView();
  }

  /**
   * Opens the start-here note in a tab of its own, writing it first when it is
   * not there. A note that is there is never written over: it may be one the
   * person has made their own. One already open in a tab is brought forward
   * rather than opened twice.
   */
  async openGuide(): Promise<void> {
    const path = normalizePath(guidePath());
    let file = this.app.vault.getFileByPath(path);
    if (!file) {
      try {
        file = await this.app.vault.create(path, guideMarkdown(this.settings));
      } catch (error) {
        new Notice(`${appName()}: could not write the guide (${String(error)})`);
        return;
      }
    }
    const target = file;
    const open = this.app.workspace
      .getLeavesOfType("markdown")
      .find((leaf) => leaf.view instanceof MarkdownView && leaf.view.file?.path === target.path);
    if (open) {
      await this.app.workspace.revealLeaf(open);
      return;
    }
    await this.app.workspace.getLeaf("tab").openFile(target, { active: true });
  }

  /** Opens the wall, or brings it forward, and hands back its view. */
  async activateView(): Promise<GokoView | null> {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID);
    let leaf = existing[0];
    if (leaf) {
      await this.app.workspace.revealLeaf(leaf);
    } else {
      // An empty tab is there to be filled.
      const recent = this.app.workspace.getMostRecentLeaf();
      leaf = recent?.view.getViewType() === "empty" ? recent : this.app.workspace.getLeaf("tab");
      await leaf.setViewState({ type: VIEW_TYPE_GRID, active: true });
    }
    return leaf.view instanceof GokoView ? leaf.view : null;
  }

  /** Creates a new category from outside the Library view (e.g. Web Viewer toolbar). */
  async createCategory(space: GridSpace): Promise<void> {
    this.settings.grids.push(space);
    if (this.placement.byFolders && !isSmartGrid(space)) {
      await this.placement.createGrid(space.name);
    }
    await this.saveSettings();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
      if (leaf.view instanceof GokoView) leaf.view.refresh();
    }
    this.webViewerCategoryBar.refreshStates();
  }

  /** Canonical keys of From Notes links currently queued or saving in the background. */
  get pendingNoteLinks(): ReadonlySet<string> {
    return this.filingPendingKeys;
  }

  /** Whether one or more From Notes links are being converted/saved in the background. */
  get isFilingInBackground(): boolean {
    return this.filingActive > 0 || this.filingQueue.length > 0;
  }

  /**
   * Queues one or more From Notes links to be clipped and filed into a category
   * in the background. Marks their canonical keys as pending immediately so the
   * UI can remove them from From Notes with zero wait.
   */
  enqueueNoteLinksToCategory(
    urls: string[],
    gridName: string,
    folderName = ""
  ): number {
    const wasIdle = !this.isFilingInBackground;
    let added = 0;
    for (const url of urls) {
      if (!url) continue;
      const key = canonicalLinkKey(url);
      if (!key || this.filingPendingKeys.has(key)) continue;
      this.filingPendingKeys.add(key);
      this.filingQueue.push({ url, key, gridName, folderName });
      added++;
    }
    if (added === 0) return 0;

    if (wasIdle) {
      this.filingDone = 0;
      this.filingTotal = 0;
      this.filingFailed = 0;
    }
    this.filingTotal += added;
    this.emitFilingProgress();
    this.pumpFilingQueue();
    return added;
  }

  /** Cancels any not-yet-started background filing jobs and returns them to From Notes. */
  stopFilingQueue(): void {
    if (this.filingQueue.length === 0) return;
    const dropped = this.filingQueue.splice(0, this.filingQueue.length);
    for (const job of dropped) {
      this.filingPendingKeys.delete(job.key);
    }
    this.filingTotal = Math.max(this.filingDone + this.filingActive, this.filingDone);
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
      if (leaf.view instanceof GokoView) leaf.view.refreshFromNotesState();
    }
    if (this.filingActive === 0) {
      this.onFilingProgress?.(null);
    } else {
      this.emitFilingProgress();
    }
  }

  /** Returns the current background filing ProgressState (so newly opened views can attach). */
  currentFilingProgress(): ProgressState | null {
    if (!this.isFilingInBackground) return null;
    const remaining = this.filingQueue.length + this.filingActive;
    const label =
      this.filingTotal > 1
        ? `Saving ${remaining} ${remaining === 1 ? "item" : "items"}…`
        : "Saving item…";
    return {
      fraction: this.filingTotal > 0 ? this.filingDone / this.filingTotal : null,
      label,
      done: this.filingDone,
      total: this.filingTotal,
      onStop: this.filingQueue.length > 0 ? () => this.stopFilingQueue() : undefined,
    };
  }

  private emitFilingProgress(): void {
    this.onFilingProgress?.(this.currentFilingProgress());
  }

  private pumpFilingQueue(): void {
    while (this.filingActive < MAX_FILING_CONCURRENCY && this.filingQueue.length > 0) {
      const job = this.filingQueue.shift()!;
      this.filingActive++;
      this.emitFilingProgress();
      void this.runFilingJob(job);
    }
  }

  private async runFilingJob(job: FilingJob): Promise<void> {
    let ok = false;
    try {
      ok = await this.assignUrlToCategory(job.url, job.gridName, job.folderName, true);
    } catch {
      ok = false;
    } finally {
      this.filingPendingKeys.delete(job.key);
      this.filingDone++;
      if (!ok) this.filingFailed++;
      this.filingActive--;

      if (!ok) {
        for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
          if (leaf.view instanceof GokoView) leaf.view.refreshFromNotesState();
        }
      }

      if (this.filingQueue.length > 0) {
        this.emitFilingProgress();
        this.pumpFilingQueue();
      } else if (this.filingActive > 0) {
        this.emitFilingProgress();
      } else {
        const saved = this.filingDone - this.filingFailed;
        const failed = this.filingFailed;
        this.filingDone = 0;
        this.filingTotal = 0;
        this.filingFailed = 0;
        for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
          if (leaf.view instanceof GokoView) leaf.view.refreshFromNotesState();
        }
        if (saved > 0) {
          this.onFilingProgress?.(
            null,
            saved === 1 ? "Saved 1 item" : `Saved ${saved} items`
          );
        } else {
          this.onFilingProgress?.(null);
        }
        if (failed > 0) {
          new Notice(
            failed === 1
              ? `${appName()}: 1 link could not be saved and returned to From vault`
              : `${appName()}: ${failed} links could not be saved and returned to From vault`
          );
        }
      }
    }
  }

  /**
   * Clips a live URL directly into a chosen category (or nested subcategory),
   * or moves the existing Library clipping there without creating a duplicate.
   */
  async assignUrlToCategory(
    url: string,
    gridName: string,
    folderName = "",
    silent = false
  ): Promise<boolean> {
    const findMatch = () => {
      const direct = this.index.bySource(url);
      if (direct) return direct;
      const key = canonicalLinkKey(url);
      for (const rec of this.index.records()) {
        if (rec.source && canonicalLinkKey(rec.source) === key) return rec;
      }
      return undefined;
    };

    const destLabel = folderName
      ? gridName && gridName !== this.settings.homeGridName
        ? `${gridName} / ${folderName}`
        : folderName
      : gridName;

    const existing = findMatch();
    if (existing) {
      const moved = await this.placement.move([existing.path], gridName, folderName);
      const nextPath = moved.paths[0] ?? existing.path;
      const file = this.app.vault.getAbstractFileByPath(normalizePath(nextPath));
      if (file instanceof TFile) await this.index.handleModify(file);
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
        if (leaf.view instanceof GokoView) leaf.view.refresh();
      }
      this.webViewerCategoryBar.refreshStates();
      if (!silent) new Notice(`${appName()}: moved to ${destLabel}`);
      return true;
    }

    // By the note it made and not by the address: a post is saved under its
    // own address, whichever of its others was open.
    let path = await this.capture.capture(url, gridName, { quiet: true });
    if (path) {
      // It is elsewhere when the address turned out to be a post already saved.
      const home = this.settings.homeGridName;
      const at = this.index.get(path);
      if (folderName || at?.folder || (at?.grid || home) !== (gridName || home)) {
        path = (await this.placement.move([path], gridName, folderName)).paths[0] ?? path;
      }
      const file = this.app.vault.getFileByPath(normalizePath(path));
      if (file) {
        await this.index.handleModify(file);
        void this.noteLinks.onFileChanged(file);
      }
    }
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
      if (leaf.view instanceof GokoView) leaf.view.refresh();
    }
    this.webViewerCategoryBar.refreshStates();
    if (path && !silent) {
      new Notice(`${appName()}: added to ${destLabel}`);
    }
    return path !== null;
  }

  private findClippingByUrl(url: string) {
    const direct = this.index.bySource(url);
    if (direct) return direct;
    const key = canonicalLinkKey(url);
    for (const rec of this.index.records()) {
      if (rec.source && canonicalLinkKey(rec.source) === key) return rec;
    }
    return undefined;
  }

  /** Toggles a saved web item between Done (100%) and Reading from the Web Viewer toolbar. */
  async toggleDoneForUrl(url: string): Promise<boolean> {
    const rec = this.findClippingByUrl(url);
    if (!rec) return false;
    const file = this.app.vault.getAbstractFileByPath(normalizePath(rec.path));
    if (!(file instanceof TFile)) return false;
    const wasDone = (rec.properties.status ?? []).some(
      (s) => s.trim().toLowerCase() === "done"
    );
    const nextStatus = wasDone ? "reading" : "done";
    await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
      fm.status = nextStatus;
      fm.progress = wasDone ? 50 : 100;
      fm.updated = todayISO();
    });
    await this.index.handleModify(file);
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
      if (leaf.view instanceof GokoView) leaf.view.refresh({ immediate: true });
    }
    this.webViewerCategoryBar.refreshStates();
    new Notice(wasDone ? `${appName()}: marked as reading` : `${appName()}: marked as done`);
    return true;
  }

  /** Appends a quote (with optional highlight color and note) into a clipping note by path. */
  async addQuoteToItem(
    id: string,
    rawQuote: string,
    silent = false,
    color?: QuoteColor,
    note?: string
  ): Promise<boolean> {
    const quote = normalizeQuoteText(rawQuote);
    if (!quote) {
      if (!silent) new Notice(`${appName()}: select text on the page first`);
      return false;
    }
    const now = Date.now();
    const saved = await this.rewriteItem(id, (text) =>
      appendQuoteToMarkdown(text, quote, color, note, now)
    );
    if (saved && !silent) new Notice(`${appName()}: saved highlight`);
    return saved;
  }

  /** Updates the highlight color and/or personal note of a saved quote. */
  async updateQuoteOnItem(
    id: string,
    place: EntryPlace,
    patch: { color?: QuoteColor; note?: string }
  ): Promise<boolean> {
    const now = Date.now();
    return this.rewriteItem(id, (text) => editQuoteInMarkdown(text, place, patch, now));
  }

  /** Removes a saved quote. Returns what puts it back, or null if nothing went. */
  async removeQuoteFromItem(id: string, place: EntryPlace): Promise<(() => Promise<boolean>) | null> {
    let at = -1;
    return this.removeFromItem(
      id,
      (text) => {
        at = entryAt(extractQuoteEntriesFromMarkdown(text), place);
        return removeQuoteFromMarkdown(text, at);
      },
      (text, was) => insertQuoteInMarkdown(text, at, extractQuoteEntriesFromMarkdown(was)[at])
    );
  }

  /**
   * Takes something out of a clipping's text, and returns what puts it back.
   *
   * The whole text goes back while the note still says what this left there,
   * which returns a heading that went with its last entry to where it was. An
   * edit made since is kept, and only the entry is put back into it.
   */
  private async removeFromItem(
    id: string,
    remove: (text: string) => string,
    insert: (text: string, was: string) => string
  ): Promise<(() => Promise<boolean>) | null> {
    const file = this.app.vault.getFileByPath(normalizePath(id));
    if (!file) return null;
    let was = "";
    let left = "";
    const removed = await this.rewriteItem(id, (text) => {
      was = text;
      left = remove(text);
      return left;
    });
    if (!removed) return null;
    // By the file, whose path follows it when it is renamed or moved.
    return () => this.rewriteItem(file.path, (text) => (text === left ? was : insert(text, was)));
  }

  /** Removes a quote or a note from beside a reader, which has no history of its own to undo it. */
  private async deleteFromReader(kind: "quote" | "note", id: string, index: number): Promise<boolean> {
    const putBack =
      kind === "quote"
        ? await this.removeQuoteFromItem(id, index)
        : await this.removeNoteFromItem(id, index);
    if (!putBack) return false;
    offerUndo(`${appName()}: deleted 1 ${kind}`, () => {
      void putBack()
        .catch(() => false)
        .then((done) => {
          if (!done) new Notice(`${appName()}: could not undo, the clipping has moved or is gone`);
        });
    });
    return true;
  }

  /**
   * Rewrites a clipping's text and repaints what shows it. False when nothing
   * changed.
   *
   * Read and written in one go: of two edits made in quick succession, the
   * second has to find what the first one left.
   */
  private async rewriteItem(id: string, edit: (text: string) => string): Promise<boolean> {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(id));
    if (!(file instanceof TFile)) return false;
    let changed = false;
    await this.app.vault.process(file, (text) => {
      const updated = edit(text);
      changed = updated !== text;
      return updated;
    });
    if (!changed) return false;
    await this.index.handleModify(file);
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
      if (leaf.view instanceof GokoView) leaf.view.refresh({ immediate: true });
    }
    this.webViewerCategoryBar.refreshStates();
    return true;
  }

  /** Appends selected text from Web Viewer as a highlighted quote under `## Quotes`. */
  async saveQuoteForUrl(
    url: string,
    rawQuote: string,
    color?: QuoteColor,
    note?: string
  ): Promise<boolean> {
    const rec = this.findClippingByUrl(url);
    if (!rec) return false;
    return this.addQuoteToItem(rec.path, rawQuote, false, color, note);
  }

  /** Updates highlight color or note for a saved quote matching a Web Viewer URL. */
  async updateQuoteForUrl(
    url: string,
    index: number,
    patch: { color?: QuoteColor; note?: string }
  ): Promise<boolean> {
    const rec = this.findClippingByUrl(url);
    if (!rec) return false;
    return this.updateQuoteOnItem(rec.path, index, patch);
  }

  /** Removes a saved quote by index for the clipping matching a Web Viewer URL. */
  async removeQuoteForUrl(url: string, index: number): Promise<boolean> {
    const rec = this.findClippingByUrl(url);
    if (!rec) return false;
    return this.deleteFromReader("quote", rec.path, index);
  }

  /** Appends a standalone note card under `## Notes` in a clipping note by path. */
  async addNoteToItem(id: string, rawNote: string): Promise<boolean> {
    const clean = normalizeItemNote(rawNote);
    if (!clean) return false;
    const now = Date.now();
    return this.rewriteItem(id, (text) => appendNoteToMarkdown(text, clean, now));
  }

  /** Updates a standalone note card under `## Notes`. */
  async updateNoteOnItem(id: string, place: EntryPlace, rawNote: string): Promise<boolean> {
    const now = Date.now();
    return this.rewriteItem(id, (text) => editNoteInMarkdown(text, place, rawNote, now));
  }

  /** Removes a note card. Returns what puts it back, or null if nothing went. */
  async removeNoteFromItem(id: string, place: EntryPlace): Promise<(() => Promise<boolean>) | null> {
    let at = -1;
    return this.removeFromItem(
      id,
      (text) => {
        at = entryAt(extractNoteEntriesFromMarkdown(text), place);
        return removeNoteFromMarkdown(text, at);
      },
      (text, was) => insertNoteInMarkdown(text, at, extractNoteEntriesFromMarkdown(was)[at])
    );
  }

  async addNoteForUrl(url: string, rawNote: string): Promise<boolean> {
    const rec = this.findClippingByUrl(url);
    if (!rec) return false;
    return this.addNoteToItem(rec.path, rawNote);
  }

  async updateNoteForUrl(url: string, index: number, rawNote: string): Promise<boolean> {
    const rec = this.findClippingByUrl(url);
    if (!rec) return false;
    return this.updateNoteOnItem(rec.path, index, rawNote);
  }

  async removeNoteForUrl(url: string, index: number): Promise<boolean> {
    const rec = this.findClippingByUrl(url);
    if (!rec) return false;
    return this.deleteFromReader("note", rec.path, index);
  }

  /**
   * Fetches the source URL and writes a clean Readability Markdown snapshot into
   * the item's note so it can be read offline inside Obsidian.
   */
  async saveOfflineCopy(id: string): Promise<boolean> {
    const rec = this.index.get(id);
    if (!rec?.source || !isHttpUrl(rec.source)) {
      new Notice(`${appName()}: this item has no web URL to snapshot`);
      return false;
    }
    const file = this.app.vault.getAbstractFileByPath(normalizePath(rec.path));
    if (!(file instanceof TFile)) return false;

    const working = new Notice(`${appName()}: saving offline copy…`, 0);
    try {
      const resp = await requestUrl({ url: rec.source, throw: false });
      if (resp.status < 200 || resp.status >= 400 || !resp.text) {
        working.hide();
        new Notice(`${appName()}: could not fetch page (HTTP ${resp.status || "error"})`);
        return false;
      }
      const article = await readArticle(resp.text, rec.source);
      if (!article || !article.markdown) {
        working.hide();
        new Notice(`${appName()}: could not extract readable article text from this page`);
        return false;
      }

      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        fm.offline = true;
        if (article.byline && !fm.author) fm.author = article.byline;
        fm.updated = todayISO();
      });
      const raw = await this.app.vault.read(file);
      const markerStart = "<!-- library-offline-copy-start -->";
      const markerEnd = "<!-- library-offline-copy-end -->";
      const block = `${markerStart}\n## Offline copy\n\n${article.markdown}\n${markerEnd}`;
      const startIdx = raw.indexOf(markerStart);
      const endIdx = raw.indexOf(markerEnd);
      let nextContent: string;
      if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
        nextContent = `${raw.slice(0, startIdx)}${block}${raw.slice(endIdx + markerEnd.length)}`;
      } else {
        const { rest } = splitFrontmatter(raw);
        const sep = rest.trim().length > 0 ? "\n\n" : "\n";
        nextContent = `${raw.trimEnd()}${sep}${block}\n`;
      }
      await this.app.vault.modify(file, nextContent);
      await this.index.handleModify(file);
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
        if (leaf.view instanceof GokoView) leaf.view.refresh({ immediate: true });
      }
      working.hide();
      new Notice(`${appName()}: saved offline copy`);
      return true;
    } catch {
      working.hide();
      new Notice(`${appName()}: could not save offline copy`);
      return false;
    }
  }

  /** Where the vault's half of the settings lives. */
  private sharedPath(): string {
    return normalizePath(`${this.settings.clippingsFolder}/${SHARED_FILE}`);
  }

  /** Where it lived before it was markdown. */
  /**
   * Reads the shared half out of the vault, and writes it there the first
   * time if it is missing.
   *
   * The write is the migration: a vault that predates this has its grids in
   * data.json and nowhere else, and the first device to open it publishes
   * them. Devices that already had none, a phone that only ever received the
   * plugin through BRAT, then read that file rather than starting empty.
   */
  /**
   * Registers a board for every `grid:` value a note carries that has none,
   * in frontmatter mode. Folder mode has syncRegistry, which reads the tree.
   *
   * Runs once the index has been quiet for a moment, after the launch has
   * settled, so a note saved with `grid: inspiration` puts a board in the rail
   * as it lands. The wait is what keeps it from reading a rename in the
   * middle: a rename registers the new name and then rewrites the notes one
   * at a time, and the notes not yet reached still carry the old name, which
   * is no longer registered. Looked at then, they would bring it back.
   * Saves only when something was added, and the list is replaced before the
   * first await, so two changes arriving together register a board once.
   */
  private async syncUsedGrids(): Promise<void> {
    if (!this.usedGridsReady || this.placement.byFolders) return;
    const next = adoptUsedGrids(
      this.settings.grids,
      this.index.records(),
      this.settings.homeGridName,
      PLAIN_GRID_ICON
    );
    if (!next) return;
    this.settings.grids = next;
    await this.saveSettings();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
      if (leaf.view instanceof GokoView) leaf.view.refreshGrids();
    }
  }

  /**
   * Brings the grid list in line with the folder tree, in folder mode.
   *
   * The tree says what exists; the shared config says how each one looks and
   * in what order. A folder made in the explorer becomes a grid with the
   * default icon at the end of the list, and a folder deleted there takes its
   * grid with it. Smart views are rules rather than folders and are left
   * alone. Saves only when something actually changed, so this can run on
   * every folder event without writing to the vault each time.
   */
  private async syncRegistry(): Promise<void> {
    if (!this.placement.byFolders) return;
    const tree = this.placement.tree();
    const grids = mergeByName(
      tree.grids,
      this.settings.grids,
      // A grid's own default, not the inbox's: the inbox has an icon of its
      // own that a folder turned grid should not borrow.
      (name) => ({ name, icon: PLAIN_GRID_ICON }),
      isSmartGrid,
      this.retiredGrids
    );
    const folders = mergeFolders(
      tree.folders,
      this.settings.folders,
      (entry) => ({ ...entry, icon: PLAIN_FOLDER_ICON, width: 1 as const }),
      this.retiredFolders
    );

    const same =
      JSON.stringify(grids) === JSON.stringify(this.settings.grids) &&
      JSON.stringify(folders) === JSON.stringify(this.settings.folders);
    if (same) return;

    this.settings.grids = grids;
    this.settings.folders = folders;
    await this.saveSettings();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
      if (leaf.view instanceof GokoView) leaf.view.refreshGrids();
    }
  }

  /**
   * Folders appearing, going and being renamed under the clippings folder,
   * which in folder mode is grids appearing, going and being renamed.
   */
  private watchFolders(): void {
    const react = (file: TAbstractFile): void => {
      if (this.placement.touchesTree(file)) void this.syncRegistry();
    };
    this.registerEvent(this.app.vault.on("create", react));
    this.registerEvent(this.app.vault.on("delete", react));
    this.registerEvent(this.app.vault.on("rename", react));
  }

  private async syncShared(): Promise<void> {
    const path = this.sharedPath();
    // Adapter, not the Vault API, throughout this method and writeShared:
    // it runs at onload, before the vault index is populated on a cold
    // start, and getFileByPath answering null here once cost a device its
    // grids. The adapter reads the filesystem and is always ready.
    const adapter = this.app.vault.adapter;
    // What this device held when it last ran. The grids themselves are never
    // in data.json, so without this copy a device starts every launch holding
    // nothing, and has nothing to tell a stale file apart from a newer one by.
    const backup = this.backupShared();
    if (backup) {
      this.settings = withShared(this.settings, backup.shared);
      this.sharedBase = { hash: configHash(backup.shared), lineage: backup.lineage };
    }

    if (await adapter.exists(path)) {
      let readOk = false;
      try {
        const body = await adapter.read(path);
        this.wroteShared = body;
        const raw = extractShared(body);
        if (raw !== null) {
          await this.takeShared(parseShared(raw, sharedOf(this.settings)), lineageOf(raw), !backup);
          readOk = true;
        }
      } catch {
        // Fall through to the notice below.
      }
      if (!readOk) {
        // Unreadable, or half-written by a sync still in flight. What this
        // device already has beats nothing, and the next save republishes it.
        new Notice(`${appName()}: could not read the shared categories.`);
        return;
      }
      await this.migrateLegacyLocalShared();
      return;
    }

    // Nothing to read, so this device publishes what it has — or stays quiet,
    // if what it has is only the defaults. writeShared decides which.
    await this.migrateLegacyLocalShared();
    await this.writeShared();
  }

  /**
   * Preserves any vault-shared settings (like archivedNoteLinks or savedFilters)
   * that lived at the top level of `data.json` before they were promoted into
   * `Clippings/_Goko.md`, folding them in once and stripping the legacy keys.
   */
  private async migrateLegacyLocalShared(): Promise<void> {
    const legacy = this.legacyLocalShared;
    const hadKeys = this.hadLegacyLocalSharedKeys;
    this.legacyLocalShared = null;
    this.hadLegacyLocalSharedKeys = false;
    if (legacy) {
      const { merged, changed } = mergeLegacyLocalShared(sharedOf(this.settings), legacy);
      if (changed) {
        this.settings = withShared(this.settings, merged);
        await this.writeShared();
        return;
      }
    }
    if (hadKeys) {
      await this.saveLocal();
    }
  }

  /**
   * Takes a config read from the shared file: whole, when its writer had
   * seen what this device holds, and folded into what it holds otherwise;
   * see descendsFrom. A fold is written straight back out, carrying both
   * lines, so the device that wrote the stale file takes the result.
   *
   * `fresh` is a device with nothing of its own yet, the first launch on a
   * new phone, which takes the file as it is.
   */
  private async takeShared(read: SharedConfig, lineage: string[], fresh: boolean): Promise<void> {
    const held = sharedOf(this.settings);
    this.fileHash = configHash(read);
    if (fresh || descendsFrom(read, lineage, held)) {
      this.settings = withShared(this.settings, read);
      this.sharedBase = { hash: configHash(read), lineage };
      await this.keepBackup();
      return;
    }
    this.settings = withShared(this.settings, rebaseShared(read, held));
    this.sharedBase = {
      hash: configHash(held),
      lineage: nextLineage(configHash(read), this.sharedBase.lineage, lineage),
    };
    await this.writeShared();
  }

  private async writeShared(): Promise<void> {
    const shared = sharedOf(this.settings);
    // saveSettings also runs for the device's own half, the tile size among
    // them, and rewriting an identical file for those is sync churn on every
    // device rather than a change to anything.
    if (configHash(shared) === this.fileHash) return;
    // Both routes to a write come through here, and publishesShared is what
    // decides for both. See it for why a fresh vault stays quiet.
    if (!publishesShared(this.wroteShared, shared)) return;
    // Written on top of what this device held, and saying so: see descendsFrom.
    const lineage = nextLineage(this.sharedBase.hash, this.sharedBase.lineage);
    const body = serializeShared(shared, lineage);
    // Remembered so the modify event our own write raises can be told apart
    // from one that arrived by sync.
    this.wroteShared = body;
    this.sharedBase = { hash: configHash(shared), lineage };
    this.fileHash = this.sharedBase.hash;
    const path = this.sharedPath();
    const folder = normalizePath(this.settings.clippingsFolder);
    // A vault with nothing clipped yet has no clippings folder to keep the
    // file in. Skipping the write there lost every grid and folder made
    // before the first clip at the next launch, so the folder is made
    // instead: publishesShared has already said this device has something
    // of its own to keep. Adapter for the same reason syncShared gives: this
    // can run at onload, when the vault index cannot yet answer for either.
    if (folder && !(await this.app.vault.adapter.exists(folder))) {
      await this.app.vault.adapter.mkdir(folder);
    }
    await this.app.vault.adapter.write(path, body);
    await this.keepBackup();
  }

  /** The copy of what this device last held, from its own settings. */
  private backupShared(): { shared: SharedConfig; lineage: string[] } | null {
    const raw = this.settings.sharedBackup;
    if (!raw || typeof raw !== "object") return null;
    return { shared: parseShared(raw, defaultShared()), lineage: lineageOf(raw) };
  }

  /** Keeps what this device holds now as its copy, with its lineage. */
  private async keepBackup(): Promise<void> {
    const copy = { ...sharedOf(this.settings), lineage: this.sharedBase.lineage };
    if (JSON.stringify(copy) === JSON.stringify(this.settings.sharedBackup)) return;
    this.settings.sharedBackup = copy;
    await this.saveLocal();
  }

  /**
   * Picks up a shared file that has changed underneath us, which is what a
   * sync delivering another device's grids looks like from here.
   */
  private watchShared(): void {
    const reread = (path: string): void => {
      if (path === this.sharedPath()) void this.rereadShared();
    };
    this.registerEvent(this.app.vault.on("modify", (file) => reread(file.path)));
    this.registerEvent(this.app.vault.on("create", (file) => reread(file.path)));
  }

  /** Reads the shared file again, if it is not what this device last wrote. */
  private async rereadShared(): Promise<void> {
    let body: string;
    try {
      body = await this.app.vault.adapter.read(this.sharedPath());
    } catch {
      return;
    }
    // Our own write coming back. Acting on it would be harmless but would
    // rebuild every open wall for nothing.
    if (body === this.wroteShared) return;
    const raw = extractShared(body);
    if (raw === null) return;
    // Now what is on disk, as far as this device knows, so the next save
    // does not write the same thing straight back at whoever sent it.
    this.wroteShared = body;
    await this.takeShared(parseShared(raw, sharedOf(this.settings)), lineageOf(raw), false);
    // A fold can bring back a grid the other device still had a folder
    // for; the tree here says whether it exists.
    await this.syncRegistry();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
      if (leaf.view instanceof GokoView) {
        leaf.view.applyStatusColors();
        leaf.view.refreshGrids();
        leaf.view.refreshFromNotesState();
      }
    }
  }

  async loadSettings(): Promise<void> {
    const data = (await this.loadData()) as Partial<GokoSettings> | null;
    this.legacyLocalShared = extractLegacyLocalShared(data);
    this.hadLegacyLocalSharedKeys = Boolean(
      data &&
        typeof data === "object" &&
        SHARED_CONFIG_KEYS.some((key) => Object.prototype.hasOwnProperty.call(data, key))
    );
    this.settings = Object.assign({}, DEFAULT_SETTINGS, data ?? {});
    useBoringName(this.settings.boringName);
    // Read before anything saves, because the first save writes the key and
    // makes every vault look like one that has run this version before. A
    // vault that ran an older one is settled here as shown, so it stays so.
    this.guideDue = guideOwed(data);
    if (!this.guideDue) this.settings.guideShown = true;
    // Object.assign copies the reference, not the array. Without this, a vault
    // with no saved grids yet would push straight into DEFAULT_SETTINGS, and
    // the module-level default would start carrying real user data.
    this.settings.grids = [...(this.settings.grids ?? [])];
    this.settings.filterProperties = [
      ...(this.settings.filterProperties ?? DEFAULT_SETTINGS.filterProperties),
    ];
    // A stage that no longer exists, or a hand-edited data.json, lands on the
    // default rather than on a wall laid out to an undefined width.
    if (!isStage(this.settings.tileSize)) this.settings.tileSize = DEFAULT_SETTINGS.tileSize;
    if (!isArrivalMode(this.settings.aiArrivals)) this.settings.aiArrivals = DEFAULT_SETTINGS.aiArrivals;
    this.settings.domainRules = settledRules(this.settings.domainRules ?? "");
    await this.moveKeyToKeychain(data);
    // What the mode was when the settings were read, so the first save after
    // load is not mistaken for someone switching it.
    this.savedFollowFolders = this.settings.gridsFollowFolders;
    setToolOverrides({ ytdlp: this.settings.ytdlpPath, ffmpeg: this.settings.ffmpegPath });
  }

  /**
   * A key typed into an earlier version sat in these settings, which are a
   * file in the vault's plugin folder and go wherever the vault goes. It is
   * moved into Obsidian's keychain on this device and out of the file. Only
   * once the keychain has taken it: where the keychain cannot, the key stays
   * where it was rather than being lost, and the move is tried again at the
   * next launch.
   */
  private async moveKeyToKeychain(data: Partial<GokoSettings> | null): Promise<void> {
    const legacy = (data as { aiApiKey?: unknown } | null)?.aiApiKey;
    if (typeof legacy !== "string") return;
    const settings = this.settings as GokoSettings & { aiApiKey?: string };
    if (legacy.trim()) {
      try {
        this.app.secretStorage.setSecret(LEGACY_KEY_SECRET, legacy.trim());
      } catch {
        return;
      }
      if (!settings.aiKeySecret) settings.aiKeySecret = LEGACY_KEY_SECRET;
    }
    delete settings.aiApiKey;
    await this.saveLocal();
  }

  /**
   * The device's half of the settings, and only that: the vault's half goes
   * to the vault and is kept out of data.json, so there is one place a grid
   * is defined rather than two that can disagree.
   */
  private async saveLocal(): Promise<void> {
    const local = { ...this.settings } as Partial<GokoSettings>;
    for (const key of SHARED_CONFIG_KEYS) {
      delete local[key as keyof GokoSettings];
    }
    await this.saveData(local);
  }

  async saveSettings(): Promise<void> {
    // Switching the mode changes what every path means, so the registry and
    // the index are read again. Compared before the write, since the write is
    // what the new value has to survive.
    const modeChanged = this.savedFollowFolders !== this.settings.gridsFollowFolders;
    this.savedFollowFolders = this.settings.gridsFollowFolders;
    await this.saveLocal();
    await this.writeShared();
    setToolOverrides({ ytdlp: this.settings.ytdlpPath, ffmpeg: this.settings.ffmpegPath });

    if (modeChanged) {
      await this.syncRegistry();
      await this.index.rebuild();
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
        if (leaf.view instanceof GokoView) leaf.view.refreshGrids();
      }
    }

    // Saving is also how an open wall hears about it. Every caller of this
    // already means "the settings have changed", so there is no second thing
    // for the settings tab to remember to call, and no way for a new toggle
    // to be added that silently does not take effect.
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
      if (leaf.view instanceof GokoView) leaf.view.applyLiveSettings();
    }
  }
}
