import { describe, expect, it } from "vitest";
import {
  DEFAULT_STATUS_COLORS,
  buildStatusColorCssVars,
  normalizeStatusColors,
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
});
