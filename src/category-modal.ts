import { appName } from "./core/app-name";
import { Modal, Notice, ToggleComponent, setIcon } from "obsidian";
import type { App } from "obsidian";
import { detailRow } from "./card-meta";
import { isFilterEmpty, valueLabel } from "./core/filter";
import type { FacetDef, FacetValue, FilterState } from "./core/filter";
import { GRID_ICONS, ICON_GROUPS, iconsMatching } from "./core/icon-choices";
import { GRID_COLORS, gridColorVar, isHexColor } from "./core/spaces";
import type { GridColor, GridSpace } from "./core/spaces";
import type { KnownValue } from "./core/tag-suggest";
import { newTagsRow, valuesRow } from "./window-rows";
import type { Values } from "./window-rows";

/** What a smart view's rules can ask for, and how many items an answer finds. */
export interface RuleWorld {
  defs: FacetDef[];
  facets: Record<string, FacetValue[]>;
  matches(rules: FilterState): number;
}

export interface CategoryModalOptions {
  /** Existing category when editing; omit when creating a new category. */
  existing?: GridSpace;
  /** What it is called when it is not a category. */
  noun?: "subcategory" | "smart view";
  /** The Inbox, which has a name and an icon and nothing else to set. */
  home?: boolean;
  /** Every tag in use, to suggest from. */
  knownTags: KnownValue[];
  /** Asks for a smart view's rules, in place of what a category does with new items. */
  rules?: RuleWorld;
  /** Validate the entered name; return an error string or null if valid. */
  validateName: (name: string) => string | null;
  /** Called once validated with the finished category spec. */
  onSubmit: (next: GridSpace) => void | Promise<void>;
}

/**
 * Makes or edits a category: its name, colour and icon, then what it does with
 * what lands in it, or for a smart view the rules that fill it. The icon beside
 * the name is the one it will have.
 */
export class CategoryModal extends Modal {
  private icon: string;
  private color: GridColor | undefined;

  /** Takes in what is typed in a rule and not entered yet. */
  private takeTyped: Array<() => void> = [];

  constructor(app: App, private opts: CategoryModalOptions) {
    super(app);
    this.icon = opts.existing?.icon || (opts.noun === "subcategory" ? "folder" : GRID_ICONS[0]);
    this.color = opts.existing?.color;
  }

  onOpen(): void {
    const { contentEl } = this;
    const { existing, home, noun = "category", rules: world } = this.opts;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle(existing ? `Edit ${existing.name}` : `New ${noun}`);

    const nameRow = detailRow(contentEl, this.icon, "Name");
    const lead = nameRow.previousElementSibling as HTMLElement;
    lead.addClass("goko-cat-lead");
    const name = nameRow.createEl("input", {
      type: "text",
      cls: "goko-edit-text goko-cat-name",
      attr: {
        placeholder: `${noun.charAt(0).toUpperCase()}${noun.slice(1)} name`,
        "aria-label": "Name",
        enterkeyhint: "done",
      },
    });
    name.value = existing?.name ?? "";

    const paintLead = (): void => {
      lead.empty();
      setIcon(lead, this.icon);
      lead.setCssProps({ "--goko-cat-color": gridColorVar(this.color) || "var(--text-normal)" });
    };
    paintLead();
    if (!home) this.colorRow(contentEl, paintLead);
    this.iconRow(contentEl, paintLead);

    const finish = world
      ? this.ruleRows(contentEl, world, () => ready())
      : home
        ? () => {}
        : this.newItemRows(contentEl);

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    const found = world ? footer.createSpan({ cls: "goko-edit-count goko-edit-apart" }) : null;
    const cancel = footer.createEl("button", { text: "Cancel", attr: { type: "button" } });
    cancel.onclick = () => this.close();
    const save = footer.createEl("button", {
      cls: "mod-cta",
      text: existing ? "Save" : "Create",
      attr: { type: "button" },
    });

    const submit = (): void => {
      for (const take of this.takeTyped) take();
      const reason = this.opts.validateName(name.value);
      if (reason) {
        new Notice(`${appName()}: ${reason}`);
        name.focus();
        return;
      }
      const next: GridSpace = { ...existing, name: name.value.trim(), icon: this.icon };
      if (this.color) next.color = this.color;
      else delete next.color;
      finish(next);

      this.close();
      void this.opts.onSubmit(next);
    };
    save.onclick = submit;
    const ready = (): void => {
      save.disabled = name.value.trim() === "";
      if (!world) return;
      const draft: GridSpace = { name: "", icon: "" };
      finish(draft);
      const rules = draft.rules ?? {};
      // Without a rule it would hold everything, which is Library already.
      const none = isFilterEmpty(rules);
      if (none) save.disabled = true;
      const count = none ? 0 : world.matches(rules);
      found?.setText(none ? "Choose what it shows" : `${count} ${count === 1 ? "item" : "items"}`);
    };
    name.oninput = ready;
    ready();
    name.onkeydown = (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      if (!save.disabled) submit();
    };

    // Within the press that opened it, or iPadOS may keep the keyboard down.
    name.focus();
    if (existing) name.select();
  }

