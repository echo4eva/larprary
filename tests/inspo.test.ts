import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { afterAll, describe, expect, it } from "vitest";
import {
  boardEntry,
  boardText,
  onBoard,
  parseInspoArgs,
  sortEntries,
  takeText,
} from "../src/core/inspo";

const NOTE = [
  "---",
  'title: "Rocket illustration"',
  'source: "https://example.com/rocket"',
  "take: Bold flat shapes, one accent colour",
  "tags:",
  '  - "clippings"',
  "  - design",
  'cover: "Attachments/rocket.png"',
  'grid: "inspiration"',
  "---",
  "",
  "![[Attachments/rocket.png]]",
].join("\n");

describe("takeText", () => {
  it("folds a block into one line", () => {
    expect(takeText("Bold shapes,\n  one accent\n")).toBe("Bold shapes, one accent");
  });

  it("joins a list of lines", () => {
    expect(takeText(["Bold shapes", "one accent"])).toBe("Bold shapes one accent");
  });

  it("is empty for a missing value, a number and an empty line", () => {
    expect(takeText(undefined)).toBe("");
    expect(takeText(42)).toBe("");
    expect(takeText("   ")).toBe("");
  });
});

describe("boardEntry", () => {
  it("reads the card off the note", () => {
    const entry = boardEntry("clippings/rocket.md", NOTE);
    expect(entry.title).toBe("Rocket illustration");
    expect(entry.take).toBe("Bold flat shapes, one accent colour");
    expect(entry.tags).toEqual(["clippings", "design"]);
    expect(entry.image).toBe("Attachments/rocket.png");
    expect(entry.source).toBe("https://example.com/rocket");
  });

  it("falls back to the file's name where a note has no title", () => {
    const entry = boardEntry("clippings/Fish & Chips.md", "---\ngrid: inspiration\n---\n");
    expect(entry.title).toBe("Fish & Chips");
  });

  it("reads a tag list written on one line", () => {
    const entry = boardEntry("a.md", "---\ntags: [design, type]\n---\n");
    expect(entry.tags).toEqual(["design", "type"]);
  });

  it("takes the first embed as the picture when no cover is set", () => {
    const entry = boardEntry("a.md", "---\ntitle: A\n---\n\n![[Attachments/a.png|400]]\n");
    expect(entry.image).toBe("Attachments/a.png");
  });

  it("belongs to the board its grid names, and to no other", () => {
    expect(onBoard(NOTE, "inspiration")).toBe(true);
    expect(onBoard(NOTE, "Inspiration")).toBe(true);
    expect(onBoard(NOTE, "design")).toBe(false);
    expect(onBoard("---\ntitle: A\n---\n", "inspiration")).toBe(false);
  });
});

describe("boardText", () => {
  const entry = boardEntry("clippings/rocket.md", NOTE);

  it("prints the title, tags, take, picture and source", () => {
    expect(boardText("inspiration", [entry])).toBe(
      [
        "inspiration: 1 card",
        "",
        "Rocket illustration (clippings, design)",
        "  take: Bold flat shapes, one accent colour",
        "  image: Attachments/rocket.png",
        "  source: https://example.com/rocket",
        "",
      ].join("\n")
    );
  });

  it("leaves out a line a card has nothing to say for", () => {
    const bare = boardEntry("clippings/a.md", "---\ntitle: A\n---\n");
    expect(boardText("inspiration", [bare])).toBe("inspiration: 1 card\n\nA\n");
  });

  it("sorts by title, then by path, so two runs agree", () => {
    const items = [
      boardEntry("b/zeta.md", "---\ntitle: Zeta\n---\n"),
      boardEntry("a/alpha.md", "---\ntitle: Alpha\n---\n"),
      boardEntry("a/alpha2.md", "---\ntitle: alpha\n---\n"),
    ];
    expect(sortEntries(items).map((item) => item.path)).toEqual([
      "a/alpha.md",
      "a/alpha2.md",
      "b/zeta.md",
    ]);
  });
});

