import { Modal } from "obsidian";
import type { App } from "obsidian";
import { detailRow } from "./card-meta";
import { NOTE_KEY } from "./core/scan";
import type { TileModel } from "./core/tile";
import { keepsCaret, valuesRow } from "./window-rows";
import type { PropertySpec, Values } from "./window-rows";

export interface PropertiesModalResult {
  title?: string;
  source?: string;
  note?: string;
  /** For single-item edit: full replacement values per property key that changed. */
  replaced?: Record<string, string[]>;
  /** For multi-item edit: values to add and remove per property key without clobbering others. */
  delta?: Record<string, { add: string[]; remove: string[] }>;
}

/**
 * Edits the title, link and properties of one clipping, or the properties of
 * several, in the same rows and pills the details show them in.
 */
export class EditPropertiesModal extends Modal {
  private readonly single: boolean;
  private readonly values: Values[];
  /** Takes in what is typed in each field and not entered yet. */
  private readonly pending: Array<() => void> = [];

  constructor(
    app: App,
    private models: TileModel[],
    specs: PropertySpec[],
    private focusKey: string | null,
    private onSave: (result: PropertiesModalResult) => void | Promise<void>
  ) {
    super(app);
    this.single = models.length === 1;
    this.values = specs.map((spec) => ({
      spec,
      before: models.map((m) => new Set(m.record.properties[spec.key] ?? [])),
      add: new Set<string>(),
      remove: new Set<string>(),
    }));
  }

  onOpen(): void {
    const { contentEl, models } = this;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle(this.single ? "Edit properties" : `Edit properties of ${models.length} items`);

    const { record } = models[0];
    const source = (record.source ?? "").trim();
    const note = (record.properties[NOTE_KEY] ?? []).join(" ");
    let title: HTMLTextAreaElement | null = null;
    let link: HTMLInputElement | null = null;
    let noteBox: HTMLTextAreaElement | null = null;

    if (this.single) {
      title = this.textArea(contentEl, "goko-edit-title", "Title", record.title);
      // A title is one line in the note however many it wraps onto here.
      title.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) e.preventDefault();
      });

      link = detailRow(contentEl, "link", "Link", "source").createEl("input", {
        type: "url",
        cls: "goko-edit-text",
        attr: { placeholder: "https://…", "aria-label": "Link" },
      });
      link.value = source;
    }

    for (const values of this.values) {
      this.pending.push(valuesRow(contentEl, values, this.focusKey === values.spec.key));
    }

    // Notes have cards of their own now. One written before they did still shows.
    if (this.single && note) {
      const row = detailRow(contentEl, "sticky-note", "Note", "note");
      noteBox = this.textArea(row, "goko-edit-text", "Note", note);
    }

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    const cancel = footer.createEl("button", { text: "Cancel" });
    const save = footer.createEl("button", { cls: "mod-cta", text: "Save" });
    // Losing the caret folds the list away, which would move the button from
    // under the press.
    keepsCaret(cancel);
    keepsCaret(save);
    cancel.onclick = () => this.close();
    save.onclick = () => {
      for (const take of this.pending) take();
      const result: PropertiesModalResult = {};
      const newTitle = title?.value.replace(/\s+/g, " ").trim();
      if (newTitle && newTitle !== record.title) result.title = newTitle;
      if (link && link.value.trim() !== source) result.source = link.value.trim();
      if (noteBox && noteBox.value.trim() !== note) result.note = noteBox.value.trim();
      this.collectValues(result);
      this.close();
      if (Object.keys(result).length > 0) void this.onSave(result);
    };
  }

  onClose(): void {
    this.contentEl.empty();
  }

  /** Bare text that grows with what is in it. */
  private textArea(host: HTMLElement, cls: string, name: string, value: string): HTMLTextAreaElement {
    const area = host.createEl("textarea", {
      cls,
      attr: { rows: "1", placeholder: name, "aria-label": name },
    });
    area.value = value;
    const grow = (): void => {
      area.setCssStyles({ height: "auto" });
      area.setCssStyles({ height: `${area.scrollHeight}px` });
    };
    area.addEventListener("input", grow);
    area.win.requestAnimationFrame(grow);
    return area;
  }

  private collectValues(result: PropertiesModalResult): void {
    for (const { spec, before, add, remove } of this.values) {
      if (add.size === 0 && remove.size === 0) continue;
      if (this.single) {
        const kept = [...before[0]].filter((v) => !remove.has(v));
        (result.replaced ??= {})[spec.key] = [...kept, ...add];
      } else {
        (result.delta ??= {})[spec.key] = { add: [...add], remove: [...remove] };
      }
    }
  }
}
