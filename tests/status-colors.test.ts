import { describe, expect, it } from "vitest";
import {
  DEFAULT_ITEM_ICON_COLORS,
  DEFAULT_STATUS_COLORS,
  buildItemIconColorCssVars,
  buildStatusColorCssVars,
  normalizeItemIconColors,
  normalizeStatusColors,
  resolveItemIconColor,
  resolveStatusStyle,
} from "../src/core/status-colors";

describe("status-colors", () => {
  it("defaults unread/seen/reference to gray, reading to orange, and done to green", () => {
    expect(DEFAULT_STATUS_COLORS).toEqual({
      unread: "gray",
      reading: "orange",
      seen: "gray",
      done: "green",
      reference: "gray",
    });

    expect(resolveStatusStyle("seen", "custom").fg).toBe("var(--text-muted)");
    expect(resolveStatusStyle("unread", "custom").fg).toBe("var(--text-muted)");
    expect(resolveStatusStyle("reference", "custom").fg).toBe("var(--text-muted)");
    expect(resolveStatusStyle("reading", "custom").fill).toBe("var(--color-orange)");
    expect(resolveStatusStyle("done", "custom").fill).toBe("var(--color-green)");
  });

  it("supports accent-for-all and gray-for-all modes", () => {
    expect(resolveStatusStyle("reading", "accent").fill).toBe("var(--interactive-accent)");
    expect(resolveStatusStyle("seen", "accent").fg).toBe("var(--interactive-accent)");
    expect(resolveStatusStyle("done", "accent").solidBg).toBe("var(--interactive-accent)");

    expect(resolveStatusStyle("reading", "gray").fill).toBe("var(--text-muted)");
    expect(resolveStatusStyle("done", "gray").fg).toBe("var(--text-muted)");
  });

  it("supports custom named theme colors and hex values", () => {
    const custom = normalizeStatusColors({
      seen: "purple",
      reading: "#ff6600",
      done: "not-a-color",
    });
    expect(custom.seen).toBe("purple");
    expect(custom.reading).toBe("#ff6600");
    expect(custom.done).toBe("green");

    const vars = buildStatusColorCssVars("custom", custom);
    expect(vars["--hub-st-seen-fg"]).toBe("var(--color-purple)");
    expect(vars["--hub-st-reading-fill"]).toBe("#ff6600");
  });

  it("supports gray, accent, and custom per-type item icon colors", () => {
    expect(DEFAULT_ITEM_ICON_COLORS.web).toBe("gray");
    expect(resolveItemIconColor("video", "gray")).toBe("var(--text-muted)");
    expect(resolveItemIconColor("web", "accent")).toBe("var(--interactive-accent)");

    const custom = normalizeItemIconColors({ video: "orange", pdf: "#e11d48", epub: "bad" });
    expect(custom.video).toBe("orange");
    expect(custom.pdf).toBe("#e11d48");
    expect(custom.epub).toBe("gray");

    const vars = buildItemIconColorCssVars("custom", custom);
    expect(vars["--hub-kind-video"]).toBe("var(--color-orange)");
    expect(vars["--hub-kind-pdf"]).toBe("#e11d48");
    expect(vars["--hub-kind-web"]).toBe("var(--text-muted)");
  });
});
