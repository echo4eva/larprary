import { describe, expect, it } from "vitest";
import { isWallKey, keyIs } from "../src/core/keys";

/** An element inside the given tags, as closest() sees it. */
function inside(...tags: string[]): { closest: (selector: string) => unknown } {
  return {
    closest: (selector) =>
      selector.split(",").some((part) => tags.includes(part.trim())) ? {} : null,
  };
}

describe("isWallKey", () => {
  it("leaves every key to a field, a select included", () => {
    for (const field of ["input", "textarea", "select", "[contenteditable='true']"]) {
      expect(isWallKey({ code: "KeyP" }, inside(field))).toBe(false);
      expect(isWallKey({ code: "Space" }, inside(field))).toBe(false);
    }
  });

  it("leaves Space, and only Space, to a focused button", () => {
    expect(isWallKey({ code: "Space" }, inside("button"))).toBe(false);
    expect(isWallKey({ code: "Delete" }, inside("button"))).toBe(true);
  });

  it("takes keys pressed on the wall, or on the document itself", () => {
    expect(isWallKey({ code: "Space" }, inside())).toBe(true);
    expect(isWallKey({ code: "Space" }, {})).toBe(true);
    expect(isWallKey({ code: "Space" }, null)).toBe(true);
  });
});

describe("keyIs", () => {
  it("matches the letter on a Latin layout", () => {
    expect(keyIs({ key: "k", code: "KeyK" }, "k")).toBe(true);
    expect(keyIs({ key: "K", code: "KeyK" }, "k")).toBe(true);
  });

  it("matches the physical key when the layout produces another letter", () => {
    expect(keyIs({ key: "л", code: "KeyK" }, "k")).toBe(true);
    expect(keyIs({ key: "я", code: "KeyZ" }, "z")).toBe(true);
  });

  it("does not match a different key", () => {
    expect(keyIs({ key: "j", code: "KeyJ" }, "k")).toBe(false);
    expect(keyIs({ key: "л", code: "KeyL" }, "k")).toBe(false);
  });

  it("copes with an event that has no code, as a synthetic one may", () => {
    expect(keyIs({ key: "k" }, "k")).toBe(true);
    expect(keyIs({ key: "л" }, "k")).toBe(false);
  });
});
