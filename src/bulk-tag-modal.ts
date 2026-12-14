/**
 * Native Obsidian modal for adding or removing tags on one or more Library items.
 */

import { App, Modal, setIcon } from "obsidian";

export interface BulkTagResult {
  add: string[];
  remove: string[];
}

export interface BulkTagModalOptions {
  itemCount: number;
  /** Tags currently present on at least one selected item, with how many hold it. */
  heldTags: Array<{ tag: string; count: number }>;
  /** All known tags across the Library for quick picking. */
  allTags: string[];
  onSubmit: (result: BulkTagResult) => void;
}

function normalizeTag(raw: string): string {
  return raw.trim().replace(/^#+/, "").replace(/\s+/g, "-");
}

export class BulkTagModal extends Modal {
  private readonly opts: BulkTagModalOptions;
  private toAdd = new Set<string>();
  private toRemove = new Set<string>();

  constructor(app: App, opts: BulkTagModalOptions) {
    super(app);
    this.opts = opts;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass("hub-bulk-tag-modal");
    this.setTitle(
      this.opts.itemCount === 1
        ? "Edit tags"
        : `Edit tags (${this.opts.itemCount} items)`
    );

    const inputRow = contentEl.createDiv({ cls: "hub-bt-input-row" });
    const input = inputRow.createEl("input", {
      type: "text",
      cls: "hub-bt-input",
      placeholder: "Type a tag and press Enter…",
    });
    const addBtn = inputRow.createEl("button", {
      cls: "hub-bt-add-btn",
      text: "Add",
      attr: { type: "button" },
    });

    const activeSection = contentEl.createDiv({ cls: "hub-bt-chips" });
    const suggestSection = contentEl.createDiv({ cls: "hub-bt-suggest" });

    const heldMap = new Map<string, number>();
    for (const h of this.opts.heldTags) {
      const clean = normalizeTag(h.tag);
      if (clean) heldMap.set(clean.toLowerCase(), h.count);
    }
    const heldOriginal = new Map<string, string>();
    for (const h of this.opts.heldTags) {
      const clean = normalizeTag(h.tag);
      if (clean) heldOriginal.set(clean.toLowerCase(), clean);
    }

    const addTagFromInput = (raw?: string): void => {
      const source = raw ?? input.value;
      const parts = source.split(/[,\n]+/);
      let addedAny = false;
      for (const p of parts) {
        const clean = normalizeTag(p);
        if (!clean) continue;
        const lower = clean.toLowerCase();
        this.toRemove.delete(lower);
        if (!heldMap.has(lower) || (heldMap.get(lower) ?? 0) < this.opts.itemCount) {
          this.toAdd.add(clean);
        }
        addedAny = true;
      }
      if (!raw) input.value = "";
      if (addedAny) render();
    };

    const render = (): void => {
      activeSection.empty();
      suggestSection.empty();

      // Current + queued tags
      const displayed = new Map<string, { label: string; state: "held" | "partial" | "added" | "removed" }>();
      for (const [lower, count] of heldMap.entries()) {
        const label = heldOriginal.get(lower) ?? lower;
        if (this.toRemove.has(lower)) {
          displayed.set(lower, { label, state: "removed" });
        } else {
          displayed.set(lower, {
            label,
            state: count === this.opts.itemCount ? "held" : "partial",
          });
        }
      }
      for (const tag of this.toAdd) {
        displayed.set(tag.toLowerCase(), { label: tag, state: "added" });
      }

      for (const [lower, info] of displayed.entries()) {
        const chip = activeSection.createDiv({
          cls: `hub-bt-chip is-${info.state}`,
        });
        chip.createSpan({ text: `#${info.label}` });
        if (info.state === "partial") {
          const count = heldMap.get(lower) ?? 0;
          chip.createSpan({ cls: "hub-bt-chip-count", text: `${count}/${this.opts.itemCount}` });
        }
        const actionBtn = chip.createEl("button", {
          cls: "hub-bt-chip-x",
          attr: {
            type: "button",
            title: info.state === "removed" ? "Keep tag" : "Remove tag",
          },
        });
        setIcon(actionBtn, info.state === "removed" ? "rotate-ccw" : "x");
        actionBtn.onclick = (e) => {
          e.stopPropagation();
          if (info.state === "added") {
            for (const t of [...this.toAdd]) {
              if (t.toLowerCase() === lower) this.toAdd.delete(t);
            }
          } else if (info.state === "removed") {
            this.toRemove.delete(lower);
          } else {
            this.toRemove.add(lower);
          }
          render();
        };
      }

      // Suggestions from vault tags not already fully applied
      const q = normalizeTag(input.value).toLowerCase();
      const picks = this.opts.allTags
        .map(normalizeTag)
        .filter((t) => {
          if (!t) return false;
          const l = t.toLowerCase();
          if (q && !l.includes(q)) return false;
          const d = displayed.get(l);
          return !d || d.state === "removed" || d.state === "partial";
        })
        .slice(0, 24);

      if (picks.length > 0) {
        for (const tag of picks) {
          const btn = suggestSection.createEl("button", {
            cls: "hub-bt-suggest-pill",
            text: `#${tag}`,
            attr: { type: "button" },
          });
          btn.onclick = () => {
            addTagFromInput(tag);
            input.focus();
          };
        }
      }
    };

    addBtn.onclick = () => {
      addTagFromInput();
      input.focus();
    };
    input.oninput = () => render();
    input.onkeydown = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (input.value.trim()) {
          addTagFromInput();
        } else {
          submit();
        }
      } else if (e.key === ",") {
        e.preventDefault();
        addTagFromInput();
      }
    };

    const foot = contentEl.createDiv({ cls: "hub-bt-foot" });
    const cancelBtn = foot.createEl("button", { text: "Cancel", attr: { type: "button" } });
    cancelBtn.onclick = () => this.close();

    const saveBtn = foot.createEl("button", {
      cls: "mod-cta",
      text: "Apply tags",
      attr: { type: "button" },
    });

    const submit = (): void => {
      if (input.value.trim()) addTagFromInput();
      const removeNames: string[] = [];
      for (const lower of this.toRemove) {
        removeNames.push(heldOriginal.get(lower) ?? lower);
      }
      this.close();
      this.opts.onSubmit({
        add: [...this.toAdd],
        remove: removeNames,
      });
    };
    saveBtn.onclick = submit;

    render();
    window.setTimeout(() => input.focus(), 20);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
