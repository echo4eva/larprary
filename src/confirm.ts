import { App, Modal } from "obsidian";

/**
 * Deleting notes is not undoable from inside the plugin, so it always asks
 * first and names exactly what will go. Files move to the system trash via
 * Obsidian's own file manager, so a mistake is still recoverable.
 */
export class ConfirmDeleteModal extends Modal {
  constructor(
    app: App,
    private titles: string[],
    private onConfirm: () => void,
    /**
     * The archived media that goes with them, already reference counted:
     * anything a surviving item still points at is not in here.
     */
    private media?: string
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    const count = this.titles.length;

    this.setTitle(count === 1 ? "Delete this item?" : `Delete ${count} items?`);

    const noun = count === 1 ? "This item" : `${count} items`;
    contentEl.createEl("p", {
      text: this.media
        ? `${noun} will be moved to trash, along with ${this.media} of archived media nothing else uses.`
        : `${noun} will be moved to trash.`,
    });

    const list = contentEl.createEl("ul", { cls: "goko-confirm-list" });
    for (const title of this.titles.slice(0, 8)) {
      list.createEl("li", { text: title });
    }
    if (count > 8) {
      list.createEl("li", { text: `and ${count - 8} more…`, cls: "goko-confirm-more" });
    }

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    const cancelBtn = footer.createEl("button", { text: "Cancel" });
    cancelBtn.onclick = () => this.close();
    const deleteBtn = footer.createEl("button", {
      cls: "mod-warning",
      text: count === 1 ? "Delete" : `Delete ${count} items`,
    });
    deleteBtn.onclick = () => {
      this.close();
      this.onConfirm();
    };
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/**
 * Confirms a sweep of orphaned media.
 */
export class ConfirmSweepModal extends Modal {
  constructor(
    app: App,
    private found: { paths: string[] },
    private summary: string,
    private onConfirm: () => void
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;

    this.setTitle("Remove orphaned media?");
    contentEl.createEl("p", {
      text: `${this.summary} in your attachment folder are no longer used by any item. They will be moved to trash.`,
    });

    const list = contentEl.createEl("ul", { cls: "goko-confirm-list" });
    for (const path of this.found.paths.slice(0, 8)) {
      list.createEl("li", { text: path.slice(path.lastIndexOf("/") + 1) });
    }
    if (this.found.paths.length > 8) {
      list.createEl("li", {
        text: `and ${this.found.paths.length - 8} more…`,
        cls: "goko-confirm-more",
      });
    }

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    const cancelBtn = footer.createEl("button", { text: "Cancel" });
    cancelBtn.onclick = () => this.close();
    const sweepBtn = footer.createEl("button", {
      cls: "mod-warning",
      text: "Move to trash",
    });
    sweepBtn.onclick = () => {
      this.close();
      this.onConfirm();
    };
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/** Taking a tag off everything that has it. */
export class ConfirmRemoveTagModal extends Modal {
  constructor(
    app: App,
    private tag: string,
    private items: string,
    private onConfirm: () => void
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    this.setTitle(`Remove #${this.tag}?`);
    contentEl.createEl("p", { text: `It comes off ${this.items}. No items are deleted.` });
    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    footer.createEl("button", { text: "Cancel" }).onclick = () => this.close();
    footer.createEl("button", { cls: "mod-warning", text: "Remove tag" }).onclick = () => {
      this.close();
      this.onConfirm();
    };
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/**
 * Deleting a category or removing a nested category, and whether its items go too.
 */
export class ConfirmRemovePlaceModal extends Modal {
  private withClippings = false;

  constructor(
    app: App,
    private place: {
      kind: "grid" | "folder";
      name: string;
      members: number;
      /** Where the items go when they stay: Inbox, or the parent category. */
      returnsTo: string;
      /** How many subcategories of its own go with it. */
      nested?: number;
      smart: boolean;
      media?: string;
    },
    private onConfirm: (withClippings: boolean) => void
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    const { kind, name, members, returnsTo, smart, nested = 0 } = this.place;
    const kindLabel = "category";
    const verb = kind === "grid" ? "Delete" : "Remove";
    this.setTitle(smart ? `Delete the ${name} view?` : `${verb} ${name}?`);

    let ctaEl: HTMLButtonElement | null = null;
    const plain = smart ? "Delete view" : `${verb} ${kindLabel}`;
    if (nested > 0) {
      contentEl.createEl("p", {
        text: `Its ${nested === 1 ? "subcategory is" : `${nested} subcategories are`} removed too.`,
      });
    }
    const note = contentEl.createEl("p");
    const say = (): void => {
      if (smart) {
        note.setText("Its rules are removed. No items are changed.");
      } else if (members === 0 && nested > 0) {
        note.setText("They hold no items, so nothing moves.");
      } else if (members === 0) {
        note.setText(`This ${kindLabel} is empty, so nothing moves.`);
      } else if (this.withClippings) {
        const media = this.place.media ? `, along with ${this.place.media} of archived media nothing else uses` : "";
        note.setText(`The ${kindLabel} and its ${plural(members)} will be moved to trash${media}.`);
      } else {
        note.setText(`Its ${plural(members)} will return to ${returnsTo}. No notes are deleted.`);
      }
    };
    say();

    if (!smart && members > 0) {
      const label = contentEl.createEl("label", { cls: "goko-confirm-check" });
      const box = label.createEl("input", { type: "checkbox" });
      label.createSpan({ text: `Also delete the ${plural(members)} in it` });
      box.onchange = () => {
        this.withClippings = box.checked;
        say();
        if (ctaEl) {
          ctaEl.setText(this.withClippings ? `${verb} ${kindLabel} and ${plural(members)}` : plain);
        }
      };
    }

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    const cancelBtn = footer.createEl("button", { text: "Cancel" });
    cancelBtn.onclick = () => this.close();
    ctaEl = footer.createEl("button", { cls: "mod-warning", text: plain });
    ctaEl.onclick = () => {
      this.close();
      this.onConfirm(this.withClippings);
    };
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

function plural(count: number): string {
  return count === 1 ? "1 item" : `${count} items`;
}
