/**
 * Deals the cards of an open Notes or Quotes list into two columns, each to the
 * one that is shorter so far, so the pair ends about level while the order still
 * reads across the top. Pure, so the choice is testable; notes-list.ts draws it.
 *
 * `above` is what already stands in each column. On the wall that is the
 * details on one side, so the cards fill the room beside them first.
 *
 * `weights` are estimated heights: measuring every card would lay the page out
 * once per card.
 */
export function dealColumns(
  weights: readonly number[],
  above: readonly [number, number] = [0, 0]
): [number[], number[]] {
  const columns: [number[], number[]] = [[], []];
  const height = [...above];
  weights.forEach((weight, index) => {
    const at = height[1] < height[0] ? 1 : 0;
    columns[at].push(index);
    height[at] += weight;
  });
  return columns;
}
