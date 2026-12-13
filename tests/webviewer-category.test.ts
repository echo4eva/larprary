import { describe, expect, it } from "vitest";
import {
  buildCategoryChoices,
  describeWebViewerButton,
  isCategorizableUrl,
} from "../src/core/webviewer-category";
import type { ClippingRecord } from "../src/core/scan";
import type { GokoSettings } from "../src/core/settings";

function makeRecord(overrides: Partial<ClippingRecord> = {}): ClippingRecord {
  return {
    path: "Library/article.md",
    title: "Test Article",
    source: "https://example.com/post",
    description: "",
    categories: [],
    created: "2026-12-13",
    grid: "",
    folder: "",
    cover: "",
    media: [],
    excerpt: "",
    haystack: "",
    properties: {},
    ...overrides,
  };
}

describe("isCategorizableUrl", () => {
  it("accepts http and https URLs and rejects blank or internal pages", () => {
    expect(isCategorizableUrl("https://example.com/a/b")).toBe(true);
    expect(isCategorizableUrl("http://news.ycombinator.com")).toBe(true);
    expect(isCategorizableUrl("about:blank")).toBe(false);
    expect(isCategorizableUrl("")).toBe(false);
    expect(isCategorizableUrl("obsidian://open")).toBe(false);
  });
});

describe("buildCategoryChoices", () => {
  it("reports hasCustomCategories=false when only Inbox or smart views exist", () => {
    const res = buildCategoryChoices({
      homeGridName: "Inbox",
      homeGridIcon: "inbox",
      grids: [{ name: "Unread", icon: "sparkles", rules: { status: ["unread"] } }],
      folders: [],
    });
    expect(res.hasCustomCategories).toBe(false);
    expect(res.choices).toHaveLength(1);
    expect(res.choices[0].isInbox).toBe(true);
  });

  it("orders manual categories and nested subcategories in tree order with inherited colors", () => {
    const res = buildCategoryChoices({
      homeGridName: "Inbox",
      homeGridIcon: "inbox",
      grids: [
        { name: "Research", icon: "book", color: "blue" },
        { name: "Smart", icon: "sparkles", rules: { status: ["unread"] } },
      ],
      folders: [
        { grid: "Research", name: "Papers/AI", icon: "cpu", width: 1 },
        { grid: "Research", name: "Papers", icon: "folder", color: "purple", width: 1 },
      ],
    });
    expect(res.hasCustomCategories).toBe(true);
    expect(res.choices.map((c) => `${c.gridName}::${c.folderName}`)).toEqual([
      "Research::",
      "Research::Papers",
      "Research::Papers/AI",
      "Inbox::",
    ]);
    expect(res.choices[1].color).toBe("purple");
    expect(res.choices[2].color).toBe("blue");
    expect(res.choices[2].label).toContain("↳ AI");
  });
});

describe("describeWebViewerButton", () => {
  const settings: Pick<GokoSettings, "grids" | "folders" | "homeGridName"> = {
    homeGridName: "Inbox",
    grids: [{ name: "Design", icon: "palette", color: "#ff55aa" }],
    folders: [{ grid: "Design", name: "Typography", icon: "type", color: "orange", width: 1 }],
  };

  it("shows Add to category when unsaved or still in Inbox", () => {
    expect(describeWebViewerButton(null, settings, false)).toMatchObject({
      label: "Add to category",
      icon: "folder-plus",
      saved: false,
    });
    expect(describeWebViewerButton(makeRecord({ grid: "" }), settings, false)).toMatchObject({
      label: "Add to category",
      icon: "folder-plus",
      saved: false,
    });
  });

  it("shows category name, icon, and custom color when already filed", () => {
    const top = describeWebViewerButton(makeRecord({ grid: "Design" }), settings, false);
    expect(top).toMatchObject({
      label: "Design",
      icon: "palette",
      color: "#ff55aa",
      saved: true,
    });

    const nested = describeWebViewerButton(
      makeRecord({ grid: "Design", folder: "Typography" }),
      settings,
      false
    );
    expect(nested).toMatchObject({
      label: "Typography",
      icon: "type",
      color: "orange",
      saved: true,
    });
    expect(nested.tooltip).toContain("Design / Typography");
  });

  it("shows busy indicator while saving", () => {
    const busy = describeWebViewerButton(null, settings, true);
    expect(busy.label).toBe("Adding…");
    expect(busy.icon).toBe("loader-2");
  });
});
