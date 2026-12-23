import { humanBytes } from "./core/media-refs";
import type { Sweepable } from "./core/media-refs";
import { appName, useBoringName, withAppName } from "./core/app-name";
import { AbstractInputSuggest, App, Notice, Platform, PluginSettingTab, SecretComponent, Setting, setIcon } from "obsidian";
import type { ButtonComponent, IconName, SettingDefinition, SettingDefinitionItem } from "obsidian";
import { parseRules } from "./core/rules";
import { CLI_MODELS, MAX_CONCURRENCY, clampConcurrency, modelAfterSwitch } from "./core/vision";
import type { Effort, VisionProvider } from "./core/vision";
import { surveyProperties } from "./core/facet-catalog";
import { facetLabel } from "./core/filter";
import {
  ARRIVAL_LABELS,
  COPY,
  PLAY_LABELS,
  HEADINGS,
  INSTALL_LABEL,
  NEEDS_COMPUTER,
  NUMBER_LIMITS,
  PROPERTY_LIST_EMPTY,
  RULES_PLACEHOLDER,
  SCOPE_LABELS,
  toolStatus,
} from "./core/settings-copy";
import type { DesktopOs, SettingCopy, VideoTool } from "./core/settings-copy";
import { conversionAvailable, ffmpegPath, packageManagers, runInstall, ytdlpPath } from "./convert";
import { installPlan, toolList } from "./core/tool-install";
import type { InstallPlan } from "./core/tool-install";
import { GokoView, VIEW_TYPE_GRID } from "./view";
import type GokoPlugin from "./main";
import { GRID_COLORS, isHexColor } from "./core/spaces";
import {
  COLORED_STATUSES,
  DEFAULT_ITEM_ICON_COLORS,
  DEFAULT_STATUS_COLORS,
  ITEM_ICON_COLOR_MODE_LABELS,
  ITEM_ICON_KINDS,
  STATUS_COLOR_MODE_LABELS,
  normalizeItemIconColors,
  normalizeStatusColors,
  resolveItemIconColor,
  resolveStatusStyle,
} from "./core/status-colors";
import type { ColoredStatus, StatusColorChoice } from "./core/status-colors";
import type { ItemKindCode } from "./core/reading";

/** How the effort levels read in the pane. Keys are what `claude --effort` takes. */
const EFFORT_LABELS: Record<Effort, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra high",
  max: "Max",
};

/** A definition's words, from the one place every setting's copy is kept. */
function words(
  copy: SettingCopy,
  extra?: string
): { name: string; desc?: string | DocumentFragment; aliases: string[] } {
  return { name: withAppName(copy.name), desc: describe(copy, extra), aliases: copy.aliases };
}

/**
 * The sentence a row adds where the program behind it cannot run, and nothing
 * where it can. See NEEDS_COMPUTER.
 */
function needsComputer(sentence: string): string | undefined {
  return Platform.isMobile ? sentence : undefined;
}

/**
 * A row's description as the tab shows it. Each labelled line gets a line
 * of its own, its label in the body colour, so the difference between on
 * and off, or between two choices, reads at a glance.
 */
function describe(copy: SettingCopy, extra?: string): string | DocumentFragment | undefined {
  const lines = copy.lines ?? [];
  const desc = copy.desc && withAppName(copy.desc);
  if (lines.length === 0) {
    if (!extra) return desc;
    return desc ? `${desc} ${extra}` : extra;
  }
  return createFragment((fragment) => {
    if (desc) fragment.createDiv({ cls: "goko-setting-lead", text: desc });
    for (const line of lines) {
      const row = fragment.createDiv({ cls: "goko-setting-line" });
      row.createSpan({ cls: "goko-setting-line-label", text: `${line.label}:` });
      row.appendText(` ${withAppName(line.text)}`);
    }
    if (extra) fragment.createDiv({ cls: "goko-setting-needs", text: extra });
  });
}

/** Which install line a missing tool's status offers. */
function desktopOs(): DesktopOs {
  if (Platform.isWin) return "windows";
  if (Platform.isMacOS) return "macos";
  return "linux";
}

/**
 * Type-ahead over the property names already in the vault.
 *
 * Obsidian's own suggester rather than a <datalist>: that is drawn by Chromium
 * and takes no styling at all, so it lands on the settings pane as a black box
 * in a bold serif stack, matching neither the theme nor anything else on the
 * page. This renders in the same popover the file and folder suggesters use.
 */
class PropertySuggest extends AbstractInputSuggest<string> {
  constructor(
    app: App,
    input: HTMLInputElement,
    private options: string[],
    private pick: (key: string) => void
  ) {
    super(app, input);
  }

  protected getSuggestions(query: string): string[] {
    const wanted = query.trim().toLowerCase();
    if (!wanted) return this.options;
    return this.options.filter((key) => key.toLowerCase().includes(wanted));
  }

  renderSuggestion(value: string, el: HTMLElement): void {
    el.setText(value);
  }

  selectSuggestion(value: string): void {
    this.setValue(value);
    this.close();
    this.pick(value);
  }
}

function countOfVideos({ paths, bytes }: Sweepable): string {
  return `${paths.length} ${paths.length === 1 ? "video" : "videos"}, ${humanBytes(bytes)}`;
}

export class GokoSettingTab extends PluginSettingTab {
  /**
   * The button rows still at work. Each button is off until its run ends,
   * so a second press on a slow one does not start the same pass over every
   * clipping twice.
   */
  private running = new Set<string>();

  /** Each button row's button as last drawn, to switch off and on again. */
  private buttons = new Map<string, ButtonComponent>();

