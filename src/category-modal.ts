import { Modal, Notice, Setting, setIcon } from "obsidian";
import type { App } from "obsidian";
import { GRID_ICONS, ICON_GROUPS, iconsMatching } from "./core/icon-choices";
import { GRID_COLORS, gridColorVar, isHexColor, isViewMode } from "./core/spaces";
import type { GridColor, GridSpace, ViewMode } from "./core/spaces";

export interface CategoryModalOptions {
  /** Existing category when editing; omit when creating a new category. */
  existing?: GridSpace;
  /** Validate the entered name; return an error string or null if valid. */
  validateName: (name: string) => string | null;
  /** Called once validated with the finished category spec. */
  onSubmit: (next: GridSpace) => void | Promise<void>;
}

/**
 * Native Obsidian Modal for creating or editing a category, with live
 * icon + color preview, Obsidian theme color presets, and a custom color picker.
 */
export class CategoryModal extends Modal {
  private nameValue: string;
  private selectedIcon: string;
  private selectedColor: GridColor | undefined;
  private autoReference: boolean;
  private defaultViewMode: ViewMode | "";
  private defaultTagsValue: string;
  private iconQuery = "";

  constructor(app: App, private opts: CategoryModalOptions) {
    super(app);
    this.nameValue = opts.existing?.name ?? "";
    this.selectedIcon = opts.existing?.icon || GRID_ICONS[0];
    this.selectedColor = opts.existing?.color;
    this.autoReference = Boolean(opts.existing?.autoReference);
    this.defaultViewMode = opts.existing?.defaultViewMode ?? "";
    this.defaultTagsValue = (opts.existing?.defaultTags ?? []).join(", ");
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("hub-cat-modal");

    const editing = Boolean(this.opts.existing);
    this.setTitle(editing ? `Edit ${this.opts.existing!.name}` : "New category");

    // 1. Live icon preview + Category name row
    const nameRow = contentEl.createDiv({ cls: "hub-cat-name-row" });
    const previewEl = nameRow.createDiv({ cls: "hub-cat-preview" });
    const nameInput = nameRow.createEl("input", {
      type: "text",
      cls: "hub-cat-name-input",
      attr: { placeholder: "Category name" },
    });
    nameInput.value = this.nameValue;
    nameInput.oninput = () => {
      this.nameValue = nameInput.value;
    };

    const paintPreview = (): void => {
      previewEl.empty();
      setIcon(previewEl, this.selectedIcon || "layout-grid");
      const cssColor = gridColorVar(this.selectedColor);
      previewEl.style.color = cssColor || "var(--text-normal)";
    };

    // 2. Icon colour row (Default + 8 Obsidian theme swatches + Custom hex color picker)
    const colorSection = contentEl.createDiv({ cls: "hub-cat-section" });
    const colorHead = colorSection.createDiv({ cls: "hub-cat-label-row" });
    colorHead.createSpan({ cls: "hub-cat-label", text: "Icon color" });
    const colorValueLabel = colorHead.createSpan({ cls: "hub-cat-label-hint" });
    const swatches = colorSection.createDiv({ cls: "hub-cat-colors" });

    // 3. Icon picker section (native search input + scrollable Lucide swatch grid)
    const iconSection = contentEl.createDiv({ cls: "hub-cat-section" });
    const iconHead = iconSection.createDiv({ cls: "hub-cat-label-row" });
    iconHead.createSpan({ cls: "hub-cat-label", text: "Icon" });
    const iconSearch = iconSection.createEl("input", {
      type: "search",
      cls: "hub-cat-icon-search",
      attr: { placeholder: "Search icons…" },
    });
    const iconGrid = iconSection.createDiv({ cls: "hub-cat-icons" });

    const paintIcons = (): void => {
      iconGrid.empty();
      const q = this.iconQuery.trim();
      const matching = new Set(iconsMatching(q));
      const groups: Array<{ title: string; icons: readonly string[] }> = [];
      if (this.selectedIcon && !GRID_ICONS.includes(this.selectedIcon)) {
        groups.push({ title: "Current", icons: [this.selectedIcon] });
      }
      groups.push(...ICON_GROUPS);

      const cssColor = gridColorVar(this.selectedColor);
      for (const group of groups) {
        const icons = q ? group.icons.filter((id) => matching.has(id)) : group.icons;
        if (icons.length === 0) continue;
        if (!q) iconGrid.createDiv({ cls: "hub-cat-icon-group", text: group.title });
        for (const id of icons) {
          const btn = iconGrid.createEl("button", {
            cls: `hub-cat-icon-btn${id === this.selectedIcon ? " is-selected" : ""}`,
            attr: { title: id.replace(/-/g, " "), type: "button" },
          });
          setIcon(btn, id);
          if (id === this.selectedIcon && cssColor) {
            btn.style.color = cssColor;
            btn.style.borderColor = cssColor;
          }
          btn.onclick = () => {
            this.selectedIcon = id;
            paintPreview();
            paintIcons();
          };
        }
      }
      if (iconGrid.childElementCount === 0) {
        iconGrid.createDiv({ cls: "hub-cat-empty", text: "No icons match that search" });
      }
    };

    const paintColors = (): void => {
      swatches.empty();
      colorValueLabel.setText(
        !this.selectedColor
          ? "Default"
          : isHexColor(this.selectedColor)
            ? this.selectedColor.toUpperCase()
            : this.selectedColor.charAt(0).toUpperCase() + this.selectedColor.slice(1)
      );

      // Default (no color) swatch
      const noneBtn = swatches.createEl("button", {
        cls: `hub-cat-color-btn is-none${!this.selectedColor ? " is-selected" : ""}`,
        attr: { title: "Default", type: "button" },
      });
      setIcon(noneBtn, "ban");
      noneBtn.onclick = () => {
        this.selectedColor = undefined;
        paintPreview();
        paintColors();
        paintIcons();
      };

      // Obsidian named theme colors
      for (const color of GRID_COLORS) {
        const label = color.charAt(0).toUpperCase() + color.slice(1);
        const btn = swatches.createEl("button", {
          cls: `hub-cat-color-btn${this.selectedColor === color ? " is-selected" : ""}`,
          attr: { title: label, type: "button" },
        });
        btn.style.backgroundColor = `var(--color-${color})`;
        btn.onclick = () => {
          this.selectedColor = color;
          paintPreview();
          paintColors();
          paintIcons();
        };
      }

      // Custom hex color picker swatch
      const isCustom = isHexColor(this.selectedColor);
      const customWrap = swatches.createEl("label", {
        cls: `hub-cat-color-btn is-custom${isCustom ? " is-selected" : ""}`,
        attr: { title: "Pick custom color" },
      });
      if (isCustom && this.selectedColor) {
        customWrap.style.backgroundColor = this.selectedColor;
      } else {
        setIcon(customWrap, "pipette");
      }
      const picker = customWrap.createEl("input", {
        type: "color",
        cls: "hub-cat-color-native",
      });
      picker.value = isCustom && this.selectedColor ? this.selectedColor : "#7c3aed";
      picker.oninput = () => {
        const hex = picker.value.toLowerCase();
        if (isHexColor(hex)) {
          this.selectedColor = hex;
          customWrap.addClass("is-selected");
          customWrap.style.backgroundColor = hex;
          const svg = customWrap.querySelector("svg");
          if (svg) svg.remove();
          colorValueLabel.setText(hex.toUpperCase());
          paintPreview();
          paintIcons();
        }
      };
      picker.onchange = () => {
        paintColors();
      };
    };

    iconSearch.oninput = () => {
      this.iconQuery = iconSearch.value;
      paintIcons();
    };
    iconSearch.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        iconGrid.querySelector<HTMLButtonElement>(".hub-cat-icon-btn")?.click();
      }
    };

    const submit = (): void => {
      const reason = this.opts.validateName(this.nameValue);
      if (reason) {
        new Notice(`Library: ${reason}`);
        nameInput.focus();
        return;
      }
      const base: GridSpace = this.opts.existing
        ? { ...this.opts.existing }
        : { name: "", icon: GRID_ICONS[0] };
      base.name = this.nameValue.trim();
      base.icon = this.selectedIcon || GRID_ICONS[0];
      if (this.selectedColor) base.color = this.selectedColor;
      else delete base.color;
      if (this.autoReference) base.autoReference = true;
      else delete base.autoReference;
      if (this.defaultViewMode) base.defaultViewMode = this.defaultViewMode;
      else delete base.defaultViewMode;
      const parsedTags = this.defaultTagsValue
        .split(",")
        .map((t) => t.trim().replace(/^#+/, ""))
        .filter(Boolean);
      if (parsedTags.length > 0) base.defaultTags = [...new Set(parsedTags)];
      else delete base.defaultTags;

      this.close();
      void this.opts.onSubmit(base);
    };

    nameInput.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      }
    };

    // 4. Category defaults (Reference toggle, default layout, auto-apply tags)
    new Setting(contentEl)
      .setClass("hub-cat-toggle-row")
      .setName("Mark new items as Reference")
      .addToggle((toggle) => {
        toggle.setValue(this.autoReference).onChange((value) => {
          this.autoReference = value;
        });
      });

    new Setting(contentEl)
      .setClass("hub-cat-toggle-row")
      .setName("Default layout")
      .addDropdown((dd) => {
        dd.addOption("", "Inherit").addOption("table", "Table").addOption("wall", "Wall");
        // The whiteboard is being retired, so it is no longer offered. A
        // category that already has it keeps its choice until someone changes it.
        if (this.defaultViewMode === "board") dd.addOption("board", "Whiteboard");
        dd.setValue(this.defaultViewMode)
          .onChange((val) => {
            this.defaultViewMode = isViewMode(val) ? val : "";
          });
      });

    new Setting(contentEl)
      .setClass("hub-cat-toggle-row")
      .setName("Auto-apply tags")
      .addText((text) => {
        text
          .setPlaceholder("design, inspo")
          .setValue(this.defaultTagsValue)
          .onChange((val) => {
            this.defaultTagsValue = val;
          });
      });

    // 5. Native Obsidian footer buttons
    new Setting(contentEl)
      .addButton((btn) => btn.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((btn) =>
        btn
          .setButtonText(editing ? "Save" : "Create category")
          .setCta()
          .onClick(() => submit())
      );

    paintPreview();
    paintColors();
    paintIcons();

    window.requestAnimationFrame(() => {
      nameInput.focus();
      if (editing) nameInput.select();
    });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
