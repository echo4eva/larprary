import { Modal, Notice, ToggleComponent, setIcon } from "obsidian";
import type { App } from "obsidian";
import { detailRow } from "./card-meta";
import { GRID_ICONS, ICON_GROUPS, iconsMatching } from "./core/icon-choices";
import { GRID_COLORS, gridColorVar, isHexColor } from "./core/spaces";
import type { GridColor, GridSpace } from "./core/spaces";
import type { KnownValue } from "./core/tag-suggest";
import { newTagsRow } from "./window-rows";

export interface CategoryModalOptions {
  /** Existing category when editing; omit when creating a new category. */
  existing?: GridSpace;
  /** Every tag in use, to suggest from. */
  knownTags: KnownValue[];
  /** Validate the entered name; return an error string or null if valid. */
  validateName: (name: string) => string | null;
  /** Called once validated with the finished category spec. */
  onSubmit: (next: GridSpace) => void | Promise<void>;
}

/**
 * Makes or edits a category: its name, colour and icon, then what it does with
 * what lands in it. The icon beside the name is the one it will have.
 */
export class CategoryModal extends Modal {
  private icon: string;
  private color: GridColor | undefined;

  constructor(app: App, private opts: CategoryModalOptions) {
    super(app);
    this.icon = opts.existing?.icon || GRID_ICONS[0];
    this.color = opts.existing?.color;
  }

  onOpen(): void {
    const { contentEl } = this;
    const { existing } = this.opts;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle(existing ? `Edit ${existing.name}` : "New category");

    const nameRow = detailRow(contentEl, this.icon, "Name");
    const lead = nameRow.previousElementSibling as HTMLElement;
    lead.addClass("goko-cat-lead");
    const name = nameRow.createEl("input", {
      type: "text",
      cls: "goko-edit-text goko-cat-name",
      attr: { placeholder: "Category name", "aria-label": "Name", enterkeyhint: "done" },
    });
    name.value = existing?.name ?? "";

    const paintLead = (): void => {
      lead.empty();
      setIcon(lead, this.icon);
      lead.setCssProps({ "--goko-cat-color": gridColorVar(this.color) || "var(--text-normal)" });
    };
    paintLead();
    this.colorRow(contentEl, paintLead);
    this.iconRow(contentEl, paintLead);

    const tags = newTagsRow(contentEl, this.opts.knownTags, existing?.defaultTags, "Tag new items");

    let reference = Boolean(existing?.autoReference);
    const mark = detailRow(contentEl, "bookmark", "Reference").createDiv({ cls: "goko-edit-switch" });
    mark.createSpan({ text: "Mark new items as Reference" });
    new ToggleComponent(mark).setValue(reference).onChange((value) => {
      reference = value;
    });

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    const cancel = footer.createEl("button", { text: "Cancel", attr: { type: "button" } });
    cancel.onclick = () => this.close();
    const save = footer.createEl("button", {
      cls: "mod-cta",
      text: existing ? "Save" : "Create",
      attr: { type: "button" },
    });

    const submit = (): void => {
      const reason = this.opts.validateName(name.value);
      if (reason) {
        new Notice(`Library: ${reason}`);
        name.focus();
        return;
      }
      const next: GridSpace = { ...existing, name: name.value.trim(), icon: this.icon };
      if (this.color) next.color = this.color;
      else delete next.color;
      if (reference) next.autoReference = true;
      else delete next.autoReference;
      const given = tags.take();
      if (given.length > 0) next.defaultTags = given;
      else delete next.defaultTags;

      this.close();
      void this.opts.onSubmit(next);
    };
    save.onclick = submit;
    const ready = (): void => {
      save.disabled = name.value.trim() === "";
    };
    name.oninput = ready;
    ready();
    name.onkeydown = (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      submit();
    };

    // Within the press that opened it, or iPadOS may keep the keyboard down.
    name.focus();
    if (existing) name.select();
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
