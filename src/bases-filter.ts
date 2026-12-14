/**
 * Obsidian Bases-style Filter popover UI.
 *
 * Mirrors Obsidian Bases' native filter builder 1-to-1:
 *   - Top conjunction dropdown ("All / Any / None of the following are true")
 *   - Recessed rule group with aligned "Where" / "and" / "or" / "nor" prefixes
 *   - Property dropdown, dynamic operator dropdown, and field-aware value input
 *     (searchable live picker for Tags, Category, Source, Author; native
 *     dropdown for Status; text input for Title, Notes, Quotes)
 *   - "+ Add filter" footer with live matching item count
 */

import { setIcon } from "obsidian";
import {
  BASES_CONJUNCTION_LABELS,
  BASES_FIELD_DEFS,
  BASES_OPERATOR_LABELS,
  BASES_ROW_PREFIX,
  BASES_STATUS_CHOICES,
  activeBasesRuleCount,
  createBasesRule,
  operatorNeedsValue,
  operatorsForField,
  type BasesConjunction,
  type BasesField,
  type BasesFilterGroup,
  type BasesFilterRule,
  type BasesOperator,
} from "./core/bases-filter";

export interface BasesFilterPopoverOptions {
  doc: Document;
  anchorRect: DOMRect;
  anchorEl?: HTMLElement;
  initial: BasesFilterGroup;
  getSuggestions: (field: BasesField) => string[];
  getMatchCount: (group: BasesFilterGroup) => number;
  onChange: (next: BasesFilterGroup) => void;
  activeSavedViewName?: string;
  onUpdateView?: (group: BasesFilterGroup) => void;
  onSaveView?: (name: string, group: BasesFilterGroup) => void;
  onManageTags?: () => void;
  onClose?: () => void;
}

const SUGGESTABLE_FIELDS = new Set<BasesField>(["tags", "category", "source", "author"]);

function cloneGroup(group: BasesFilterGroup): BasesFilterGroup {
  return {
    match: group.match,
    rules: group.rules.map((r) => ({ ...r })),
  };
}

function placeholderForField(field: BasesField): string {
  switch (field) {
    case "tags":
      return "Select or type tag…";
    case "category":
      return "Select or type category…";
    case "source":
      return "Select or type domain…";
    case "author":
      return "Select or type author…";
    case "title":
      return "Title contains…";
    case "notes":
      return "Note text…";
    case "quotes":
      return "Quote text…";
    default:
      return "Value…";
  }
}

export class BasesFilterPopover {
  private readonly doc: Document;
  private readonly anchorRect: DOMRect;
  private readonly anchorEl?: HTMLElement;
  private readonly getSuggestions: (field: BasesField) => string[];
  private readonly getMatchCount: (group: BasesFilterGroup) => number;
  private readonly onChange: (next: BasesFilterGroup) => void;
  private readonly activeSavedViewName?: string;
  private readonly onUpdateView?: (group: BasesFilterGroup) => void;
  private readonly onSaveView?: (name: string, group: BasesFilterGroup) => void;
  private readonly onManageTags?: () => void;
  private readonly onCloseCb?: () => void;

  private group: BasesFilterGroup;
  private rootEl: HTMLDivElement | null = null;
  private groupEl: HTMLDivElement | null = null;
  private clearBtn: HTMLButtonElement | null = null;
  private updateViewBtn: HTMLButtonElement | null = null;
  private saveViewBtn: HTMLButtonElement | null = null;
  private saveFormEl: HTMLDivElement | null = null;
  private countEl: HTMLSpanElement | null = null;
  private activeSuggestClose: (() => void) | null = null;
  private cleanupListeners: (() => void) | null = null;

  constructor(opts: BasesFilterPopoverOptions) {
    this.doc = opts.doc;
    this.anchorRect = opts.anchorRect;
    this.anchorEl = opts.anchorEl;
    this.getSuggestions = opts.getSuggestions;
    this.getMatchCount = opts.getMatchCount;
    this.onChange = opts.onChange;
    this.activeSavedViewName = opts.activeSavedViewName;
    this.onUpdateView = opts.onUpdateView;
    this.onSaveView = opts.onSaveView;
    this.onManageTags = opts.onManageTags;
    this.onCloseCb = opts.onClose;

    const cloned = cloneGroup(opts.initial);
    if (cloned.rules.length === 0) {
      cloned.rules.push(createBasesRule("tags", "contains", ""));
    }
    this.group = cloned;

    this.mount();
  }

