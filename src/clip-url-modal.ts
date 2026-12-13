import { Modal, Notice } from "obsidian";
import type { App } from "obsidian";
import { cleanUrl, isHttpUrl } from "./core/resolve";

/**
 * Native Obsidian Modal prompting for a URL to clip when the clipboard
 * doesn't already hold a link.
 */
export class ClipUrlModal extends Modal {
  private urlValue = "";

  constructor(
    app: App,
    private onSubmit: (url: string) => void | Promise<void>
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("hub-clip-modal", "hub-props-modal");
    this.setTitle("Clip URL");

    let inputEl: HTMLInputElement | null = null;

    const submit = (): void => {
      let raw = this.urlValue.trim();
      if (!raw) {
        new Notice("Enter a link to clip");
        inputEl?.focus();
        return;
      }
      if (!/^https?:\/\//i.test(raw) && /^[^\s]+\.[^\s]+/.test(raw)) {
        raw = `https://${raw}`;
      }
      const url = cleanUrl(raw);
      if (!isHttpUrl(url)) {
        new Notice("That doesn't look like a valid http(s) link");
        inputEl?.focus();
        return;
      }
      this.close();
      void this.onSubmit(url);
    };

    const field = contentEl.createDiv({ cls: "hub-props-field" });
    field.createEl("label", { cls: "hub-props-label", text: "Link" });
    inputEl = field.createEl("input", {
      type: "url",
      cls: "hub-props-input",
      attr: { placeholder: "https://example.com/article" },
    });
    inputEl.value = this.urlValue;
    inputEl.oninput = () => {
      this.urlValue = inputEl!.value;
    };
    inputEl.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      }
    };

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    const cancelBtn = footer.createEl("button", { text: "Cancel", attr: { type: "button" } });
    cancelBtn.onclick = () => this.close();
    const submitBtn = footer.createEl("button", {
      cls: "mod-cta",
      text: "Clip URL",
      attr: { type: "button" },
    });
    submitBtn.onclick = () => submit();

    window.requestAnimationFrame(() => inputEl?.focus());
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
