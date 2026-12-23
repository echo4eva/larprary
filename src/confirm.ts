import { App, Modal, Platform, ToggleComponent } from "obsidian";
import { detailRow } from "./card-meta";
import { deletionNote } from "./core/trash";

/** Names listed before the rest is only counted. */
const MAX_NAMES = 8;

/** Obsidian's own setting for where deleted files go, which its typings leave out. */
export function trashOption(app: App): unknown {
  const vault = app.vault as unknown as { getConfig?: (key: string) => unknown };
  return vault.getConfig?.("trashOption");
}

/** What happens to deleted files here, by that setting. */
function trashed(app: App, what: string, many: boolean, media?: string): string {
  return deletionNote(what, {
    many,
    media,
    trash: trashOption(app),
    onMobile: Platform.isMobile,
  });
}

/** A question: what will happen, then Cancel and the button that does it. */
abstract class ConfirmModal extends Modal {
  protected ask(title: string, note: string): HTMLElement {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle(title);
    return contentEl.createEl("p", { cls: "goko-confirm-note", text: note });
  }

  protected names(icon: string, label: string, names: readonly string[]): void {
    const list = detailRow(this.contentEl, icon, label).createDiv({ cls: "goko-confirm-list" });
    for (const name of names.slice(0, MAX_NAMES)) list.createDiv({ text: name });
    if (names.length > MAX_NAMES) list.createDiv({ text: `and ${names.length - MAX_NAMES} more` });
  }

  protected answer(text: string, onConfirm: () => void): HTMLButtonElement {
    const footer = this.contentEl.createDiv({ cls: "hub-props-footer" });
    footer.createEl("button", { text: "Cancel", attr: { type: "button" } }).onclick = () => this.close();
    const button = footer.createEl("button", { cls: "mod-warning", text, attr: { type: "button" } });
    button.onclick = () => {
      this.close();
      onConfirm();
    };
    return button;
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/** Deleting notes is not in the plugin's Undo, so it always asks first. */
export class ConfirmDeleteModal extends ConfirmModal {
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
    const { titles } = this;
    const one = titles.length === 1;
    this.ask(
      one ? "Delete this item?" : `Delete ${titles.length} items?`,
      trashed(this.app, one ? "It" : "They", !one, this.media)
    );
    this.names("file-text", "Items", titles);
    this.answer(one ? "Delete" : `Delete ${titles.length} items`, this.onConfirm);
  }
}

/** Confirms a sweep of orphaned media. */
export class ConfirmSweepModal extends ConfirmModal {
  constructor(
    app: App,
    private found: { paths: string[] },
    private summary: string,
    private onConfirm: () => void
  ) {
    super(app);
  }

  onOpen(): void {
    const { paths } = this.found;
    this.ask(
      "Remove unused media?",
      `No item uses ${this.summary} in your attachment folder. ${trashed(this.app, paths.length === 1 ? "It" : "They", paths.length !== 1)}`
    );
    this.names("image", "Files", paths.map((path) => path.slice(path.lastIndexOf("/") + 1)));
    this.answer("Remove", this.onConfirm);
  }
}

/** Deleting downloaded videos, whose items and pictures stay. */
export class ConfirmVideosModal extends ConfirmModal {
  constructor(
    app: App,
    private count: number,
    private size: string,
    private onConfirm: () => void
  ) {
    super(app);
  }

  onOpen(): void {
    const one = this.count === 1;
    this.ask(
      one ? "Delete this video?" : `Delete ${this.count} videos?`,
      `This frees ${this.size}. ${one ? "The item stays, and so does its thumbnail" : "The items stay, and so do their thumbnails"}. ${trashed(this.app, one ? "The video" : "The videos", !one)}`
    );
    this.answer(one ? "Delete video" : `Delete ${this.count} videos`, this.onConfirm);
  }
}

/** Taking a tag off everything that has it. */
export class ConfirmRemoveTagModal extends ConfirmModal {
  constructor(
    app: App,
    private tag: string,
    private items: string,
    private onConfirm: () => void
  ) {
    super(app);
  }

  onOpen(): void {
    this.ask(
      `Remove #${this.tag}?`,
      `It comes off ${this.items}. No items are deleted. Undo puts it back.`
    );
    this.answer("Remove tag", this.onConfirm);
  }
}

/** Deleting a category, a subcategory or a smart view, and whether its items go too. */
export class ConfirmRemovePlaceModal extends ConfirmModal {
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
      /** Whether Undo puts the items back where they were as well. */
      undoRestoresItems: boolean;
    },
    private onConfirm: (withClippings: boolean) => void
  ) {
    super(app);
  }

  onOpen(): void {
    const { kind, name, members, smart } = this.place;
    const noun = smart ? "view" : kind === "grid" ? "category" : "subcategory";
    const note = this.ask(`Delete ${name}?`, this.consequence(noun));
    const plain = `Delete ${noun}`;

    if (!smart && members > 0) {
      const row = detailRow(this.contentEl, "trash-2", "Items").createDiv({ cls: "goko-edit-switch" });
      row.createSpan({ text: `Also delete its ${plural(members)}` });
      new ToggleComponent(row).setValue(false).onChange((value) => {
        this.withClippings = value;
        note.setText(this.consequence(noun));
        button.setText(value ? `Delete with ${plural(members)}` : plain);
      });
    }
    const button = this.answer(plain, () => this.onConfirm(this.withClippings));
  }

  private consequence(noun: string): string {
    const { members, returnsTo, smart, media, nested = 0, undoRestoresItems } = this.place;
    if (smart) return "Only the view goes, no items change. Undo brings it back.";
    const inside =
      nested === 0 ? "" : nested === 1 ? "Its subcategory goes too. " : `Its ${nested} subcategories go too. `;
    if (members === 0) return `${inside}This ${noun} is empty, so no items move.`;
    const items = `Its ${plural(members)}`;
    if (this.withClippings) return inside + trashed(this.app, items, members !== 1, media);
    const stay = `${inside}${items} ${members === 1 ? "moves" : "move"} to ${returnsTo}. No items are deleted.`;
    return undoRestoresItems ? `${stay} Undo puts everything back.` : stay;
  }
}

function plural(count: number): string {
  return count === 1 ? "1 item" : `${count} items`;
}
