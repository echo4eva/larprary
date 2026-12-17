import { describe, expect, it } from "vitest";
import { nativeAppFor, planDetailActions, planInlineRowActions } from "../src/core/detail-actions";
import type { ActionFacts } from "../src/core/detail-actions";

function facts(over: Partial<ActionFacts> = {}): ActionFacts {
  return {
    tier: "desktop",
    source: "https://example.com/post",
    inVault: false,
    hasOffline: false,
    readerModeOptedIn: false,
    hasFile: true,
    canReveal: true,
    ...over,
  };
}

describe("nativeAppFor", () => {
  it("names X for its hosts, with or without www or mobile", () => {
    for (const host of ["x.com", "www.x.com", "mobile.x.com", "twitter.com", "mobile.twitter.com"]) {
      expect(nativeAppFor(`https://${host}/someone/status/123`)).toEqual({ id: "x", label: "X" });
    }
  });

  it("names Substack for substack.com and every subdomain of it", () => {
    for (const host of ["substack.com", "open.substack.com", "someone.substack.com"]) {
      expect(nativeAppFor(`https://${host}/p/a-post`)).toEqual({ id: "substack", label: "Substack" });
    }
  });

  it("has no app for any other host, including look-alikes", () => {
    for (const url of [
      "https://example.com/",
      "https://notx.com/a",
      "https://x.com.example.org/a",
      "https://substack.com.example.org/p/a",
      "https://mysubstack.com/p/a",
      "not a url",
      "",
    ]) {
      expect(nativeAppFor(url)).toBeNull();
    }
  });
});

describe("planDetailActions: the big button", () => {
  it("puts the browser first on a desktop and offers Read under it", () => {
    const plan = planDetailActions(facts());
    expect(plan.primary).toEqual({ kind: "browser", label: "Open in browser", external: false });
    expect(plan.browser).toBe(false);
    expect(plan.read).toBe(true);
  });

  it("keeps the browser first on a desktop even for a link with an app", () => {
    const plan = planDetailActions(facts({ source: "https://x.com/someone/status/123" }));
    expect(plan.primary.kind).toBe("browser");
    expect(plan.browser).toBe(false);
  });

  it("puts the app first on a touch screen when the host has one, with the browser under it", () => {
    for (const tier of ["phone", "tablet"] as const) {
      const plan = planDetailActions(facts({ tier, source: "https://x.com/someone/status/123" }));
      expect(plan.primary).toEqual({ kind: "app", app: { id: "x", label: "X" }, label: "Open in X" });
      expect(plan.browser).toBe(true);
    }
    const substack = planDetailActions(facts({ tier: "tablet", source: "https://www.avabear.xyz/p/a" }));
    expect(substack.primary.kind).toBe("browser");
    const real = planDetailActions(facts({ tier: "tablet", source: "https://someone.substack.com/p/a" }));
    expect(real.primary).toMatchObject({ kind: "app", label: "Open in Substack" });
  });

  it("puts the browser first on a touch screen for a plain link, with nothing repeated under it", () => {
    for (const tier of ["phone", "tablet"] as const) {
      const plan = planDetailActions(facts({ tier }));
      expect(plan.primary).toEqual({ kind: "browser", label: "Open in browser", external: true });
      expect(plan.browser).toBe(false);
    }
  });

  it("hides Read on every touch tier", () => {
    for (const tier of ["phone", "tablet"] as const) {
      expect(planDetailActions(facts({ tier })).read).toBe(false);
      expect(planDetailActions(facts({ tier, source: "https://x.com/a/status/1" })).read).toBe(false);
    }
  });

  it("names the destination when the link is a video that lives on YouTube", () => {
    const plan = planDetailActions(facts({ source: "https://www.youtube.com/watch?v=abcdefghijk" }));
    expect(plan.primary).toEqual({ kind: "browser", label: "Open on YouTube", external: false });
  });

  it("opens a clipping with no link inside Obsidian, with no Read and no browser", () => {
    for (const tier of ["phone", "tablet", "desktop"] as const) {
      const plan = planDetailActions(facts({ tier, source: "" }));
      expect(plan.primary).toEqual({ kind: "open", label: "Open" });
      expect(plan.browser).toBe(false);
      expect(plan.read).toBe(false);
    }
  });

  it("keeps a document on a touch screen opening in the vault, with the browser under it", () => {
    const plan = planDetailActions(facts({ tier: "tablet", inVault: true }));
    expect(plan.primary.kind).toBe("open");
    expect(plan.browser).toBe(true);
    expect(plan.read).toBe(false);
  });

  it("opens a document in the browser first on a desktop, where Read is the way into the vault", () => {
    const plan = planDetailActions(facts({ inVault: true }));
    expect(plan.primary.kind).toBe("browser");
    expect(plan.read).toBe(true);
  });
});