  /** What a category does with what lands in it. Answers with what puts that on the category. */
  private newItemRows(host: HTMLElement): (next: GridSpace) => void {
    const { existing, knownTags } = this.opts;
    const tags = newTagsRow(host, knownTags, existing?.defaultTags, "Tag new items");

    let reference = Boolean(existing?.autoReference);
    const mark = detailRow(host, "bookmark", "Reference").createDiv({ cls: "goko-edit-switch" });
    mark.createSpan({ text: "Mark new items as Reference" });
    new ToggleComponent(mark).setValue(reference).onChange((value) => {
      reference = value;
    });
    return (next) => {
      if (reference) next.autoReference = true;
      else delete next.autoReference;
      const given = tags.take();
      if (given.length > 0) next.defaultTags = given;
      else delete next.defaultTags;
    };
  }

  /**
   * A smart view's rules, a row for each thing they can ask about: any of the
   * values in a row, and every row that has some. Answers with what puts them
   * on the view.
   */
  private ruleRows(host: HTMLElement, world: RuleWorld, onChange: () => void): (next: GridSpace) => void {
    const start = this.opts.existing?.rules ?? {};
    const rows: Array<{ id: string; values: Values; stored: Map<string, string> }> = [];
    for (const def of world.defs) {
      const offered = world.facets[def.id] ?? [];
      const chosen = start[def.id] ?? [];
      if (offered.length === 0 && chosen.length === 0) continue;
      // A row shows and takes words, which for a date or nothing at all are
      // not what the rule is stored as.
      const stored = new Map([...offered.map((o) => o.value), ...chosen].map((v) => [valueLabel(def, v), v]));
      const values: Values = {
        spec: {
          key: `rule:${def.id}`,
          label: def.label,
          icon: def.icon,
          known: offered.map(({ value, count }) => ({ value: valueLabel(def, value), count })),
          fixed: true,
        },
        before: [new Set(chosen.map((value) => valueLabel(def, value)))],
        add: new Set(),
        remove: new Set(),
        onChange,
      };
      this.takeTyped.push(valuesRow(host, values));
      rows.push({ id: def.id, values, stored });
    }
    return (next) => {
      const rules: FilterState = { ...start };
      for (const { id, values, stored } of rows) {
        const words = new Set([...values.before[0], ...values.add]);
        const picked = [...words].filter((word) => !values.remove.has(word)).map((word) => stored.get(word) ?? word);
        if (picked.length > 0) rules[id] = picked;
        else delete rules[id];
      }
      next.rules = rules;
    };
  }

