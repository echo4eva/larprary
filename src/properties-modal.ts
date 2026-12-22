import { Modal, setIcon } from "obsidian";
import type { App } from "obsidian";
import { chipLabel, detailRow } from "./card-meta";
import { NOTE_KEY } from "./core/scan";
import { knownSpelling, suggestValues, typedValues } from "./core/tag-suggest";
import type { KnownValue } from "./core/tag-suggest";
import type { TileModel } from "./core/tile";

export interface PropertySpec {
  key: string;
  label: string;
  /** Every value in use for this property, to suggest from. */
  known: KnownValue[];
}

export interface PropertiesModalResult {
  title?: string;
  source?: string;
  note?: string;
  /** For single-item edit: full replacement values per property key that changed. */
  replaced?: Record<string, string[]>;
  /** For multi-item edit: values to add and remove per property key without clobbering others. */
  delta?: Record<string, { add: string[]; remove: string[] }>;
}

/** Rows in the list under a value being typed: what fits above an iPad's keyboard. */
const MAX_SUGGESTIONS = 5;

/** A property's values, for one item or several. */
interface Values {
  spec: PropertySpec;
  /** What each item had when the window opened. */
  before: Array<ReadonlySet<string>>;
  add: Set<string>;
  remove: Set<string>;
}

/** Keeps the caret, and so the tablet's keyboard, where it is through a press. */
function keepsCaret(element: HTMLElement): void {
  element.addEventListener("mousedown", (e) => e.preventDefault());
}

/**
 * Edits the title, link and properties of one clipping, or the properties of
 * several, in the same rows and pills the details show them in.
 */
export class EditPropertiesModal extends Modal {
  private readonly single: boolean;
  private readonly values: Values[];
  /** Takes in what is typed in each field and not entered yet. */
  private readonly pending: Array<() => void> = [];

  constructor(
    app: App,
    private models: TileModel[],
    specs: PropertySpec[],
    private focusKey: string | null,
    private onSave: (result: PropertiesModalResult) => void | Promise<void>
  ) {
    super(app);
    this.single = models.length === 1;
    this.values = specs.map((spec) => ({
      spec,
      before: models.map((m) => new Set(m.record.properties[spec.key] ?? [])),
      add: new Set<string>(),
      remove: new Set<string>(),
    }));
  }

