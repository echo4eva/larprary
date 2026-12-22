import { describe, expect, it } from "vitest";
import { isEditable } from "../src/core/editable";

describe("isEditable", () => {
  it("refuses every key the Web Clipper owns", () => {
    for (const key of ["title", "source", "author", "published", "created", "description", "tags"]) {
      expect(isEditable(key)).toBe(false);
    }
  });

  it("refuses tags by default, and allows them once the setting says so", () => {
    expect(isEditable("tags")).toBe(false);
    expect(isEditable("tags", {})).toBe(false);
    expect(isEditable("tags", { allowEditingTags: false })).toBe(false);
    expect(isEditable("tags", { allowEditingTags: true })).toBe(true);
  });

  it("keeps the clipper's record of the page shut whatever the tag setting says", () => {
    for (const key of ["title", "source", "author", "published", "created", "description"]) {
      expect(isEditable(key, { allowEditingTags: true })).toBe(false);
    }
    for (const key of ["type", "grid", "cover", "media"]) {
      expect(isEditable(key, { allowEditingTags: true })).toBe(false);
    }
  });

  it("is not fooled by casing or padding on the optional key either", () => {
    expect(isEditable("  Tags  ", { allowEditingTags: true })).toBe(true);
    expect(isEditable("  Tags  ")).toBe(false);
  });

  it("refuses the board's two position keys, which only a drop writes", () => {
    expect(isEditable("board-x")).toBe(false);
    expect(isEditable("board-y")).toBe(false);
    expect(isEditable("  Board-X  ")).toBe(false);
  });

  it("refuses the keys the plugin owns itself", () => {
    for (const key of ["type", "grid", "folder", "cover", "media"]) {
      expect(isEditable(key)).toBe(false);
    }
  });

  it("allows the two properties the vault treats as the user's", () => {
    expect(isEditable("categories")).toBe(true);
    expect(isEditable("status")).toBe(true);
  });

  it("allows a property the user invented", () => {
    expect(isEditable("medium")).toBe(true);
  });

  it("is not fooled by casing or padding", () => {
    expect(isEditable("Title")).toBe(false);
    expect(isEditable("  source  ")).toBe(false);
  });
});
