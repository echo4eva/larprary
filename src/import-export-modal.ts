/**
 * Native Obsidian modals for bulk importing URLs / Bookmarks HTML / CSVs into
 * the Library, and exporting items as Markdown, CSV, BibTeX, or CSL JSON.
 */

import { appName } from "./core/app-name";
import { App, Modal, Notice, Platform, ToggleComponent, setIcon } from "obsidian";
import { detailRow } from "./card-meta";
import type { AnnotationExportStyle } from "./core/export-annotations";
import {
  exportLibraryAsBibtex,
  exportLibraryAsCslJson,
  exportLibraryAsCsv,
  exportLibraryAsMarkdown,
  extractImportUrls,
} from "./core/import-export";
import type { ReadingStatus } from "./core/reading";
import type { ClippingRecord } from "./core/scan";
import type { KnownValue } from "./core/tag-suggest";
import { categoryRow, newTagsRow, pillsRow } from "./window-rows";
import type { Destination } from "./window-rows";

export interface BulkImportModalOptions {
  destinations: Destination[];
  knownTags: KnownValue[];
  existingUrlKeys: ReadonlySet<string>;
  onImport: (payload: {
    urls: string[];
    grid: string;
    folder: string;
    tags: string[];
    status: ReadingStatus;
  }) => Promise<void>;
}

export class BulkImportModal extends Modal {
  private readonly opts: BulkImportModalOptions;
  private rawText = "";
  private status: ReadingStatus = "none";

  constructor(app: App, opts: BulkImportModalOptions) {
    super(app);
    this.opts = opts;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle("Import links");

    const area = contentEl.createEl("textarea", {
      cls: "goko-edit-box",
      attr: { rows: "4", placeholder: "Paste links, one on each line", "aria-label": "Links" },
    });

    const fileRow = contentEl.createDiv({ cls: "goko-edit-file" });
    const fileInput = fileRow.createEl("input", {
      type: "file",
      attr: { accept: ".html,.htm,.csv,.txt,.md" },
    });
    fileInput.hide();
    const pickFileBtn = fileRow.createEl("button", {
      cls: "goko-edit-pill",
      attr: { type: "button" },
    });
    setIcon(pickFileBtn, "file-up");
    pickFileBtn.createSpan({ text: "Choose a file" });
    const summaryEl = fileRow.createSpan({ cls: "goko-edit-count" });

    const getNewUrls = (): { fresh: string[]; dupes: number } => {
      const parsed = extractImportUrls(this.rawText);
      const fresh: string[] = [];
      let dupes = 0;
      for (const item of parsed) {
        if (this.opts.existingUrlKeys.has(item.key)) dupes++;
        else fresh.push(item.url);
      }
      return { fresh, dupes };
    };

    let importBtnEl: HTMLButtonElement | null = null;
    const syncSummary = (): void => {
      const { fresh, dupes } = getNewUrls();
      if (fresh.length === 0 && dupes === 0) {
        summaryEl.setText("Bookmarks or CSV");
      } else if (dupes > 0) {
        summaryEl.setText(`${fresh.length} new, ${dupes} already saved`);
      } else {
        summaryEl.setText(`${fresh.length} ${fresh.length === 1 ? "link" : "links"} ready`);
      }
      if (importBtnEl) {
        importBtnEl.disabled = fresh.length === 0;
        importBtnEl.setText(fresh.length > 0 ? `Import ${fresh.length}` : "Import");
      }
    };

    area.oninput = () => {
      this.rawText = area.value;
      syncSummary();
    };

    pickFileBtn.onclick = () => fileInput.click();
    fileInput.onchange = async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const text = await file.text();
      this.rawText = text;
      area.value = text.length > 40000 ? `${text.slice(0, 40000)}\n…` : text;
      syncSummary();
    };

    const category = categoryRow(contentEl, this.opts.destinations);
    const tags = newTagsRow(contentEl, this.opts.knownTags);
    pillsRow<ReadingStatus>(
      contentEl,
      "circle-check",
      "Status",
      [
        { value: "unread", label: "Unread" },
        { value: "reading", label: "Reading" },
        { value: "seen", label: "Seen" },
        { value: "done", label: "Done" },
        { value: "reference", label: "Ref.", name: "Reference" },
      ],
      null,
      (status) => {
        this.status = status ?? "none";
      },
      true
    );

    const foot = contentEl.createDiv({ cls: "hub-props-footer" });
    const cancelBtn = foot.createEl("button", { text: "Cancel", attr: { type: "button" } });
    cancelBtn.onclick = () => this.close();

    importBtnEl = foot.createEl("button", {
      cls: "mod-cta",
      text: "Import",
      attr: { type: "button" },
    });
    importBtnEl.disabled = true;
    importBtnEl.onclick = () => {
      const { fresh } = getNewUrls();
      if (fresh.length === 0) return;
      // The first is the inbox, where what nobody filed goes.
      const { grid, folder } = category.value ?? this.opts.destinations[0];
      const payload = { urls: fresh, grid, folder, tags: tags.take(), status: this.status };
      this.close();
      void this.opts.onImport(payload);
    };

