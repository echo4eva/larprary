import { Modal } from "obsidian";
import type { App } from "obsidian";
import type { KnownValue } from "./core/tag-suggest";
import { keepsCaret, valuesRow } from "./window-rows";
import type { Values } from "./window-rows";

export interface BulkTagResult {
  add: string[];
  remove: string[];
}

/** Adds tags to the picked items and takes them off, in the row the other windows have. */
export class BulkTagModal extends Modal {
  private readonly values: Values;

  constructor(
    app: App,
    /** The tags of each picked item. */
    items: string[][],
    known: KnownValue[],
    private onSubmit: (result: BulkTagResult) => void
  ) {
    super(app);
    this.values = {
      spec: { key: "tags", label: "Tags", known },
      before: items.map((tags) => new Set(tags)),
      add: new Set(),
      remove: new Set(),
    };
  }

  onOpen(): void {
    const { contentEl } = this;
    const { add, remove, before } = this.values;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle(before.length === 1 ? "Edit tags" : `Edit tags of ${before.length} items`);

    const enter = valuesRow(contentEl, this.values, true);

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    const cancel = footer.createEl("button", { text: "Cancel", attr: { type: "button" } });
    const save = footer.createEl("button", { cls: "mod-cta", text: "Save", attr: { type: "button" } });
    // Losing the caret folds the list away, which would move the button from
    // under the press.
    keepsCaret(cancel);
    keepsCaret(save);
    cancel.onclick = () => this.close();
    save.onclick = () => {
      enter();
      this.close();
      if (add.size > 0 || remove.size > 0) this.onSubmit({ add: [...add], remove: [...remove] });
    };
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
