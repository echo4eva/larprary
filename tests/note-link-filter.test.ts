import { describe, expect, it } from "vitest";
import {
  activeRuleCount,
  filterFromLegacyFolders,
  filterNoteLinks,
  matchesNoteFilter,
} from "../src/core/note-link-filter";
import type { NoteFilterGroup } from "../src/core/note-link-filter";
import type { NoteLinkEntry } from "../src/core/note-links";

function entry(url: string, domain: string, notePath: string, savedPath: string | null = null): NoteLinkEntry {
  const noteTitle = (notePath.split("/").pop() ?? notePath).replace(/\.md$/, "");
  return {
    url,
    normalizedUrl: url,
    title: noteTitle + " link",
    domain,
    occurrences: [{ notePath, noteTitle, line: 1, context: "", mtime: 100 }],
    latestMtime: 100,
    savedPath,
  };
}

describe("Bases-style From Notes filter", () => {
  const items = [
    entry("https://karl.blog/a", "karl.blog", "Daily/2026-12-12.md", null),
    entry("https://github.com/x/y", "github.com", "Daily/2026/12-13.md", null),
    entry("https://news.ycombinator.com/1", "news.ycombinator.com", "DailyArchive/old.md", null),
    entry("https://are.na/c", "are.na", "Reading/Notes/ideas.md", "Clippings/ideas.md"),
  ];

  it("matches multiple folders with ANY (OR) including nested subfolders without prefix bleed", () => {
    const group: NoteFilterGroup = {
      match: "any",
      rules: [
        { id: "1", field: "folder", op: "is", value: "Daily" },
        { id: "2", field: "folder", op: "is", value: "Reading/Notes" },
      ],
    };
    expect(activeRuleCount(group)).toBe(2);
    expect(filterNoteLinks(items, group).map((e) => e.domain)).toEqual([
      "karl.blog",
      "github.com",
      "are.na",
    ]);
  });

  it("supports ALL (AND) combining folder exclusion, domain, and status", () => {
    const group: NoteFilterGroup = {
      match: "all",
      rules: [
        { id: "1", field: "folder", op: "is_not", value: "DailyArchive" },
        { id: "2", field: "status", op: "is", value: "unsaved" },
        { id: "3", field: "domain", op: "contains", value: "github" },
      ],
    };
    expect(filterNoteLinks(items, group).map((e) => e.domain)).toEqual(["github.com"]);
    expect(matchesNoteFilter(items[3], group)).toBe(false);
  });

  it("migrates legacy noteLinkFolders cleanly", () => {
    const g = filterFromLegacyFolders(["Daily", "Reading/Notes"]);
    expect(g.match).toBe("any");
    expect(g.rules).toHaveLength(2);
    expect(g.rules[0]).toMatchObject({ field: "folder", op: "is", value: "Daily" });
  });
});
