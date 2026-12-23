import { describe, expect, it } from "vitest";
import {
  demotedFolder,
  demotionRefusal,
  inOrderOf,
  insertBeside,
  placeKey,
  promotedGrid,
  promotionRefusal,
} from "../src/core/regrid";
import type { FolderSpace } from "../src/core/folders";
import type { GridSpace } from "../src/core/spaces";

const craft: GridSpace = { name: "Craft", icon: "hammer", color: "orange" };
const tabletop: GridSpace = { name: "Tabletop", icon: "layout-grid" };
const recent: GridSpace = { name: "Recent", icon: "clock", rules: { tags: ["new"] } };
const leather: FolderSpace = { name: "Leather", icon: "folder", grid: "Craft", width: 1 };

describe("inOrderOf", () => {
  const names = (list: readonly GridSpace[]): string[] => list.map((g) => g.name);

  it("puts an old order back into the list as it is now", () => {
    const was = [craft, tabletop, recent].map(placeKey);
    // Recolored on another device since, which the old order must not undo.
    const now: GridSpace[] = [recent, { ...craft, color: "blue" }, tabletop];
    const back = inOrderOf(now, was);
    expect(names(back)).toEqual(["Craft", "Tabletop", "Recent"]);
    expect(back[0].color).toBe("blue");
  });

  it("keeps what was added since and passes over what went", () => {
    const added: GridSpace = { name: "New", icon: "star" };
    const back = inOrderOf([recent, added, craft], [craft, tabletop, recent].map(placeKey));
    expect(names(back)).toEqual(["Craft", "New", "Recent"]);
  });

  it("tells subcategories of one name apart by their category", () => {
    const other: FolderSpace = { ...leather, grid: "Tabletop" };
    expect(inOrderOf([other, leather], [leather, other].map(placeKey))).toEqual([leather, other]);
  });
});

describe("promotionRefusal", () => {
  it("lets a folder become a grid under a name no grid has", () => {
    expect(promotionRefusal(leather, [craft, tabletop], "Inbox")).toBeNull();
  });

  it("refuses a name a grid or the inbox already answers to, whatever its case", () => {
    expect(promotionRefusal({ ...leather, name: "tabletop" }, [craft, tabletop], "Inbox")).toMatch(/already a category/);
    expect(promotionRefusal({ ...leather, name: "Inbox" }, [craft], "Inbox")).toMatch(/already a category/);
  });
});

describe("promotedGrid", () => {
  it("looks like the grid it came off, icon and colour", () => {
    expect(promotedGrid(leather, craft)).toEqual({ name: "Leather", icon: "hammer", color: "orange" });
  });

  it("keeps an icon the folder was given on purpose", () => {
    expect(promotedGrid({ ...leather, icon: "gem" }, craft)).toEqual({ name: "Leather", icon: "gem", color: "orange" });
  });

  it("takes its own name off a nested path, and keeps what the folder was set to do", () => {
    const nested: FolderSpace = {
      ...leather,
      name: "Leather/Tools",
      color: "blue",
      autoReference: true,
      defaultTags: ["tool"],
    };
    expect(promotedGrid(nested, craft)).toEqual({
      name: "Tools",
      icon: "hammer",
      color: "blue",
      autoReference: true,
      defaultTags: ["tool"],
    });
    expect(promotionRefusal(nested, [{ ...craft, name: "tools" }], "Inbox")).toMatch(/called Tools/);
  });

  it("is plain when the grid it came off was", () => {
    expect(promotedGrid({ ...leather, grid: "Tabletop" }, tabletop)).toEqual({ name: "Leather", icon: "layout-grid" });
    expect(promotedGrid({ ...leather, grid: "" }, undefined)).toEqual({ name: "Leather", icon: "layout-grid" });
  });
});

describe("demotionRefusal", () => {
  it("lets a grid with no folders become a folder on another grid", () => {
    expect(demotionRefusal(tabletop, craft, [leather])).toBeNull();
  });

  it("refuses a grid that has subcategories of its own, and says which", () => {
    const reason = demotionRefusal(craft, tabletop, [leather, { ...leather, name: "Metal" }]);
    expect(reason).toMatch(/Craft has subcategories of its own \(Leather, Metal\)/);
  });

  it("refuses views, either way round", () => {
    expect(demotionRefusal(recent, craft, [])).toMatch(/is a view/);
    expect(demotionRefusal(tabletop, recent, [])).toMatch(/is a view/);
  });

  it("refuses itself, no target, and a name the target's folders already use", () => {
    expect(demotionRefusal(tabletop, tabletop, [])).toMatch(/of itself/);
    expect(demotionRefusal(tabletop, undefined, [])).toMatch(/pick a category/);
    expect(
      demotionRefusal(tabletop, craft, [{ ...leather, name: "TABLETOP" }])
    ).toMatch(/already has a subcategory called Tabletop/);
  });
});

describe("demotedFolder", () => {
  it("takes the grid's own icon, and a folder's when it had none", () => {
    expect(demotedFolder(craft, "Tabletop")).toEqual({ name: "Craft", icon: "hammer", grid: "Tabletop", width: 1 });
    expect(demotedFolder(tabletop, "Craft")).toEqual({ name: "Tabletop", icon: "folder", grid: "Craft", width: 1 });
  });
});

describe("insertBeside", () => {
  it("puts the item before or after the one picked out, or last", () => {
    expect(insertBeside(["a", "b", "c"], "x", (e) => e === "b", false)).toEqual(["a", "x", "b", "c"]);
    expect(insertBeside(["a", "b", "c"], "x", (e) => e === "b", true)).toEqual(["a", "b", "x", "c"]);
    expect(insertBeside(["a", "b"], "x", () => false, true)).toEqual(["a", "b", "x"]);
  });
});
