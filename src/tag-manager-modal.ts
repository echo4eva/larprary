/**
 * Native Obsidian modal to browse every tag across the Library, filter by a tag
 * in 1 click, rename/merge tags across all clippings, or delete unused/unwanted tags.
 */

import { App, Modal, Notice, setIcon } from "obsidian";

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
    this.modalEl.addClass("hub-tag-mgr-modal");
    this.setTitle("Tags");

    const topBar = contentEl.createDiv({ cls: "hub-tm-top" });
    const search = topBar.createEl("input", {
      type: "search",
      cls: "hub-tm-search",
      placeholder: "Search tags…",
    });
    const sortBtn = topBar.createEl("button", {
      cls: "hub-tm-sort-btn",
      attr: { type: "button", title: "Toggle sort order (most used / A–Z)" },
    });

    const listEl = contentEl.createDiv({ cls: "hub-tm-list" });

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
          cls: "hub-tm-empty",
          text: all.length === 0 ? "No tags in your Library yet." : "No matching tags.",
        });
        return;
      }

      for (const entry of filtered) {
        const row = listEl.createDiv({ cls: "hub-tm-row" });

        if (this.editingTag === entry.tag) {
          const input = row.createEl("input", {
            type: "text",
            cls: "hub-tm-rename-input",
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
          const saveBtn = row.createEl("button", {
            cls: "mod-cta hub-tm-inline-btn",
            text: "Save",
            attr: { type: "button" },
          });
          saveBtn.onclick = () => void commitRename();
          const cancelBtn = row.createEl("button", {
            cls: "hub-tm-inline-btn",
            text: "Cancel",
            attr: { type: "button" },
          });
          cancelBtn.onclick = () => {
            this.editingTag = null;
            paintList();
          };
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
          cls: "hub-tm-pick",
          attr: { type: "button", title: `Filter Library by #${entry.tag}` },
        });
        pickBtn.createSpan({ cls: "hub-tm-hash", text: "#" });
        pickBtn.createSpan({ cls: "hub-tm-name", text: entry.tag });
        pickBtn.createSpan({ cls: "hub-tm-count", text: String(entry.count) });
        pickBtn.onclick = () => {
          this.close();
          this.opts.onFilterByTag(entry.tag);
        };

        const actions = row.createDiv({ cls: "hub-tm-actions" });
        const renameBtn = actions.createEl("button", {
          cls: "hub-tm-icon-btn",
          attr: { type: "button", title: `Rename or merge #${entry.tag}` },
        });
        setIcon(renameBtn, "pencil");
        renameBtn.onclick = (e) => {
          e.stopPropagation();
          this.editingTag = entry.tag;
          paintList();
        };

        const delBtn = actions.createEl("button", {
          cls: "hub-tm-icon-btn is-danger",
          attr: { type: "button", title: `Remove #${entry.tag} from all items` },
        });
        setIcon(delBtn, "trash-2");
        delBtn.onclick = async (e) => {
          e.stopPropagation();
          const removed = await this.opts.onDeleteTag(entry.tag);
          new Notice(
            `Library: removed #${entry.tag} from ${removed} ${removed === 1 ? "item" : "items"}`
          );
          paintList();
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
    window.setTimeout(() => search.focus(), 20);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
