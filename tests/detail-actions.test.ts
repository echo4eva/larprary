import { describe, expect, it } from "vitest";
import { nativeAppFor, planDetailActions, planInlineOpen, planInlineRowMore } from "../src/core/detail-actions";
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
    pictures: 0,
    pictured: true,
    ...over,
  };
}

describe("nativeAppFor", () => {
  it("names X for its hosts, with or without www or mobile", () => {
    for (const host of ["x.com", "www.x.com", "mobile.x.com", "twitter.com", "mobile.twitter.com"]) {
      expect(nativeAppFor(`https://${host}/someone/status/123`)).toEqual({
        id: "x",
        label: "X",
        address: "twitter://status?id=123",
      });
    }
  });

  it("finds the post in every shape its address takes", () => {
    for (const path of ["someone/status/123?s=20", "someone/status/123/photo/1", "i/web/status/123", "i/status/123"]) {
      expect(nativeAppFor(`https://x.com/${path}`)?.address).toBe("twitter://status?id=123");
    }
  });

  it("promises no app for a link it cannot address in one", () => {
    for (const url of ["https://x.com/someone", "https://x.com/someone/status/", "https://someone.substack.com/p/a"]) {
      expect(nativeAppFor(url)).toBeNull();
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
      expect(plan.primary).toMatchObject({ kind: "app", app: { id: "x" }, label: "Open in X" });
      expect(plan.browser).toBe(true);
    }
    const substack = planDetailActions(facts({ tier: "tablet", source: "https://someone.substack.com/p/a" }));
    expect(substack.primary.kind).toBe("browser");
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
    expect(ids({})).toEqual(["properties", "picture", "note", "offline", "file", "reader-mode"]);
  });

  it("offers three rows on a touch screen, with no reader mode", () => {
    for (const tier of ["phone", "tablet"] as const) {
      expect(ids({ tier, canReveal: false })).toEqual(["properties", "picture", "note", "offline", "file"]);
    }
  });

  it("offers the full viewer for saved pictures on every tier, while Open keeps the link", () => {
    for (const tier of ["phone", "tablet", "desktop"] as const) {
      const one = planDetailActions(facts({ tier, pictures: 1 }));
      expect(one.primary.kind).toBe("browser");
      expect(one.more[0]).toMatchObject({ id: "pictures", label: "View picture" });
      const row = planInlineRowMore(facts({ tier, pictures: 3 })).find((each) => each.id === "pictures");
      expect(row).toMatchObject({ id: "pictures", label: "View pictures" });
    }
  });

  it("names the file row for what the platform can do with it", () => {
    const rows = (canReveal: boolean) =>
      planDetailActions(facts({ canReveal })).more.find((row) => row.id === "file");
    expect(rows(true)).toMatchObject({ label: "Show in system explorer", icon: "folder-open" });
    expect(rows(false)).toMatchObject({ label: "Open file", icon: "file" });
  });

  it("leaves out the file row when there is no local file", () => {
    expect(ids({ hasFile: false })).toEqual(["properties", "picture", "note", "offline", "reader-mode"]);
  });

  it("leaves out the link rows when there is no link", () => {
    expect(ids({ source: "" })).toEqual(["properties", "picture", "note", "file"]);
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

describe("planInlineOpen", () => {
  const plan = (source: string, inVault = false, tier: "tablet" | "desktop" = "tablet") =>
    planInlineOpen({ tier, source, inVault });

  it("reads Open whatever it opens, so the word fits the smallest card", () => {
    for (const source of ["https://example.com/post", "https://youtu.be/abcdefghijk", "https://x.com/user/status/1", ""]) {
      expect(plan(source).text).toBe("Open");
    }
  });

  it("tells a browser, an app and the vault apart by icon and spoken name", () => {
    expect(plan("https://example.com/post")).toMatchObject({ icon: "globe", name: "Open in browser" });
    expect(plan("https://x.com/user/status/1")).toMatchObject({ icon: "external-link", name: "Open in X" });
    expect(plan("https://someone.substack.com/p/post")).toMatchObject({
      icon: "globe",
      name: "Open in browser",
    });
    expect(plan("https://example.com/post", true)).toMatchObject({ icon: "book-open", name: "Open" });
    expect(plan("")).toMatchObject({ icon: "book-open", name: "Open" });
  });

  it("keeps the desktop rule for the same facts", () => {
    expect(plan("https://x.com/user/status/1", false, "desktop").name).toBe("Open in browser");
    expect(plan("https://example.com/post", true, "desktop").name).toBe("Open in browser");
  });
});

describe("planInlineRowMore", () => {
  it("has the browser when Open goes to an app, and the cover when a video plays", () => {
    const rows = planInlineRowMore(
      facts({ tier: "tablet", canReveal: false, source: "https://x.com/someone/status/123" }),
      true
    );
    expect(rows.map((row) => row.id)).toEqual(["properties", "picture", "note", "offline", "file", "browser", "cover", "move", "delete"]);
  });

  it("puts Delete at the end of the More menu as destructive with a separator above it", () => {
    const rows = planInlineRowMore(facts({ tier: "tablet", canReveal: false }));
    expect(rows.map((row) => row.id)).toEqual(["properties", "picture", "note", "offline", "file", "move", "delete"]);
    expect(rows[rows.length - 1]).toEqual({
      id: "delete",
      icon: "trash-2",
      label: "Delete",
      separatorBefore: true,
      destructive: true,
    });
  });

  it("leaves every other row as planDetailActions gives it", () => {
    for (const over of [
      { tier: "tablet" as const, hasFile: false },
      { tier: "tablet" as const, source: "" },
    ]) {
      const base = planDetailActions(facts(over)).more;
      expect(planInlineRowMore(facts(over)).slice(0, base.length)).toEqual(base);
    }
  });

  it("starts with Read on a desktop, the one device with a reader to open", () => {
    expect(planInlineRowMore(facts({ tier: "desktop" })).map((row) => row.id)).toEqual([
      "read",
      "properties",
      "picture",
      "note",
      "offline",
      "file",
      "reader-mode",
      "move",
      "delete",
    ]);
  });
});
