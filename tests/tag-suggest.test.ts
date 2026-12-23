import { describe, expect, it } from "vitest";
import {
  changeTags,
  knownSpelling,
  suggestValues,
  typedValues,
  withTags,
} from "../src/core/tag-suggest";

const KNOWN = [
  { value: "archive", count: 4 },
  { value: "creator", count: 9 },
  { value: "clippings", count: 27 },
  { value: "clip", count: 1 },
  { value: "project/clips", count: 40 },
  { value: "eclipse", count: 50 },
];
const offered = (typed: string, chosen: string[] = [], limit = 5) =>
  suggestValues(KNOWN, new Set(chosen), typed, limit);
const values = (typed: string, chosen: string[] = [], limit = 5) =>
  offered(typed, chosen, limit).options.map((o) => o.value);

describe("changeTags", () => {
  it("takes a tag out of whichever list holds it, however it is written", () => {
    expect(changeTags({ tags: ["#Design", "type"], categories: ["design", "Books"] }, [], ["design"])).toEqual({
      tags: ["type"],
      categories: ["Books"],
    });
    expect(changeTags({ tags: undefined, categories: "design" }, [], ["Design"])).toEqual({
      tags: undefined,
      categories: undefined,
    });
  });

  it("adds to tags, and not again what a category already says", () => {
    const held = { tags: "type", categories: ["Books"] };
    expect(changeTags(held, ["#new", "books", "Type"], [])).toEqual({
      tags: ["type", "new"],
      categories: ["Books"],
    });
  });

  it("leaves categories as they are written when nothing comes out of them", () => {
    expect(changeTags({ tags: ["a"], categories: "Books" }, [], ["a"]).categories).toBe("Books");
  });
});

describe("suggestValues", () => {
  it("puts the exact value first, then the start of one, then the start of a part", () => {
    expect(values("clip")).toEqual(["clip", "clippings", "project/clips", "eclipse"]);
  });

  it("offers the most used when nothing is typed", () => {
    expect(values("", [], 3)).toEqual(["eclipse", "project/clips", "clippings"]);
  });

  it("leaves out what the item already has", () => {
    expect(values("clip", ["clippings"])).toEqual(["clip", "project/clips", "eclipse"]);
  });

  it("offers a new value only when nothing is spelled that way", () => {
    expect(offered("cli").create).toBe("cli");
    expect(offered("CLIP").create).toBeNull();
    expect(offered("mine", ["Mine"]).create).toBeNull();
    expect(offered("").create).toBeNull();
  });
});

describe("typedValues", () => {
  it("splits on commas and makes a valid tag of each", () => {
    expect(typedValues(" #design, machine learning,, ", true)).toEqual(["design", "machine-learning"]);
  });

  it("keeps the spaces of any other property", () => {
    expect(typedValues("Kev Quirk", false)).toEqual(["Kev Quirk"]);
  });
});

describe("knownSpelling", () => {
  it("takes the spelling already in use", () => {
    expect(knownSpelling(KNOWN, "Clippings")).toBe("clippings");
    expect(knownSpelling(KNOWN, "New")).toBe("New");
  });
});

describe("withTags", () => {
  it("adds only what a note does not have, whatever its case or #", () => {
    expect(withTags(["#Design", "clippings"], ["design", "video", "video"])).toEqual([
      "#Design",
      "clippings",
      "video",
    ]);
  });

  it("reads one tag written as plain text, and a note without any", () => {
    expect(withTags("clippings", ["design"])).toEqual(["clippings", "design"]);
    expect(withTags(undefined, ["design"])).toEqual(["design"]);
    expect(withTags(null, [])).toEqual([]);
  });
});
