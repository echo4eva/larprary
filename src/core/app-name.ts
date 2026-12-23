/**
 * What the plugin calls itself on screen: Larprary, or plain Library for
 * whoever would rather have that. One switch in the settings decides.
 *
 * Read when a sentence is put together and never kept, since the switch can be
 * thrown while the sentence's window is open.
 */
let name = "Larprary";

export function appName(): string {
  return name;
}

export function useBoringName(plain: boolean): void {
  name = plain ? "Library" : "Larprary";
}

/** A sentence kept in one place, such as the settings' copy, with the name in it. */
export function withAppName(text: string): string {
  return text.replace(/\bLibrary\b/g, name);
}