  get isOpen(): boolean {
    return this.rootEl !== null;
  }

  private mount(): void {
    const pop = this.doc.body.createDiv({ cls: "hub-bf-popover" });
    this.rootEl = pop;

    // Header: conjunction selector + Clear all
    const head = pop.createDiv({ cls: "hub-bf-head" });
    const conjSelect = head.createEl("select", { cls: "dropdown hub-bf-conj" });
    const conjOrder: BasesConjunction[] = ["all", "any", "none"];
    for (const c of conjOrder) {
      const opt = conjSelect.createEl("option", {
        value: c,
        text: BASES_CONJUNCTION_LABELS[c],
      });
      if (this.group.match === c) opt.selected = true;
    }
    conjSelect.onchange = () => {
      this.group.match = conjSelect.value as BasesConjunction;
      this.updateRowPrefixes();
      this.emitChange();
    };

    const clearBtn = head.createEl("button", {
      cls: "hub-bf-clear",
      text: "Clear all",
      attr: { type: "button", title: "Clear all filters" },
    });
    this.clearBtn = clearBtn;
    clearBtn.onclick = (e) => {
      e.stopPropagation();
      this.closeSuggestions();
      this.group = { match: "all", rules: [createBasesRule("tags", "contains", "")] };
      conjSelect.value = "all";
      this.renderRows(true);
      this.emitChange();
    };

    // Rule group card
    this.groupEl = pop.createDiv({ cls: "hub-bf-group" });

    // Footer: + Add filter + Save view + Manage tags + live match counter
    const foot = pop.createDiv({ cls: "hub-bf-foot" });
    const footLeft = foot.createDiv({ cls: "hub-bf-foot-left" });
    const addBtn = footLeft.createEl("button", {
      cls: "hub-bf-add",
      attr: { type: "button" },
    });
    setIcon(addBtn.createSpan({ cls: "hub-bf-add-icon" }), "plus");
    addBtn.createSpan({ text: "Add filter" });
    addBtn.onclick = (e) => {
      e.stopPropagation();
      this.closeSuggestions();
      this.group.rules.push(createBasesRule("tags", "contains", ""));
      this.renderRows(true);
      this.reposition();
    };

    if (this.activeSavedViewName && this.onUpdateView) {
      const updBtn = footLeft.createEl("button", {
        cls: "hub-bf-add hub-bf-save-view",
        attr: { type: "button", title: `Save changes back to "${this.activeSavedViewName}"` },
      });
      setIcon(updBtn.createSpan({ cls: "hub-bf-add-icon" }), "save");
      updBtn.createSpan({ text: `Update "${this.activeSavedViewName}"` });
      this.updateViewBtn = updBtn;
      updBtn.onclick = (e) => {
        e.stopPropagation();
        this.onUpdateView?.(cloneGroup(this.group));
      };
    }

    if (this.onSaveView) {
      const saveBtn = footLeft.createEl("button", {
        cls: "hub-bf-add hub-bf-save-view",
        attr: { type: "button", title: "Pin this filter as a view in the sidebar" },
      });
      setIcon(saveBtn.createSpan({ cls: "hub-bf-add-icon" }), "bookmark-plus");
      saveBtn.createSpan({ text: this.activeSavedViewName ? "Save as new" : "Save view" });
      this.saveViewBtn = saveBtn;
      saveBtn.onclick = (e) => {
        e.stopPropagation();
        this.openSaveViewForm();
      };
    }

    if (this.onManageTags) {
      const tagsBtn = footLeft.createEl("button", {
        cls: "hub-bf-add",
        attr: { type: "button", title: "Browse, rename, or merge tags across your Library" },
      });
      setIcon(tagsBtn.createSpan({ cls: "hub-bf-add-icon" }), "tags");
      tagsBtn.createSpan({ text: "Tags" });
      tagsBtn.onclick = (e) => {
        e.stopPropagation();
        const openTags = this.onManageTags;
        this.close();
        openTags?.();
      };
    }

    this.countEl = foot.createSpan({ cls: "hub-bf-count" });

    this.saveFormEl = pop.createDiv({ cls: "hub-bf-save-form" });

    this.renderRows(false);
    this.syncMeta();
    this.reposition();

    const onOutside = (e: PointerEvent): void => {
      const target = e.target as Node | null;
      if (target && pop.contains(target)) return;
      if (target && this.anchorEl?.contains(target)) return;
      this.close();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (this.activeSuggestClose) {
          this.closeSuggestions();
        } else {
          this.close();
        }
      }
    };
    const onResize = (): void => this.reposition();

