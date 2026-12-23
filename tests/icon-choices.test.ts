import { describe, expect, it } from "vitest";
import { GRID_ICONS, ICON_GROUPS, iconsMatching } from "../src/core/icon-choices";
import { PLAIN_GRID_ICON } from "../src/core/shared-config";

describe("ICON_GROUPS", () => {
  it("keeps every group at twelve, two full rows of six", () => {
    for (const group of ICON_GROUPS) expect(group.icons, group.title).toHaveLength(12);
  });

  it("offers each icon once", () => {
    expect(new Set(GRID_ICONS).size).toBe(GRID_ICONS.length);
  });

  it("starts on the icon a new grid gets", () => {
    expect(GRID_ICONS[0]).toBe(PLAIN_GRID_ICON);
  });
});

describe("iconsMatching", () => {
  it("finds icons by part of their name, words joined the way names are", () => {
    expect(iconsMatching("ham")).toEqual(["hammer"]);
    expect(iconsMatching("paint bucket")).toEqual(["paint-bucket"]);
  });

  it("is every icon for nothing typed, and none for nonsense", () => {
    expect(iconsMatching("  ")).toHaveLength(GRID_ICONS.length);
    expect(iconsMatching("zzzz")).toEqual([]);
  });
});
