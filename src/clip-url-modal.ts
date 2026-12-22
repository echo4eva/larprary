import { Modal, Notice } from "obsidian";
import type { App } from "obsidian";
import { cleanUrl, isHttpUrl } from "./core/resolve";

/** Asks for the link to clip. A picture or a video pasted into it is clipped as itself. */
export class ClipUrlModal extends Modal {
  private urlValue = "";

  constructor(
    app: App,
    private onSubmit: (url: string) => void | Promise<void>,
    private onMedia: (media: Blob) => void | Promise<void>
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
      this.urlValue = inputEl.value;
    };
    inputEl.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      }
    };

    inputEl.addEventListener("paste", (e) => {
      const media = Array.from(e.clipboardData?.files ?? []).find((file) =>
        /^(image|video)\//.test(file.type)
      );
      if (!media) return;
      e.preventDefault();
      this.close();
      void this.onMedia(media);
    });

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    const cancelBtn = footer.createEl("button", { text: "Cancel", attr: { type: "button" } });
    cancelBtn.onclick = () => this.close();
    const submitBtn = footer.createEl("button", {
      cls: "mod-cta",
      text: "Clip URL",
      attr: { type: "button" },
    });
    submitBtn.onclick = () => submit();

    // Within the press that opened it, or iPadOS may keep the keyboard down.
    inputEl.focus();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
