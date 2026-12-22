import { Modal, Notice } from "obsidian";
import type { App } from "obsidian";
import { detailRow } from "./card-meta";
import { cleanUrl, isHttpUrl } from "./core/resolve";
import type { KnownValue } from "./core/tag-suggest";
import { categoryRow, newTagsRow } from "./window-rows";
import type { Destination } from "./window-rows";

export interface ClipOrder {
  url: string;
  /** Null when none was chosen: it goes to the inbox. */
  destination: Destination | null;
  tags: string[];
}

/**
 * Asks for the link to clip. A category and tags can be given with it and never
 * have to be. A picture or a video pasted into it is clipped as itself.
 */
export class ClipUrlModal extends Modal {
  constructor(
    app: App,
    private choices: { destinations: Destination[]; knownTags: KnownValue[] },
    private onSubmit: (order: ClipOrder) => void | Promise<void>,
    private onMedia: (media: Blob, order: Omit<ClipOrder, "url">) => void | Promise<void>
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle("Clip URL");

    const link = detailRow(contentEl, "link", "Link", "source").createEl("input", {
      type: "url",
      cls: "goko-edit-text",
      attr: { placeholder: "Paste a link", "aria-label": "Link", enterkeyhint: "done" },
    });
    const category = categoryRow(contentEl, this.choices.destinations);
    const tags = newTagsRow(contentEl, this.choices.knownTags);

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    const cancel = footer.createEl("button", { text: "Cancel", attr: { type: "button" } });
    cancel.onclick = () => this.close();
    const clip = footer.createEl("button", {
      cls: "mod-cta",
      text: "Clip",
      attr: { type: "button" },
    });
    clip.disabled = true;

    const submit = (): void => {
      let raw = link.value.trim();
      if (!raw) return;
      if (!/^https?:\/\//i.test(raw) && /^[^\s]+\.[^\s]+/.test(raw)) raw = `https://${raw}`;
      const url = cleanUrl(raw);
      if (!isHttpUrl(url)) {
        new Notice("That doesn't look like a valid http(s) link");
        link.focus();
        return;
      }
      const order = { url, destination: category.value, tags: tags.take() };
      this.close();
      void this.onSubmit(order);
    };
    clip.onclick = submit;
    link.oninput = () => {
      clip.disabled = link.value.trim() === "";
    };
    link.onkeydown = (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      submit();
    };
    link.addEventListener("paste", (e) => {
      const media = Array.from(e.clipboardData?.files ?? []).find((file) =>
        /^(image|video)\//.test(file.type)
      );
      if (!media) return;
      e.preventDefault();
      const order = { destination: category.value, tags: tags.take() };
      this.close();
      void this.onMedia(media, order);
    });

    // Within the press that opened it, or iPadOS may keep the keyboard down.
    link.focus();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
