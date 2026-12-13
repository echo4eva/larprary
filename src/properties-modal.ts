import { Modal, setIcon } from "obsidian";
import type { App } from "obsidian";
import { facetLabel } from "./core/filter";
import { NOTE_KEY } from "./core/scan";
import type { TileModel } from "./core/tile";

export interface PropertySpec {
  key: string;
  label: string;
  suggestions: string[];
}

export interface PropertiesModalResult {
  title?: string;
  source?: string;
  note?: string;
  /** For single-item edit: full replacement values per property key. */
  replaced?: Record<string, string[]>;
  /** For multi-item edit: values to add and remove per property key without clobbering others. */
  delta?: Record<string, { add: string[]; remove: string[] }>;
}

/**
 * Native Obsidian Modal for editing title, tags/properties, and note on
 * either a single clipping or a multi-item selection.
 */
export class EditPropertiesModal extends Modal {
  private titleValue: string;
  private sourceValue: string;
  private noteValue: string;
  private singleValues: Map<string, Set<string>> = new Map();
  private multiAdds: Map<string, Set<string>> = new Map();
  private multiRemoves: Map<string, Set<string>> = new Map();

  constructor(
    app: App,
    private models: TileModel[],
    private specs: PropertySpec[],
    private focusKey: string | null,
    private onSave: (result: PropertiesModalResult) => void | Promise<void>
  ) {
    super(app);
    const single = models.length === 1;
    this.titleValue = single ? models[0].record.title : "";
    this.sourceValue = single ? (models[0].record.source ?? "") : "";
    this.noteValue = single ? (models[0].record.properties[NOTE_KEY] ?? []).join(" ") : "";

    for (const spec of specs) {
      if (single) {
        this.singleValues.set(spec.key, new Set(models[0].record.properties[spec.key] ?? []));
      } else {
        this.multiAdds.set(spec.key, new Set());
        this.multiRemoves.set(spec.key, new Set());
      }
    }
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("hub-props-modal");
    const single = this.models.length === 1;

    this.setTitle(single ? "Edit properties" : `Edit properties (${this.models.length} items)`);

    let focusTarget: HTMLInputElement | null = null;

    if (single) {
      const titleField = contentEl.createDiv({ cls: "hub-props-field" });
      titleField.createDiv({ cls: "hub-props-label", text: "Title" });
      const titleInput = titleField.createEl("input", {
        type: "text",
        cls: "hub-props-input",
        attr: { placeholder: "Title" },
      });
      titleInput.value = this.titleValue;
      titleInput.oninput = () => {
        this.titleValue = titleInput.value;
      };
      if (!this.focusKey) focusTarget = titleInput;

      const sourceField = contentEl.createDiv({ cls: "hub-props-field" });
      sourceField.createDiv({ cls: "hub-props-label", text: "Source URL" });
      const sourceInput = sourceField.createEl("input", {
        type: "text",
        cls: "hub-props-input",
        attr: { placeholder: "https://…" },
      });
      sourceInput.value = this.sourceValue;
      sourceInput.oninput = () => {
        this.sourceValue = sourceInput.value;
      };
    }

    for (const spec of this.specs) {
      const input = this.renderPropertySection(contentEl, spec, single);
      if (this.focusKey === spec.key && input) focusTarget = input;
    }

    if (single) {
      const noteField = contentEl.createDiv({ cls: "hub-props-field" });
      noteField.createDiv({ cls: "hub-props-label", text: "Note" });
      const area = noteField.createEl("textarea", {
        cls: "hub-props-textarea",
        attr: { placeholder: "Why did you save this…", rows: "3" },
      });
      area.value = this.noteValue;
      area.oninput = () => {
        this.noteValue = area.value;
      };
    }

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    const cancelBtn = footer.createEl("button", { text: "Cancel" });
    cancelBtn.onclick = () => this.close();

    const saveBtn = footer.createEl("button", { cls: "mod-cta", text: "Save" });
    saveBtn.onclick = () => {
      const result: PropertiesModalResult = {};
      if (single) {
        const trimmedTitle = this.titleValue.trim();
        if (trimmedTitle && trimmedTitle !== this.models[0].record.title) {
          result.title = trimmedTitle;
        }
        const trimmedSource = this.sourceValue.trim();
        const prevSource = (this.models[0].record.source ?? "").trim();
        if (trimmedSource !== prevSource) {
          result.source = trimmedSource;
        }
        const trimmedNote = this.noteValue.trim();
        const prevNote = (this.models[0].record.properties[NOTE_KEY] ?? []).join(" ");
        if (trimmedNote !== prevNote) {
          result.note = trimmedNote;
        }
        const replaced: Record<string, string[]> = {};
        for (const spec of this.specs) {
          replaced[spec.key] = [...(this.singleValues.get(spec.key) ?? [])];
        }
        result.replaced = replaced;
      } else {
        const delta: Record<string, { add: string[]; remove: string[] }> = {};
        for (const spec of this.specs) {
          const add = [...(this.multiAdds.get(spec.key) ?? [])];
          const remove = [...(this.multiRemoves.get(spec.key) ?? [])];
          if (add.length > 0 || remove.length > 0) delta[spec.key] = { add, remove };
        }
        result.delta = delta;
      }
      this.close();
      void this.onSave(result);
    };

    if (focusTarget) {
      window.requestAnimationFrame(() => focusTarget?.focus());
    }
  }

