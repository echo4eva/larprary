import { describe, expect, it } from "vitest";
import {
  epubPathOf,
  formatProgressBadge,
  isEpubPath,
  itemKindBadge,
  nextStatus,
  progressUpdate,
  readProgress,
  readStatus,
  readsInVault,
  savedProgress,
  sourceLabel,
} from "../src/core/reading";
import type { ClippingRecord } from "../src/core/scan";
import type { TileModel } from "../src/core/tile";

function makeRecord(over: Partial<ClippingRecord> = {}): ClippingRecord {
  return {
    path: "Clippings/test.md",
    title: "Test Item",
    source: "https://karl.blog/small-web",
    description: "",
    categories: [],
    created: "2026-12-12",
    cover: "",
    grid: "",
    folder: "",
    media: [],
    excerpt: "",
    haystack: "",
    properties: {},
    ...over,
  };
}

function makeTile(over: Partial<TileModel> = {}, recOver: Partial<ClippingRecord> = {}): TileModel {
  const record = makeRecord(recOver);
  return {
    id: record.path,
    record,
    posterPath: "",
    filePath: "",
    remote: false,
    kind: "note",
    animated: false,
    width: 300,
    height: 200,
    provisional: false,
    signature: "",
    ...over,
  };
}

describe("readsInVault", () => {
  const ref = (url: string) => ({ url, kind: "image" as const, alt: "" });
  const none = (): string => "";

  it("knows a PDF or an EPUB with a link before any picture of it is drawn", () => {
    for (const url of ["Files/paper.pdf", "Files/book.epub"]) {
      expect(readsInVault(makeTile({}, { media: [ref(url)] }), none)).toBe(true);
    }
    expect(readsInVault(makeTile({ kind: "image" }, { cover: "Files/paper.pdf" }), none)).toBe(true);
  });

  it("knows a downloaded PDF whose address does not say so", () => {
    const model = makeTile({}, { media: [ref("https://example.org/pdf/2301")] });
    expect(readsInVault(model, () => "Files/abc.pdf")).toBe(true);
    expect(readsInVault(model, none)).toBe(false);
  });

  it("leaves a page, a picture and a book still on the web to the link", () => {
    const media = [ref("https://example.org/book.epub")];
    expect(readsInVault(makeTile(), none)).toBe(false);
    expect(readsInVault(makeTile({ kind: "image", filePath: "Files/a.jpg" }), none)).toBe(false);
    expect(readsInVault(makeTile({}, { media }), none)).toBe(false);
  });
});

describe("savedProgress", () => {
  it("reads the frontmatter percentage whatever the status says", () => {
    expect(savedProgress(makeRecord())).toBe(0);
    expect(savedProgress(makeRecord({ properties: { progress: ["45%"] } }))).toBe(45);
    expect(
      savedProgress(makeRecord({ properties: { status: ["seen"], progress: ["30"] } }))
    ).toBe(30);
    expect(savedProgress(makeRecord({ properties: { progress: ["nonsense"] } }))).toBe(0);
    expect(savedProgress(makeRecord({ properties: { progress: ["240"] } }))).toBe(100);
  });
});

describe("reading status and progress", () => {
  it("defaults items without explicit status or progress to none", () => {
    expect(readStatus(makeRecord())).toBe("none");
    expect(readStatus(makeRecord({ source: "" }), "image", false)).toBe("none");
    expect(readStatus(makeRecord({ source: "" }), "image", true)).toBe("none");
  });

  it("parses frontmatter status aliases including seen and progress percentages", () => {
    const rec = makeRecord({ properties: { status: ["In Progress"], progress: ["45%"] } });
    expect(readStatus(rec)).toBe("reading");
    expect(readProgress(rec)).toBe(45);

    const seen = makeRecord({ properties: { status: ["seen"] } });
    expect(readStatus(seen)).toBe("seen");
    expect(readProgress(seen)).toBe(0);

    const done = makeRecord({ properties: { status: ["completed"] } });
    expect(readStatus(done)).toBe("done");
    expect(readProgress(done)).toBe(100);
  });

  it("infers reading or done from progress when status is omitted", () => {
    expect(readStatus(makeRecord({ properties: { progress: ["30"] } }))).toBe("reading");
    expect(readStatus(makeRecord({ properties: { progress: ["100"] } }))).toBe("done");
  });

  it("cycles status cleanly in 1 click including none and seen", () => {
    expect(nextStatus("none")).toBe("unread");
    expect(nextStatus("unread")).toBe("reading");
    expect(nextStatus("reading")).toBe("seen");
    expect(nextStatus("seen")).toBe("done");
    expect(nextStatus("done")).toBe("reference");
    expect(nextStatus("reference")).toBe("none");
  });

  it("formats badges and updates progress only for reading-tracked statuses", () => {
    expect(formatProgressBadge("reading", 45)).toEqual({
      status: "reading",
      label: "45%",
      tone: "amber",
      pct: 45,
    });
    expect(formatProgressBadge("none", 0)).toEqual({
      status: "none",
      label: "",
      tone: "none",
      pct: null,
    });
    expect(formatProgressBadge("seen", 0).pct).toBeNull();
    expect(formatProgressBadge("reference", 0).pct).toBeNull();
    expect(progressUpdate("unread", 0.42)).toEqual({ status: "reading", progress: 42 });
    expect(progressUpdate("reading", 0.96)).toEqual({ status: "done", progress: 100 });
    expect(progressUpdate("seen", 0.5)).toEqual({ status: "seen", progress: 0 });
    expect(progressUpdate("none", 0.5)).toEqual({ status: "none", progress: 0 });
    expect(progressUpdate("reference", 0.5)).toEqual({ status: "reference", progress: 0 });
  });

  it("detects EPUB, PDF, video, social, web, and image kinds", () => {
    expect(isEpubPath("Attachments/Clippings/book.epub")).toBe(true);
    const epubRec = makeRecord({
      source: "",
      media: [{ url: "Attachments/Clippings/book.epub", kind: "image", alt: "" }],
    });
    expect(epubPathOf(epubRec)).toBe("Attachments/Clippings/book.epub");
    expect(itemKindBadge(makeTile({ record: epubRec })).code).toBe("epub");
    expect(sourceLabel(epubRec, "epub")).toBe("EPUB");

    expect(itemKindBadge(makeTile({ isDocument: true, filePath: "a.pdf" }, { source: "" })).code).toBe("pdf");
    expect(itemKindBadge(makeTile({}, { source: "https://x.com/user/status/123" })).code).toBe("social");
    expect(itemKindBadge(makeTile({}, { source: "https://www.youtube.com/watch?v=abc" })).code).toBe("video");
    expect(itemKindBadge(makeTile({}, { cover: "Files/paper.pdf" })).code).toBe("pdf");
    expect(itemKindBadge(makeTile({}, { source: "https://karl.blog/post" })).code).toBe("web");
    expect(sourceLabel(makeRecord({ source: "https://www.karl.blog/post" }), "web")).toBe("karl.blog");
  });
});
