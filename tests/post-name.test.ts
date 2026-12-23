import { describe, expect, it } from "vitest";
import { archiveFilename, archiveOne, isSourceVideo, sourceVideoCandidates } from "../src/core/archive";
import { hashUrl } from "../src/core/hash";
import { isPluginOwned } from "../src/core/media-refs";
import { downloadInName, postNameOf } from "../src/core/post-name";

describe("postNameOf", () => {
  it.each([
    ["https://x.com/mira_demo/status/1900000000000000001?s=20", "", "mira_demo", "1900000000000000001"],
    ["https://x.com/i/status/1900000000000000001", "Mira Vance", "Mira-Vance", "1900000000000000001"],
    ["https://www.instagram.com/p/AbC-dEf_123/", "mira.demo", "mira.demo", "AbC-dEf_123"],
    ["https://www.instagram.com/mira.demo/reel/AbC-dEf_123/", "", "mira.demo", "AbC-dEf_123"],
    ["https://www.threads.com/@mira.demo/post/AbC123xyz", "", "mira.demo", "AbC123xyz"],
    ["https://www.tiktok.com/@mira.demo/video/7000000000000000001", "", "mira.demo", "7000000000000000001"],
    ["https://bsky.app/profile/mira.bsky.example/post/3kabcxyz123", "", "mira.bsky.example", "3kabcxyz123"],
    ["https://bsky.app/profile/did:plc:abc123/post/3kabcxyz123", "Mira", "Mira", "3kabcxyz123"],
    ["https://www.pixiv.net/en/artworks/100000001", "\u7d75\u5e2b", "\u7d75\u5e2b", "100000001"],
    ["https://www.reddit.com/r/drawing/comments/1abc2d/a_title/", "u/mira-demo", "mira-demo", "1abc2d"],
    ["https://www.youtube.com/watch?v=Hn4pRs9W-Yc&t=3", "[[Mira Vance]]", "Mira-Vance", "Hn4pRs9W-Yc"],
    ["https://www.youtube.com/shorts/Vt7kLm2Qx_a", "[[People/Mira|@mira]]", "mira", "Vt7kLm2Qx_a"],
    ["https://uk.pinterest.com/pin/some-slug--100000000000000001/", "", "", "100000000000000001"],
    ["https://mira.tumblr.com/post/700000000000000001/a-slug", "", "mira", "700000000000000001"],
    ["https://www.deviantart.com/mira/art/Paper-boat-900000001", "", "mira", "900000001"],
    ["https://www.artstation.com/artwork/AbC12d", "Mira Vance", "Mira-Vance", "AbC12d"],
    ["https://art.example/@mira/110000000000000001", "", "mira", "110000000000000001"],
  ])("%s by %j", (url, author, artist, id) => {
    expect(postNameOf(url, author)).toEqual({ artist, id });
  });

  it("is null for a page that is not a post", () => {
    for (const url of ["", "https://x.com/mira_demo", "https://news.example/2026/12/22/a-story", "https://www.youtube.com/@mira"]) {
      expect(postNameOf(url, "Mira")).toBeNull();
    }
  });

  it("keeps characters out that a link or a file system trips over", () => {
    const { artist } = postNameOf("https://www.pixiv.net/artworks/1", '../a [b] | c#d^e:f?"*' + "x".repeat(60))!;
    expect(artist).toMatch(/^[\p{L}\p{N}_-][\p{L}\p{N}._-]*$/u);
    expect(artist.length).toBeLessThanOrEqual(40);
  });
});

describe("files named for their post", () => {
  const post = { artist: "mira_demo", id: "1900000000000000001" };
  const media = { key: "https://pics.example/media/one", url: "https://pics.example/media/one.JPG", kind: "image" as const, alt: "", post };
  const hash = hashUrl(media.key);

  it("say who and which, and tell the pictures of one post apart", () => {
    expect(archiveFilename(media)).toBe(`mira_demo-1900000000000000001~${hash}.jpg`);
    expect(archiveFilename({ ...media, key: "https://pics.example/media/two" })).not.toBe(archiveFilename(media));
    expect(archiveFilename({ ...media, post: { artist: "", id: "42" } })).toBe(`42~${hash}.jpg`);
  });

  it("are known for the plugin's own, and a photo with a date in its name is not", () => {
    expect(isPluginOwned(archiveFilename(media))).toBe(true);
    expect(isPluginOwned("IMG-202612221234.jpg")).toBe(false);
    expect(isPluginOwned("backup~2026.jpg")).toBe(false);
  });

  it("are found by hash, but not the stills made from them", () => {
    const [video] = sourceVideoCandidates("k", "F", post);
    expect(isSourceVideo(video.slice(2), "k")).toBe(true);
    expect(isSourceVideo(sourceVideoCandidates("k", "F")[0].slice(2), "k")).toBe(true);
    expect(isSourceVideo(video.slice(2), "other")).toBe(false);
    expect(downloadInName(video.slice(2).replace(".mp4", ".poster.webp"))).toBe("");
  });

  it("are not downloaded again where one is there under its old name", async () => {
    let fetched = 0;
    const old = `Files/${hash}-one.jpg`;
    const outcome = await archiveOne(media, "", {
      fetch: () => {
        fetched++;
        return Promise.reject(new Error("no"));
      },
      exists: () => Promise.resolve(false),
      held: (asked) => (asked === hash ? old : null),
      write: () => Promise.resolve(),
      folder: "Files",
      maxBytes: 1000,
    });
    expect(outcome.file).toBe(old);
    expect(fetched).toBe(0);
  });
});
