import { describe, expect, it } from "vitest";
import { GUIDE_PATH, guideMarkdown, guideOwed, guideStep } from "../src/core/guide";
import type { GuideSettings } from "../src/core/guide";
import { DEFAULT_SETTINGS } from "../src/core/settings";
import { parseRules } from "../src/core/rules";
import { COPY, HEADINGS } from "../src/core/settings-copy";

const defaults: GuideSettings = {
  clippingsFolder: DEFAULT_SETTINGS.clippingsFolder,
  attachmentFolder: DEFAULT_SETTINGS.attachmentFolder,
  sharedClipTarget: DEFAULT_SETTINGS.sharedClipTarget,
  homeGridName: DEFAULT_SETTINGS.homeGridName,
};

describe("guideOwed", () => {
  it("owes a vault Library has never run in", () => {
    expect(guideOwed(null)).toBe(true);
    expect(guideOwed(undefined)).toBe(true);
    expect(guideOwed({})).toBe(true);
  });

  it("owes nothing to a vault that ran a version from before the guide", () => {
    expect(guideOwed({ clippingsFolder: "Library", tileSize: "s" })).toBe(false);
  });

  it("owes nothing once the guide has been shown", () => {
    expect(guideOwed({ clippingsFolder: "Library", guideShown: true })).toBe(false);
    expect(guideOwed({ guideShown: true })).toBe(false);
  });

  it("still owes it when this version saved before it had the chance to show it", () => {
    expect(guideOwed({ clippingsFolder: "Library", guideShown: false })).toBe(true);
  });

  it("does not read the defaults as a vault that has run before", () => {
    // What loadSettings hands on is data.json laid over the defaults, which
    // has every key; the decision has to be made from what was saved.
    expect(guideOwed({ ...DEFAULT_SETTINGS })).toBe(true);
    expect(guideOwed({ ...DEFAULT_SETTINGS, guideShown: true })).toBe(false);
  });
});

describe("guideStep", () => {
  it("writes the note in a fresh vault", () => {
    expect(guideStep(true, false)).toBe("create");
  });

  it("opens a note already there rather than writing over it", () => {
    expect(guideStep(true, true)).toBe("open");
  });

  it("does nothing on a launch that owes nothing, whether or not the note is there", () => {
    expect(guideStep(false, false)).toBe("none");
    expect(guideStep(false, true)).toBe("none");
  });

  it("does nothing on the launch after the first, however the vault was left", () => {
    const first = guideOwed(null);
    expect(guideStep(first, false)).toBe("create");
    const second = guideOwed({ ...DEFAULT_SETTINGS, guideShown: true });
    expect(guideStep(second, true)).toBe("none");
    expect(guideStep(second, false)).toBe("none");
  });
});

describe("GUIDE_PATH", () => {
  it("sits at the root of the vault, out of the clippings folder", () => {
    expect(GUIDE_PATH).not.toContain("/");
  });
});

describe("guideMarkdown", () => {
  it("names the folders the settings hold, not the defaults", () => {
    const text = guideMarkdown({
      ...defaults,
      clippingsFolder: "Reading/Saved",
      attachmentFolder: "Media/Saved",
    });
    expect(text).toContain("`Reading/Saved`");
    expect(text).toContain("`Media/Saved`");
    expect(text).not.toContain("`Clippings`");
    expect(text).not.toContain("`Attachments/Clippings`");
  });

  it("names the default folders in a vault that kept them", () => {
    const text = guideMarkdown(defaults);
    expect(text).toContain("`Clippings`");
    expect(text).toContain("`Attachments/Clippings`");
  });

  it("drops stray slashes, and says so plainly when a folder is the vault root", () => {
    const text = guideMarkdown({ ...defaults, clippingsFolder: "/Saved/", attachmentFolder: "" });
    expect(text).toContain("`Saved`");
    expect(text).toContain("Pictures and videos go to the root of the vault.");
  });

  it("says where a shared clip lands under each setting", () => {
    expect(guideMarkdown({ ...defaults, sharedClipTarget: "last-opened" })).toContain(
      "Shared links go to the category you last had open."
    );
    expect(guideMarkdown({ ...defaults, sharedClipTarget: "home", homeGridName: "Inbox" })).toContain(
      "Shared links go to Inbox."
    );
    expect(guideMarkdown({ ...defaults, sharedClipTarget: "ask" })).toContain(
      "Shared links go to the category you pick each time."
    );
  });

  it("names the settings it sends you to as they are labelled", () => {
    const text = guideMarkdown(defaults);
    // Read from the settings' own copy, so a row renamed there cannot leave
    // the guide sending people to a label that no longer exists.
    for (const name of [
      COPY.clippingsFolder.name,
      COPY.attachmentFolder.name,
      COPY.sharedClipTarget.name,
      COPY.downloadVideos.name,
      COPY.domainRules.name,
      COPY.useResolvers.name,
      COPY.openGuide.button,
      HEADINGS.tools,
      HEADINGS.help,
    ]) {
      expect(text).toContain(`**${name}**`);
    }
  });

  it("gives the phone its shortcut as numbered steps", () => {
    const steps = guideMarkdown(defaults)
      .split("\n")
      .filter((line) => /^\d+\. /.test(line));
    expect(steps.map((line) => line.slice(0, 3))).toEqual(["1. ", "2. ", "3. ", "4. "]);
    expect(steps.join("\n")).toContain("**Get URLs from Input**");
    expect(steps[steps.length - 1]).toContain("`obsidian://larprary?url=`");
  });

  it("gives a domain rule example that the rules parser accepts", () => {
    const line = guideMarkdown(defaults)
      .split("\n")
      .find((entry) => entry.includes("**Domain rules**")) ?? "";
    const example = /`([^`\n]+)`/.exec(line)?.[1] ?? "";
    expect(example).not.toBe("");
    const parsed = parseRules(example);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rules).toHaveLength(1);
  });
});
