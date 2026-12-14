/**
 * Native Obsidian modals for the Library keyboard shortcuts cheat sheet
 * and quick single-field text rename (e.g. renaming a Saved Filter View).
 */

import { App, Modal } from "obsidian";

const SHORTCUT_GROUPS: ReadonlyArray<{
  title: string;
  items: ReadonlyArray<{ keys: string[]; label: string }>;
}> = [
  {
    title: "Navigation & views",
    items: [
      { keys: ["↑", "↓", "j", "k"], label: "Move selection up / down" },
      { keys: ["Enter"], label: "Open selected item" },
      { keys: ["o"], label: "Open selected item in external browser" },
      { keys: ["/"], label: "Focus search bar" },
      { keys: ["f"], label: "Open filter" },
      { keys: ["v"], label: "Toggle Table / Wall view" },
      { keys: ["["], label: "Cycle left sidebar (Expanded / Icons only / Collapsed)" },
      { keys: ["?"], label: "Show keyboard shortcuts" },
    ],
  },
  {
    title: "Quick triage",
    items: [
      { keys: ["1"], label: "Mark Unread" },
      { keys: ["2"], label: "Mark Reading" },
      { keys: ["3"], label: "Mark Seen" },
      { keys: ["4"], label: "Mark Done" },
      { keys: ["5"], label: "Mark Reference" },
      { keys: ["0"], label: "Clear status" },
      { keys: ["t"], label: "Edit tags on selected item(s)" },
      { keys: ["m"], label: "Move selected item(s) to category" },
    ],
  },
  {
    title: "Selection & editing",
    items: [
      { keys: ["⌘/Ctrl", "A"], label: "Select all visible items" },
      { keys: ["Shift", "Click"], label: "Select range" },
      { keys: ["Backspace"], label: "Delete selected items (or archive in From vault)" },
      { keys: ["⌘/Ctrl", "Z"], label: "Undo last action" },
      { keys: ["Esc"], label: "Exit selection mode or close popover" },
    ],
  },
];

export class ShortcutsModal extends Modal {
  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass("hub-shortcuts-modal");
    this.setTitle("Keyboard shortcuts");

    for (const group of SHORTCUT_GROUPS) {
      const section = contentEl.createDiv({ cls: "hub-sc-group" });
      section.createDiv({ cls: "hub-sc-group-title", text: group.title });
      for (const item of group.items) {
        const row = section.createDiv({ cls: "hub-sc-key-row" });
        row.createSpan({ cls: "hub-sc-key-label", text: item.label });
        const keysEl = row.createDiv({ cls: "hub-sc-keys" });
        for (const k of item.keys) {
          keysEl.createEl("kbd", { cls: "hub-kbd", text: k });
        }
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
      initial: string;
      placeholder?: string;
      submitLabel?: string;
      onSubmit: (next: string) => void | Promise<void>;
    }
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass("hub-rename-modal");
    this.setTitle(this.opts.title);

    const input = contentEl.createEl("input", {
      type: "text",
      cls: "hub-rename-input",
      placeholder: this.opts.placeholder ?? "Name…",
      value: this.opts.initial,
    });

    const commit = (): void => {
      const val = input.value.trim();
      if (!val) {
        input.focus();
        return;
      }
      this.close();
      void this.opts.onSubmit(val);
    };

    input.onkeydown = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commit();
      }
    };

    const foot = contentEl.createDiv({ cls: "hub-bt-foot" });
    const cancelBtn = foot.createEl("button", { text: "Cancel", attr: { type: "button" } });
    cancelBtn.onclick = () => this.close();
    const saveBtn = foot.createEl("button", {
      cls: "mod-cta",
      text: this.opts.submitLabel ?? "Rename",
      attr: { type: "button" },
    });
    saveBtn.onclick = commit;

    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 20);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
