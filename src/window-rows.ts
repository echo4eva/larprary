/**
 * The rows Library's windows are made of: an icon, then what belongs to it, as
 * the details of a card show the same things.
 */

import { Menu, setIcon } from "obsidian";
import { chipLabel, detailRow } from "./card-meta";
import { knownSpelling, suggestValues, typedValues } from "./core/tag-suggest";
import type { KnownValue } from "./core/tag-suggest";

export interface PropertySpec {
  key: string;
  label: string;
  /** Every value in use for this property, to suggest from. */
  known: KnownValue[];
  icon?: string;
  /** Takes the known values and no others. */
  fixed?: boolean;
}

/** Somewhere a clipping can be filed. */
export interface Destination {
  label: string;
  grid: string;
  folder: string;
}

/** Rows in the list under a value being typed: what fits above an iPad's keyboard. */
const MAX_SUGGESTIONS = 5;

/** A property's values, for one item or several. */
export interface Values {
  spec: PropertySpec;
  /** What each item had when the window opened. */
  before: Array<ReadonlySet<string>>;
  add: Set<string>;
  remove: Set<string>;
  /** After a value is given or taken. */
  onChange?: () => void;
}

/** Keeps the caret, and so the tablet's keyboard, where it is through a press. */
export function keepsCaret(element: HTMLElement): void {
  element.addEventListener("mousedown", (e) => e.preventDefault());
}

/**
 * Scrolls a window so a list that opens in it is not behind its buttons: as
 * the list grows, and as the keyboard comes up and leaves the window less.
 * By hand, since scrollIntoView would move the page behind as well.
 */
export function keepInView(list: HTMLElement): void {
  const row = list.parentElement;
  const content = list.closest<HTMLElement>(".modal-content");
  if (!row || !content) return;
  const seen = new ResizeObserver(() => {
    if (!list.isShown()) return;
    const foot = content.querySelector(".hub-props-footer") ?? content;
    const edge = foot === content ? content.getBoundingClientRect().bottom : foot.getBoundingClientRect().top;
    const hidden = list.getBoundingClientRect().bottom + 8 - edge;
    // Never so far that the row the list belongs to leaves at the top.
    const room = row.getBoundingClientRect().top - content.getBoundingClientRect().top;
    if (hidden > 0) content.scrollTop += Math.min(hidden, Math.max(0, room));
  });
  seen.observe(list);
  seen.observe(content);
}

/**
 * One property: a pill per value, then a plus that turns into the place to
 * type. Entering a value leaves the caret there for the next one, so a run of
 * tags is typed or picked without going back to the plus.
 *
 * Answers with what takes in a value typed and not entered yet.
 */
export function valuesRow(host: HTMLElement, values: Values, openAtOnce = false): () => void {
  const { spec, before, add, remove } = values;
  const isTag = spec.key === "tags";
  const row = detailRow(host, spec.icon ?? (isTag ? "tags" : "list"), spec.label, isTag ? "tags" : "property");
  if (!isTag) row.createDiv({ cls: "goko-detail-label", text: spec.label });
  const chips = row.createDiv({ cls: "goko-edit-chips" });
  const list = row.createDiv({ cls: "goko-edit-list", attr: { role: "listbox" } });
  list.hide();
  keepInView(list);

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
    values.onChange?.();
  };
  const take = (value: string): void => {
    add.delete(value);
    if (before.some((b) => b.has(value))) remove.add(value);
    values.onChange?.();
  };
  /** What is typed, as the values it stands for. */
  const typedNow = (): string[] => {
    const typed = typedValues(input.value, isTag).map((v) => knownSpelling(spec.known, v));
    return spec.fixed ? typed.filter((v) => spec.known.some((known) => known.value === v)) : typed;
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
    if (create && !spec.fixed) {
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
    const typed = typedNow();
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

  paintChips();
  if (openAtOnce) input.win.requestAnimationFrame(type);
  return () => {
    for (const value of typedNow()) give(value);
  };
}

/** Tags to give, from none or from `start`. `take` reads them, a half-typed one too. */
export function newTagsRow(
  host: HTMLElement,
  known: KnownValue[],
  start: readonly string[] = [],
  label?: string
): { take: () => string[] } {
  const values: Values = {
    spec: { key: "tags", label: "Tags", known },
    before: [new Set(start)],
    add: new Set(),
    remove: new Set(),
  };
  const enter = valuesRow(host, values);
  if (label) {
    const chips = host.lastElementChild?.querySelector(".goko-edit-chips");
    chips?.prepend(createSpan({ cls: "goko-edit-lead", text: label }));
  }
  return {
    take: () => {
      enter();
      return [...new Set([...start, ...values.add])].filter((tag) => !values.remove.has(tag));
    },
  };
}

/** Where to file it. Nothing is chosen until somebody chooses. */
export function categoryRow(
  host: HTMLElement,
  destinations: Destination[]
): { value: Destination | null } {
  const picked: { value: Destination | null } = { value: null };
  const button = detailRow(host, "folder", "Category").createEl("button", {
    cls: "goko-edit-pick",
    attr: { type: "button", "aria-haspopup": "menu" },
  });
  const label = button.createSpan({ cls: "goko-edit-pick-label" });
  setIcon(button.createSpan({ cls: "goko-edit-pick-arrow" }), "chevron-down");
  const paint = (): void => {
    label.setText(picked.value?.label ?? "Category");
    button.toggleClass("is-blank", picked.value === null);
  };
  button.onclick = () => {
    const menu = new Menu();
    for (const destination of destinations) {
      menu.addItem((item) =>
        item
          .setTitle(destination.label)
          .setChecked(picked.value === destination)
          .onClick(() => {
            picked.value = destination;
            paint();
          })
      );
    }
    const box = button.getBoundingClientRect();
    menu.showAtPosition({ x: box.left, y: box.bottom + 4 }, button.doc);
  };
  paint();
  return picked;
}

export interface PillOption<T extends string> {
  value: T;
  label: string;
  /** What a short label stands for. */
  name?: string;
}

/**
 * One choice out of a few, all in view and all one size. `canClear` lets a
 * second tap take the choice back.
 */
export function pillsRow<T extends string>(
  host: HTMLElement,
  icon: string,
  name: string,
  options: PillOption<T>[],
  start: T | null,
  onPick: (value: T | null) => void,
  canClear = false
): void {
  const row = detailRow(host, icon, name, "choice").createDiv({ cls: "goko-edit-pills" });
  // Never fewer than three to a line, so two do not swell to half of it each.
  row.setCssProps({ "--goko-pills": String(Math.max(3, options.length)) });
  let current = start;
  const pills = options.map((option) => {
    const pill = row.createEl("button", {
      cls: "goko-edit-pill",
      text: option.label,
      attr: { type: "button", ...(option.name ? { "aria-label": option.name } : {}) },
    });
    pill.onclick = () => {
      if (current === option.value && !canClear) return;
      current = current === option.value ? null : option.value;
      paint();
      onPick(current);
    };
    return pill;
  });
  const paint = (): void => {
    pills.forEach((pill, i) => {
      const on = options[i].value === current;
      pill.toggleClass("is-on", on);
      pill.setAttribute("aria-pressed", String(on));
    });
  };
  paint();
}
