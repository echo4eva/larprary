import { describe, expect, it } from "vitest";
import { buildWebClipperTemplate, webClipperFilename } from "../src/core/web-clipper";

describe("buildWebClipperTemplate", () => {
  it("creates a clean Inbox-default template with no grid key", () => {
    const tpl = buildWebClipperTemplate({
      clippingsFolder: "Clippings/",
      homeName: "Inbox",
    });

    expect(tpl.schemaVersion).toBe("0.1.0");
    expect(tpl.name).toBe("Larprary: Inbox");
    expect(tpl.path).toBe("Clippings");
    expect(tpl.behavior).toBe("create");
    expect(tpl.properties.find((p) => p.name === "grid")).toBeUndefined();
    expect(tpl.properties.find((p) => p.name === "tags")?.value).toBe("");
  });

  it("wires frontmatter grid, folder, status, and default tags for a category", () => {
    const tpl = buildWebClipperTemplate({
      clippingsFolder: "Clippings",
      grid: "interesting",
      folder: "short form",
      autoReference: true,
      defaultTags: ["#video", "Video", "inspo"],
    });

    expect(tpl.name).toBe("Larprary: interesting / short form");
    expect(tpl.path).toBe("Clippings");
    expect(tpl.properties.find((p) => p.name === "grid")?.value).toBe("interesting");
    expect(tpl.properties.find((p) => p.name === "folder")?.value).toBe("short form");
    expect(tpl.properties.find((p) => p.name === "status")?.value).toBe("reference");
    expect(tpl.properties.find((p) => p.name === "tags")?.value).toBe("video, inspo");
  });

  it("uses nested folder paths instead of grid/folder frontmatter when gridsFollowFolders is enabled", () => {
    const tpl = buildWebClipperTemplate({
      clippingsFolder: "Clippings",
      grid: "blogs",
      folder: "tech",
      gridsFollowFolders: true,
    });

    expect(tpl.path).toBe("Clippings/blogs/tech");
    expect(tpl.properties.find((p) => p.name === "grid")).toBeUndefined();
    expect(tpl.properties.find((p) => p.name === "folder")).toBeUndefined();
  });

  it("wires the folder key alone for an Inbox subcategory, which has no grid", () => {
    const tpl = buildWebClipperTemplate({
      clippingsFolder: "Clippings",
      homeName: "Inbox",
      folder: "reading",
    });

    expect(tpl.name).toBe("Larprary: Inbox / reading");
    expect(tpl.path).toBe("Clippings");
    expect(tpl.properties.find((p) => p.name === "grid")).toBeUndefined();
    expect(tpl.properties.find((p) => p.name === "folder")?.value).toBe("reading");
  });

  it("names an Inbox subcategory after the home grid the vault actually uses", () => {
    const tpl = buildWebClipperTemplate({
      clippingsFolder: "Clippings",
      homeName: "Loose",
      folder: "reading",
    });

    expect(tpl.name).toBe("Larprary: Loose / reading");
  });

  it("moves an Inbox subcategory into its own subfolder when gridsFollowFolders is enabled", () => {
    const tpl = buildWebClipperTemplate({
      clippingsFolder: "Clippings",
      folder: "reading",
      gridsFollowFolders: true,
    });

    expect(tpl.name).toBe("Larprary: Inbox / reading");
    expect(tpl.path).toBe("Clippings/reading");
    expect(tpl.properties.find((p) => p.name === "grid")).toBeUndefined();
    expect(tpl.properties.find((p) => p.name === "folder")).toBeUndefined();
  });

  it("produces clean kebab-case download filenames", () => {
    expect(webClipperFilename("Larprary: interesting / short form")).toBe(
      "larprary-interesting-short-form-template.json"
    );
  });
});
