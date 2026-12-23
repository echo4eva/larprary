import { describe, expect, it } from "vitest";
import { MediaCache, VIDEO_REMOVED, betterEntry } from "../src/core/cache";
import { downloadedVideos, orphanFiles, liveRefs, planFileDeletion } from "../src/core/media-refs";
import { normalizeUrl, quotedMediaKeyFor, sourceVideoKeyFor } from "../src/core/normalize";
import { buildNote, parseFxTweet, withMedia } from "../src/core/resolve";
import type { ResolvedLink } from "../src/core/resolve";
import { scanClipping } from "../src/core/scan";
import { buildTiles, linesOf, postTileHeight, tilesForRecord } from "../src/core/tile";

const SOURCE = "https://x.com/ada_example/status/1000000000000000001";
const QUOTED = "https://x.com/bo_example/status/1000000000000000002";
const payload = {
  tweet: {
    url: SOURCE,
    text: "Worth a read.\n\nTwo reasons.",
    author: { name: "Ada Example", screen_name: "ada_example" },
    created_at: "Tue May 05 10:00:00 +0000 2026",
    quote: {
      url: QUOTED,
      text: "First line\n\nSecond line",
      author: { name: "Bo *Star*", screen_name: "bo_example" },
      created_at: "Mon May 04 10:00:00 +0000 2026",
      media: { all: [{ type: "video", url: "https://video.example/clip.mp4", thumbnail_url: "https://pic.example/still.jpg" }] },
    },
  },
};
const read = (note: string) =>
  scanClipping("a.md", { title: "Ada Example: Worth a read.", source: SOURCE, author: ["Ada Example"] }, note);
const link = (downloadVideos = true): ResolvedLink => parseFxTweet(payload, SOURCE, { downloadVideos })!;

describe("a post that quotes another", () => {
  it("keeps the quoted post, its video as a still when videos are off", () => {
    expect(link().quote).toMatchObject({ handle: "@bo_example", media: [{ url: "https://video.example/clip.mp4", kind: "video" }] });
    expect(link(false).quote?.media).toEqual([{ url: "https://pic.example/still.jpg", kind: "image" }]);
    expect(link().media).toEqual([]);
  });

  it("is written so that it reads back whole", () => {
    const record = read(buildNote(link(), "2026-05-05"));
    expect(record.post).toEqual({
      name: "Ada Example",
      handle: "@ada_example",
      text: "Worth a read.\n\nTwo reasons.",
      quoted: { name: "Bo Star", handle: "@bo_example", url: QUOTED, text: "First line\n\nSecond line" },
    });
    expect(record.media).toMatchObject([{ url: "https://video.example/clip.mp4", aside: "quote" }]);
  });

  it("takes its pictures afterwards, each into its own post", () => {
    const early = buildNote({ ...link(), quote: { ...link().quote!, media: [] } }, "2026-05-05");
    const note = withMedia(
      early,
      SOURCE,
      [{ url: "o", kind: "image", localPath: "own.jpg" }],
      [{ url: "q", kind: "video", localPath: "quoted.mp4" }]
    );
    const record = read(note);
    expect(record.media.map(({ url, aside }) => [url, aside])).toEqual([["own.jpg", undefined], ["quoted.mp4", "quote"]]);
    expect(record.post?.quoted.text).toBe("First line\n\nSecond line");
    expect(record.post?.text).toBe("Worth a read.\n\nTwo reasons.");
    expect(note.trimEnd().endsWith(`[${SOURCE}](${SOURCE})`)).toBe(true);
  });

  it("reads the Web Clipper's form, and none of its replies", () => {
    const quote = "Mine\n\n> **Bo \u{1F9A5} @bo_example** \u00b7 2026-05-04\n> \n> theirs\n";
    expect(read(quote).post?.quoted).toEqual({ name: "Bo \u{1F9A5}", handle: "@bo_example", url: "", text: "theirs" });
    expect(read("Mine\n\n---\n\n## Comments\n\n> **Bo @bo_example** \u00b7 2026-05-04\n> \n> reply\n").post).toBeUndefined();
    expect(read("Mine\n\n> a plain quote\n").post).toBeUndefined();
  });

  it("shows the quoted picture inside the quote, and the post's own over it", () => {
    const cache = new MediaCache();
    const alone = read(buildNote(link(false), "2026-05-05"));
    expect(buildTiles([alone], cache)[0]).toMatchObject({ kind: "image", isQuoted: true, filePath: "https://pic.example/still.jpg" });
    const both = read(buildNote({ ...link(false), media: [{ url: "https://pic.example/own.jpg", kind: "image" }] }, "2026-05-05"));
    const [tile] = buildTiles([both], cache);
    expect(tile.isQuoted).toBeUndefined();
    expect(tile.filePath).toBe("https://pic.example/own.jpg");
    expect(tile.quotedPicture?.path).toBe("https://pic.example/still.jpg");
    expect(tilesForRecord(both, cache)).toHaveLength(1);
  });

  it("plays the quoted video once it is here, though the note holds its still", () => {
    const cache = new MediaCache();
    cache.set({ key: quotedMediaKeyFor(SOURCE), file: "q.mp4", thumb: "q.webp", kind: "video", width: 16, height: 9, bytes: 1 });
    const [tile] = buildTiles([read(buildNote(link(false), "2026-05-05"))], cache);
    expect(tile).toMatchObject({ kind: "video", filePath: "q.mp4", isQuoted: true });
  });

  it("counts lines as they wrap and leaves the picture its room", () => {
    expect(linesOf("aaaa bbbb cccc", 9, 8)).toBe(2);
    expect(linesOf("one\n\ntwo", 20, 8)).toBe(3);
    expect(linesOf("x".repeat(45), 20, 8)).toBe(3);
    const record = read(buildNote(link(false), "2026-05-05"));
    const words = postTileHeight({ kind: "note", width: 0, height: 0, record }, 300);
    const pictured = postTileHeight({ kind: "image", isQuoted: true, width: 1600, height: 900, record }, 300);
    expect(pictured - words).toBe(Math.round((300 - 52 - 2) * (9 / 16)));
  });
});