describe("parseInspoArgs", () => {
  it("defaults to the inspiration board in the design vault", () => {
    const args = parseInspoArgs([], "/Users/me");
    expect(args.vault).toBe("/Users/me/Documents/small");
    expect(args.board).toBe("inspiration");
    expect(args.limit).toBe(0);
    expect(args.json).toBe(false);
    expect(args.error).toBe("");
  });

  it("takes the vault from the first argument, from $INSPO_VAULT, or from a path", () => {
    expect(parseInspoArgs(["/vaults/one"], "/Users/me").vault).toBe("/vaults/one");
    expect(parseInspoArgs([], "/Users/me", "/vaults/two").vault).toBe("/vaults/two");
    expect(parseInspoArgs(["/vaults/one"], "/Users/me", "/vaults/two").vault).toBe("/vaults/one");
    expect(parseInspoArgs(["~/vaults/three"], "/Users/me").vault).toBe("/Users/me/vaults/three");
  });

  it("reads the flags, in either spelling", () => {
    const args = parseInspoArgs(["--board", "design", "--limit", "5", "--json"], "/Users/me");
    expect(args.board).toBe("design");
    expect(args.limit).toBe(5);
    expect(args.json).toBe(true);
    expect(parseInspoArgs(["--board=mood"], "/Users/me").board).toBe("mood");
    expect(parseInspoArgs(["--limit=3"], "/Users/me").limit).toBe(3);
  });

  it("says what is wrong rather than reading a bad limit as everything", () => {
    expect(parseInspoArgs(["--limit", "many"], "/Users/me").error).toContain("--limit");
    expect(parseInspoArgs(["--limit", "0"], "/Users/me").error).toContain("--limit");
    expect(parseInspoArgs(["--nope"], "/Users/me").error).toContain("--nope");
  });
});

describe("bin/inspo against a vault", () => {
  const vault = mkdtempSync(join(tmpdir(), "inspo-"));
  mkdirSync(join(vault, "clippings"));
  mkdirSync(join(vault, "Attachments"));
  writeFileSync(join(vault, "clippings", "rocket.md"), NOTE);
  writeFileSync(
    join(vault, "clippings", "elsewhere.md"),
    '---\ntitle: "Elsewhere"\ngrid: "design"\n---\n'
  );
  writeFileSync(join(vault, "clippings", "plain.md"), '---\ntitle: "Plain"\ngrid: "inspiration"\n---\n');
  const script = join(import.meta.dirname, "..", "bin", "inspo");
  const run = (...args: string[]): string =>
    execFileSync(process.execPath, [script, vault, ...args], { encoding: "utf8" });

  afterAll(() => rmSync(vault, { recursive: true, force: true }));

  it("prints the board, and only what is filed on it", () => {
    const text = run();
    expect(text).toContain("inspiration: 2 cards");
    expect(text).toContain("  take: Bold flat shapes, one accent colour");
    expect(text).toContain("  image: Attachments/rocket.png");
    expect(text).not.toContain("Elsewhere");
  });

  it("takes the number of cards asked for", () => {
    expect(run("--limit", "1")).toContain("inspiration: 1 card");
  });

  it("prints data for a script to read", () => {
    const parsed = JSON.parse(run("--json", "--limit", "1")) as Array<Record<string, unknown>>;
    expect(parsed).toHaveLength(1);
    expect(parsed[0].path).toBe("clippings/plain.md");
    expect(parsed[0].title).toBe("Plain");
  });

  it("prints an empty board rather than failing on a grid nothing is filed under", () => {
    expect(run("--board", "nothing")).toBe("nothing: 0 cards\n");
  });

  it("says where it looked when the vault is not there", () => {
    expect(() =>
      execFileSync(process.execPath, [script, join(vault, "missing")], { encoding: "utf8", stdio: "pipe" })
    ).toThrow();
  });
});