  onOpen(): void {
    const { contentEl, models } = this;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle(this.single ? "Edit properties" : `Edit properties of ${models.length} items`);

    const { record } = models[0];
    const source = (record.source ?? "").trim();
    const note = (record.properties[NOTE_KEY] ?? []).join(" ");
    let title: HTMLTextAreaElement | null = null;
    let link: HTMLInputElement | null = null;
    let noteBox: HTMLTextAreaElement | null = null;

    if (this.single) {
      title = this.textArea(contentEl, "goko-edit-title", "Title", record.title);
      // A title is one line in the note however many it wraps onto here.
      title.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) e.preventDefault();
      });

      link = detailRow(contentEl, "link", "Link", "source").createEl("input", {
        type: "url",
        cls: "goko-edit-text",
        attr: { placeholder: "https://…", "aria-label": "Link" },
      });
      link.value = source;
    }

    for (const values of this.values) this.paintValues(contentEl, values);

    // Notes have cards of their own now. One written before they did still shows.
    if (this.single && note) {
      const row = detailRow(contentEl, "sticky-note", "Note", "note");
      noteBox = this.textArea(row, "goko-edit-text", "Note", note);
    }

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    const cancel = footer.createEl("button", { text: "Cancel" });
    const save = footer.createEl("button", { cls: "mod-cta", text: "Save" });
    // Losing the caret folds the list away, which would move the button from
    // under the press.
    keepsCaret(cancel);
    keepsCaret(save);
    cancel.onclick = () => this.close();
    save.onclick = () => {
      for (const take of this.pending) take();
      const result: PropertiesModalResult = {};
      const newTitle = title?.value.replace(/\s+/g, " ").trim();
      if (newTitle && newTitle !== record.title) result.title = newTitle;
      if (link && link.value.trim() !== source) result.source = link.value.trim();
      if (noteBox && noteBox.value.trim() !== note) result.note = noteBox.value.trim();
      this.collectValues(result);
      this.close();
      if (Object.keys(result).length > 0) void this.onSave(result);
    };
  }

  onClose(): void {
    this.contentEl.empty();
  }

  /** Bare text that grows with what is in it. */
  private textArea(host: HTMLElement, cls: string, name: string, value: string): HTMLTextAreaElement {
    const area = host.createEl("textarea", {
      cls,
      attr: { rows: "1", placeholder: name, "aria-label": name },
    });
    area.value = value;
    const grow = (): void => {
      area.setCssStyles({ height: "auto" });
      area.setCssStyles({ height: `${area.scrollHeight}px` });
    };
    area.addEventListener("input", grow);
    area.win.requestAnimationFrame(grow);
    return area;
  }

  private collectValues(result: PropertiesModalResult): void {
    for (const { spec, before, add, remove } of this.values) {
      if (add.size === 0 && remove.size === 0) continue;
      if (this.single) {
        const kept = [...before[0]].filter((v) => !remove.has(v));
        (result.replaced ??= {})[spec.key] = [...kept, ...add];
      } else {
        (result.delta ??= {})[spec.key] = { add: [...add], remove: [...remove] };
      }
    }
  }

  /**
   * One property: a pill per value, then a plus that turns into the place to
   * type. Entering a value leaves the caret there for the next one, so a run of
   * tags is typed or picked without going back to the plus.
   */
  private paintValues(host: HTMLElement, values: Values): void {
    const { spec, before, add, remove } = values;
    const isTag = spec.key === "tags";
    const row = detailRow(host, isTag ? "tags" : "list", spec.label, isTag ? "tags" : "property");
    if (!isTag) row.createDiv({ cls: "goko-detail-label", text: spec.label });
    const chips = row.createDiv({ cls: "goko-edit-chips" });
    const list = row.createDiv({ cls: "goko-edit-list", attr: { role: "listbox" } });
    list.hide();

    const name = `Add ${spec.label.toLowerCase()}`;
    const plus = chips.createEl("button", {
      cls: "goko-detail-chip is-add",
      text: "+",
      attr: { type: "button", "aria-label": name },
    });
    const input = chips.createEl("input", {
      type: "text",
      cls: "goko-edit-input",
      attr: {
        "aria-label": name,
        autocapitalize: "off",
        autocomplete: "off",
        autocorrect: "off",
        spellcheck: "false",
        enterkeyhint: "enter",
      },
    });
    input.hide();

    /** How many of the items have it as things stand. */
    const held = (value: string): number =>
      add.has(value) ? before.length : remove.has(value) ? 0 : before.filter((b) => b.has(value)).length;
    const present = (): string[] =>
      [...new Set([...before.flatMap((b) => [...b]), ...add])].filter((v) => held(v) > 0);

    const give = (value: string): void => {
      remove.delete(value);
      if (!before.every((b) => b.has(value))) add.add(value);
    };
    const take = (value: string): void => {
      add.delete(value);
      if (before.some((b) => b.has(value))) remove.add(value);
    };

    const paintChips = (): void => {
      chips.querySelectorAll(".goko-edit-chip").forEach((chip) => chip.remove());
      for (const value of present()) {
        const count = held(value);
        const chip = createSpan({ cls: "goko-detail-chip goko-edit-chip" });
        if (count < before.length) {
          chip.addClass("is-partial");
          const all = chip.createEl("button", {
            cls: "goko-edit-all",
            attr: { type: "button", "aria-label": `Add ${value} to all` },
          });
          chipLabel(all, value);
          all.createSpan({ cls: "goko-edit-count", text: `${count} of ${before.length}` });
          keepsCaret(all);
          all.onclick = () => {
            give(value);
            paintChips();
            paintList();
          };
        } else {
          chipLabel(chip, value);
        }
        const x = chip.createEl("button", {
          cls: "goko-edit-x",
          attr: { type: "button", "aria-label": `Remove ${value}` },
        });
        setIcon(x, "x");
        keepsCaret(x);
        x.onclick = () => {
          take(value);
          paintChips();
          paintList();
        };
        chips.insertBefore(chip, plus);
      }
    };

    let picks: string[] = [];
    let active = 0;
    const mark = (): void => {
      Array.from(list.children).forEach((option, i) => {
        option.toggleClass("is-active", i === active);
        option.setAttribute("aria-selected", String(i === active));
      });
    };
    const paintList = (): void => {
      list.empty();
      picks = [];
      if (input.doc.activeElement !== input) {
        list.hide();
        return;
      }
      const [typed = ""] = typedValues(input.value, isTag);
      const everywhere = new Set(present().filter((v) => held(v) === before.length));
      const { options, create } = suggestValues(spec.known, everywhere, typed, MAX_SUGGESTIONS);
      const option = (value: string): HTMLElement => {
        const el = list.createDiv({ cls: "goko-edit-option", attr: { role: "option" } });
        picks.push(value);
        keepsCaret(el);
        el.onclick = () => enter([value]);
        return el;
      };
      for (const { value, count } of options) {
        const el = option(value);
        const text = el.createSpan({ cls: "goko-edit-option-text" });
        if (isTag) text.createSpan({ cls: "goko-edit-faint", text: "#" });
        text.appendText(value);
        el.createSpan({ cls: "goko-edit-faint", text: String(count) });
      }
      if (create) {
        const what = isTag ? "tag" : "value";
        option(create).createSpan({ cls: "goko-edit-option-text", text: `New ${what} “${create}”` });
      }
      // With nothing typed Enter picks nothing, so nothing is marked for it.
      active = typed ? 0 : -1;
      mark();
      list.toggle(picks.length > 0);
    };

    const enter = (entered: string[]): void => {
      for (const value of entered) give(value);
      input.value = "";
      paintChips();
      input.focus();
      paintList();
    };
    const enterTyped = (): void => {
      const typed = typedValues(input.value, isTag).map((v) => knownSpelling(spec.known, v));
      if (typed.length > 0) enter(typed);
    };

    const type = (): void => {
      plus.hide();
      input.show();
      input.focus();
    };
    plus.onclick = type;
    input.onfocus = paintList;
    // A moment later, so what was pressed is still where it was when it lands.
    input.onblur = () =>
      input.win.setTimeout(() => {
        if (input.doc.activeElement === input) return;
        list.hide();
        if (input.value.trim()) return;
        input.hide();
        plus.show();
      }, 150);
    input.oninput = () => {
      if (input.value.includes(",")) enterTyped();
      else paintList();
    };
    input.onkeydown = (e) => {
      if (e.isComposing) return;
      if (e.key === "Enter") {
        e.preventDefault();
        if (picks[active] !== undefined) enter([picks[active]]);
        else enterTyped();
      } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && picks.length > 0) {
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1;
        active = active < 0 && step < 0 ? picks.length - 1 : (active + step + picks.length) % picks.length;
        mark();
      } else if (e.key === "Backspace" && input.value === "") {
        const last = present().pop();
        if (last === undefined) return;
        take(last);
        paintChips();
        paintList();
      }
    };

    this.pending.push(() => {
      for (const value of typedValues(input.value, isTag)) give(knownSpelling(spec.known, value));
    });

    paintChips();
    if (this.focusKey === spec.key) input.win.requestAnimationFrame(type);
  }
}