  /** No colour, the theme's eight, then any other. */
  private colorRow(host: HTMLElement, onPick: () => void): void {
    const row = detailRow(host, "palette", "Color").createDiv({ cls: "goko-cat-colors" });
    const swatches: Array<{ el: HTMLElement; isOn: () => boolean }> = [];
    const paint = (): void => {
      for (const { el, isOn } of swatches) {
        el.toggleClass("is-on", isOn());
        el.setAttribute("aria-pressed", String(isOn()));
      }
      custom.setCssProps({ "--goko-cat-color": isHexColor(this.color) ? this.color : "" });
      custom.toggleClass("is-blank", !isHexColor(this.color));
    };
    const pick = (color: GridColor | undefined): void => {
      this.color = color;
      paint();
      onPick();
    };
    const swatch = (label: string, color: GridColor | undefined): void => {
      const el = row.createEl("button", {
        cls: "goko-cat-color",
        attr: { type: "button", "aria-label": label },
      });
      if (color) el.setCssProps({ "--goko-cat-color": gridColorVar(color) });
      else {
        el.addClass("is-blank");
        setIcon(el, "ban");
      }
      el.onclick = () => pick(color);
      swatches.push({ el, isOn: () => this.color === color });
    };
    swatch("No color", undefined);
    for (const color of GRID_COLORS) swatch(color.charAt(0).toUpperCase() + color.slice(1), color);

    const custom = row.createEl("label", { cls: "goko-cat-color" });
    setIcon(custom, "pipette");
    swatches.push({ el: custom, isOn: () => isHexColor(this.color) });
    const picker = custom.createEl("input", {
      type: "color",
      cls: "hub-cat-color-native",
      attr: { "aria-label": "Another color" },
    });
    picker.value = isHexColor(this.color) ? this.color : "#7c3aed";
    picker.oninput = () => {
      const hex = picker.value.toLowerCase();
      if (isHexColor(hex)) pick(hex);
    };
    paint();
  }

  private iconRow(host: HTMLElement, onPick: () => void): void {
    const row = detailRow(host, "shapes", "Icon", "icons");
    const search = row.createEl("input", {
      type: "search",
      cls: "goko-edit-text",
      attr: { placeholder: "Search icons", "aria-label": "Search icons", enterkeyhint: "search" },
    });
    const grid = row.createDiv({ cls: "goko-cat-icons" });
    const offered = ICON_GROUPS.flatMap((group) => group.icons);
    // One that has left the list stays on offer to the category that has it.
    if (!offered.includes(this.icon)) offered.unshift(this.icon);
    const buttons = new Map<string, HTMLElement>();
    for (const id of offered) {
      const button = grid.createEl("button", {
        cls: "goko-cat-icon",
        attr: { type: "button", "aria-label": id.replace(/-/g, " ") },
      });
      setIcon(button, id);
      button.onclick = () => {
        this.icon = id;
        paint();
        onPick();
      };
      buttons.set(id, button);
    }
    const none = grid.createDiv({ cls: "goko-cat-none", text: "No icons match" });
    const paint = (): void => {
      for (const [id, button] of buttons) {
        button.toggleClass("is-on", id === this.icon);
        button.setAttribute("aria-pressed", String(id === this.icon));
      }
    };
    const filter = (): void => {
      const matching = new Set(iconsMatching(search.value));
      const all = search.value.trim() === "";
      let shown = 0;
      for (const [id, button] of buttons) {
        const fits = all || matching.has(id);
        button.toggle(fits);
        if (fits) shown++;
      }
      none.toggle(shown === 0);
      grid.scrollTop = 0;
    };
    search.oninput = filter;
    search.onkeydown = (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      const first = offered.find((id) => iconsMatching(search.value).includes(id));
      if (first && search.value.trim()) buttons.get(first)?.click();
    };
    paint();
    filter();
    // Scrolled by hand: scrollIntoView would scroll the window as well.
    const on = buttons.get(this.icon);
    if (on) grid.scrollTop = Math.max(0, on.offsetTop - grid.clientHeight / 2);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
