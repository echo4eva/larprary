/** What is said once things have been deleted, by Obsidian's `trashOption`. */
export function deletedMessage(what: string, trash: unknown): string {
  return trash === "none" ? `${what} deleted for good` : `${what} moved to trash`;
}

/**
 * What a delete window says about where things go and whether they come back.
 *
 * Obsidian decides that by its own "Deleted files" setting: the system's
 * trash, the vault's `.trash` folder, or nowhere at all. A device without a
 * trash of its own gets the vault's, which only a phone or a tablet may be.
 */
export function deletionNote(
  what: string,
  options: {
    many: boolean;
    /** Files that go with it, as described to a person. */
    media?: string;
    /** Obsidian's `trashOption`. */
    trash: unknown;
    onMobile: boolean;
  }
): string {
  const { many, media, trash, onMobile } = options;
  const files = media ? `, with ${media} nothing else uses` : "";
  if (trash === "none") return `${what} ${many ? "are" : "is"} deleted for good${files}. This cannot be undone.`;

  const place =
    trash === "local"
      ? "the vault's .trash folder"
      : onMobile
        ? "this device's trash, or the vault's .trash folder if it has none"
        : "the computer's trash";
  const it = many ? "them" : "it";
  return `${what} ${many ? "go" : "goes"} to ${place}${files}. Undo does not bring ${it} back, but you can restore ${it} from there.`;
}
