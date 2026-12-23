import { afterEach, describe, expect, it } from "vitest";
import { appName, useBoringName, withAppName } from "../src/core/app-name";
import { DEFAULT_SETTINGS } from "../src/core/settings";
import { guideMarkdown } from "../src/core/guide";

afterEach(() => useBoringName(false));

describe("the name on screen", () => {
  it("is Larprary until someone asks for the boring one", () => {
    expect(appName()).toBe("Larprary");
    expect(withAppName("Let Library edit tags")).toBe("Let Larprary edit tags");
    useBoringName(true);
    expect(appName()).toBe("Library");
    expect(withAppName("Let Library edit tags")).toBe("Let Library edit tags");
  });

  it("leaves the ordinary word alone", () => {
    expect(withAppName("in the rest of the library")).toBe("in the rest of the library");
  });

  it("reaches the guide", () => {
    expect(guideMarkdown(DEFAULT_SETTINGS)).not.toMatch(/\bLibrary\b/);
    useBoringName(true);
    expect(guideMarkdown(DEFAULT_SETTINGS)).not.toContain("Larprary");
  });
});
