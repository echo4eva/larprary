/**
 * Whether a keystroke is a given Latin letter, on any keyboard layout.
 *
 * `event.key` is what the layout produces: on a Ukrainian layout ⌘K arrives
 * as "л", and every `key === "k"` in the plugin silently missed it — the
 * digits beside it matched, since digits are the same everywhere, which is
 * how the miss hid for so long. `event.code` names the physical key and does
 * not change with the layout, so both are accepted: the letter for layouts
 * where the key produces it, the code for the ones where it does not.
 */
export function keyIs(event: { key: string; code?: string }, letter: string): boolean {
  const want = letter.toLowerCase();
  if (event.key.toLowerCase() === want) return true;
  return event.code === `Key${want.toUpperCase()}`;
}

/** Fields that take every key for themselves. */
const TYPED_INTO = "input, textarea, select, [contenteditable='true']";
/** Controls that Space presses, and that leave the other keys alone. */
const PRESSED_BY_SPACE = "button, [role='button']";

/**
 * Whether a key pressed on `target` is the wall's to act on, rather than the
 * field's it was typed into or the button's it was meant to press.
 */
export function isWallKey(
  event: { code?: string },
  target: { closest?: (selector: string) => unknown } | null
): boolean {
  if (target?.closest?.(TYPED_INTO)) return false;
  return event.code !== "Space" || !target?.closest?.(PRESSED_BY_SPACE);
}
