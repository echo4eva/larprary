import { describe, expect, it } from "vitest";
import { buildWebClipperTemplate, webClipperFilename } from "../src/core/web-clipper";

describe("buildWebClipperTemplate", () => {
  it("creates a clean Inbox-default template with no grid key", () => {
    const tpl = buildWebClipperTemplate({
      clippingsFolder: "Clippings/",
      homeName: "Inbox",
    });

    expect(tpl.schemaVersion).toBe("0.1.0");
    expect(tpl.name).toBe("Library — Inbox");
    expect(tpl.path).toBe("Clippings");
    expect(tpl.behavior).toBe("create");
    expect(tpl.properties.find((p) => p.name === "grid")).toBeUndefined();
    expect(tpl.properties.find((p) => p.name === "tags")?.value).toBe("clippings");
  });

  it("wires frontmatter grid, folder, status, and default tags for a category", () => {
    const tpl = buildWebClipperTemplate({
      clippingsFolder: "Clippings",
      grid: "interesting",
      folder: "short form",
      autoReference: true,
      defaultTags: ["#video", "Clippings", "inspo"],
    });

    expect(tpl.name).toBe("Library — interesting / short form");
    expect(tpl.path).toBe("Clippings");
    expect(tpl.properties.find((p) => p.name === "grid")?.value).toBe("interesting");
    expect(tpl.properties.find((p) => p.name === "folder")?.value).toBe("short form");
    expect(tpl.properties.find((p) => p.name === "status")?.value).toBe("reference");
    expect(tpl.properties.find((p) => p.name === "tags")?.value).toBe("clippings, video, inspo");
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

  it("produces clean kebab-case download filenames", () => {
    expect(webClipperFilename("Library — interesting / short form")).toBe(
      "library-interesting-short-form-template.json"
    );
  });
});
