import { Modal, Notice, Setting } from "obsidian";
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
    contentEl.addClass("hub-clip-modal");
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

    new Setting(contentEl)
      .setName("Link")
      .setDesc("Paste or type a web URL to save into your library.")
      .addText((text) => {
        inputEl = text.inputEl;
        text
          .setPlaceholder("https://example.com/article")
          .setValue(this.urlValue)
          .onChange((val) => {
            this.urlValue = val;
          });
        text.inputEl.addClass("hub-props-full-input");
        text.inputEl.onkeydown = (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        };
      });

    new Setting(contentEl)
      .addButton((btn) => btn.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((btn) =>
        btn
          .setButtonText("Clip URL")
          .setCta()
          .onClick(() => submit())
      );

    window.requestAnimationFrame(() => inputEl?.focus());
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