    syncSummary();
    // On a tablet the keyboard would cover the file button and the rest.
    if (!Platform.isMobile) window.setTimeout(() => area.focus(), 20);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

export type ExportFormat = "markdown" | "csv" | "bibtex" | "csl-json";
export type ExportScope = "selected" | "view" | "all";

export interface BulkExportModalOptions {
  selectedRecords: ClippingRecord[];
  viewRecords: ClippingRecord[];
  allRecords: ClippingRecord[];
  viewLabel: string;
  homeGridName: string;
  annotationStyle: AnnotationExportStyle;
  onSaveToVault: (filename: string, content: string) => Promise<void>;
}

export class BulkExportModal extends Modal {
  private readonly opts: BulkExportModalOptions;
  private exportScope: ExportScope;
  private format: ExportFormat = "markdown";
  private includeAnnotations = true;

  constructor(app: App, opts: BulkExportModalOptions) {
    super(app);
    this.opts = opts;
    this.exportScope =
      opts.selectedRecords.length > 0
        ? "selected"
        : opts.viewRecords.length > 0
          ? "view"
          : "all";
  }

  private targetRecords(): ClippingRecord[] {
    if (this.exportScope === "selected") return this.opts.selectedRecords;
    if (this.exportScope === "view") return this.opts.viewRecords;
    return this.opts.allRecords;
  }

  private buildPayload(): { text: string; ext: string } {
    const records = this.targetRecords();
    const label =
      this.exportScope === "selected"
        ? `Selected items (${records.length})`
        : this.exportScope === "view"
          ? this.opts.viewLabel
          : appName();
    switch (this.format) {
      case "markdown":
        return {
          text: exportLibraryAsMarkdown(records, {
            title: label,
            homeGridName: this.opts.homeGridName,
            includeAnnotations: this.includeAnnotations,
            annotationStyle: this.opts.annotationStyle,
          }),
          ext: "md",
        };
      case "csv":
        return {
          text: exportLibraryAsCsv(records, this.opts.homeGridName),
          ext: "csv",
        };
      case "bibtex":
        return {
          text: exportLibraryAsBibtex(records),
          ext: "bib",
        };
      case "csl-json":
        return {
          text: exportLibraryAsCslJson(records),
          ext: "json",
        };
    }
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle(`Export ${appName()}`);

    const { selectedRecords, viewRecords, allRecords } = this.opts;
    pillsRow<ExportScope>(
      contentEl,
      "layers",
      "Items",
      [
        ...(selectedRecords.length > 0
          ? [{ value: "selected" as const, label: `Selected ${selectedRecords.length}` }]
          : []),
        { value: "view", label: `This view ${viewRecords.length}` },
        { value: "all", label: `Everything ${allRecords.length}` },
      ],
      this.exportScope,
      (scope) => {
        if (scope) this.exportScope = scope;
      }
    );

    pillsRow<ExportFormat>(
      contentEl,
      "file-text",
      "Format",
      [
        { value: "markdown", label: "Markdown" },
        { value: "csv", label: "CSV" },
        { value: "bibtex", label: "BibTeX" },
        { value: "csl-json", label: "Zotero", name: "Zotero, as CSL JSON" },
      ],
      this.format,
      (format) => {
        if (format) this.format = format;
        annotations.toggle(this.format === "markdown");
      }
    );

    const annotations = contentEl.createDiv();
    const quotes = detailRow(annotations, "quote", "Quotes and notes");
    quotes.addClass("goko-edit-switch");
    quotes.createSpan({ text: "Include quotes and notes" });
    new ToggleComponent(quotes).setValue(this.includeAnnotations).onChange((on) => {
      this.includeAnnotations = on;
    });

    const foot = contentEl.createDiv({ cls: "hub-props-footer" });
    const cancelBtn = foot.createEl("button", { text: "Cancel", attr: { type: "button" } });
    cancelBtn.addClass("goko-edit-apart");
    cancelBtn.onclick = () => this.close();

    const saveBtn = foot.createEl("button", {
      text: "Save to vault",
      attr: { type: "button" },
    });
    saveBtn.onclick = async () => {
      const { text, ext } = this.buildPayload();
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `${appName()} export ${stamp}.${ext}`;
      this.close();
      await this.opts.onSaveToVault(filename, text);
    };

    const copyBtn = foot.createEl("button", {
      cls: "mod-cta",
      text: "Copy",
      attr: { type: "button" },
    });
    copyBtn.onclick = async () => {
      const { text } = this.buildPayload();
      await navigator.clipboard.writeText(text);
      const count = this.targetRecords().length;
      new Notice(`${appName()}: copied ${count} ${count === 1 ? "item" : "items"} to clipboard`);
      this.close();
    };
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