  constructor(app: App, private plugin: GokoPlugin) {
    super(app, plugin);
  }

  /** Saves, repaints any open wall so card properties update without a reload. */
  private async commitCardProperties(properties: string[]): Promise<void> {
    this.plugin.settings.cardProperties = properties;
    await this.plugin.saveSettings();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
      if (leaf.view instanceof GokoView) leaf.view.refresh();
    }
    this.update();
  }

  /** Applies updated status color CSS variables to every open Library view immediately. */
  private applyStatusColorsToOpenViews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
      if (leaf.view instanceof GokoView) leaf.view.applyStatusColors();
    }
  }

  /** Renders the 5-row per-status color swatch picker when statusColorMode is "custom". */
  private paintStatusColorsPicker(setting: Setting): () => void {
    const host = setting.settingEl.createDiv({ cls: "hub-status-colors-panel" });
    const render = (): void => {
      host.empty();
      const colors = normalizeStatusColors(this.plugin.settings.statusColors);

      const pick = (status: ColoredStatus, choice: StatusColorChoice): void => {
        this.plugin.settings.statusColors = { ...colors, [status]: choice };
        void this.plugin.saveSettings();
        this.applyStatusColorsToOpenViews();
        render();
      };

      for (const { id, label } of COLORED_STATUSES) {
        const current = colors[id];
        const resolved = resolveStatusStyle(id, "custom", colors);
        const row = host.createDiv({ cls: "hub-sc-row" });

        const preview = row.createSpan({ cls: "hub-sc-preview", text: label });
        preview.style.color = resolved.fg;
        preview.style.background = resolved.bg;
        preview.style.borderColor = resolved.border;

        const swatches = row.createDiv({ cls: "hub-sc-swatches" });

        // Gray swatch
        const grayBtn = swatches.createEl("button", {
          cls: `hub-sc-swatch is-gray${current === "gray" ? " is-selected" : ""}`,
          attr: { type: "button", title: "Gray" },
        });
        grayBtn.onclick = () => pick(id, "gray");

        // Obsidian accent swatch
        const accentBtn = swatches.createEl("button", {
          cls: `hub-sc-swatch is-accent${current === "accent" ? " is-selected" : ""}`,
          attr: { type: "button", title: "Obsidian accent" },
        });
        accentBtn.onclick = () => pick(id, "accent");

        // Theme palette swatches
        for (const c of GRID_COLORS) {
          const title = c.charAt(0).toUpperCase() + c.slice(1);
          const btn = swatches.createEl("button", {
            cls: `hub-sc-swatch${current === c ? " is-selected" : ""}`,
            attr: { type: "button", title },
          });
          btn.style.backgroundColor = `var(--color-${c})`;
          btn.onclick = () => pick(id, c);
        }

        // Custom hex color picker
        const isCustom = isHexColor(current);
        const customLabel = swatches.createEl("label", {
          cls: `hub-sc-swatch is-custom${isCustom ? " is-selected" : ""}`,
          attr: { title: isCustom ? current.toUpperCase() : "Custom color" },
        });
        if (isCustom) {
          customLabel.style.backgroundColor = current;
        } else {
          setIcon(customLabel, "pipette");
        }
        const colorInput = customLabel.createEl("input", {
          type: "color",
          cls: "hub-cat-color-native",
        });
        colorInput.value = isCustom ? current : "#d97706";
        colorInput.oninput = () => {
          const hex = colorInput.value.toLowerCase();
          if (isHexColor(hex)) {
            this.plugin.settings.statusColors = { ...colors, [id]: hex };
            customLabel.addClass("is-selected");
            customLabel.style.backgroundColor = hex;
            customLabel.querySelector("svg")?.remove();
            const live = resolveStatusStyle(id, "custom", this.plugin.settings.statusColors);
            preview.style.color = live.fg;
            preview.style.background = live.bg;
            preview.style.borderColor = live.border;
            this.applyStatusColorsToOpenViews();
          }
        };
        colorInput.onchange = () => {
          void this.plugin.saveSettings();
          render();
        };
      }

      const foot = host.createDiv({ cls: "hub-sc-foot" });
      const resetBtn = foot.createEl("button", {
        cls: "hub-sc-reset",
        text: "Reset defaults",
        attr: { type: "button" },
      });
      resetBtn.onclick = () => {
        this.plugin.settings.statusColors = { ...DEFAULT_STATUS_COLORS };
        void this.plugin.saveSettings();
        this.applyStatusColorsToOpenViews();
        render();
      };
    };

    render();
    return () => host.remove();
  }

  /** Renders the 7-row per-type item icon color swatch picker when itemIconColorMode is "custom". */
  private paintItemIconColorsPicker(setting: Setting): () => void {
    const host = setting.settingEl.createDiv({ cls: "hub-status-colors-panel" });
    const render = (): void => {
      host.empty();
      const colors = normalizeItemIconColors(this.plugin.settings.itemIconColors);

      const pick = (kind: ItemKindCode, choice: StatusColorChoice): void => {
        this.plugin.settings.itemIconColors = { ...colors, [kind]: choice };
        void this.plugin.saveSettings();
        this.applyStatusColorsToOpenViews();
        render();
      };

      for (const { id, label, icon } of ITEM_ICON_KINDS) {
        const current = colors[id];
        const cssColor = resolveItemIconColor(id, "custom", colors);
        const row = host.createDiv({ cls: "hub-sc-row" });

        const preview = row.createDiv({ cls: "hub-sc-kind-preview" });
        const iconSpan = preview.createSpan({ cls: "hub-sc-kind-icon" });
        setIcon(iconSpan, icon);
        iconSpan.style.color = cssColor;
        preview.createSpan({ cls: "hub-sc-kind-label", text: label });

        const swatches = row.createDiv({ cls: "hub-sc-swatches" });

        const grayBtn = swatches.createEl("button", {
          cls: `hub-sc-swatch is-gray${current === "gray" ? " is-selected" : ""}`,
          attr: { type: "button", title: "Gray" },
        });
        grayBtn.onclick = () => pick(id, "gray");

        const accentBtn = swatches.createEl("button", {
          cls: `hub-sc-swatch is-accent${current === "accent" ? " is-selected" : ""}`,
          attr: { type: "button", title: "Obsidian accent" },
        });
        accentBtn.onclick = () => pick(id, "accent");

        for (const c of GRID_COLORS) {
          const title = c.charAt(0).toUpperCase() + c.slice(1);
          const btn = swatches.createEl("button", {
            cls: `hub-sc-swatch${current === c ? " is-selected" : ""}`,
            attr: { type: "button", title },
          });
          btn.style.backgroundColor = `var(--color-${c})`;
          btn.onclick = () => pick(id, c);
        }

        const isCustom = isHexColor(current);
        const customLabel = swatches.createEl("label", {
          cls: `hub-sc-swatch is-custom${isCustom ? " is-selected" : ""}`,
          attr: { title: isCustom ? current.toUpperCase() : "Custom color" },
        });
        if (isCustom) {
          customLabel.style.backgroundColor = current;
        } else {
          setIcon(customLabel, "pipette");
        }
        const colorInput = customLabel.createEl("input", {
          type: "color",
          cls: "hub-cat-color-native",
        });
        colorInput.value = isCustom ? current : "#8b5cf6";
        colorInput.oninput = () => {
          const hex = colorInput.value.toLowerCase();
          if (isHexColor(hex)) {
            this.plugin.settings.itemIconColors = { ...colors, [id]: hex };
            customLabel.addClass("is-selected");
            customLabel.style.backgroundColor = hex;
            customLabel.querySelector("svg")?.remove();
            iconSpan.style.color = hex;
            this.applyStatusColorsToOpenViews();
          }
        };
        colorInput.onchange = () => {
          void this.plugin.saveSettings();
          render();
        };
      }

      const foot = host.createDiv({ cls: "hub-sc-foot" });
      const resetBtn = foot.createEl("button", {
        cls: "hub-sc-reset",
        text: "Reset defaults",
        attr: { type: "button" },
      });
      resetBtn.onclick = () => {
        this.plugin.settings.itemIconColors = { ...DEFAULT_ITEM_ICON_COLORS };
        void this.plugin.saveSettings();
        this.applyStatusColorsToOpenViews();
        render();
      };
    };

    render();
    return () => host.remove();
  }

  /** Runs a button row's work once at a time, with its button off meanwhile. */
  private async runAction(id: string, work: () => Promise<void>): Promise<void> {
    if (this.running.has(id)) return;
    this.running.add(id);
    this.buttons.get(id)?.setDisabled(true);
    try {
      await work();
    } finally {
      this.running.delete(id);
      this.buttons.get(id)?.setDisabled(false);
    }
  }

  /**
   * A row that does something, drawn the way Obsidian's own settings draw
   * one: the name and description on the left and a button at the end. Not
   * the API's action row, which turns the whole row into a link and reads
   * as text rather than as something to press.
   */
  private buttonRow(
    copy: SettingCopy & { button: string },
    icon: IconName,
    id: string,
    work: () => Promise<void>
  ): SettingDefinition {
    return {
      ...words(copy),
      render: (setting) => {
        setting.addButton((button) => {
          button.setClass("goko-setting-button").onClick(() => void this.runAction(id, work));
          setIcon(button.buttonEl.createSpan({ cls: "goko-setting-button-glyph" }), icon);
          button.buttonEl.createSpan({ text: copy.button });
          // Drawn again mid-run, the new button starts off as well.
          button.setDisabled(this.running.has(id));
          this.buttons.set(id, button);
        });
      },
    };
  }

  /** Says how much the videos take, so the button is worth pressing or not. */
  private deleteVideosRow(): SettingDefinition {
    const found = this.plugin.videosOf();
    const row = this.buttonRow(
      { ...COPY.deleteVideos, desc: `${countOfVideos(found)}. ${COPY.deleteVideos.desc}` },
      "trash-2",
      "delete-videos",
      () => {
        this.plugin.confirmDeleteVideos(undefined, () => this.update());
        return Promise.resolve();
      }
    );
    return { ...row, visible: () => found.paths.length > 0 };
  }

  /**
   * The same pass the command runs. A rule can bring a property the filter
   * menu did not offer yet, and applying them adds it there, so the tab is
   * redrawn when the list below has changed under it.
   */
  private async applyRules(): Promise<void> {
    const before = this.plugin.settings.filterProperties.join("\n");
    await this.plugin.applyDomainRules();
    if (this.plugin.settings.filterProperties.join("\n") !== before) this.update();
  }

  /**
   * Says which rule lines could not be read, under the box, as they are typed.
   *
   * Errors are shown and never block saving: a rule half-typed is a rule
   * half-typed, and refusing to keep the text until it parses would lose the
   * other lines with it.
   */
  private paintRuleErrors(host: HTMLElement, text: string): void {
    host.querySelector(".goko-rules-errors")?.remove();
    const { errors } = parseRules(text);
    if (errors.length === 0) return;
    const list = host.createDiv({ cls: "goko-rules-errors" });
    for (const error of errors) {
      list.createDiv({ text: `Line ${error.line}: ${error.reason} — "${error.text}"` });
    }
  }

  /**
   * A tool row's description: what the tool is for, then where it was found
   * or what is missing without it. Worked out whenever the tab is drawn, so
   * a tool installed while Obsidian was open shows up the next time the tab
   * is opened.
   */
  private toolDesc(tool: VideoTool, desc: string): DocumentFragment {
    return createFragment((fragment) => {
      fragment.appendText(desc);
      const status = fragment.createDiv({ cls: "goko-tool-status", attr: { "data-tool": tool } });
      this.paintToolStatus(status, tool);
    });
  }

  private paintToolStatus(el: HTMLElement, tool: VideoTool): void {
    const settings = this.plugin.settings;
    const override = tool === "yt-dlp" ? settings.ytdlpPath : settings.ffmpegPath;
    const found = tool === "yt-dlp" ? ytdlpPath() : ffmpegPath();
    const status = toolStatus(tool, desktopOs(), override, found);
    el.empty();
    el.toggleClass("is-missing", !status.found);
    el.createDiv({ text: withAppName(status.text) });
    if (status.install) {
      const line = el.createDiv({ text: `${INSTALL_LABEL} ` });
      line.createEl("code", { text: status.install });
    }
  }

  /** What Install would do right now, or null when nothing is missing or there is no manager. */
  private installPlanNow(): InstallPlan | null {
    const missing: VideoTool[] = [];
    if (!ytdlpPath()) missing.push("yt-dlp");
    if (!ffmpegPath()) missing.push("ffmpeg");
    return installPlan(desktopOs(), missing, packageManagers());
  }

  /**
   * Runs the plan, announced at both ends because it takes minutes and runs
   * where nobody can watch it. Then the tab is drawn again, so the status
   * lines say where the tools now are and the button goes once nothing is
   * missing.
   */
  private async installTools(): Promise<void> {
    const plan = this.installPlanNow();
    if (!plan) return;
    const what = toolList(plan.tools);
    const working = new Notice(`${appName()}: installing ${what} with ${plan.manager}\u2026`, 0);
    const result = await runInstall(plan);
    working.hide();
    if (result.ok) new Notice(`${appName()}: ${what} installed`);
    else {
      new Notice(
        `${appName()}: ${plan.manager} could not install ${what} (${result.detail}). The command under each tool does the same in a terminal.`,
        12000
      );
    }
    this.update();
    this.repaintToolStatus();
  }

  /** Every status line on the page, again, after a path was typed. */
  private repaintToolStatus(): void {
    this.containerEl.querySelectorAll<HTMLElement>(".goko-tool-status").forEach((el) => {
      const tool = el.getAttribute("data-tool");
      if (tool === "yt-dlp" || tool === "ffmpeg") this.paintToolStatus(el, tool);
    });
  }

  /**
   * A list of property names as chips, with a type-ahead to add one. Shared
   * by the filter list and the card list, which are the same control over
   * two settings. The row's name and description come from its definition;
   * this draws what goes under them, and returns what takes it away again.
   *
   * The taking away is not optional. A redraw of the tab keeps each row's
   * element and draws into it again, clearing only what the row itself
   * owns, so without it every redraw would add a second list under the
   * first.
   */
  private paintPropertyList(
    containerEl: HTMLElement,
    spec: {
      enabled: string[];
      empty: string;
      commit: (keys: string[]) => Promise<void>;
    }
  ): () => void {
    const enabled = spec.enabled;
    const body = containerEl.createDiv({ cls: "goko-props-body" });

    // Chips rather than a settings row each. One row per property put a
    // full-height card on screen for every key in the vault, which is a wall
    // of thirteen cards to express a list of two words.
    const chips = body.createDiv({ cls: "goko-props" });
    for (const key of enabled) {
      const chip = chips.createSpan({ cls: "goko-prop" });
      chip.createSpan({ text: facetLabel(key) });
      const remove = chip.createEl("button", { cls: "goko-prop-remove", text: "×" });
      remove.setAttribute("aria-label", `Remove ${facetLabel(key)}`);
      remove.onclick = () => void spec.commit(enabled.filter((k) => k !== key));
    }
    if (enabled.length === 0) {
      chips.createSpan({ cls: "goko-props-empty", text: spec.empty });
    }

    // Suggested first, so type-ahead puts the properties worth filtering by at
    // the top of the list. The counts behind that ranking are not shown: they
    // are how the order is decided, not something to read.
    const available = surveyProperties(this.plugin.index.records())
      .filter((stat) => !enabled.includes(stat.key))
      .map((stat) => stat.key);

    // Set while the text control is built, so the Add button beside it can
    // commit the same value the Enter key does.
    let addTyped: (() => void) | null = null;

    new Setting(body)
      .setName(COPY.addProperty.name)
      .setDesc(COPY.addProperty.desc)
      .addText((text) => {
        text.setPlaceholder("Property name");

        // One shot: commit re-renders the tab and rebuilds these closures, so
        // a suggester pick and the Enter key both landing would otherwise add
        // against a list that is already stale.
        let done = false;
        const add = (key: string): void => {
          const name = key.trim();
          if (done || !name || enabled.includes(name)) return;
          done = true;
          void spec.commit([...enabled, name]);
        };

        new PropertySuggest(this.app, text.inputEl, available, add);

        text.inputEl.onkeydown = (event: KeyboardEvent) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          add(text.getValue());
        };
        addTyped = () => add(text.getValue());
      })
      .addButton((button) => button.setButtonText("Add").onClick(() => addTyped?.()));

    return () => body.remove();
  }

  /**
   * The whole tab, declaratively, so every setting is reachable from
   * Obsidian's settings search. One page, in groups, with every word taken
   * from core/settings-copy.ts. Values flow through getControlValue and
   * setControlValue below, which is where the byte-to-megabyte translation
   * and the folder-change side effects live.
   */
  getSettingDefinitions(): SettingDefinitionItem[] {
    const settings = this.plugin.settings;
    // Asked once per drawing, and not at all on a phone: asking means loading
    // child_process, which a phone does not have and which Obsidian's mobile
    // emulation answers with a notice every time it is tried.
    const toolsHere = !Platform.isMobile && conversionAvailable();
    return [
      {
        type: "group",
        heading: appName(),
        items: [
          {
            name: "Default view",
            desc: `Open ${appName()} in a compact table or visual wall.`,
            control: {
              type: "dropdown",
              key: "viewMode",
              options: { table: "Compact table", wall: "Visual wall" },
            },
          },
          {
            name: "Boring name",
            desc: "Call it Library instead of Larprary. The command palette and the ribbon follow after a restart.",
            control: { type: "toggle", key: "boringName" },
          },
          {
            name: `Open ${appName()} when Obsidian starts`,
            desc: "Shows it first, in front of the note you had open last.",
            control: {
              type: "dropdown",
              key: "openAtStart",
              options: { never: "Never", mobile: "On phones and tablets", always: "On every device" },
            },
          },
          {
            name: "Open web links in Obsidian Web Viewer",
            desc: "Read saved links inside Obsidian (with Reader Mode) on desktop instead of launching an external browser.",
            control: { type: "toggle", key: "openWebInViewer" },
          },
          {
            name: "Detailed progress",
            desc: "Show percentage and status text alongside progress bars. Off by default so only the bar is shown.",
            control: { type: "toggle", key: "showDetailedProgress" },
          },
          {
            name: "Status filters",
            desc: "Show the All, Unread, Reading, Seen, Done and Reference buttons above the table and the wall.",
            control: { type: "toggle", key: "showStatusFilters" },
          },
          {
            name: "Status colors",
            desc: "Color scheme for status pills and progress bars in the table and the details.",
            control: {
              type: "dropdown",
              key: "statusColorMode",
              options: STATUS_COLOR_MODE_LABELS,
            },
          },
          {
            name: "Per-status colors",
            desc: "Pick any color for each status (applies to status badges and progress bars).",
            visible: () => (settings.statusColorMode ?? "custom") === "custom",
            render: (setting) => {
              setting.settingEl.addClass("hub-status-colors-setting");
              return this.paintStatusColorsPicker(setting);
            },
          },
          {
            name: "Item icon colors",
            desc: "Color scheme for item type icons (web links, videos, social posts, PDFs, EPUBs, images, notes).",
            control: {
              type: "dropdown",
              key: "itemIconColorMode",
              options: ITEM_ICON_COLOR_MODE_LABELS,
            },
          },
          {
            name: "Per-type icon colors",
            desc: "Pick any color for each item type icon shown in Table and From vault.",
            visible: () => (settings.itemIconColorMode ?? "gray") === "custom",
            render: (setting) => {
              setting.settingEl.addClass("hub-status-colors-setting");
              return this.paintItemIconColorsPicker(setting);
            },
          },
          {
            name: "Quote export format",
            desc: "Markdown syntax used when copying or exporting quotes and notes.",
            control: {
              type: "dropdown",
              key: "annotationExportStyle",
              options: {
                blockquote: "Blockquotes (> )",
                callout: "Obsidian callouts (> [!quote])",
              },
            },
          },
          {
            name: "Title on hover",
            desc: "Show an item's title when hovering over its card on the wall.",
            control: { type: "toggle", key: "wallShowTitle" },
          },
          {
            name: "Tags on hover",
            desc: "Show an item's tags when hovering over its card on the wall.",
            control: { type: "toggle", key: "wallShowTags" },
          },
          {
            name: "Category badge",
            desc: "Show an item's category on its card on the wall.",
            control: { type: "toggle", key: "wallShowCategory" },
          },
          {
            name: "Group subcategories",
            desc: "Show each subcategory as one card on the wall. Turn off to show its items on the category's wall instead.",
            control: { type: "toggle", key: "wallGroupSubfolders" },
          },
          {
            name: "Websites with Reader Mode (opt-in)",
            desc: "Off by default. Add one domain per line (or right-click any link -> Always use Reader Mode) to auto-enable Reader Mode only on sites you trust.",
            control: {
              type: "textarea",
              key: "readerModeDomainsText",
              placeholder: "karl.blog\npaulgraham.com",
            },
          },
          {
            name: "Folders to scan for From vault",
            desc: "One vault folder path per line (for example: Daily or Reading/Notes). Leave blank to scan the entire vault outside your clippings folder.",
            control: {
              type: "textarea",
              key: "noteLinkFoldersText",
              placeholder: "Daily\nInbox/Reading",
            },
          },
        ],
      },
      {
        type: "group",
        heading: HEADINGS.clippings,
        items: [
          {
            ...words(COPY.clippingsFolder),
            control: { type: "folder", key: "clippingsFolder", defaultValue: "Clippings" },
          },
          {
            ...words(COPY.attachmentFolder),
            control: {
              type: "folder",
              key: "attachmentFolder",
              defaultValue: "Attachments/Clippings",
            },
          },
          {
            ...words(COPY.scanFraming),
            control: {
              type: "dropdown",
              key: "scanFraming",
              defaultValue: "first",
              options: { first: "First screen", page: "Full page" },
            },
          },
          {
            ...words(COPY.sharedClipTarget),
            control: {
              type: "dropdown",
              key: "sharedClipTarget",
              options: {
                "last-opened": "Last opened category",
                home: `${settings.homeGridName} (home)`,
                ask: "Ask each time",
              },
            },
          },
          {
            ...words(COPY.watchClippings),
            control: { type: "toggle", key: "watchClippings" },
          },
          this.buttonRow(
            {
              name: "Obsidian Web Clipper template",
              desc: `Point Obsidian Web Clipper's Note location to "${settings.clippingsFolder}" to send clips straight to ${settings.homeGridName}. Export the ${settings.homeGridName} template here, or right-click any category in the sidebar for a category-specific template.`,
              button: `Export ${settings.homeGridName} template`,
              aliases: ["web clipper", "browser extension", "template", "clipper"],
            },
            "scissors",
            "web-clipper",
            async () => {
              this.plugin.exportWebClipperTemplate();
            }
          ),
          this.buttonRow(COPY.rescan, "refresh-cw", "rescan", async () => {
            await this.plugin.index.rebuild();
            new Notice(`${appName()}: rescanned`);
          }),
        ],
      },
      {
        type: "group",
        heading: HEADINGS.wall,
        items: [
          {
            ...words(COPY.autoplayVideo),
            control: { type: "dropdown", key: "autoplayVideo", options: PLAY_LABELS },
          },
          {
            ...words(COPY.openVideosMuted),
            control: { type: "toggle", key: "openVideosMuted" },
          },
          {
            ...words(COPY.gridsFollowFolders),
            control: { type: "toggle", key: "gridsFollowFolders" },
          },
          {
            // Only while the switch is on: with it off there are no grid
            // folders to move anything into.
            ...this.buttonRow(COPY.migrate, "folder-input", "migrate", () => this.plugin.migratePlacement()),
            visible: () => settings.gridsFollowFolders,
          },
          {
            ...words(COPY.gridLookScope),
            control: {
              type: "dropdown",
              key: "gridLookScope",
              options: SCOPE_LABELS,
            },
          },
        ],
      },
      {
        type: "group",
        heading: HEADINGS.downloads,
        items: [
          {
            ...words(COPY.archiveOnCreate),
            control: { type: "toggle", key: "archiveOnCreate" },
          },
          {
            ...words(COPY.downloadVideos, needsComputer(NEEDS_COMPUTER.downloadVideos)),
            control: { type: "toggle", key: "downloadVideos" },
          },
          this.deleteVideosRow(),
          {
            ...words(COPY.maxSizeMb),
            control: { type: "number", key: "maxSizeMb", validate: numberCheck("maxSizeMb") },
          },
          {
            ...words(COPY.youtubeVideoMinutes, needsComputer(NEEDS_COMPUTER.youtubeVideoMinutes)),
            visible: () => settings.downloadVideos,
            control: {
              type: "number",
              key: "youtubeVideoMinutes",
              validate: numberCheck("youtubeVideoMinutes"),
            },
          },
          {
            ...words(COPY.useResolvers),
            control: { type: "toggle", key: "useResolvers" },
          },
        ],
      },
      {
        type: "group",
        heading: HEADINGS.tools,
        items: [
          {
            ...words(COPY.ytdlpPath),
            desc: toolsHere ? this.toolDesc("yt-dlp", COPY.ytdlpPath.desc) : COPY.ytdlpPath.desc,
            visible: toolsHere,
            control: { type: "text", key: "ytdlpPath" },
          },
          {
            ...words(COPY.ffmpegPath),
            desc: toolsHere ? this.toolDesc("ffmpeg", COPY.ffmpegPath.desc) : COPY.ffmpegPath.desc,
            visible: toolsHere,
            control: { type: "text", key: "ffmpegPath" },
          },
          {
            // Only while something is missing and this computer's own package
            // manager is there to fetch it; otherwise the status lines above
            // carry the command to run by hand.
            ...this.buttonRow(COPY.installTools, "download", "install-tools", () => this.installTools()),
            visible: () => toolsHere && this.installPlanNow() !== null,
          },
          {
            // In place of the two paths on a device that cannot run either,
            // where a path field would only invite typing one in.
            ...words(COPY.toolsElsewhere),
            visible: !toolsHere,
          },
          {
            ...words(COPY.thumbnailWidth),
            control: {
              type: "number",
              key: "thumbnailWidth",
              validate: numberCheck("thumbnailWidth"),
            },
          },
        ],
      },
      {
        type: "group",
        heading: HEADINGS.properties,
        items: [
          {
            ...words(COPY.allowEditingTags),
            control: { type: "toggle", key: "allowEditingTags" },
          },
          {
            ...words(COPY.cardProperties),
            render: (setting) => {
              setting.settingEl.addClass("goko-props-setting");
              return this.paintPropertyList(setting.settingEl, {
                enabled: settings.cardProperties,
                empty: PROPERTY_LIST_EMPTY.card,
                commit: (keys) => this.commitCardProperties(keys),
              });
            },
          },
        ],
      },
      {
        type: "group",
        heading: HEADINGS.rules,
        items: [
          {
            ...words(COPY.domainRules),
            render: (setting) => {
              setting.settingEl.addClass("goko-rules-setting");
              setting.addTextArea((area) => {
                area.setPlaceholder(RULES_PLACEHOLDER);
                area.setValue(settings.domainRules);
                area.inputEl.rows = 8;
                area.inputEl.spellcheck = false;
                area.inputEl.addClass("goko-rules-input");
                area.onChange((value) => {
                  settings.domainRules = value;
                  void this.plugin.saveSettings();
                  this.paintRuleErrors(setting.settingEl, value);
                });
              });
              this.paintRuleErrors(setting.settingEl, settings.domainRules);
            },
          },
          this.buttonRow(COPY.applyRules, "list-checks", "rules", () => this.applyRules()),
        ],
      },
      {
        type: "group",
        heading: HEADINGS.ai,
        items: this.aiItems(),
      },
      {
        type: "group",
        heading: HEADINGS.help,
        items: [
          this.buttonRow(COPY.openGuide, "book-open", "guide", () => this.plugin.openGuide()),
          words(COPY.privacy),
        ],
      },
    ];
  }

  /**
   * The AI group, which changes shape with the provider: none shows only the
   * choice, an HTTP provider wants a key and a model name, Claude Code wants
   * a model alias, an effort and maybe a path. Every row is defined and the
   * ones that do not apply are hidden; choosing a provider or a model redraws
   * the tab, because the descriptions and the model field's value change
   * with them.
   */
  private aiItems(): SettingDefinition[] {
    const settings = this.plugin.settings;
    const none = (): boolean => settings.aiProvider === "";
    const picked = (): boolean => !none();
    const cli = (): boolean => settings.aiProvider === "claude-cli";
    const http = (): boolean => picked() && !cli();
    const alias = (): boolean => settings.aiModel in CLI_MODELS;

    const providers: Record<string, string> = { "": "None", openai: "OpenAI", anthropic: "Anthropic" };
    // Claude Code is a program on this machine; a phone has neither it nor a
    // way to run one. Still listed when it is already chosen, so the pane
    // shows the truth rather than the first option.
    if (Platform.isDesktopApp || cli()) providers["claude-cli"] = "Claude Code (local CLI)";

    const provider: SettingDefinition = {
      ...words(
        none() ? COPY.providerNone : cli() ? COPY.providerCli : COPY.provider,
        cli() ? needsComputer(NEEDS_COMPUTER.providerCli) : undefined
      ),
      render: (setting) => {
        setting.addDropdown((dropdown) =>
          dropdown
            .addOptions(providers)
            .setValue(settings.aiProvider)
            .onChange((value) => {
              const next: VisionProvider | "" =
                value === "openai" || value === "anthropic" || value === "claude-cli" ? value : "";
              settings.aiProvider = next;
              // None keeps the model it had, for the provider coming back.
              if (next) settings.aiModel = modelAfterSwitch(settings.aiModel, next);
              void this.plugin.saveSettings();
              this.update();
            })
        );
      },
    };

    const apiKey: SettingDefinition = {
      ...words(COPY.apiKey),
      visible: http,
      // Obsidian's own keychain picker: the key is chosen or added there and
      // only its name is kept here. See aiKeySecret.
      render: (setting) => {
        setting.addComponent((el) =>
          new SecretComponent(this.app, el).setValue(settings.aiKeySecret).onChange((value) => {
            settings.aiKeySecret = value;
            void this.plugin.saveSettings();
          })
        );
      },
    };

    const modelName: SettingDefinition = {
      ...words(COPY.model),
      visible: http,
      control: { type: "text", key: "aiModel" },
    };

    // An alias stands for the latest of that model; anything else is a full
    // id typed by hand, shown in its own field.
    const cliModel: SettingDefinition = {
      ...words(COPY.cliModel),
      visible: cli,
      render: (setting) => {
        setting.addDropdown((dropdown) =>
          dropdown
            .addOptions({ ...CLI_MODELS, custom: "Custom…" })
            .setValue(alias() ? settings.aiModel : "custom")
            .onChange((value) => {
              // Leaving an alias for Custom starts blank: the alias was
              // never a name to edit.
              settings.aiModel = value === "custom" ? (alias() ? "" : settings.aiModel) : value;
              void this.plugin.saveSettings();
              this.update();
            })
        );
      },
    };
    const cliModelId: SettingDefinition = {
      ...words(COPY.cliModelId),
      visible: () => cli() && !alias(),
      render: (setting) => {
        setting.addText((text) => {
          text.setPlaceholder("claude-sonnet-5").setValue(settings.aiModel);
          text.onChange((value) => {
            settings.aiModel = value.trim();
            void this.plugin.saveSettings();
          });
        });
      },
    };

    const effort: SettingDefinition = {
      ...words(COPY.effort),
      visible: cli,
      control: { type: "dropdown", key: "aiEffort", options: EFFORT_LABELS },
    };

    const concurrency: SettingDefinition = {
      ...words(COPY.concurrency),
      visible: picked,
      control: {
        type: "dropdown",
        key: "aiConcurrency",
        options: Object.fromEntries(
          Array.from({ length: MAX_CONCURRENCY }, (_, i) => [String(i + 1), String(i + 1)])
        ),
      },
    };

    const cliPath: SettingDefinition = {
      ...words(COPY.cliPath),
      visible: cli,
      control: { type: "text", key: "aiCliPath" },
    };

    const tagProperty: SettingDefinition = {
      ...words(COPY.tagProperty),
      visible: picked,
      control: { type: "text", key: "aiTagProperty" },
    };

    const auto: SettingDefinition = {
      ...words(cli() ? COPY.autoDescribeCli : COPY.autoDescribe),
      visible: picked,
      control: { type: "toggle", key: "aiAutoDescribe" },
    };

    // Only a desktop counts what arrived while it was closed (see
    // arrival-check.ts), so on a phone this row would decide nothing.
    const arrivals: SettingDefinition = {
      ...words(cli() ? COPY.arrivalsCli : COPY.arrivals),
      visible: () => Platform.isDesktopApp && picked(),
      control: { type: "dropdown", key: "aiArrivals", options: ARRIVAL_LABELS },
    };

    return [provider, apiKey, modelName, cliModel, cliModelId, effort, concurrency, cliPath, tagProperty, auto, arrivals];
  }

  getControlValue(key: string): unknown {
    if (key === "maxSizeMb") return Math.round(this.plugin.settings.maxBytes / 1048576);
    if (key === "autoplayVideo") return this.plugin.settings.autoplayVideo ? "view" : "hover";
    if (key === "aiConcurrency") return String(clampConcurrency(this.plugin.settings.aiConcurrency));
    if (key === "noteLinkFoldersText") return (this.plugin.settings.noteLinkFolders ?? []).join("\n");
    if (key === "readerModeDomainsText") return (this.plugin.settings.readerModeDomains ?? []).join("\n");
    return (this.plugin.settings as unknown as Record<string, unknown>)[key];
  }

  setControlValue(key: string, value: unknown): void | Promise<void> {
    const settings = this.plugin.settings;
    switch (key) {
      case "clippingsFolder": {
        settings.clippingsFolder = String(value).trim() || "Clippings";
        return this.plugin.saveSettings().then(() => this.plugin.index.rebuild());
      }
      case "noteLinkFoldersText": {
        settings.noteLinkFolders = String(value)
          .split(/\r?\n/)
          .map((line) => line.trim().replace(/^\/+|\/+$/g, ""))
          .filter(Boolean);
        return this.plugin.saveSettings().then(() => this.plugin.noteLinks.scanAll());
      }
      case "readerModeDomainsText": {
        settings.readerModeDomains = String(value)
          .split(/\r?\n/)
          .map((line) => line.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, ""))
          .filter(Boolean);
        break;
      }
      case "attachmentFolder": {
        settings.attachmentFolder = String(value).trim() || "Attachments/Clippings";
        break;
      }
      case "maxSizeMb": {
        const mb = Number(value);
        if (!NUMBER_LIMITS.maxSizeMb.ok(mb)) return;
        settings.maxBytes = Math.round(mb * 1048576);
        break;
      }
      case "youtubeVideoMinutes": {
        const minutes = Number(value);
        if (!NUMBER_LIMITS.youtubeVideoMinutes.ok(minutes)) return;
        settings.youtubeVideoMinutes = minutes;
        break;
      }
      case "aiConcurrency": {
        settings.aiConcurrency = clampConcurrency(value);
        break;
      }
      case "thumbnailWidth": {
        const width = Number(value);
        if (!NUMBER_LIMITS.thumbnailWidth.ok(width)) return;
        settings.thumbnailWidth = Math.round(width);
        break;
      }
      case "gridLookScope": {
        settings.gridLookScope = value === "grid" ? "grid" : "all";
        // Nothing is cleared on the way out. A grid keeps what it was given,
        // unread, and has it back if the switch comes back: the switch is not
        // a door you can only walk through once. Saving is what redraws the
        // open walls: density, tile tags, filter properties and autoplay.
        break;
      }
      case "autoplayVideo": {
        settings.autoplayVideo = value === "view" || value === true;
        // Only a video that is in the vault can play.
        if (settings.autoplayVideo) return this.plugin.setDownloadVideos(true).then(() => this.refreshDomState());
        break;
      }
      case "gridsFollowFolders": {
        // The row that moves notes into grid folders shows only while this
        // is on, so it appears and goes as the switch is flipped.
        settings.gridsFollowFolders = value === true;
        return this.plugin.saveSettings().then(() => this.refreshDomState());
      }
      case "downloadVideos": {
        return this.plugin.setDownloadVideos(value === true).then(() => this.refreshDomState());
      }
      case "statusColorMode": {
        settings.statusColorMode =
          value === "accent" || value === "gray" ? value : "custom";
        return this.plugin.saveSettings().then(() => {
          this.applyStatusColorsToOpenViews();
          this.update();
        });
      }
      case "itemIconColorMode": {
        settings.itemIconColorMode =
          value === "accent" || value === "custom" ? value : "gray";
        return this.plugin.saveSettings().then(() => {
          this.applyStatusColorsToOpenViews();
          this.update();
        });
      }
      case "boringName": {
        settings.boringName = value === true;
        useBoringName(settings.boringName);
        this.plugin.manifest.name = appName();
        return this.plugin.saveSettings().then(() => {
          for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
            if (leaf.view instanceof GokoView) leaf.view.refresh();
          }
          this.update();
        });
      }
      case "showDetailedProgress":
      case "showStatusFilters":
      case "wallShowTitle":
      case "wallShowTags":
      case "wallShowCategory":
      case "wallGroupSubfolders": {
        settings[key] = value === true;
        return this.plugin.saveSettings().then(() => {
          for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_GRID)) {
            if (leaf.view instanceof GokoView) {
              leaf.view.refreshTileProperties();
              leaf.view.refresh();
            }
          }
        });
      }
      case "ytdlpPath":
      case "ffmpegPath": {
        // Saving hands the path to the tool lookup, so the status line under
        // it is read again afterwards and follows the field as it is typed.
        settings[key] = String(value);
        return this.plugin.saveSettings().then(() => this.repaintToolStatus());
      }
      default:
        (settings as unknown as Record<string, unknown>)[key] = value;
    }
    return this.plugin.saveSettings();
  }
}

/** A number field's check, as the declarative control wants it: a message, or nothing. */
function numberCheck(key: keyof typeof NUMBER_LIMITS): (value: number) => string | undefined {
  const limit = NUMBER_LIMITS[key];
  return (value) => (limit.ok(value) ? undefined : limit.message);
}
