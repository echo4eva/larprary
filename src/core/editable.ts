/**
 * Which frontmatter keys the plugin may write, and how their values change.
 *
 * Pure, no DOM and no Obsidian, so the contract below is testable on its own
 * rather than only discoverable by writing to somebody's notes.
 */
import { BOARD_X_KEY, BOARD_Y_KEY } from "./board";

/**
 * The Web Clipper's own keys. The vault treats these as a contract and
 * says never to modify, reorder or remove any of them, so the detail view
 * shows them and will not write them. Editing `title` here would rewrite the
 * clipped page's own record of itself.
 */
const CLIPPER_KEYS = new Set([
  "title",
  "source",
  "author",
  "published",
  "created",
  "description",
]);

/**
 * `tags` is the Clipper's too, but it is the one of its keys that is a list of
 * the reader's own labels rather than a record of the page: the vault's own
 * property editor lets anyone add to it, so refusing here only pushed the work
 * into another pane. Behind a setting, which is on by default for that
 * reason; a vault that keeps the clipper's frontmatter as a contract turns
 * it off.
 */
const OPTIONAL_CLIPPER_KEYS = new Set(["tags"]);

/**
 * Keys the plugin owns. `type` is the parse flag, so clearing it would unfile
 * the clipping; `grid` has its own write path in view.assign and two routes to
 * one key is how they drift; `cover` and `media` are pointers at files, not
 * values to pick from a list; `origin` is where the clipped copy was first
 * published, as much the page's record of itself as the Clipper's `source`;
 * the board's two keys are where a card was dropped, written by the drop and
 * by nothing else.
 */
const PLUGIN_KEYS = new Set([
  "type",
  "grid",
  "folder",
  "cover",
  "media",
  "origin",
  BOARD_X_KEY,
  BOARD_Y_KEY,
]);

/**
 * What the caller is allowed to write, so a key's fate does not depend on
 * which call site asked. Absent fields read as the safe default: refusing.
 */
export interface EditablePolicy {
  /** Whether `tags` may be written from the plugin's own panes. */
  allowEditingTags?: boolean;
}

export function isEditable(key: string, policy: EditablePolicy = {}): boolean {
  const name = key.trim().toLowerCase();
  if (name.length === 0) return false;
  if (CLIPPER_KEYS.has(name) || PLUGIN_KEYS.has(name)) return false;
  if (OPTIONAL_CLIPPER_KEYS.has(name)) return policy.allowEditingTags === true;
  return true;
}
