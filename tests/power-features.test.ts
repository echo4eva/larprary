import { describe, expect, it } from "vitest";
import { formatItemAnnotationsMarkdown } from "../src/core/export-annotations";
import {
  exportLibraryAsBibtex,
  exportLibraryAsCslJson,
  exportLibraryAsCsv,
  exportLibraryAsMarkdown,
  extractImportUrls,
} from "../src/core/import-export";
import type { ClippingRecord } from "../src/core/scan";
import { defaultTagsForDestination, defaultViewModeForDestination } from "../src/core/spaces";

function makeRecord(partial: Partial<ClippingRecord> & { path: string }): ClippingRecord {
  return {
    path: partial.path,
    title: partial.title ?? "Untitled",
    source: partial.source ?? "",
    description: partial.description ?? "",
    categories: partial.categories ?? [],
    created: partial.created ?? "2026-12-13",
    cover: partial.cover ?? "",
    grid: partial.grid ?? "",
    folder: partial.folder ?? "",
    media: partial.media ?? [],
    excerpt: partial.excerpt ?? "",
    haystack: partial.haystack ?? "",
    properties: partial.properties ?? {},
    quotes: partial.quotes,
    quoteEntries: partial.quoteEntries,
    itemNotes: partial.itemNotes,
    itemNoteEntries: partial.itemNoteEntries,
  };
}

describe("export-annotations", () => {
  it("formats quotes and notes using blockquotes or Obsidian callouts", () => {
    const md = formatItemAnnotationsMarkdown({
      title: "Writing to Think",
      source: "https://example.com/essay",
      quotes: [{ text: "I write to know.", note: "Key takeaway" }],
      notes: [{ text: "Revisit before drafting" }],
      style: "blockquote",
    });
    expect(md).toContain("## [Writing to Think](https://example.com/essay)");
    expect(md).toContain("> I write to know.");
    expect(md).toContain("- Key takeaway");
    expect(md).toContain("- Revisit before drafting");

    const callout = formatItemAnnotationsMarkdown({
      title: "Writing to Think",
      quotes: [{ text: "Line one\nLine two" }],
      notes: [],
      style: "callout",
    });
    expect(callout).toContain("> [!quote]\n> Line one\n> Line two");
  });
});

describe("import-export", () => {
  it("extracts and deduplicates URLs from text, HTML bookmarks, and CSVs", () => {
    const html = `
      <DT><A HREF="https://paulgraham.com/essay.html">Essay</A>
      <DT><A HREF="https://paulgraham.com/essay.html/">Duplicate trailing slash</A>
      "Title","https://example.org/a?x=1&amp;y=2",tag1
      Check out https://karl.blog/post.
    `;
    const urls = extractImportUrls(html);
    expect(urls.map((u) => u.url)).toEqual([
      "https://paulgraham.com/essay.html",
      "https://example.org/a?x=1&y=2",
      "https://karl.blog/post",
    ]);
  });

  it("exports Markdown, CSV, BibTeX, and CSL JSON cleanly", () => {
    const rec = makeRecord({
      path: "Clippings/essay.md",
      title: "Writing, & Thinking",
      source: "https://paulgraham.com/writing.html",
      grid: "Essays",
      folder: "Craft",
      created: "2026-12-13",
      properties: {
        tags: ["writing", "craft"],
        author: ["Paul Graham"],
        status: ["reading"],
        progress: ["50"],
      },
      quoteEntries: [{ text: "Clarity comes from rewriting." }],
      itemNoteEntries: [{ text: "Good reference" }],
    });

    const md = exportLibraryAsMarkdown([rec], {
      title: "Essays",
      includeAnnotations: true,
    });
    expect(md).toContain("# Essays");
    expect(md).toContain("[Writing, & Thinking](https://paulgraham.com/writing.html)");
    expect(md).toContain("#writing #craft");
    expect(md).toContain("> Clarity comes from rewriting.");

    const csv = exportLibraryAsCsv([rec]);
    expect(csv).toContain('"Writing, & Thinking"');
    expect(csv).toContain("Essays / Craft");
    expect(csv).toContain("50%");

    const bib = exportLibraryAsBibtex([rec]);
    expect(bib).toContain("@misc{");
    expect(bib).toContain("author = {Paul Graham}");
    expect(bib).toContain("year = {2026}");

    const csl = JSON.parse(exportLibraryAsCslJson([rec])) as Array<Record<string, unknown>>;
    expect(csl).toHaveLength(1);
    expect(csl[0].title).toBe("Writing, & Thinking");
    expect(csl[0].URL).toBe("https://paulgraham.com/writing.html");
  });
});

describe("per-category defaults", () => {
  const grids = [
    { name: "Design", icon: "palette", defaultViewMode: "wall" as const, defaultTags: ["design"] },
    { name: "Papers", icon: "file-text", defaultViewMode: "table" as const, defaultTags: ["research"] },
  ];
  const folders = [
    { name: "UI", icon: "folder", grid: "Design", width: 1 as const, defaultTags: ["ui"] },
    {
      name: "UI/Motion",
      icon: "folder",
      grid: "Design",
      width: 1 as const,
      defaultViewMode: "table" as const,
      defaultTags: ["motion", "design"],
    },
  ];

  it("collects deduplicated default tags across category and nested ancestors", () => {
    expect(defaultTagsForDestination("Design", "UI/Motion", grids, folders, "Inbox")).toEqual([
      "design",
      "ui",
      "motion",
    ]);
    expect(defaultTagsForDestination("Papers", "", grids, folders, "Inbox")).toEqual(["research"]);
    expect(defaultTagsForDestination("Inbox", "", grids, folders, "Inbox")).toEqual([]);
  });

  it("resolves deepest nested folder default view mode, falling back to parent category", () => {
    expect(defaultViewModeForDestination("Design", "", grids, folders, "Inbox")).toBe("wall");
    expect(defaultViewModeForDestination("Design", "UI", grids, folders, "Inbox")).toBe("wall");
    expect(defaultViewModeForDestination("Design", "UI/Motion", grids, folders, "Inbox")).toBe(
      "table"
    );
    expect(defaultViewModeForDestination("Inbox", "", grids, folders, "Inbox")).toBeNull();
  });

  it("resolves a grid that opens as a whiteboard", () => {
    const boards = [{ name: "inspiration", icon: "layout-grid", defaultViewMode: "board" as const }];
    expect(defaultViewModeForDestination("inspiration", "", boards, [], "Inbox")).toBe("board");
  });
});
