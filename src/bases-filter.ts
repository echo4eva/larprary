/**
 * The Filter window: how the conditions combine, then a row for each, its
 * field and comparison on one line and its value beside or under them. What it
 * says is applied as it is changed, so the wall or table behind already shows
 * it and the button at the foot only has to say how much is left.
 */

import { Modal, setIcon } from "obsidian";
import type { App } from "obsidian";
import { detailRow } from "./card-meta";
import {
  BASES_CONJUNCTION_LABELS,
  BASES_FIELD_DEFS,
  BASES_OPERATOR_LABELS,
  BASES_STATUS_CHOICES,
  activeBasesRuleCount,
  createBasesRule,
  emptyBasesFilter,
  operatorNeedsValue,
  operatorsForField,
  type BasesConjunction,
  type BasesField,
  type BasesFilterGroup,
  type BasesFilterRule,
  type BasesOperator,
} from "./core/bases-filter";
import { keepInView, keepsCaret } from "./window-rows";

export interface FilterModalOptions {
  initial: BasesFilterGroup;
  getSuggestions: (field: BasesField) => string[];
  getMatchCount: (group: BasesFilterGroup) => number;
  onChange: (next: BasesFilterGroup) => void;
  /** Puts the filter back into the saved view that is open, when one is. */
  onUpdateView?: (group: BasesFilterGroup) => void;
  onSaveView: (group: BasesFilterGroup) => void;
  onManageTags: () => void;
  onClosed: () => void;
}

const FIELD_ICONS: Record<BasesField, string> = {
  tags: "tags",
  category: "folder",
  status: "circle-dot",
  title: "type",
  source: "link",
  author: "user",
  notes: "sticky-note",
  quotes: "quote",
};

/** Fields whose values are offered from what the library holds. */
const SUGGESTED: Partial<Record<BasesField, true>> = { tags: true, category: true, source: true, author: true };

/** Rows in the list under a value being typed; it scrolls past what fits. */
const MAX_SUGGESTIONS = 40;

function cloneGroup(group: BasesFilterGroup): BasesFilterGroup {
  return { match: group.match, rules: group.rules.map((rule) => ({ ...rule })) };
}

function select<T extends string>(
  host: HTMLElement,
  name: string,
  options: ReadonlyArray<{ value: T; label: string }>,
  current: T | "",
  onPick: (value: T) => void
): void {
  const el = host.createEl("select", {
    cls: "dropdown goko-edit-select",
    attr: { "aria-label": name },
  });
  for (const { value, label } of options) el.createEl("option", { value, text: label });
  el.value = current;
  el.onchange = () => onPick(el.value as T);
}

export class FilterModal extends Modal {
  private group: BasesFilterGroup;
  private rulesEl!: HTMLElement;
  private matchEl!: HTMLElement;
  private saveButtons: HTMLElement[] = [];
  private clearButton!: HTMLButtonElement;
  private doneButton!: HTMLButtonElement;

  constructor(app: App, private opts: FilterModalOptions) {
    super(app);
    this.group = cloneGroup(opts.initial);
    if (this.group.rules.length === 0) this.group.rules.push(createBasesRule());
  }

  onOpen(): void {
    const { contentEl, opts } = this;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle("Filter");

    this.matchEl = detailRow(contentEl, "list-filter", "Match");
    this.rulesEl = contentEl.createDiv({ cls: "goko-filter-rules" });

    const more = contentEl.createDiv({ cls: "goko-filter-more" });
    const pill = (icon: string, label: string, onPress: () => void): HTMLElement => {
      const el = more.createEl("button", { cls: "goko-edit-pill", attr: { type: "button" } });
      setIcon(el, icon);
      el.createSpan({ text: label });
      el.onclick = onPress;
      return el;
    };
    pill("plus", "Add filter", () => {
      this.group.rules.push(createBasesRule());
      this.paintRules();
      this.rulesEl.lastElementChild?.querySelector("input")?.focus();
    });
    const { onUpdateView } = opts;
    this.saveButtons = [];
    if (onUpdateView) {
      this.saveButtons.push(pill("save", "Update view", () => onUpdateView(cloneGroup(this.group))));
    }
    this.saveButtons.push(
      pill("bookmark-plus", onUpdateView ? "Save as new view" : "Save view", () =>
        opts.onSaveView(cloneGroup(this.group))
      )
    );
    pill("tags", "Manage tags", () => {
      this.close();
      opts.onManageTags();
    });

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    this.clearButton = footer.createEl("button", { text: "Clear", attr: { type: "button" } });
    this.clearButton.onclick = () => {
      this.group = emptyBasesFilter();
      this.group.rules.push(createBasesRule());
      this.paint();
      this.changed();
    };
    this.doneButton = footer.createEl("button", { cls: "mod-cta", attr: { type: "button" } });
    this.doneButton.onclick = () => this.close();
    // Losing the caret folds the list away, which would move the button from
    // under the press.
    keepsCaret(this.clearButton);
    keepsCaret(this.doneButton);

    this.paint();
  }

  onClose(): void {
    this.contentEl.empty();
    this.opts.onClosed();
  }

  private changed(): void {
    this.opts.onChange(cloneGroup(this.group));
    this.paintFoot();
  }

  private paint(): void {
    this.matchEl.empty();
    select(
      this.matchEl,
      "Match",
      (["all", "any", "none"] as const).map((value) => ({
        value,
        label: BASES_CONJUNCTION_LABELS[value],
      })),
      this.group.match,
      (value: BasesConjunction) => {
        this.group.match = value;
        this.changed();
      }
    );
    this.paintRules();
    this.paintFoot();
  }

