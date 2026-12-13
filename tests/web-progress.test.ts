import { describe, expect, it } from "vitest";
import { computeContentFraction, shouldAutoReaderMode } from "../src/core/web-progress";

describe("web progress and auto reader mode", () => {
  it("enables auto Reader Mode for blogs and personal sites, skips interactive apps", () => {
    expect(shouldAutoReaderMode("https://karl.blog/small-web")).toBe(true);
    expect(shouldAutoReaderMode("https://www.inkandswitch.com/local-first/")).toBe(true);
    expect(shouldAutoReaderMode("https://www.youtube.com/watch?v=abc")).toBe(false);
    expect(shouldAutoReaderMode("https://x.com/user/status/123")).toBe(false);
    expect(shouldAutoReaderMode("https://github.com/artem-levchenko/obsidian-goko")).toBe(false);
  });

  it("measures scroll strictly across article bounds, ignoring header and huge footer/comments", () => {
    // Header is 400px tall, article is 2000px tall (400..2400), comments+footer add 3000px below.
    const vh = 800;
    const contentTop = 400;
    const contentHeight = 2000;

    // At top of page or still inside header -> 0%
    expect(computeContentFraction(0, vh, contentTop, contentHeight)).toBe(0);
    expect(computeContentFraction(350, vh, contentTop, contentHeight)).toBe(0);

    // Halfway through the actual article: scroll range is 400 -> (2400 - 800 = 1600), midpoint = 1000 -> 50%
    expect(computeContentFraction(1000, vh, contentTop, contentHeight)).toBeCloseTo(0.5, 2);

    // Bottom of article reaches viewport bottom (scrollY = 1600 -> viewportBottom = 2400) -> 100% Done!
    // Even though 3,000px of comments/footer still sit below y=2400!
    expect(computeContentFraction(1600, vh, contentTop, contentHeight)).toBe(1);
    expect(computeContentFraction(2200, vh, contentTop, contentHeight)).toBe(1);
  });
});
