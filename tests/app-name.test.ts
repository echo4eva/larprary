import { afterEach, describe, expect, it } from "vitest";
import { appName, usePlainName, withAppName } from "../src/core/app-name";
import { DEFAULT_SETTINGS } from "../src/core/settings";
import { guideMarkdown } from "../src/core/guide";

afterEach(() => usePlainName(false));

describe("the name on screen", () => {
  it("is Larprary until someone asks for the plain one", () => {
    expect(appName()).toBe("Larprary");
    expect(withAppName("Let Library edit tags")).toBe("Let Larprary edit tags");
    usePlainName(true);
    expect(appName()).toBe("Library");
    expect(withAppName("Let Library edit tags")).toBe("Let Library edit tags");
  });

  it("leaves the ordinary word alone", () => {
    expect(withAppName("in the rest of the library")).toBe("in the rest of the library");
  });

  it("reaches the guide", () => {
    expect(guideMarkdown(DEFAULT_SETTINGS)).not.toMatch(/\bLibrary\b/);
    usePlainName(true);
    expect(guideMarkdown(DEFAULT_SETTINGS)).not.toContain("Larprary");
  });
});
