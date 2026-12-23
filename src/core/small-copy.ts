/** How wide the copy of a picture for a phone's or tablet's wall is, in pixels. */
export const COPY_WIDTH = 1000;

/** Whether an original of this width is enough wider than the copy to be worth one; 0 for not known. */
export function wantsCopy(width: number): boolean {
  return width === 0 || width >= COPY_WIDTH * 1.4;
}

/**
 * Whether the copy is sharp enough for a card: at its size on the screen, or
 * so little short of it that no one would see.
 */
export function copyStands(cardWidth: number, pixelRatio: number): boolean {
  return cardWidth * pixelRatio <= COPY_WIDTH * 1.25;
}