  private renderPropertySection(
    host: HTMLElement,
    spec: PropertySpec,
    single: boolean
  ): HTMLInputElement {
    const section = host.createDiv({ cls: "hub-props-field" });
    section.createDiv({ cls: "hub-props-label", text: spec.label || facetLabel(spec.key) });

    const chipRow = section.createDiv({ cls: "hub-props-chips" });
    const addRow = section.createDiv({ cls: "hub-props-add-row" });

    const listId = `hub-props-list-${spec.key.replace(/[^a-z0-9_-]/gi, "")}`;
    const datalist = section.createEl("datalist", { attr: { id: listId } });
    for (const val of spec.suggestions) {
      datalist.createEl("option", { attr: { value: val } });
    }

    const input = addRow.createEl("input", {
      type: "text",
      cls: "hub-props-input hub-props-add-input",
      attr: { placeholder: `Add ${(spec.label || spec.key).toLowerCase()}…`, list: listId },
    });
    const addBtn = addRow.createEl("button", { cls: "hub-props-add-btn", text: "Add" });

    const countOf = (value: string): number =>
      this.models.filter((m) => (m.record.properties[spec.key] ?? []).includes(value)).length;

    const effectiveMultiState = (value: string): "all" | "some" | "none" => {
      if (this.multiAdds.get(spec.key)?.has(value)) return "all";
      if (this.multiRemoves.get(spec.key)?.has(value)) return "none";
      const c = countOf(value);
      if (c === this.models.length) return "all";
      if (c > 0) return "some";
      return "none";
    };

    const paintChips = (): void => {
      chipRow.empty();
      if (single) {
        const current = this.singleValues.get(spec.key) ?? new Set<string>();
        chipRow.toggleClass("is-empty", current.size === 0);
        for (const val of current) {
          const pill = chipRow.createEl("button", { cls: "hub-props-chip is-selected" });
          pill.createSpan({ text: val });
          const x = pill.createSpan({ cls: "hub-props-chip-x" });
          setIcon(x, "x");
          pill.onclick = () => {
            current.delete(val);
            paintChips();
          };
        }
        const extras = spec.suggestions.filter((s) => !current.has(s)).slice(0, 14);
        if (extras.length > 0) {
          const suggestWrap = section.querySelector<HTMLElement>(".hub-props-suggest") ??
            section.createDiv({ cls: "hub-props-suggest" });
          suggestWrap.empty();
          for (const val of extras) {
            const btn = suggestWrap.createEl("button", {
              cls: "hub-props-chip is-suggestion",
              text: `+ ${val}`,
            });
            btn.onclick = () => {
              current.add(val);
              paintChips();
            };
          }
        } else {
          section.querySelector(".hub-props-suggest")?.remove();
        }
      } else {
        const union = new Set<string>();
        for (const m of this.models) {
          for (const v of m.record.properties[spec.key] ?? []) union.add(v);
        }
        for (const v of this.multiAdds.get(spec.key) ?? []) union.add(v);
        for (const v of spec.suggestions.slice(0, 14)) union.add(v);

        chipRow.toggleClass("is-empty", union.size === 0);
        for (const val of union) {
          const state = effectiveMultiState(val);
          const pill = chipRow.createEl("button", {
            cls: `hub-props-chip ${
              state === "all"
                ? "is-selected"
                : state === "some"
                  ? "is-partial"
                  : "is-suggestion"
            }`,
          });
          const prefix = state === "all" ? "✓ " : state === "some" ? "− " : "+ ";
          pill.setText(`${prefix}${val}`);
          pill.onclick = () => {
            const adds = this.multiAdds.get(spec.key)!;
            const removes = this.multiRemoves.get(spec.key)!;
            if (state === "all") {
              adds.delete(val);
              removes.add(val);
            } else {
              removes.delete(val);
              adds.add(val);
            }
            paintChips();
          };
        }
      }
    };

    const commitInput = (): void => {
      const raw = input.value.trim();
      if (!raw) return;
      const parts = raw
        .split(",")
        .map((p) => p.trim().replace(/^#/, ""))
        .filter(Boolean);
      for (const val of parts) {
        if (single) {
          this.singleValues.get(spec.key)?.add(val);
        } else {
          this.multiRemoves.get(spec.key)?.delete(val);
          this.multiAdds.get(spec.key)?.add(val);
        }
      }
      input.value = "";
      paintChips();
    };

    addBtn.onclick = (e) => {
      e.preventDefault();
      commitInput();
    };
    input.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commitInput();
      }
    };

    paintChips();
    return input;
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
