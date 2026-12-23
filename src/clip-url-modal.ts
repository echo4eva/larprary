import { Modal, Notice, setIcon } from "obsidian";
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

/** What the file button offers: what the wall can hold, by type and, where a phone has none, by name. */
const FILE_TYPES = "image/*,video/*,application/pdf,application/epub+zip,.pdf,.epub,.md";

/**
 * Asks for the link to clip, or for files in its place. A category and tags can
 * be given with them and never have to be. Files pasted into it are taken too.
 */
export class ClipUrlModal extends Modal {
  constructor(
    app: App,
    private choices: { destinations: Destination[]; knownTags: KnownValue[] },
    private onSubmit: (order: ClipOrder) => void | Promise<void>,
    private onFiles: (files: File[], order: Omit<ClipOrder, "url">) => void | Promise<void>
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle("Clip");

    const row = detailRow(contentEl, "link", "Link", "source");
    row.addClass("goko-clip-source");
    const link = row.createEl("input", {
      type: "url",
      cls: "goko-edit-text",
      attr: { placeholder: "Paste a link", "aria-label": "Link", enterkeyhint: "done" },
    });
    const chosen = row.createSpan({ cls: "goko-clip-files" });
    const pick = row.createEl("button", { cls: "goko-clip-pick", attr: { type: "button" } });
    const picker = row.createEl("input", {
      type: "file",
      cls: "goko-clip-picker",
      attr: { accept: FILE_TYPES, multiple: "true", tabindex: "-1", "aria-hidden": "true" },
    });
    let files: File[] = [];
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

    const setFiles = (next: File[]): void => {
      files = next;
      const any = files.length > 0;
      row.toggleClass("has-files", any);
      chosen.setText(files.length > 1 ? `${files[0].name} +${files.length - 1}` : (files[0]?.name ?? ""));
      pick.empty();
      setIcon(pick, any ? "x" : "image-plus");
      const name = any ? "Remove the files" : "Choose photos or files";
      pick.setAttribute("aria-label", name);
      pick.setAttribute("title", name);
      clip.disabled = !any && link.value.trim() === "";
    };
    pick.onclick = () => {
      if (files.length > 0) setFiles([]);
      else picker.click();
    };
    picker.onchange = () => {
      setFiles(Array.from(picker.files ?? []));
      // So the same file can be chosen again after it was removed.
      picker.value = "";
    };

    const submit = (): void => {
      if (files.length > 0) {
        const order = { destination: category.value, tags: tags.take() };
        this.close();
        void this.onFiles(files, order);
        return;
      }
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
    contentEl.addEventListener("paste", (e) => {
      const pasted = Array.from(e.clipboardData?.files ?? []);
      if (pasted.length === 0) return;
      e.preventDefault();
      setFiles(pasted);
    });

    setFiles([]);
    // Within the press that opened it, or iPadOS may keep the keyboard down.
    link.focus();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
