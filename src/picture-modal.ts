import { Modal, setIcon } from "obsidian";
import type { App } from "obsidian";
import { detailRow } from "./card-meta";
import { cleanUrl, isHttpUrl } from "./core/resolve";

/**
 * Asks for an item's picture: a file, one pasted in, or the link to one. For
 * what a site would not hand over, a private or a sensitive post, and for a
 * picture that is only the wrong one.
 */
export class PictureModal extends Modal {
  constructor(
    app: App,
    /** `replaced`: the picture on the card was chosen here, and can be taken back. */
    private facts: { pictured: boolean; replaced: boolean },
    private onPick: (picture: File | string) => void,
    private onClear: () => void
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("goko-edit");
    this.modalEl.addClass("goko-edit-modal");
    this.setTitle(this.facts.pictured ? "Change picture" : "Add picture");

    const row = detailRow(contentEl, "image", "Picture", "source");
    row.addClass("goko-clip-source");
    const link = row.createEl("input", {
      type: "url",
      cls: "goko-edit-text",
      attr: { placeholder: "Paste a picture or its link", "aria-label": "Picture", enterkeyhint: "done" },
    });
    const chosen = row.createSpan({ cls: "goko-clip-files" });
    const pick = row.createEl("button", { cls: "goko-clip-pick", attr: { type: "button" } });
    const picker = row.createEl("input", {
      type: "file",
      cls: "goko-clip-picker",
      attr: { accept: "image/*,video/*", tabindex: "-1", "aria-hidden": "true" },
    });
    const preview = contentEl.createEl("img", { cls: "goko-picture-preview", attr: { alt: "" } });
    preview.onerror = () => preview.hide();

    const footer = contentEl.createDiv({ cls: "hub-props-footer" });
    if (this.facts.replaced) {
      const clear = footer.createEl("button", {
        cls: "goko-picture-clear",
        text: "Use the original",
        attr: { type: "button" },
      });
      clear.onclick = () => {
        this.close();
        this.onClear();
      };
    }
    footer.createEl("button", { text: "Cancel", attr: { type: "button" } }).onclick = () => this.close();
    const save = footer.createEl("button", { cls: "mod-cta", text: "Save", attr: { type: "button" } });

    let file: File | null = null;
    const address = (): string => {
      const url = cleanUrl(link.value.trim());
      return isHttpUrl(url) ? url : "";
    };
    const show = (): void => {
      this.release();
      const src = file ? (this.held = URL.createObjectURL(file)) : address();
      const still = src !== "" && !file?.type.startsWith("video/");
      preview.toggle(still);
      if (still) preview.src = src;
      save.disabled = !file && src === "";
    };
    const setFile = (next: File | null): void => {
      file = next;
      row.toggleClass("has-files", next !== null);
      chosen.setText(next?.name ?? "");
      pick.empty();
      setIcon(pick, next ? "x" : "image-plus");
      const name = next ? "Remove the picture" : "Choose a picture";
      pick.setAttribute("aria-label", name);
      pick.setAttribute("title", name);
      show();
    };
    pick.onclick = () => {
      if (file) setFile(null);
      else picker.click();
    };
    picker.onchange = () => {
      setFile(picker.files?.[0] ?? null);
      picker.value = "";
    };
    const submit = (): void => {
      const picture = file ?? address();
      if (!picture) return;
      this.close();
      this.onPick(picture);
    };
    save.onclick = submit;
    link.oninput = show;
    link.onkeydown = (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      submit();
    };
    contentEl.addEventListener("paste", (event) => {
      const pasted = event.clipboardData?.files[0];
      if (!pasted) return;
      event.preventDefault();
      setFile(pasted);
    });

    setFile(null);
    link.focus();
  }

  /** The address of the previewed file, let go of once it is not shown. */
  private held = "";

  private release(): void {
    if (this.held) URL.revokeObjectURL(this.held);
    this.held = "";
  }

  onClose(): void {
    this.release();
    this.contentEl.empty();
  }
}
