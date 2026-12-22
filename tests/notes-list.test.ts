import { describe, expect, it } from "vitest";
import { dealColumns } from "../src/core/notes-list";

describe("dealColumns", () => {
  it("starts across the top and then fills the shorter column", () => {
    expect(dealColumns([10, 50, 10, 10, 10])).toEqual([
      [0, 2, 3, 4],
      [1],
    ]);
  });

  it("fills the room beside what already stands in the other column first", () => {
    expect(dealColumns([80, 80, 80, 80], [210, 30])).toEqual([[3], [0, 1, 2]]);
    expect(dealColumns([400, 80, 80], [210, 30])).toEqual([[1, 2], [0]]);
  });

  it("puts a single card on the left", () => {
    expect(dealColumns([30])).toEqual([[0], []]);
    expect(dealColumns([])).toEqual([[], []]);
  });
});
