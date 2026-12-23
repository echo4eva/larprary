import { describe, expect, it } from "vitest";
import { isRedditShare, postReader, redditShared } from "../src/core/posts";

const escaped = (value: unknown): string => JSON.stringify(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;");

describe("Bluesky", () => {
  const url = "https://bsky.app/profile/milo.example/post/3aaaaaaaaaa2a";
  const read = (embed: unknown) =>
    postReader(url)?.read(
      JSON.stringify({
        thread: {
          post: {
            author: { did: "did:plc:aaaabbbbccccddddeeeeffff", handle: "milo.example", displayName: "Milo Carver" },
            record: { text: "A boat, at last.\nEleven folds.", createdAt: "2026-05-04T10:00:00.000Z" },
            embed,
          },
        },
      })
    );

  it("asks for the post, and takes every picture whole", () => {
    expect(postReader(url)?.address).toContain(encodeURIComponent("at://milo.example/app.bsky.feed.post/3aaaaaaaaaa2a"));
    expect(read({ images: [{ fullsize: "https://cdn.example/1" }, { fullsize: "https://cdn.example/2" }] })).toEqual({
      url,
      title: "Milo Carver: A boat, at last.",
      description: "A boat, at last.\nEleven folds.",
      author: "Milo Carver",
      published: "2026-05-04T10:00:00.000Z",
      media: [
        { url: "https://cdn.example/1", kind: "image" },
        { url: "https://cdn.example/2", kind: "image" },
      ],
    });
  });

  it("asks for a video as the file it was posted as", () => {
    const link = read({ cid: "bafyvideo", playlist: "https://cdn.example/playlist.m3u8", thumbnail: "https://cdn.example/still.jpg" });
    expect(link?.sourceVideoUrl).toMatch(/getBlob\?did=did%3Aplc%3Aaaaabbbbccccddddeeeeffff&cid=bafyvideo$/);
    expect(link?.media).toEqual([{ url: "https://cdn.example/still.jpg", kind: "image" }]);
  });

  it("finds the pictures of a post that quotes another, and never an avatar for a post of words", () => {
    expect(read({ media: { items: [{ fullsize: "https://cdn.example/1" }] }, record: {} })?.media).toHaveLength(1);
    expect(read(undefined)?.media).toEqual([]);
  });
});

describe("pixiv", () => {
  const reader = postReader("https://www.pixiv.net/en/artworks/100000001");
  const body = (urls: unknown) =>
    JSON.stringify({ body: { title: "Harbour", userName: "milo", pageCount: 3, description: "One<br />two &amp; three", createDate: "2026-01-01T00:00:00+00:00", urls } });

  it("takes every page", () => {
    const link = reader?.read(body({ regular: "https://i.example/100000001_p0_master1200.jpg" }));
    expect(link).toMatchObject({ title: "Harbour", author: "milo", description: "One\ntwo & three" });
    expect(link?.media.map((item) => item.url)).toEqual([0, 1, 2].map((n) => `https://i.example/100000001_p${n}_master1200.jpg`));
  });

  it("leaves work it may not show to the page", () => {
    expect(reader?.read(body({ regular: null }))).toBeNull();
  });
});

describe("Reddit", () => {
  const url = "https://www.reddit.com/r/boats/comments/1aaaaa/a_paper_boat/?share_id=x";
  const page = (post: object, shown: string) =>
    `<x data="${escaped({ post: { id: "t3_1aaaaa", created_timestamp: 1780000000000, ...post }, subreddit: { name: "boats" } })}"></x>` +
    `<div id="embed-container"><a href="/user/milo_demo">milo</a><h1 class="a">A paper boat &amp; oars</h1>${shown}</div>`;

  it("reads a gallery's pictures whole, each once", () => {
    const shown = ["one111", "two222", "one111"]
      .map((name) => `<img src="https://preview.redd.it/a-paper-boat-v0-${name}.jpeg?width=640&amp;s=abc">`)
      .join("");
    const link = postReader(url)?.read(page({ type: "multi_media", url: "https://www.reddit.com/gallery/1aaaaa" }, shown));
    expect(link).toMatchObject({
      url: "https://www.reddit.com/r/boats/comments/1aaaaa/a_paper_boat/",
      title: "A paper boat & oars",
      author: "u/milo_demo",
    });
    expect(link?.media.map((item) => item.url)).toEqual(["https://i.redd.it/one111.jpeg", "https://i.redd.it/two222.jpeg"]);
  });

  it("takes the sharpest whole video that is not needlessly large, and its still", () => {
    const list = [360, 960, 1440].map((n) => `https://packaged-media.redd.it/abc/pb/m2-res_${n}p.mp4?v=1&s=${n}`);
    const link = postReader(url)?.read(
      page({ type: "video", url: "https://v.redd.it/abc" }, `<shreddit-player poster="https://external-preview.redd.it/still.png?s=1" list="${escaped(list)}">`)
    );
    expect(link?.sourceVideoUrl).toBe("https://packaged-media.redd.it/abc/pb/m2-res_960p.mp4?v=1&s=960");
    expect(link?.media).toEqual([{ url: "https://external-preview.redd.it/still.png?s=1", kind: "image" }]);
  });

  it("keeps where a post that only points elsewhere points", () => {
    const html = page({ type: "link", url: "https://example.com/boats" }, "").replace(/<h1[^>]*>(.*)<\/h1>/, "<shreddit-embed-title>$1</shreddit-embed-title>");
    expect(postReader(url)?.read(html)).toMatchObject({ title: "A paper boat & oars", description: "https://example.com/boats", media: [] });
  });

  it("follows a share link to its post", () => {
    expect(isRedditShare("https://www.reddit.com/r/boats/s/aBcDeFgHiJ")).toBe(true);
    expect(isRedditShare(url)).toBe(false);
    expect(redditShared('<form action="/r/boats/comments/1aaaaa/a_paper_boat/?share_id=1">')).toBe("https://www.reddit.com/r/boats/comments/1aaaaa/");
  });
});

it("leaves other pages to be read as pages", () => {
  expect(postReader("https://bsky.app/profile/milo.example")).toBeNull();
  expect(postReader("https://www.reddit.com/r/boats/")).toBeNull();
  expect(postReader("https://example.com/artworks/1")).toBeNull();
});
