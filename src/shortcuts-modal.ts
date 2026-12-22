/** The keyboard shortcuts of Library, and a window that asks for one name. */

import { App, Modal, Platform } from "obsidian";
import { detailRow } from "./card-meta";

const MOD = Platform.isMacOS || Platform.isIosApp ? "⌘" : "Ctrl";

const SHORTCUT_GROUPS: ReadonlyArray<{
  title: string;
  icon: string;
  items: ReadonlyArray<{ keys: string[]; label: string }>;
}> = [
  {
    title: "Getting around",
    icon: "compass",
    items: [
      { keys: ["↑", "↓", "j", "k"], label: "Move up or down" },
      { keys: ["Enter"], label: "Open the selected item" },
      { keys: ["o"], label: "Open it in the browser" },
      { keys: ["/"], label: "Search" },
      { keys: [MOD, "K"], label: "Search items and actions" },
      { keys: [MOD, "1–9"], label: "Go to a category" },
      { keys: ["f"], label: "Filter" },
      { keys: ["v"], label: "Table or wall" },
      { keys: ["["], label: "Change the sidebar" },
      { keys: ["?"], label: "Show these shortcuts" },
    ],
  },
  {
    title: "Selected items",
    icon: "circle-dot",
    items: [
      { keys: ["1"], label: "Unread" },
      { keys: ["2"], label: "Reading" },
      { keys: ["3"], label: "Seen" },
      { keys: ["4"], label: "Done" },
      { keys: ["5"], label: "Reference" },
      { keys: ["0"], label: "No status" },
      { keys: ["t"], label: "Edit tags" },
      { keys: ["m"], label: "Move to a category" },
      { keys: ["Backspace"], label: "Delete, or archive in From vault" },
    ],
  },
  {
    title: "Selecting and undoing",
    icon: "mouse-pointer-click",
    items: [
      { keys: [MOD, "A"], label: "Select all" },
      { keys: ["Shift", "Click"], label: "Select a range" },
      { keys: ["Esc"], label: "Stop selecting" },
      { keys: [MOD, "Z"], label: "Undo" },
      { keys: [MOD, "Shift", "Z"], label: "Redo" },
    ],
  },
];

export class ShortcutsModal extends Modal {
  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle("Keyboard shortcuts");

    for (const group of SHORTCUT_GROUPS) {
      const rows = detailRow(contentEl, group.icon, group.title, "keys");
      for (const item of group.items) {
        const row = rows.createDiv({ cls: "goko-keys-row" });
        row.createSpan({ text: item.label });
        const keys = row.createSpan({ cls: "goko-keys" });
        for (const key of item.keys) keys.createEl("kbd", { cls: "goko-key", text: key });
      }
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

export class RenameTextModal extends Modal {
  constructor(
    app: App,
    private opts: {
      title: string;
      icon: string;
      initial: string;
      placeholder: string;
      submitLabel: string;
      maxLength?: number;
      /** Whether nothing is an answer as well, which takes the text away. */
      canClear?: boolean;
      onSubmit: (next: string) => void | Promise<void>;
    }
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl, opts } = this;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle(opts.title);

    const input = detailRow(contentEl, opts.icon, opts.placeholder, "name").createEl("input", {
      type: "text",
      cls: "goko-edit-text",
      attr: { placeholder: opts.placeholder, "aria-label": opts.placeholder, enterkeyhint: "done" },
    });
    input.value = opts.initial;
    if (opts.maxLength) input.maxLength = opts.maxLength;

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    footer.createEl("button", { text: "Cancel", attr: { type: "button" } }).onclick = () => this.close();
    const save = footer.createEl("button", {
      cls: "mod-cta",
      text: opts.submitLabel,
      attr: { type: "button" },
    });

    const ready = (): void => {
      save.disabled = !opts.canClear && input.value.trim() === "";
    };
    const submit = (): void => {
      if (save.disabled) return;
      this.close();
      void opts.onSubmit(input.value.trim());
    };
    save.onclick = submit;
    input.oninput = ready;
    input.onkeydown = (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      submit();
    };
    ready();

    // Within the press that opened it, or iPadOS may keep the keyboard down.
    input.focus();
    input.select();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
