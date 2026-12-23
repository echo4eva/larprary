import { describe, expect, it } from "vitest";
import { copyStands, wantsCopy } from "../src/core/small-copy";

describe("small copies of the wall's pictures", () => {
  it("are drawn only of pictures a good deal larger, or of unknown size", () => {
    expect(wantsCopy(3000)).toBe(true);
    expect(wantsCopy(0)).toBe(true);
    expect(wantsCopy(1080)).toBe(false);
  });

  it("serve every card of a phone and the columns of a tablet, not a tablet's full width", () => {
    expect(copyStands(390, 3)).toBe(true);
    expect(copyStands(300, 2)).toBe(true);
    expect(copyStands(800, 2)).toBe(false);
  });
});
