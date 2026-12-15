import { describe, expect, it } from "vitest";
import { NO_MODIFIERS, openChoice } from "../src/core/open-choice";

describe("openChoice", () => {
  it("keeps a plain open on a desktop inside Obsidian", () => {
    expect(openChoice("desktop", NO_MODIFIERS)).toEqual({
      preferMarkdown: false,
      externalBrowser: false,
    });
  });

  it("sends a plain open on a phone or a tablet to the source in a browser", () => {
    for (const tier of ["phone", "tablet"] as const) {
      expect(openChoice(tier, NO_MODIFIERS)).toEqual({
        preferMarkdown: false,
        externalBrowser: true,
      });
    }
  });

  it("keeps a document in the vault on a plain open, whatever the tier", () => {
    // The PDF is what is being read; the page it was published on is not.
    for (const tier of ["phone", "tablet", "desktop"] as const) {
      expect(openChoice(tier, NO_MODIFIERS, true)).toEqual({
        preferMarkdown: false,
        externalBrowser: false,
      });
    }
  });

  it("still sends a document to the browser when a modifier asks", () => {
    expect(openChoice("tablet", { shift: false, modifier: true }, true).externalBrowser).toBe(true);
  });

  it("gives the browser to a modifier on every tier", () => {
    for (const tier of ["phone", "tablet", "desktop"] as const) {
      expect(openChoice(tier, { shift: false, modifier: true })).toEqual({
        preferMarkdown: false,
        externalBrowser: true,
      });
    }
  });

  it("gives the clipped note to a shift on every tier", () => {
    for (const tier of ["phone", "tablet", "desktop"] as const) {
      expect(openChoice(tier, { shift: true, modifier: false })).toEqual({
        preferMarkdown: true,
        externalBrowser: false,
      });
    }
  });

  it("still lets a modifier outrank shift, as openHubItem reads the flags", () => {
    // The browser flag is read first down there, so a chord holding both has
    // always gone to the browser; the note flag rides along and is ignored.
    for (const tier of ["phone", "tablet", "desktop"] as const) {
      expect(openChoice(tier, { shift: true, modifier: true })).toEqual({
        preferMarkdown: true,
        externalBrowser: true,
      });
    }
  });

  it("reads a missing gesture as a plain open", () => {
    expect(openChoice("tablet")).toEqual(openChoice("tablet", NO_MODIFIERS));
  });
});