  private paintFoot(): void {
    const active = activeBasesRuleCount(this.group) > 0;
    for (const button of this.saveButtons) button.toggle(active);
    this.clearButton.toggle(active);
    if (!active) {
      this.doneButton.setText("Done");
      return;
    }
    const count = this.opts.getMatchCount(this.group);
    this.doneButton.setText(`Show ${count} ${count === 1 ? "item" : "items"}`);
  }

  private paintRules(): void {
    this.rulesEl.empty();
    this.group.rules.forEach((rule, index) => this.ruleRow(rule, index));
  }

  private ruleRow(rule: BasesFilterRule, index: number): void {
    const label = BASES_FIELD_DEFS.find((def) => def.id === rule.field)?.label ?? rule.field;
    const parts = detailRow(this.rulesEl, FIELD_ICONS[rule.field], label, "filter");
    const repaint = (): void => {
      this.paintRules();
      this.changed();
    };

    const compare = parts.createDiv({ cls: "goko-filter-compare" });
    select(
      compare,
      "Field",
      BASES_FIELD_DEFS.map((def) => ({ value: def.id, label: def.label })),
      rule.field,
      (field: BasesField) => {
        // A status is one of a few words, which mean nothing to another field.
        if (rule.field === "status" || field === "status") rule.value = "";
        rule.field = field;
        const fitting = operatorsForField(field);
        if (!fitting.includes(rule.op)) rule.op = fitting[0];
        repaint();
      }
    );
    select(
      compare,
      "Comparison",
      operatorsForField(rule.field).map((op) => ({ value: op, label: BASES_OPERATOR_LABELS[op] })),
      rule.op,
      (op: BasesOperator) => {
        rule.op = op;
        repaint();
      }
    );

    if (operatorNeedsValue(rule.op)) {
      const value = parts.createDiv({ cls: "goko-filter-value" });
      if (rule.field === "status") {
        select(
          value,
          "Status",
          [
            { value: "", label: "Choose a status" },
            ...BASES_STATUS_CHOICES.map((choice) => ({ value: choice.id, label: choice.label })),
          ],
          rule.value,
          (status) => {
            rule.value = status;
            this.changed();
          }
        );
      } else {
        this.valueInput(value, parts, rule, label);
      }
    }

    const remove = parts.parentElement?.createEl("button", {
      cls: "goko-filter-remove",
      attr: { type: "button", "aria-label": `Remove ${label} filter` },
    });
    if (!remove) return;
    setIcon(remove, "x");
    remove.onclick = () => {
      this.group.rules.splice(index, 1);
      if (this.group.rules.length === 0) this.group.rules.push(createBasesRule());
      repaint();
    };
  }

  private valueInput(host: HTMLElement, parts: HTMLElement, rule: BasesFilterRule, label: string): void {
    const input = host.createEl("input", {
      type: "text",
      cls: "goko-edit-text",
      attr: {
        placeholder: SUGGESTED[rule.field] ? `Choose or type ${label.toLowerCase()}` : "Text",
        "aria-label": `${label} value`,
        autocapitalize: "off",
        autocomplete: "off",
        autocorrect: "off",
        spellcheck: "false",
        enterkeyhint: "done",
      },
    });
    input.value = rule.value;

    const list = parts.createDiv({ cls: "goko-edit-list goko-filter-list", attr: { role: "listbox" } });
    list.hide();
    keepInView(list);
    const known = SUGGESTED[rule.field] ? this.opts.getSuggestions(rule.field) : [];
    let shown: string[] = [];
    let active = -1;

    const mark = (): void => {
      Array.from(list.children).forEach((option, i) => {
        option.toggleClass("is-active", i === active);
        option.setAttribute("aria-selected", String(i === active));
      });
      const row = list.children[active] as HTMLElement | undefined;
      // Scrolled by hand: scrollIntoView would scroll the window as well.
      if (row) list.scrollTop = Math.max(0, row.offsetTop - list.clientHeight / 2);
    };
    const pick = (value: string): void => {
      rule.value = value;
      input.value = value;
      list.hide();
      this.changed();
    };
    const paintList = (): void => {
      const typed = input.value.trim().replace(/^#/, "").toLowerCase();
      shown = known.filter((value) => value.toLowerCase().includes(typed)).slice(0, MAX_SUGGESTIONS);
      active = -1;
      list.empty();
      for (const value of shown) {
        const option = list.createDiv({ cls: "goko-edit-option", attr: { role: "option" } });
        const text = option.createSpan({ cls: "goko-edit-option-text" });
        if (rule.field === "tags") text.createSpan({ cls: "goko-edit-faint", text: "#" });
        text.appendText(value);
        keepsCaret(option);
        option.onclick = () => pick(value);
      }
      list.toggle(shown.length > 0);
      list.scrollTop = 0;
    };

    input.onfocus = paintList;
    input.onclick = () => {
      if (!list.isShown()) paintList();
    };
    // A moment later, so what was pressed is still where it was when it lands.
    input.onblur = () =>
      input.win.setTimeout(() => {
        if (input.doc.activeElement !== input) list.hide();
      }, 150);
    input.oninput = () => {
      rule.value = input.value;
      paintList();
      this.changed();
    };
    input.onkeydown = (e) => {
      if (e.isComposing) return;
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && list.isShown()) {
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1;
        active = active < 0 && step < 0 ? shown.length - 1 : (active + step + shown.length) % shown.length;
        mark();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (list.isShown() && shown[active] !== undefined) pick(shown[active]);
        else input.blur();
      } else if (e.key === "Escape" && list.isShown()) {
        // The list goes first, and the window with the next press.
        e.preventDefault();
        e.stopPropagation();
        list.hide();
      }
    };
  }
}
