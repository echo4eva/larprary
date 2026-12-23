import { describe, expect, it } from "vitest";

import type { BasesOperator, SavedBasesView, ViewPlace } from "../src/core/bases-filter";
import type { FolderSpace } from "../src/core/folders";
import { carriedPlace, repointFilter, repointViews, standingPlace } from "../src/core/saved-views";

const view = (place?: ViewPlace): SavedBasesView => ({
  id: "sv",
  name: "Unread",
  filter: { match: "all", rules: [] },
  ...(place ? { place } : {}),
});
const at = (grid: string, folder = ""): ViewPlace => ({ grid, folder });

describe("standingPlace", () => {
  const grids = [{ name: "Craft" }];
  const folder = (grid: string, name: string): FolderSpace => ({ grid, name, icon: "folder", width: 1 });
  const folders = [folder("Craft", "Papers"), folder("", "Drafts")];
  const of = (place?: ViewPlace): ViewPlace | null => standingPlace(view(place), grids, folders);

  it("opens a view where it was made, the inbox included", () => {
    expect(of(at("Craft"))).toEqual(at("Craft"));
    expect(of(at("Craft", "Papers"))).toEqual(at("Craft", "Papers"));
    expect(of(at("", "Drafts"))).toEqual(at("", "Drafts"));
  });

  it("opens the whole library for a view without a category, or one whose category has gone", () => {
    expect(of()).toBeNull();
    expect(of(at("Gone", "Papers"))).toBeNull();
  });

  it("opens the category when the subcategory has gone or is another category's", () => {
    expect(of(at("Craft", "Drafts"))).toEqual(at("Craft"));
  });
});

describe("carriedPlace", () => {
  it("takes every subcategory of a renamed category along under its own name", () => {
    const go = (place: ViewPlace): ViewPlace | null => carriedPlace(place, at("Craft"), at("Making"));
    expect(go(at("Craft", "Papers"))).toEqual(at("Making", "Papers"));
    expect(go(at("Craft", "Papers/AI"))).toEqual(at("Making", "Papers/AI"));
    expect(go(at("Craft"))).toEqual(at("Making"));
  });

  it("answers null for a place elsewhere", () => {
    expect(carriedPlace(at("Work", "Papers"), at("Craft"), at("Making"))).toBeNull();
    expect(carriedPlace(at("Craft"), at("Craft", "Papers"), at("Papers"))).toBeNull();
  });
});

describe("repointViews", () => {
  const go = (place: ViewPlace, from: ViewPlace, to: ViewPlace): ViewPlace | undefined =>
    repointViews([view(place)], from, to, "Inbox")[0].place;

  it("follows a renamed category, with the subcategory the view is in", () => {
    expect(go(at("Craft", "Papers/AI"), at("Craft"), at("Making"))).toEqual(at("Making", "Papers/AI"));
  });

  it("follows a subcategory, and what is nested in it, to where it went", () => {
    const from = at("Craft", "Papers");
    expect(go(at("Craft", "Papers"), from, at("Work", "Papers"))).toEqual(at("Work", "Papers"));
    expect(go(at("Craft", "Papers/AI"), from, at("Craft", "Texts"))).toEqual(at("Craft", "Texts/AI"));
    expect(go(at("Craft", "Papers/AI"), from, at("Papers"))).toEqual(at("Papers", "AI"));
  });

  it("follows a category that became a subcategory, and comes back", () => {
    const moved = go(at("Papers", "AI"), at("Papers"), at("Craft", "Papers"));
    expect(moved).toEqual(at("Craft", "Papers/AI"));
    expect(go(at("Craft", "Papers/AI"), at("Craft", "Papers"), at("Papers"))).toEqual(at("Papers", "AI"));
  });

  it("leaves a view elsewhere, or in a name that only begins the same, as it is", () => {
    const from = at("Craft", "Papers");
    const views = [view(at("Craft", "Papers old")), view(at("Work", "Papers")), view(at("Craft")), view()];
    expect(repointViews(views, from, at("Work", "Texts"), "Inbox")).toEqual(views);
  });
});

describe("repointFilter", () => {
  const go = (value: string, from: ViewPlace, to: ViewPlace, op: BasesOperator = "is"): string =>
    repointFilter({ match: "all", rules: [{ id: "r", field: "category", op, value }] }, from, to, "Inbox").rules[0]
      .value;

  it("follows a renamed category, with its subcategories, whatever the case it was typed in", () => {
    expect(go("craft", at("Craft"), at("Making"))).toBe("Making");
    expect(go("Craft / Papers/AI", at("Craft"), at("Making"), "is-not")).toBe("Making / Papers/AI");
    expect(go("Craft / Papers/AI", at("Craft", "Papers"), at("Craft", "Texts"))).toBe("Craft / Texts/AI");
  });

  it("follows a subcategory that became a category, and one of the inbox", () => {
    expect(go("Craft / Papers", at("Craft", "Papers"), at("Papers"))).toBe("Papers");
    expect(go("Drafts", at("", "Drafts"), at("", "Sketches"))).toBe("Sketches");
    expect(go("Inbox", at("Inbox"), at("Later"))).toBe("Later");
  });

  it("leaves other categories, pieces of text and other properties alone", () => {
    expect(go("Crafts", at("Craft"), at("Making"))).toBe("Crafts");
    expect(go("Craft", at("Craft"), at("Making"), "contains")).toBe("Craft");
    const tags = { match: "all" as const, rules: [{ id: "r", field: "tags" as const, op: "contains" as const, value: "Craft" }] };
    expect(repointFilter(tags, at("Craft"), at("Making"), "Inbox")).toBe(tags);
  });
});
