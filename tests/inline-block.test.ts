import { describe, expect, it } from "vitest";
import { showsInlineBlock } from "../src/core/inline-block";

const ONE_ROW = {
  tier: "tablet" as const,
  tableShowing: true,
  selectionCount: 1,
  selectionMode: false,
  inspectorHidden: false,
};

describe("showsInlineBlock", () => {
  it("gives the tablet's table a block under the row it picked", () => {
    expect(showsInlineBlock(ONE_ROW)).toBe(true);
  });

  it("leaves a desktop and a phone to their own containers", () => {
    // A desktop keeps the column beside the wall, a phone its sheet: neither
    // has a table with the width to spare, and neither is changed by this.
    expect(showsInlineBlock({ ...ONE_ROW, tier: "desktop" })).toBe(false);
    expect(showsInlineBlock({ ...ONE_ROW, tier: "phone" })).toBe(false);
  });

  it("opens nothing in the wall or the From Notes feed", () => {
    expect(showsInlineBlock({ ...ONE_ROW, tableShowing: false })).toBe(false);
  });

  it("describes exactly one row", () => {
    expect(showsInlineBlock({ ...ONE_ROW, selectionCount: 0 })).toBe(false);
    expect(showsInlineBlock({ ...ONE_ROW, selectionCount: 2 })).toBe(false);
  });

  it("stays shut while a set is being picked", () => {
    // Picking rows is the selection bar's business; a block that covers the
    // rows being swept is in the way of the sweep.
    expect(showsInlineBlock({ ...ONE_ROW, selectionMode: true })).toBe(false);
  });

  it("stays shut when the Inspector is switched off", () => {
    // The block is the same panel, so the menu's toggle reaches it.
    expect(showsInlineBlock({ ...ONE_ROW, inspectorHidden: true })).toBe(false);
  });
});
