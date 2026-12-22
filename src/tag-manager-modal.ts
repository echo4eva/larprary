/**
 * Native Obsidian modal to browse every tag across the Library, filter by a tag
 * in 1 click, rename/merge tags across all clippings, or delete unused/unwanted tags.
 */

import { App, Menu, Modal, Notice, Platform, setIcon } from "obsidian";
import { ConfirmRemoveTagModal } from "./confirm";

export interface TagEntry {
  tag: string;
  count: number;
}

export interface TagManagerModalOptions {
  getTags: () => TagEntry[];
  onFilterByTag: (tag: string) => void;
  onRenameTag: (fromTag: string, toTag: string) => Promise<number>;
  onDeleteTag: (tag: string) => Promise<number>;
}

export class TagManagerModal extends Modal {
  private readonly opts: TagManagerModalOptions;
  private query = "";
  private sortMode: "count" | "alpha" = "count";
  private editingTag: string | null = null;

  constructor(app: App, opts: TagManagerModalOptions) {
    super(app);
    this.opts = opts;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle("Tags");

    const topBar = contentEl.createDiv({ cls: "goko-tags-top" });
    const searchBox = topBar.createDiv({ cls: "goko-tags-search" });
    setIcon(searchBox.createSpan({ cls: "goko-tags-search-icon" }), "search");
    const search = searchBox.createEl("input", {
      type: "search",
      placeholder: "Search tags",
      attr: { "aria-label": "Search tags" },
    });
    const sortBtn = topBar.createEl("button", {
      cls: "goko-edit-pill",
      attr: { type: "button", "aria-label": "Change the order" },
    });

    const listEl = contentEl.createDiv({ cls: "goko-tags-list" });

    const paintSortBtn = (): void => {
      sortBtn.setText(this.sortMode === "count" ? "Most used" : "A–Z");
    };

    const paintList = (): void => {
      listEl.empty();
      const q = this.query.trim().replace(/^#+/, "").toLowerCase();
      const all = this.opts.getTags();
      const filtered = q
        ? all.filter((e) => e.tag.toLowerCase().includes(q))
        : [...all];

      filtered.sort((a, b) =>
        this.sortMode === "count"
          ? b.count - a.count || a.tag.localeCompare(b.tag, undefined, { sensitivity: "base" })
          : a.tag.localeCompare(b.tag, undefined, { sensitivity: "base" })
      );

      if (filtered.length === 0) {
        listEl.createDiv({
          cls: "goko-tags-empty",
          text: all.length === 0 ? "No tags in your Library yet." : "No matching tags.",
        });
        return;
      }

      for (const entry of filtered) {
        const row = listEl.createDiv({ cls: "goko-tags-row" });

        if (this.editingTag === entry.tag) {
          const input = row.createEl("input", {
            type: "text",
            cls: "goko-edit-input",
            value: entry.tag,
          });
          const commitRename = async (): Promise<void> => {
            const next = input.value.trim().replace(/^#+/, "").replace(/\s+/g, "-");
            this.editingTag = null;
            if (!next || next.toLowerCase() === entry.tag.toLowerCase()) {
              paintList();
              return;
            }
            const changed = await this.opts.onRenameTag(entry.tag, next);
            new Notice(
              changed > 0
                ? `Library: renamed #${entry.tag} → #${next} across ${changed} ${changed === 1 ? "item" : "items"}`
                : `Library: no items needed updating`
            );
            paintList();
          };
          const cancelBtn = row.createEl("button", {
            text: "Cancel",
            attr: { type: "button" },
          });
          cancelBtn.onclick = () => {
            this.editingTag = null;
            paintList();
          };
          const saveBtn = row.createEl("button", {
            cls: "mod-cta",
            text: "Rename",
            attr: { type: "button" },
          });
          saveBtn.onclick = () => void commitRename();
          input.onkeydown = (e: KeyboardEvent) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              void commitRename();
            } else if (e.key === "Escape") {
              e.preventDefault();
              this.editingTag = null;
              paintList();
            }
          };
          window.setTimeout(() => {
            input.focus();
            input.select();
          }, 10);
          continue;
        }

        const pickBtn = row.createEl("button", {
          cls: "goko-tags-pick",
          attr: { type: "button", title: `Show items tagged #${entry.tag}` },
        });
        pickBtn.createSpan({ cls: "goko-edit-faint", text: "#" });
        pickBtn.createSpan({ cls: "goko-tags-name", text: entry.tag });
        pickBtn.createSpan({ cls: "goko-edit-count", text: String(entry.count) });
        pickBtn.onclick = () => {
          this.close();
          this.opts.onFilterByTag(entry.tag);
        };

        const more = row.createEl("button", {
          cls: "goko-tags-more",
          attr: { type: "button", "aria-label": `More for #${entry.tag}`, "aria-haspopup": "menu" },
        });
        setIcon(more, "ellipsis");
        more.onclick = () => {
          const items = `${entry.count} ${entry.count === 1 ? "item" : "items"}`;
          const menu = new Menu();
          menu.addItem((item) =>
            item
              .setTitle("Rename")
              .setIcon("pencil")
              .onClick(() => {
                this.editingTag = entry.tag;
                paintList();
              })
          );
          menu.addItem((item) =>
            item
              .setTitle(`Remove from ${items}`)
              .setIcon("trash-2")
              .setWarning(true)
              .onClick(() => {
                new ConfirmRemoveTagModal(this.app, entry.tag, items, () => {
                  void this.opts.onDeleteTag(entry.tag).then((removed) => {
                    new Notice(
                      `Library: removed #${entry.tag} from ${removed} ${removed === 1 ? "item" : "items"}`
                    );
                    paintList();
                  });
                }).open();
              })
          );
          const box = more.getBoundingClientRect();
          menu.showAtPosition({ x: box.right, y: box.bottom, left: true }, more.doc);
        };
      }
    };

    search.oninput = () => {
      this.query = search.value;
      paintList();
    };
    sortBtn.onclick = () => {
      this.sortMode = this.sortMode === "count" ? "alpha" : "count";
      paintSortBtn();
      paintList();
    };

    paintSortBtn();
    paintList();
    // On a tablet the keyboard would cover half of the list.
    if (!Platform.isMobile) window.setTimeout(() => search.focus(), 20);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
