import { setIcon } from "obsidian";
import type { NoteLinkEntry } from "./core/note-links";
import { nextStatus } from "./core/reading";
import type { ReadingStatus } from "./core/reading";
import {
  filterByReadingStatus,
  readingCounts,
  sortTableRows,
  toTableRow,
} from "./core/table";
import type {
  ReadingFilter,
  TableRowView,
  TableSortColumn,
  TableSortDirection,
} from "./core/table";
import type { TileModel } from "./core/tile";

export interface TableViewHandlers {
  onSelect: (id: string | null) => void;
  onOpen: (model: TileModel, opts?: { preferMarkdown?: boolean; externalBrowser?: boolean }) => void;
  onCycleStatus: (id: string, next: ReadingStatus) => void;
  onContextMenu: (id: string, x: number, y: number) => void;
  onSwitchMode: (mode: "table" | "wall") => void;
  onClipClipboard: () => void;
  onSearch: (query: string) => void;
  onOpenNoteLinkUrl: (url: string, external?: boolean) => void;
  onJumpToNote: (notePath: string, line: number) => void;
  onSaveNoteLink: (url: string) => void;
  onSelectSavedClipping: (clippingPath: string) => void;
  onRefreshNotes: () => void;
  getScanFolders: () => string[];
  getVaultFolders: () => string[];
  onSetScanFolders: (folders: string[]) => void;
}

/**
 * Zotero-style compact 5-column table view that sits inside GokoView alongside
 * the masonry wall, sharing the same left rail, right inspector, search, and filters.
 * Also renders the virtual "From Notes" feed of external links pasted in daily notes.
 */
export class HubTableView {
  readonly root: HTMLElement;
  private toolbar: HTMLElement;
  private headingEl: HTMLElement;
  private countEl: HTMLElement;
  private statusBar: HTMLElement;
  private searchInput: HTMLInputElement;
  private scroller: HTMLElement;

  private models: TileModel[] = [];
  private noteLinks: NoteLinkEntry[] = [];
  private mode: "clippings" | "notes" = "clippings";
  private selectedId: string | null = null;
  private sortCol: TableSortColumn = "created";
  private sortDir: TableSortDirection = "desc";
  private readingFilter: ReadingFilter = "all";
  private notesFilter: "unsaved" | "all" = "unsaved";
  private searchQuery = "";
  private shown = false;
  private folderPopover: HTMLElement | null = null;