describe("planDetailActions: the More menu", () => {
  const ids = (over: Partial<ActionFacts>): string[] => planDetailActions(facts(over)).more.map((row) => row.id);

  it("offers the board's three rows on a desktop, plus reader mode at the foot", () => {
    expect(ids({})).toEqual(["note", "offline", "file", "reader-mode"]);
  });

  it("offers three rows on a touch screen, with no reader mode", () => {
    for (const tier of ["phone", "tablet"] as const) {
      expect(ids({ tier, canReveal: false })).toEqual(["note", "offline", "file"]);
    }
  });

  it("names the file row for what the platform can do with it", () => {
    const rows = (canReveal: boolean) =>
      planDetailActions(facts({ canReveal })).more.find((row) => row.id === "file");
    expect(rows(true)).toMatchObject({ label: "Show in system explorer", icon: "folder-open" });
    expect(rows(false)).toMatchObject({ label: "Open file", icon: "file" });
  });

  it("leaves out the file row when there is no local file", () => {
    expect(ids({ hasFile: false })).toEqual(["note", "offline", "reader-mode"]);
  });

  it("leaves out the link rows when there is no link", () => {
    expect(ids({ source: "" })).toEqual(["note", "file"]);
  });

  it("says Save or Refresh for the offline copy", () => {
    const row = (hasOffline: boolean) =>
      planDetailActions(facts({ hasOffline })).more.find((r) => r.id === "offline");
    expect(row(false)?.label).toBe("Save offline copy");
    expect(row(true)?.label).toBe("Refresh offline copy");
  });

  it("carries the host and the tick on the reader mode row", () => {
    const row = (readerModeOptedIn: boolean) =>
      planDetailActions(facts({ source: "https://www.example.com/post", readerModeOptedIn })).more.find(
        (r) => r.id === "reader-mode"
      );
    expect(row(false)).toMatchObject({ label: "Always use Reader Mode for example.com", checked: false, host: "example.com" });
    expect(row(true)?.checked).toBe(true);
  });
});

describe("planInlineRowActions", () => {
  it("keeps the primary Open label from planDetailActions and always uses the globe icon", () => {
    const browserPlan = planInlineRowActions(facts({ tier: "tablet" }));
    expect(browserPlan.primary).toEqual({ kind: "browser", label: "Open in browser", external: true });
    expect(browserPlan.primaryIcon).toBe("globe");

    const xPlan = planInlineRowActions(facts({ tier: "tablet", source: "https://x.com/user/status/1" }));
    expect(xPlan.primary).toEqual({ kind: "app", app: { id: "x", label: "X" }, label: "Open in X" });
    expect(xPlan.primaryIcon).toBe("globe");

    const substackPlan = planInlineRowActions(
      facts({ tier: "tablet", source: "https://example.substack.com/p/post" })
    );
    expect(substackPlan.primary).toEqual({
      kind: "app",
      app: { id: "substack", label: "Substack" },
      label: "Open in Substack",
    });
    expect(substackPlan.primaryIcon).toBe("globe");
  });

  it("puts Delete at the end of the More menu as destructive with a separator above it", () => {
    const plan = planInlineRowActions(facts({ tier: "tablet", canReveal: false }));
    expect(plan.more.map((row) => row.id)).toEqual(["note", "offline", "file", "delete"]);
    expect(plan.more[plan.more.length - 1]).toEqual({
      id: "delete",
      icon: "trash-2",
      label: "Delete",
      separatorBefore: true,
      destructive: true,
    });
  });

  it("keeps non-touch Reader Mode when invoked for desktop while still appending Delete", () => {
    const plan = planInlineRowActions(facts({ tier: "desktop", canReveal: true }));
    expect(plan.more.map((row) => row.id)).toEqual(["note", "offline", "file", "reader-mode", "delete"]);
  });
});