    this.doc.addEventListener("pointerdown", onOutside, true);
    this.doc.addEventListener("keydown", onKey, true);
    this.doc.defaultView?.addEventListener("resize", onResize);
    this.cleanupListeners = () => {
      this.doc.removeEventListener("pointerdown", onOutside, true);
      this.doc.removeEventListener("keydown", onKey, true);
      this.doc.defaultView?.removeEventListener("resize", onResize);
    };
  }

  private reposition(): void {
    const pop = this.rootEl;
    if (!pop) return;
    const vw = this.doc.documentElement.clientWidth;
    const vh = this.doc.documentElement.clientHeight;
    if (vw < 600) {
      pop.setCssProps({ left: "8px" });
      pop.setCssProps({ right: "8px" });
      pop.setCssProps({ width: "auto" });
      pop.style.maxHeight = `${Math.max(220, Math.round(vh * 0.74))}px`;
      const top = Math.max(8, Math.min(this.anchorRect.bottom + 6, Math.round(vh * 0.25)));
      pop.style.top = `${Math.round(top)}px`;
      return;
    }
    pop.setCssProps({ right: "" });
    pop.setCssProps({ width: "" });
    pop.setCssProps({ maxHeight: "" });
    const rect = pop.getBoundingClientRect();
    const popW = rect.width || Math.min(540, vw - 16);
    const popH = rect.height || 180;

    // Right-align to the Filter button when the button is on the right half of the screen
    let left =
      this.anchorRect.left + popW > vw - 12
        ? this.anchorRect.right - popW
        : this.anchorRect.left;
    left = Math.max(8, Math.min(left, vw - popW - 8));

    let top = this.anchorRect.bottom + 6;
    if (top + popH > vh - 12 && this.anchorRect.top - popH - 6 > 8) {
      top = this.anchorRect.top - popH - 6;
    } else {
      top = Math.max(8, Math.min(top, vh - popH - 8));
    }

    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  private closeSuggestions(): void {
    const close = this.activeSuggestClose;
    this.activeSuggestClose = null;
    close?.();
  }

  private updateRowPrefixes(): void {
    if (!this.groupEl) return;
    const prefix = BASES_ROW_PREFIX[this.group.match];
    const els = Array.from(this.groupEl.querySelectorAll<HTMLElement>(".hub-bf-prefix"));
    for (let i = 0; i < els.length; i++) {
      els[i].setText(i === 0 ? "Where" : prefix);
    }
  }

  private syncMeta(): void {
    const activeCount = activeBasesRuleCount(this.group);
    if (this.clearBtn) {
      this.clearBtn.toggleClass("is-visible", activeCount > 0 || this.group.rules.length > 1);
    }
    if (this.updateViewBtn) {
      this.updateViewBtn.toggleClass("is-visible", activeCount > 0);
    }
    if (this.saveViewBtn) {
      this.saveViewBtn.toggleClass("is-visible", activeCount > 0);
    }
    if (activeCount === 0 && this.saveFormEl) {
      this.saveFormEl.empty();
      this.saveFormEl.removeClass("is-open");
    }
    if (this.countEl) {
      if (activeCount > 0) {
        const matches = this.getMatchCount(this.group);
        this.countEl.setText(`${matches} ${matches === 1 ? "item" : "items"}`);
        this.countEl.addClass("is-visible");
      } else {
        this.countEl.setText("");
        this.countEl.removeClass("is-visible");
      }
    }
  }

  private openSaveViewForm(): void {
    const form = this.saveFormEl;
    if (!form || !this.onSaveView) return;
    if (form.hasClass("is-open")) {
      form.empty();
      form.removeClass("is-open");
      return;
    }
    form.empty();
    form.addClass("is-open");
    const input = form.createEl("input", {
      type: "text",
      cls: "hub-bf-val-input hub-bf-save-input",
      placeholder: "Saved view name…",
    });
    const commit = (): void => {
      const name = input.value.trim();
      if (!name) {
        input.focus();
        return;
      }
      const snapshot = cloneGroup(this.group);
      form.empty();
      form.removeClass("is-open");
      this.onSaveView?.(name, snapshot);
    };
    const save = form.createEl("button", {
      cls: "mod-cta hub-bf-save-commit",
      text: "Save",
      attr: { type: "button" },
    });
    save.onclick = (e) => {
      e.stopPropagation();
      commit();
    };
    input.onkeydown = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        e.preventDefault();
        commit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        form.empty();
        form.removeClass("is-open");
      }
    };
    this.reposition();
    input.focus();
  }

  private emitChange(): void {
    this.onChange(cloneGroup(this.group));
    this.syncMeta();
  }

  private renderRows(focusLastValue: boolean): void {
    const container = this.groupEl;
    if (!container) return;
    this.closeSuggestions();
    container.empty();

    let lastValueEl: HTMLElement | null = null;
    const conjWord = BASES_ROW_PREFIX[this.group.match];

    this.group.rules.forEach((rule, index) => {
      const row = container.createDiv({ cls: "hub-bf-row" });

      // 1. Conjunction prefix ("Where" / "and" / "or" / "nor")
      row.createSpan({
        cls: `hub-bf-prefix${index === 0 ? " is-where" : ""}`,
        text: index === 0 ? "Where" : conjWord,
      });

      // 2. Field dropdown
      const fieldSelect = row.createEl("select", { cls: "dropdown hub-bf-field" });
      for (const def of BASES_FIELD_DEFS) {
        const opt = fieldSelect.createEl("option", { value: def.id, text: def.label });
        if (rule.field === def.id) opt.selected = true;
      }
      fieldSelect.onchange = () => {
        const nextField = fieldSelect.value as BasesField;
        const prevField = rule.field;
        rule.field = nextField;
        const ops = operatorsForField(nextField);
        if (!ops.includes(rule.op)) {
          rule.op = ops[0];
        }
        if (prevField === "status" || nextField === "status") {
          rule.value = "";
        }
        this.renderRows(false);
        this.emitChange();
      };

      // 3. Operator dropdown
      const opSelect = row.createEl("select", { cls: "dropdown hub-bf-op" });
      for (const op of operatorsForField(rule.field)) {
        const opt = opSelect.createEl("option", {
          value: op,
          text: BASES_OPERATOR_LABELS[op],
        });
        if (rule.op === op) opt.selected = true;
      }
      opSelect.onchange = () => {
        const prevNeeds = operatorNeedsValue(rule.op);
        rule.op = opSelect.value as BasesOperator;
        const nextNeeds = operatorNeedsValue(rule.op);
        if (prevNeeds !== nextNeeds) {
          this.renderRows(false);
        }
        this.emitChange();
      };

      // 4. Value control
      if (operatorNeedsValue(rule.op)) {
        if (rule.field === "status") {
          const valSelect = row.createEl("select", { cls: "dropdown hub-bf-val-select" });
          const emptyOpt = valSelect.createEl("option", { value: "", text: "Select status…" });
          if (!rule.value) emptyOpt.selected = true;
          for (const choice of BASES_STATUS_CHOICES) {
            const opt = valSelect.createEl("option", { value: choice.id, text: choice.label });
            if (rule.value === choice.id) opt.selected = true;
          }
          valSelect.onchange = () => {
            rule.value = valSelect.value;
            this.emitChange();
          };
          lastValueEl = valSelect;
        } else if (SUGGESTABLE_FIELDS.has(rule.field)) {
          lastValueEl = this.buildComboInput(row, rule);
        } else {
          const input = row.createEl("input", {
            type: "text",
            cls: "hub-bf-val-input",
            placeholder: placeholderForField(rule.field),
            value: rule.value,
          });
          input.oninput = () => {
            rule.value = input.value;
            this.emitChange();
          };
          lastValueEl = input;
        }
      } else {
        row.createDiv({ cls: "hub-bf-val-spacer" });
      }

      // 5. Delete rule button
      const removeBtn = row.createEl("button", {
        cls: "hub-bf-remove",
        attr: { type: "button", title: "Remove filter" },
      });
      setIcon(removeBtn, "trash-2");
      removeBtn.onclick = (e) => {
        e.stopPropagation();
        this.closeSuggestions();
        if (this.group.rules.length <= 1) {
          this.group.rules = [createBasesRule("tags", "contains", "")];
        } else {
          this.group.rules.splice(index, 1);
        }
        this.renderRows(false);
        this.emitChange();
        this.reposition();
      };
    });

    const focusTarget = lastValueEl as HTMLElement | null;
    if (focusLastValue && focusTarget) {
      focusTarget.focus();
    }
  }

  private buildComboInput(row: HTMLElement, rule: BasesFilterRule): HTMLInputElement {
    const combo = row.createDiv({ cls: "hub-bf-combo" });
    const input = combo.createEl("input", {
      type: "text",
      cls: "hub-bf-val-input",
      placeholder: placeholderForField(rule.field),
      value: rule.value,
    });

    let dropdownEl: HTMLDivElement | null = null;
    let activeIdx = -1;
    let currentOptions: string[] = [];

    const closeDrop = (): void => {
      dropdownEl?.remove();
      dropdownEl = null;
      activeIdx = -1;
      currentOptions = [];
      if (this.activeSuggestClose === closeDrop) {
        this.activeSuggestClose = null;
      }
    };

    const pickOption = (val: string): void => {
      rule.value = val;
      input.value = val;
      closeDrop();
      this.emitChange();
    };

    const paintDrop = (): void => {
      const all = this.getSuggestions(rule.field);
      const q = input.value.trim().replace(/^#/, "").toLowerCase();
      currentOptions = q
        ? all.filter((s) => s.toLowerCase().includes(q))
        : all;

      if (all.length === 0) {
        closeDrop();
        return;
      }

      if (!dropdownEl) {
        this.closeSuggestions();
        dropdownEl = combo.createDiv({ cls: "hub-bf-suggest" });
        this.activeSuggestClose = closeDrop;
      }
      dropdownEl.empty();

      if (currentOptions.length === 0) {
        dropdownEl.createDiv({ cls: "hub-bf-suggest-empty", text: "No matches" });
        activeIdx = -1;
        return;
      }

      if (activeIdx >= currentOptions.length) activeIdx = 0;

      const limit = Math.min(currentOptions.length, 40);
      for (let i = 0; i < limit; i++) {
        const val = currentOptions[i];
        const item = dropdownEl.createDiv({
          cls: `hub-bf-suggest-item${i === activeIdx ? " is-active" : ""}`,
        });
        if (rule.field === "tags") {
          item.createSpan({ cls: "hub-bf-suggest-hash", text: "#" });
        }
        item.createSpan({ cls: "hub-bf-suggest-text", text: val });
        if (rule.value.trim().replace(/^#/, "").toLowerCase() === val.toLowerCase()) {
          const check = item.createSpan({ cls: "hub-bf-suggest-check" });
          setIcon(check, "check");
        }
        item.onmousedown = (e) => {
          e.preventDefault();
          e.stopPropagation();
          pickOption(val);
        };
      }
    };

    input.onfocus = () => paintDrop();
    input.onclick = () => paintDrop();
    input.oninput = () => {
      rule.value = input.value;
      activeIdx = -1;
      paintDrop();
      this.emitChange();
    };
    input.onkeydown = (e: KeyboardEvent) => {
      if (!dropdownEl || currentOptions.length === 0) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % Math.min(currentOptions.length, 40);
        paintDrop();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const cap = Math.min(currentOptions.length, 40);
        activeIdx = activeIdx <= 0 ? cap - 1 : activeIdx - 1;
        paintDrop();
      } else if (e.key === "Enter" && activeIdx >= 0 && activeIdx < currentOptions.length) {
        e.preventDefault();
        pickOption(currentOptions[activeIdx]);
      }
    };
    input.onblur = () => {
      // Delay slightly so mousedown on suggestion item fires first
      window.setTimeout(() => {
        if (this.doc.activeElement !== input) closeDrop();
      }, 120);
    };

    return input;
  }

  close(): void {
    if (!this.rootEl) return;
    this.closeSuggestions();
    this.cleanupListeners?.();
    this.cleanupListeners = null;
    this.rootEl.remove();
    this.rootEl = null;
    this.groupEl = null;
    this.clearBtn = null;
    this.countEl = null;
    this.onCloseCb?.();
  }
}
