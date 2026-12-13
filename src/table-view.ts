import { setIcon } from "obsidian";
import type { NoteLinkEntry } from "./core/note-links";
import {
  FIELD_LABELS,
  OP_LABELS,
  activeRuleCount,
  filterNoteLinks,
  opsForField,
} from "./core/note-link-filter";
import type {
  NoteFilterField,
  NoteFilterGroup,
  NoteFilterMatch,
  NoteFilterOp,
  NoteFilterRule,
} from "./core/note-link-filter";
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
  getNoteFilter: () => NoteFilterGroup;
  onSetNoteFilter: (filter: NoteFilterGroup) => void;
  getVaultFolders: () => string[];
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
  private filterPopover: HTMLElement | null = null;
  private filterButtonEl: HTMLElement | null = null;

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
    this.statusBar.empty();
    if (this.mode === "notes") {
      const noteFilter = this.handlers.getNoteFilter();
      const baseFiltered = filterNoteLinks(this.noteLinks, noteFilter);
      const unsaved = baseFiltered.filter((e) => !e.savedPath).length;
      const pills: Array<{ id: "unsaved" | "all"; label: string }> = [
        { id: "unsaved", label: `Unsaved (${unsaved})` },
        { id: "all", label: `All links (${baseFiltered.length})` },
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

      const count = activeRuleCount(noteFilter);
      const filterBtn = this.statusBar.createEl("button", {
        cls: `hub-filter-pill hub-filter-btn hub-filter-right${count > 0 ? " is-active" : ""}`,
      });
      setIcon(filterBtn.createSpan({ cls: "hub-btn-icon" }), "list-filter");
      filterBtn.createSpan({ text: count > 0 ? `Filter (${count})` : "Filter" });
      this.filterButtonEl = filterBtn;
      filterBtn.onclick = (e) => {
        e.stopPropagation();
        this.toggleBasesFilterPopover(filterBtn);
      };

      const rescan = this.statusBar.createEl("button", {
        cls: "hub-filter-pill",
        text: "Rescan",
      });
      rescan.onclick = () => this.handlers.onRefreshNotes();
      return;
    }
    this.closeFilterPopover();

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
    const baseFiltered = filterNoteLinks(this.noteLinks, this.handlers.getNoteFilter());
    const filtered = baseFiltered.filter((entry) => {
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

  private closeFilterPopover(): void {
    this.filterPopover?.remove();
    this.filterPopover = null;
  }

  /** Suggestions offered in the Bases-style value combobox per field. */
  private suggestionsForField(field: NoteFilterField): string[] {
    if (field === "folder") return this.handlers.getVaultFolders();
    if (field === "domain") {
      return [...new Set(this.noteLinks.map((e) => e.domain).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b)
      );
    }
    if (field === "note") {
      return [
        ...new Set(this.noteLinks.flatMap((e) => e.occurrences.map((o) => o.noteTitle)).filter(Boolean)),
      ].sort((a, b) => a.localeCompare(b));
    }
    if (field === "status") return ["unsaved", "saved"];
    return [];
  }

  private toggleBasesFilterPopover(anchor: HTMLElement): void {
    if (this.filterPopover) {
      this.closeFilterPopover();
      return;
    }

    const pop = this.root.createDiv({ cls: "hub-bases-filter" });
    this.filterPopover = pop;
    const rect = anchor.getBoundingClientRect();
    const rootRect = this.root.getBoundingClientRect();
    pop.style.top = `${Math.round(rect.bottom - rootRect.top + 6)}px`;
    pop.style.right = `${Math.max(12, Math.round(rootRect.right - rect.right))}px`;

    const paint = (focusRuleId?: string): void => {
      pop.empty();
      const current = this.handlers.getNoteFilter();
      const group: NoteFilterGroup = {
        match: current.match,
        rules: current.rules.map((r) => ({ ...r })),
      };

      const commit = (next: NoteFilterGroup, repaintPopover = false, focusId?: string): void => {
        this.handlers.onSetNoteFilter(next);
        this.updateFilterButtonBadge(next);
        this.renderBody();
        if (repaintPopover) paint(focusId);
      };

      // Bases-style header: "Where [All/Any of the following are true]" + Clear
      const head = pop.createDiv({ cls: "hub-bases-head" });
      const headLeft = head.createDiv({ cls: "hub-bases-conj" });
      headLeft.createSpan({ cls: "hub-bases-where", text: "Where" });
      const matchSel = headLeft.createEl("select", { cls: "hub-bases-select hub-bases-match" });
      matchSel.createEl("option", { value: "all", text: "All of the following are true" });
      matchSel.createEl("option", { value: "any", text: "Any of the following are true" });
      matchSel.value = group.match;
      matchSel.onchange = () => {
        group.match = matchSel.value as NoteFilterMatch;
        commit(group);
      };

      if (group.rules.length > 0) {
        const clearLink = head.createEl("a", {
          cls: "hub-bases-clear",
          text: "Clear",
          attr: { href: "#" },
        });
        clearLink.onclick = (e) => {
          e.preventDefault();
          commit({ match: group.match, rules: [] }, true);
        };
      }

      // Rules list
      const list = pop.createDiv({ cls: "hub-bases-rules" });
      if (group.rules.length === 0) {
        list.createDiv({
          cls: "hub-bases-empty",
          text: "No active filters. Scanning all notes outside your clippings folder.",
        });
      }

      group.rules.forEach((rule, idx) => {
        const row = list.createDiv({ cls: "hub-bases-row" });

        // Prefix ("Where" / "and" / "or")
        row.createSpan({
          cls: "hub-bases-prefix",
          text: idx === 0 ? "Where" : group.match === "all" ? "and" : "or",
        });

        // Field dropdown
        const fieldSel = row.createEl("select", { cls: "hub-bases-select hub-bases-field" });
        (Object.keys(FIELD_LABELS) as NoteFilterField[]).forEach((f) => {
          fieldSel.createEl("option", { value: f, text: FIELD_LABELS[f] });
        });
        fieldSel.value = rule.field;
        fieldSel.onchange = () => {
          const nextField = fieldSel.value as NoteFilterField;
          rule.field = nextField;
          const validOps = opsForField(nextField);
          if (!validOps.includes(rule.op)) rule.op = validOps[0];
          rule.value = nextField === "status" ? "unsaved" : "";
          commit(group, true, rule.id);
        };

        // Operator dropdown
        const opSel = row.createEl("select", { cls: "hub-bases-select hub-bases-op" });
        for (const op of opsForField(rule.field)) {
          opSel.createEl("option", { value: op, text: OP_LABELS[op] });
        }
        opSel.value = rule.op;
        opSel.onchange = () => {
          rule.op = opSel.value as NoteFilterOp;
          commit(group);
        };

        // Value control (status select OR searchable combobox with live dropdown)
        if (rule.field === "status") {
          const valSel = row.createEl("select", { cls: "hub-bases-select hub-bases-val" });
          valSel.createEl("option", { value: "unsaved", text: "Unsaved" });
          valSel.createEl("option", { value: "saved", text: "Saved" });
          valSel.value = rule.value || "unsaved";
          valSel.onchange = () => {
            rule.value = valSel.value;
            commit(group);
          };
        } else {
          const combo = row.createDiv({ cls: "hub-bases-combo" });
          const input = combo.createEl("input", {
            cls: "hub-bases-input",
            type: "text",
            placeholder:
              rule.field === "folder"
                ? "Search folder..."
                : rule.field === "domain"
                  ? "e.g. github.com"
                  : "Type value...",
          });
          input.value = rule.value;

          const menu = combo.createDiv({ cls: "hub-bases-suggest" });
          const allSuggestions = this.suggestionsForField(rule.field);
          let activeIdx = 0;

          const renderSuggest = (show: boolean): void => {
            menu.empty();
            if (!show || allSuggestions.length === 0) {
              menu.removeClass("is-open");
              return;
            }
            const q = input.value.trim().toLowerCase();
            const matches = allSuggestions
              .filter((s) => !q || s.toLowerCase().includes(q))
              .slice(0, 40);
            if (matches.length === 0) {
              menu.removeClass("is-open");
              return;
            }
            activeIdx = Math.min(activeIdx, matches.length - 1);
            matches.forEach((opt, i) => {
              const item = menu.createDiv({
                cls: `hub-bases-suggest-item${i === activeIdx ? " is-active" : ""}`,
                text: opt,
              });
              item.onmousedown = (ev) => {
                ev.preventDefault();
                input.value = opt;
                rule.value = opt;
                menu.removeClass("is-open");
                commit(group);
              };
            });
            menu.addClass("is-open");
          };

          input.onfocus = () => renderSuggest(true);
          input.oninput = () => {
            rule.value = input.value;
            activeIdx = 0;
            renderSuggest(true);
            commit(group);
          };
          input.onblur = () => {
            window.setTimeout(() => menu.removeClass("is-open"), 120);
          };
          input.onkeydown = (ev) => {
            ev.stopPropagation();
            const items = Array.from(menu.querySelectorAll<HTMLElement>(".hub-bases-suggest-item"));
            if (ev.key === "ArrowDown" && items.length > 0) {
              ev.preventDefault();
              activeIdx = (activeIdx + 1) % items.length;
              items.forEach((el, i) => el.toggleClass("is-active", i === activeIdx));
              items[activeIdx]?.scrollIntoView({ block: "nearest" });
            } else if (ev.key === "ArrowUp" && items.length > 0) {
              ev.preventDefault();
              activeIdx = (activeIdx - 1 + items.length) % items.length;
              items.forEach((el, i) => el.toggleClass("is-active", i === activeIdx));
              items[activeIdx]?.scrollIntoView({ block: "nearest" });
            } else if (ev.key === "Enter" && menu.hasClass("is-open") && items[activeIdx]) {
              ev.preventDefault();
              const picked = items[activeIdx].textContent ?? "";
              input.value = picked;
              rule.value = picked;
              menu.removeClass("is-open");
              commit(group);
            } else if (ev.key === "Escape") {
              menu.removeClass("is-open");
            }
          };

          if (focusRuleId === rule.id) {
            window.setTimeout(() => input.focus(), 0);
          }
        }

        // Remove rule button
        const rmBtn = row.createEl("button", {
          cls: "hub-bases-remove",
          attr: { "aria-label": "Remove filter" },
        });
        setIcon(rmBtn, "trash-2");
        rmBtn.onclick = () => {
          group.rules = group.rules.filter((r) => r.id !== rule.id);
          commit(group, true);
        };
      });

      // Footer: + Add filter
      const foot = pop.createDiv({ cls: "hub-bases-foot" });
      const addBtn = foot.createEl("button", { cls: "hub-bases-add" });
      setIcon(addBtn.createSpan({ cls: "hub-btn-icon" }), "plus");
      addBtn.createSpan({ text: "Add filter" });
      addBtn.onclick = () => {
        const id = `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const nextRule: NoteFilterRule = { id, field: "folder", op: "is", value: "" };
        group.rules.push(nextRule);
        commit(group, true, id);
      };
    };

    paint();

    const onDocDown = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (target && (pop.contains(target) || anchor.contains(target))) return;
      this.closeFilterPopover();
      this.root.doc.removeEventListener("pointerdown", onDocDown, true);
    };
    this.root.doc.addEventListener("pointerdown", onDocDown, true);
  }

  private updateFilterButtonBadge(filter: NoteFilterGroup): void {
    const btn = this.filterButtonEl;
    if (!btn) return;
    const count = activeRuleCount(filter);
    btn.toggleClass("is-active", count > 0);
    btn.empty();
    setIcon(btn.createSpan({ cls: "hub-btn-icon" }), "list-filter");
    btn.createSpan({ text: count > 0 ? `Filter (${count})` : "Filter" });
  }
}
