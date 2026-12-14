/**
 * Native Obsidian modals for bulk importing URLs / Bookmarks HTML / CSVs into
 * the Library, and exporting items as Markdown, CSV, BibTeX, or CSL JSON.
 */

import { App, Modal, Notice, Setting } from "obsidian";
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

export interface BulkImportDestination {
  label: string;
  grid: string;
  folder: string;
}

export interface BulkImportModalOptions {
  destinations: BulkImportDestination[];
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
  private destIdx = 0;
  private tagsText = "";
  private status: ReadingStatus = "none";

  constructor(app: App, opts: BulkImportModalOptions) {
    super(app);
    this.opts = opts;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass("hub-io-modal");
    this.setTitle("Import URLs or bookmarks");

    const fileRow = contentEl.createDiv({ cls: "hub-io-file-row" });
    const fileInput = fileRow.createEl("input", {
      type: "file",
      cls: "hub-io-file-hidden",
      attr: { accept: ".html,.htm,.csv,.txt,.md" },
    });
    const pickFileBtn = fileRow.createEl("button", {
      text: "Choose Bookmarks HTML / CSV…",
      attr: { type: "button" },
    });
    const summaryEl = fileRow.createSpan({ cls: "hub-io-summary" });

    const area = contentEl.createEl("textarea", {
      cls: "hub-io-textarea",
      attr: {
        rows: "6",
        placeholder: "Paste URLs (one per line), Markdown links, or choose a Bookmarks HTML / Pocket / Raindrop CSV file…",
      },
    });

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
        summaryEl.setText("");
      } else if (dupes > 0) {
        summaryEl.setText(`${fresh.length} new · ${dupes} already in Library`);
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

    new Setting(contentEl)
      .setClass("hub-cat-toggle-row")
      .setName("Category")
      .addDropdown((dd) => {
        this.opts.destinations.forEach((d, idx) => {
          dd.addOption(String(idx), d.label);
        });
        dd.setValue("0").onChange((v) => {
          this.destIdx = Number(v) || 0;
        });
      });

    new Setting(contentEl)
      .setClass("hub-cat-toggle-row")
      .setName("Tags")
      .addText((text) => {
        text.setPlaceholder("optional, comma-separated").onChange((v) => {
          this.tagsText = v;
        });
      });

    new Setting(contentEl)
      .setClass("hub-cat-toggle-row")
      .setName("Status")
      .addDropdown((dd) => {
        dd.addOption("none", "Default")
          .addOption("unread", "Unread")
          .addOption("reading", "Reading")
          .addOption("seen", "Seen")
          .addOption("done", "Done")
          .addOption("reference", "Reference")
          .setValue("none")
          .onChange((v) => {
            this.status = v as ReadingStatus;
          });
      });

    const foot = contentEl.createDiv({ cls: "hub-bt-foot" });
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
      const dest = this.opts.destinations[this.destIdx] ?? this.opts.destinations[0];
      const tags = this.tagsText
        .split(",")
        .map((t) => t.trim().replace(/^#+/, ""))
        .filter(Boolean);
      this.close();
      void this.opts.onImport({
        urls: fresh,
        grid: dest?.grid ?? "",
        folder: dest?.folder ?? "",
        tags,
        status: this.status,
      });
    };

    syncSummary();
    window.setTimeout(() => area.focus(), 20);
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
          : "Library";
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
    this.modalEl.addClass("hub-io-modal");
    this.setTitle("Export Library");

    let annRow: Setting | null = null;

    new Setting(contentEl)
      .setClass("hub-cat-toggle-row")
      .setName("Items")
      .addDropdown((dd) => {
        if (this.opts.selectedRecords.length > 0) {
          dd.addOption("selected", `Selected (${this.opts.selectedRecords.length})`);
        }
        dd.addOption("view", `Current view (${this.opts.viewRecords.length})`);
        dd.addOption("all", `Entire Library (${this.opts.allRecords.length})`);
        dd.setValue(this.exportScope).onChange((v) => {
          this.exportScope = v as ExportScope;
        });
      });

    new Setting(contentEl)
      .setClass("hub-cat-toggle-row")
      .setName("Format")
      .addDropdown((dd) => {
        dd.addOption("markdown", "Markdown reading list")
          .addOption("csv", "CSV spreadsheet")
          .addOption("bibtex", "BibTeX (.bib)")
          .addOption("csl-json", "CSL JSON (Zotero)")
          .setValue(this.format)
          .onChange((v) => {
            this.format = v as ExportFormat;
            annRow?.settingEl.toggle(this.format === "markdown");
          });
      });

    annRow = new Setting(contentEl)
      .setClass("hub-cat-toggle-row")
      .setName("Include quotes & notes")
      .addToggle((toggle) => {
        toggle.setValue(this.includeAnnotations).onChange((v) => {
          this.includeAnnotations = v;
        });
      });

    const foot = contentEl.createDiv({ cls: "hub-bt-foot" });
    const cancelBtn = foot.createEl("button", { text: "Cancel", attr: { type: "button" } });
    cancelBtn.onclick = () => this.close();

    const saveBtn = foot.createEl("button", {
      text: "Save to vault",
      attr: { type: "button" },
    });
    saveBtn.onclick = async () => {
      const { text, ext } = this.buildPayload();
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `Library export ${stamp}.${ext}`;
      this.close();
      await this.opts.onSaveToVault(filename, text);
    };

    const copyBtn = foot.createEl("button", {
      cls: "mod-cta",
      text: "Copy to clipboard",
      attr: { type: "button" },
    });
    copyBtn.onclick = async () => {
      const { text } = this.buildPayload();
      await navigator.clipboard.writeText(text);
      const count = this.targetRecords().length;
      new Notice(`Library: copied ${count} ${count === 1 ? "item" : "items"} to clipboard`);
      this.close();
    };
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