  constructor(
    container: HTMLElement,
    private handlers: TableViewHandlers
  ) {
    this.root = container.createDiv({ cls: "hub-table-root" });

    // Top compact toolbar
    this.toolbar = this.root.createDiv({ cls: "hub-toolbar" });
    const left = this.toolbar.createDiv({ cls: "hub-toolbar-left" });
    this.headingEl = left.createSpan({ cls: "hub-toolbar-heading", text: "Library" });
    this.countEl = left.createSpan({ cls: "hub-toolbar-count", text: "" });

    const right = this.toolbar.createDiv({ cls: "hub-toolbar-right" });
    const searchWrap = right.createDiv({ cls: "hub-search-wrap" });
    const searchIcon = searchWrap.createSpan({ cls: "hub-search-icon" });
    setIcon(searchIcon, "search");
    this.searchInput = searchWrap.createEl("input", {
      cls: "hub-search-input",
      type: "search",
      placeholder: "Search title, domain, tags...",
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

    const clipBtn = right.createEl("button", { cls: "hub-btn hub-btn-primary" });
    setIcon(clipBtn.createSpan({ cls: "hub-btn-icon" }), "plus");
    clipBtn.createSpan({ text: "Clip URL" });
    clipBtn.onclick = () => this.handlers.onClipClipboard();

    const seg = right.createDiv({ cls: "hub-seg" });
    const tableBtn = seg.createEl("button", { cls: "hub-seg-btn is-active", text: "Table" });
    const wallBtn = seg.createEl("button", { cls: "hub-seg-btn", text: "Wall" });
    tableBtn.onclick = () => this.handlers.onSwitchMode("table");
    wallBtn.onclick = () => this.handlers.onSwitchMode("wall");

    // Secondary slim status filter bar
    this.statusBar = this.root.createDiv({ cls: "hub-status-bar" });

    // Scrollable table area
    this.scroller = this.root.createDiv({ cls: "hub-table-scroller" });
  }

  setVisible(visible: boolean): void {
    this.shown = visible;
    this.root.toggleClass("is-showing", visible);
  }

  get isVisible(): boolean {
    return this.shown;
  }

  get currentReadingFilter(): ReadingFilter {
    return this.readingFilter;
  }

  setReadingFilter(filter: ReadingFilter): void {
    this.readingFilter = filter;
    this.renderStatusBar();
    this.renderBody();
  }

  setSelected(id: string | null): void {
    if (this.selectedId === id) return;
    this.selectedId = id;
    this.renderBody();
  }

  setSearchValue(value: string): void {
    if (this.searchInput.value !== value) {
      this.searchInput.value = value;
      this.searchQuery = value;
    }
  }

  showClippings(heading: string, models: TileModel[], selectedId: string | null): void {
    this.mode = "clippings";
    this.models = models;
    this.selectedId = selectedId;
    this.headingEl.setText(heading);
    this.renderStatusBar();
    this.renderBody();
  }

  showNoteLinks(entries: NoteLinkEntry[]): void {
    this.mode = "notes";
    this.noteLinks = entries;
    this.headingEl.setText("From Notes");
    this.renderStatusBar();
    this.renderBody();
  }

  private renderStatusBar(): void {
    this.closeFolderPopover();
    this.statusBar.empty();
    if (this.mode === "notes") {
      const unsaved = this.noteLinks.filter((e) => !e.savedPath).length;
      const pills: Array<{ id: "unsaved" | "all"; label: string }> = [
        { id: "unsaved", label: `Unsaved (${unsaved})` },
        { id: "all", label: `All links (${this.noteLinks.length})` },
      ];
      for (const p of pills) {
        const btn = this.statusBar.createEl("button", {
          cls: `hub-filter-pill${this.notesFilter === p.id ? " is-active" : ""}`,
          text: p.label,
        });
        btn.onclick = () => {
          this.notesFilter = p.id;
          this.renderStatusBar();
          this.renderBody();
        };
      }

      const selectedFolders = this.handlers.getScanFolders();
      const folderLabel =
        selectedFolders.length === 0
          ? "Folders: All vault"
          : selectedFolders.length === 1
            ? `Folder: ${selectedFolders[0]}`
            : `Folders: ${selectedFolders.length} selected`;
      const folderBtn = this.statusBar.createEl("button", {
        cls: `hub-filter-pill hub-filter-right${selectedFolders.length > 0 ? " is-active" : ""}`,
        text: folderLabel,
      });
      folderBtn.onclick = (e) => {
        e.stopPropagation();
        this.toggleFolderPopover(folderBtn);
      };

      const rescan = this.statusBar.createEl("button", {
        cls: "hub-filter-pill",
        text: "Rescan",
      });
      rescan.onclick = () => this.handlers.onRefreshNotes();
      return;
    }

    const projected = this.models.map((m) => toTableRow(m));
    const counts = readingCounts(projected);
    const pills: Array<{ id: ReadingFilter; label: string }> = [
      { id: "all", label: `All (${projected.length})` },
      { id: "unread", label: `Unread (${counts.unread})` },
      { id: "reading", label: `Reading (${counts.reading})` },
      { id: "done", label: `Done (${counts.done})` },
      { id: "reference", label: `Ref (${counts.reference})` },
    ];
    for (const p of pills) {
      const btn = this.statusBar.createEl("button", {
        cls: `hub-filter-pill${this.readingFilter === p.id ? " is-active" : ""}`,
        text: p.label,
      });
      btn.onclick = () => {
        this.readingFilter = p.id;
        this.renderStatusBar();
        this.renderBody();
      };
    }
  }

  private renderBody(): void {
    this.scroller.empty();
    if (this.mode === "notes") {
      this.renderNoteLinksTable();
      return;
    }

    const allRows = this.models.map((m) => toTableRow(m));
    const counts = readingCounts(allRows);
    const filtered = filterByReadingStatus(allRows, this.readingFilter);
    const sorted = sortTableRows(filtered, this.sortCol, this.sortDir);

    this.countEl.setText(
      counts.unread > 0
        ? `${filtered.length} items · ${counts.unread} unread`
        : `${filtered.length} items`
    );

    if (sorted.length === 0) {
      const empty = this.scroller.createDiv({ cls: "hub-empty" });
      empty.createDiv({
        cls: "hub-empty-title",
        text: this.models.length === 0 ? "No items in this view yet" : "No items match this status filter",
      });
      empty.createDiv({
        cls: "hub-empty-hint",
        text:
          this.models.length === 0
            ? "Paste a URL (Cmd+V), drop a PDF or EPUB here, or check From Notes in the left rail."
            : "Switch back to All to see every item in this collection.",
      });
      return;
    }

    const table = this.scroller.createEl("table", { cls: "hub-table" });
    const thead = table.createEl("thead");
    const hrow = thead.createEl("tr");

    const cols: Array<{ key: TableSortColumn; label: string; cls: string }> = [
      { key: "title", label: "Title", cls: "hub-col-title" },
      { key: "source", label: "Source", cls: "hub-col-source" },
      { key: "tags", label: "Tags", cls: "hub-col-tags" },
      { key: "progress", label: "Progress", cls: "hub-col-progress" },
      { key: "created", label: "Added", cls: "hub-col-added" },
    ];

    for (const col of cols) {
      const th = hrow.createEl("th", { cls: `${col.cls} hub-th` });
      const active = this.sortCol === col.key;
      const arrow = active ? (this.sortDir === "asc" ? " ↑" : " ↓") : "";
      th.setText(`${col.label}${arrow}`);
      if (active) th.addClass("is-sorted");
      th.onclick = () => {
        if (this.sortCol === col.key) {
          this.sortDir = this.sortDir === "asc" ? "desc" : "asc";
        } else {
          this.sortCol = col.key;
          this.sortDir = col.key === "created" ? "desc" : "asc";
        }
        this.renderBody();
      };
    }

    const tbody = table.createEl("tbody");
    for (const row of sorted) {
      this.paintRow(tbody, row);
    }
  }

  private paintRow(tbody: HTMLElement, row: TableRowView): void {
    const tr = tbody.createEl("tr", { cls: "hub-row" });
    if (row.id === this.selectedId) tr.addClass("is-selected");

    tr.onclick = () => {
      this.selectedId = row.id;
      this.handlers.onSelect(row.id);
      for (const el of Array.from(tbody.querySelectorAll(".hub-row.is-selected"))) {
        el.removeClass("is-selected");
      }
      tr.addClass("is-selected");
    };

    tr.ondblclick = (e) => {
      e.preventDefault();
      this.handlers.onOpen(row.model, { preferMarkdown: e.shiftKey });
    };

    tr.oncontextmenu = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.selectedId = row.id;
      this.handlers.onSelect(row.id);
      this.handlers.onContextMenu(row.id, e.clientX, e.clientY);
    };

    // 1. Title cell: [Icon] Title + inline 1-click Open button
    const titleTd = tr.createEl("td", { cls: "hub-col-title" });
    const titleWrap = titleTd.createDiv({ cls: "hub-title-cell" });
    const iconEl = titleWrap.createSpan({
      cls: `hub-kind-icon is-${row.kind.code}`,
      attr: { "aria-label": row.kind.label, title: row.kind.label },
    });
    setIcon(iconEl, row.kind.icon);

    const textStack = titleWrap.createDiv({ cls: "hub-title-stack" });
    textStack.createSpan({ cls: "hub-title-text", text: row.title });
    // Mobile-only compact subline (hidden on desktop >= 640px)
    const mobileMeta = textStack.createDiv({ cls: "hub-mobile-sub" });
    mobileMeta.createSpan({ text: row.source });
    mobileMeta.createSpan({ text: " · " });
    mobileMeta.createSpan({ cls: `hub-mobile-status is-${row.badge.tone}`, text: row.badge.label });

    const openBtn = titleWrap.createEl("button", {
      cls: "hub-open-btn",
      text: "Open",
      attr: { title: "Open in Obsidian reader (Shift+click for Markdown note)" },
    });
    openBtn.onclick = (e) => {
      e.stopPropagation();
      this.handlers.onOpen(row.model, { preferMarkdown: e.shiftKey });
    };

    // 2. Source cell
    const srcTd = tr.createEl("td", { cls: "hub-col-source" });
    srcTd.createSpan({ cls: "hub-source-text", text: row.source });

    // 3. Tags cell
    const tagsTd = tr.createEl("td", { cls: "hub-col-tags" });
    const tagsWrap = tagsTd.createDiv({ cls: "hub-tags-wrap" });
    for (const tag of row.tags.slice(0, 3)) {
      tagsWrap.createSpan({ cls: "hub-tag-chip", text: tag.startsWith("#") ? tag : `#${tag}` });
    }
    if (row.tags.length > 3) {
      tagsWrap.createSpan({ cls: "hub-tag-more", text: `+${row.tags.length - 3}` });
    }

    // 4. Progress cell: slim progress bar + 1-click status cycle pill
    const progTd = tr.createEl("td", { cls: "hub-col-progress" });
    const progWrap = progTd.createDiv({ cls: "hub-progress-cell" });
    if (row.badge.pct !== null) {
      const track = progWrap.createDiv({ cls: "hub-progress-track" });
      const fill = track.createDiv({ cls: `hub-progress-fill is-${row.badge.tone}` });
      fill.style.width = `${row.badge.pct}%`;
    }
    const pill = progWrap.createEl("button", {
      cls: `hub-status-pill is-${row.badge.tone}`,
      text: row.badge.label,
      attr: { title: `Status: ${row.status}. Click to cycle.` },
    });
    pill.onclick = (e) => {
      e.stopPropagation();
      this.handlers.onCycleStatus(row.id, nextStatus(row.status));
    };

    // 5. Added cell
    const addedTd = tr.createEl("td", { cls: "hub-col-added" });
    addedTd.createSpan({ cls: "hub-added-text", text: row.addedLabel });
  }

  private renderNoteLinksTable(): void {
    const q = this.searchQuery.trim().toLowerCase();
    const filtered = this.noteLinks.filter((entry) => {
      if (this.notesFilter === "unsaved" && entry.savedPath) return false;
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

    this.countEl.setText(`${filtered.length} links across your notes`);

    if (filtered.length === 0) {
      const empty = this.scroller.createDiv({ cls: "hub-empty" });
      empty.createDiv({
        cls: "hub-empty-title",
        text: this.notesFilter === "unsaved" ? "All note links are saved in your Hub" : "No external links found in notes",
      });
      empty.createDiv({
        cls: "hub-empty-hint",
        text: "Paste any http(s) link in a daily note and it will appear right here automatically.",
      });
      return;
    }

    const table = this.scroller.createEl("table", { cls: "hub-table hub-notes-table" });
    const thead = table.createEl("thead");
    const hrow = thead.createEl("tr");
    hrow.createEl("th", { cls: "hub-col-title hub-th", text: "Link" });
    hrow.createEl("th", { cls: "hub-col-source hub-th", text: "Source" });
    hrow.createEl("th", { cls: "hub-col-note hub-th", text: "From Note" });
    hrow.createEl("th", { cls: "hub-col-action hub-th", text: "Hub" });

    const tbody = table.createEl("tbody");
    for (const entry of filtered) {
      const tr = tbody.createEl("tr", { cls: "hub-row" });
      const firstOcc = entry.occurrences[0];
      const tooltip = firstOcc?.context ? `${entry.url}\n${firstOcc.context}` : entry.url;

      // Single-click opens the link cleanly (consistent with compact Zotero table density).
      tr.onclick = (e) => {
        this.handlers.onOpenNoteLinkUrl(entry.url, e.shiftKey);
      };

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
        e.stopPropagation();
        this.handlers.onOpenNoteLinkUrl(entry.url, e.shiftKey);
      };
      // Mobile-only compact subline
      const mobileMeta = stack.createDiv({ cls: "hub-mobile-sub" });
      mobileMeta.createSpan({ text: entry.domain });
      if (firstOcc) {
        mobileMeta.createSpan({ text: " · " });
        mobileMeta.createSpan({ text: firstOcc.noteTitle });
      }

      const openBtn = wrap.createEl("button", { cls: "hub-open-btn", text: "Open" });
      openBtn.onclick = (e) => {
        e.stopPropagation();
        this.handlers.onOpenNoteLinkUrl(entry.url, e.shiftKey);
      };

      // 2. Domain
      const tdSrc = tr.createEl("td", { cls: "hub-col-source" });
      tdSrc.createSpan({ cls: "hub-source-text", text: entry.domain });

      // 3. From Note (plain muted link, jumps straight to line)
      const tdNote = tr.createEl("td", { cls: "hub-col-note" });
      if (firstOcc) {
        const noteEl = tdNote.createEl("a", {
          cls: "hub-note-jump",
          text:
            entry.occurrences.length > 1
              ? `${firstOcc.noteTitle} (+${entry.occurrences.length - 1})`
              : firstOcc.noteTitle,
          attr: { href: "#", title: `Jump to ${firstOcc.notePath}:${firstOcc.line}` },
        });
        noteEl.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.handlers.onJumpToNote(firstOcc.notePath, firstOcc.line);
        };
      }

      // 4. + Save to Hub or Saved pill
      const tdAct = tr.createEl("td", { cls: "hub-col-action" });
      if (entry.savedPath) {
        const savedPath = entry.savedPath;
        const savedBtn = tdAct.createEl("button", {
          cls: "hub-status-pill is-green",
          text: "Saved",
          attr: { title: "Already in Hub, click to view" },
        });
        savedBtn.onclick = (e) => {
          e.stopPropagation();
          this.handlers.onSelectSavedClipping(savedPath);
        };
      } else {
        const saveBtn = tdAct.createEl("button", {
          cls: "hub-save-btn",
          text: "+ Save",
          attr: { title: "Clip into Content Hub for full organization and progress tracking" },
        });
        saveBtn.onclick = (e) => {
          e.stopPropagation();
          saveBtn.disabled = true;
          saveBtn.setText("Saving...");
          this.handlers.onSaveNoteLink(entry.url);
        };
      }
    }
  }

  private closeFolderPopover(): void {
    this.folderPopover?.remove();
    this.folderPopover = null;
  }

  private toggleFolderPopover(anchor: HTMLElement): void {
    if (this.folderPopover) {
      this.closeFolderPopover();
      return;
    }

    const pop = this.root.createDiv({ cls: "hub-folder-popover" });
    this.folderPopover = pop;
    const rect = anchor.getBoundingClientRect();
    const rootRect = this.root.getBoundingClientRect();
    pop.style.top = `${Math.round(rect.bottom - rootRect.top + 4)}px`;
    pop.style.right = `${Math.max(12, Math.round(rootRect.right - rect.right))}px`;

    const head = pop.createDiv({ cls: "hub-folder-pop-head" });
    head.createSpan({ text: "Scan folders for From Notes" });
    const clearBtn = head.createEl("a", {
      cls: "hub-folder-pop-clear",
      text: "All vault",
      attr: { href: "#" },
    });
    clearBtn.onclick = (e) => {
      e.preventDefault();
      this.handlers.onSetScanFolders([]);
      this.closeFolderPopover();
      this.renderStatusBar();
    };

    const list = pop.createDiv({ cls: "hub-folder-pop-list" });
    const selected = new Set(this.handlers.getScanFolders());
    const folders = this.handlers.getVaultFolders();

    if (folders.length === 0) {
      list.createDiv({ cls: "hub-folder-pop-empty", text: "No folders found in vault." });
    } else {
      for (const folder of folders) {
        const row = list.createEl("label", { cls: "hub-folder-pop-row" });
        const cb = row.createEl("input", { type: "checkbox" });
        cb.checked = selected.has(folder);
        row.createSpan({ text: folder });
        cb.onchange = () => {
          if (cb.checked) selected.add(folder);
          else selected.delete(folder);
          this.handlers.onSetScanFolders([...selected].sort());
          // Update button text live without closing popover so user can toggle multiple folders.
          const count = selected.size;
          anchor.setText(
            count === 0
              ? "Folders: All vault"
              : count === 1
                ? `Folder: ${[...selected][0]}`
                : `Folders: ${count} selected`
          );
          anchor.toggleClass("is-active", count > 0);
        };
      }
    }

    const onDocDown = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (target && (pop.contains(target) || anchor.contains(target))) return;
      this.closeFolderPopover();
      this.root.doc.removeEventListener("pointerdown", onDocDown, true);
    };
    this.root.doc.addEventListener("pointerdown", onDocDown, true);
  }
}
