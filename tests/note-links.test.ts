import { describe, expect, it } from "vitest";
import {
  aggregateNoteLinks,
  archiveNoteLinkKeys,
  canonicalLinkKey,
  extractLinksFromMarkdown,
  matchesScanFolders,
  unarchiveNoteLinkKeys,
} from "../src/core/note-links";

describe("From Notes external link extraction", () => {
  it("extracts bare URLs, markdown links, and angle URLs while skipping code and frontmatter", () => {
    const md = [
      "---",
      "source: https://ignored-frontmatter.example.com",
      "---",
      "",
      "- Cool personal site: https://karl.blog/small-web.",
      "- Read [Local-First Software](https://www.inkandswitch.com/local-first/) soon",
      "- Direct <https://are.na/explore>",
      "- Ignore inline code `https://code.example.com/skip`",
      "- Ignore image ![photo](https://cdn.example.com/pic.png)",
      "```ts",
      "const u = 'https://fenced.example.com/skip';",
      "```",
    ].join("\n");

    const hits = extractLinksFromMarkdown(md, "Daily/2026-12-12.md", 1000);
    expect(hits.map((h) => h.url)).toEqual([
      "https://karl.blog/small-web",
      "https://www.inkandswitch.com/local-first/",
      "https://are.na/explore",
    ]);
    expect(hits[0].context).toContain("Cool personal site:");
    expect(hits[1].title).toBe("Local-First Software");
    expect(hits[0].line).toBe(5);
  });

  it("deduplicates across notes, upgrades titles, and marks already-saved URLs", () => {
    const a = extractLinksFromMarkdown("Check https://karl.blog/small-web", "Daily/2026-12-10.md", 100);
    const b = extractLinksFromMarkdown("Love [Small Web](https://karl.blog/small-web/)", "Daily/2026-12-12.md", 200);
    const saved = new Map<string, string>([
      [canonicalLinkKey("https://karl.blog/small-web"), "Clippings/small-web.md"],
    ]);

    const entries = aggregateNoteLinks([...a, ...b], saved);
    expect(entries).toHaveLength(1);
    expect(entries[0].title).toBe("Small Web");
    expect(entries[0].occurrences).toHaveLength(2);
    expect(entries[0].occurrences[0].notePath).toBe("Daily/2026-12-12.md");
    expect(entries[0].savedPath).toBe("Clippings/small-web.md");
  });

  it("filters scanned notes by zero, one, or multiple configured folders without prefix bleed", () => {
    expect(matchesScanFolders("Daily/2026-12-13.md", [])).toBe(true);
    expect(matchesScanFolders("Random.md", [])).toBe(true);
    expect(matchesScanFolders("Daily/2026-12-13.md", ["Daily"])).toBe(true);
    expect(matchesScanFolders("Daily/2026/12-13.md", ["Daily/"])).toBe(true);
    expect(matchesScanFolders("DailyArchive/old.md", ["Daily"])).toBe(false);
    expect(matchesScanFolders("Reading/Notes/a.md", ["Daily", "Reading/Notes"])).toBe(true);
    expect(matchesScanFolders("Work/todo.md", ["Daily", "Reading/Notes"])).toBe(false);
  });

  it("knows a post on X by its address with one of its pictures or videos open", () => {
    const post = canonicalLinkKey("https://x.com/someone/status/1234567890123456789");
    expect(canonicalLinkKey("https://x.com/someone/status/1234567890123456789/photo/2")).toBe(post);
    expect(canonicalLinkKey("https://x.com/someone/status/1234567890123456789/video/1/")).toBe(post);
    expect(canonicalLinkKey("https://example.com/status/12/photo/1")).toBe("https://example.com/status/12/photo/1");
  });

  it("archives and restores note links by canonical URL key without duplicates", () => {
    const archived = archiveNoteLinkKeys(
      [],
      ["https://www.example.com/post/?utm_source=x", "https://example.com/post"]
    );
    expect(archived).toEqual(["https://example.com/post"]);

    const restored = unarchiveNoteLinkKeys(archived, ["https://example.com/post/"]);
    expect(restored).toEqual([]);
  });
});
