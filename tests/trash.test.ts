import { describe, expect, it } from "vitest";
import { deletionNote } from "../src/core/trash";

describe("deletionNote", () => {
  it("never promises a way back when Obsidian deletes for good", () => {
    const note = deletionNote("3 items", { many: true, media: "2 files", trash: "none", onMobile: false });
    expect(note).toContain("deleted for good, with 2 files");
    expect(note).toContain("cannot be undone");
    expect(note).not.toMatch(/trash|restore/);
  });

  it("names the trash the vault is set to use", () => {
    const note = (trash: unknown, onMobile: boolean): string =>
      deletionNote("This item", { many: false, trash, onMobile });
    expect(note("local", false)).toContain(".trash folder");
    expect(note("system", false)).toContain("the computer's trash");
    // The setting is absent until somebody changes it, and means the system's.
    expect(note(undefined, false)).toContain("the computer's trash");
    expect(note("system", true)).toContain(".trash folder if it has none");
  });
});
