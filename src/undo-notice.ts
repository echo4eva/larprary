import { Notice } from "obsidian";

/** How long a message with an Undo button stays: long enough to notice a slip. */
const UNDO_OFFER_MS = 8000;

/**
 * Says what was done, with a button that takes it back.
 *
 * A tablet and a phone have no keys to press for that. Returns the button, for
 * a caller whose offer can go stale while the message is still up.
 */
export function offerUndo(message: string, undo: () => void): HTMLElement {
  const notice = new Notice(message, UNDO_OFFER_MS);
  notice.messageEl.addClass("goko-notice-offer");
  const button = notice.messageEl.createEl("button", {
    cls: "goko-notice-action",
    text: "Undo",
    attr: { type: "button" },
  });
  button.onclick = () => {
    notice.hide();
    undo();
  };
  return button;
}
