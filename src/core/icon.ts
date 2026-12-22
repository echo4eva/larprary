/**
 * The Library mark: an L that is also a bookshelf, with three books tipping
 * over on it. Drawn on the 24 square of Obsidian's own icons, then scaled to
 * the 100 that addIcon expects.
 *
 * It states no line width: Obsidian sets one on the svg around it, a different
 * one at each icon size, and a width written here would replace that.
 *
 * Stroked in currentColor, so the one drawing is dark on a light theme and
 * light on a dark one, and follows hover and active with the icons beside it.
 */
export const LIBRARY_ICON_ID = "goko-library";

export const LIBRARY_ICON_SVG =
  "<g transform=\"scale(4.1667)\" fill=\"none\" stroke=\"currentColor\" " +
  "stroke-linecap=\"round\" stroke-linejoin=\"round\">" +
  "<path d=\"M3.5 3v15a3 3 0 0 0 3 3H21\"/>" +
  // Each book tips further than the one before it.
  "<path d=\"M8.6 6l1 10.6M13 5.2l3.1 11.4M17.4 8.2l3.8 8.4\"/>" +
  "</g>";
