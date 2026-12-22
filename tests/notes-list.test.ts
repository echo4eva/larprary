import { dealColumns } from "../src/core/notes-list";
  it("fills the room beside what already stands in the other column first", () => {
    expect(dealColumns([80, 80, 80, 80], [210, 30])).toEqual([[3], [0, 1, 2]]);
    expect(dealColumns([400, 80, 80], [210, 30])).toEqual([[1, 2], [0]]);
  });