describe("a deleted video", () => {
  const file = "Media/0123456789ab-video.mp4";
  const thumb = "Media/0123456789ab-video.poster.webp";
  const key = sourceVideoKeyFor(SOURCE);
  const filled = (): MediaCache => {
    const cache = new MediaCache();
    cache.set({ key, file, thumb, kind: "video", width: 1080, height: 1920, bytes: 9 });
    return cache;
  };
  const embedding = scanClipping("a.md", { source: SOURCE }, `![[${file}]]`);

  it("leaves its item the thumbnail, embedded or not", () => {
    for (const record of [embedding, scanClipping("b.md", { source: SOURCE }, "words")]) {
      const cache = filled();
      const plan = planFileDeletion(cache.entries(), [record], { path: file, name: "0123456789ab-video.mp4" }, (p) => p === thumb);
      expect(plan).toMatchObject({ keep: [key], drop: [], trash: [] });
      cache.removeVideo(key);
      expect(buildTiles([record], cache)[0]).toMatchObject({ kind: "image", filePath: thumb, width: 1080, height: 1920 });
      expect(orphanFiles({ live: liveRefs([record], cache.entries()), cache: cache.entries(), onDisk: [thumb] })).toEqual([]);
    }
  });

  it("goes with its thumbnail when no item uses it", () => {
    const plan = planFileDeletion(filled().entries(), [], { path: file, name: "0123456789ab-video.mp4" }, () => true);
    expect(plan).toMatchObject({ keep: [], drop: [key], trash: [thumb] });
  });

  it("survives a save, an older copy from another device, and comes back when asked for", () => {
    const cache = filled();
    const older = cache.get(key)!;
    cache.removeVideo(key);
    expect(betterEntry(cache.get(key)!, older).file).toBe("");
    const loaded = MediaCache.fromJSON(JSON.parse(JSON.stringify(cache.toJSON())));
    expect(loaded.byRemoved(file)?.failed).toBe(VIDEO_REMOVED);
    loaded.allowRemoved();
    expect(loaded.get(key)?.failed).toBeUndefined();
    loaded.mergeOutcome({ key, kind: "video", failed: "HTTP 404" });
    expect(loaded.byRemoved(file)?.thumb).toBe(thumb);
    loaded.mergeOutcome({ key, kind: "video", file });
    expect(loaded.byRemoved(file)).toBeUndefined();
    expect(loaded.get(key)?.file).toBe(file);
  });

  it("remembers its address when the vault path has an entry too", () => {
    for (const order of [["https://video.example/a.mp4", file], [file, "https://video.example/a.mp4"]]) {
      const cache = new MediaCache();
      for (const each of order) cache.set({ key: each, file, thumb, kind: "video", width: 1, height: 1, bytes: 1 });
      for (const each of order) cache.removeVideo(each);
      expect(cache.byRemoved(file)?.key).toBe("https://video.example/a.mp4");
      cache.allowRemoved();
      expect(cache.entries().some((entry) => entry.failed)).toBe(false);
    }
  });

  it("is never one of the reader's own files", () => {
    const cache = filled();
    cache.set({ key: normalizeUrl("Films/mine.mp4"), file: "Films/mine.mp4", thumb: "t", kind: "video", width: 1, height: 1, bytes: 1 });
    const own = scanClipping("c.md", {}, "![[Films/mine.mp4]]");
    expect(downloadedVideos([embedding, own], cache.entries()).map((entry) => entry.file)).toEqual([file]);
  });
});
