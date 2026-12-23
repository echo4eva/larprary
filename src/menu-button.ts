/**
 * Makes a button that opens one of Obsidian's menus close it again.
 *
 * Obsidian closes a menu as soon as the mouse goes down anywhere outside it,
 * the button included, so by the click the menu is gone and a plain handler
 * opens it straight back up. What counts is whether this button's own menu was
 * still up when the press began, which only the button hears in time.
 *
 * A Mac's native menus are not in the page: there the press that closes one
 * never reaches the button, and nothing here applies.
 */
export function opensMenu(button: HTMLElement, open: (event: MouseEvent) => void): void {
  let menu: Element | null = null;
  let wasOpen = false;
  button.addEventListener("mousedown", () => {
    wasOpen = menu?.isConnected ?? false;
  });
  button.onclick = (event) => {
    event.stopPropagation();
    const closing = wasOpen;
    wasOpen = false;
    menu = null;
    if (closing) return;
    const before = new Set(menusIn(button.doc));
    open(event);
    menu = menusIn(button.doc).find((el) => !before.has(el)) ?? null;
  };
}

function menusIn(doc: Document): Element[] {
  return Array.from(doc.querySelectorAll("body > .menu"));
}
