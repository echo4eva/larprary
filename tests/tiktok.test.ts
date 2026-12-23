import { describe, expect, it } from "vitest";
import { isTikTokUrl, parseTikTokPage, tiktokHeaders, tiktokPostId } from "../src/core/tiktok";

const ID = "7000000000000000001";
const page = (item: unknown): string =>
  `<html><head><title>TikTok - Make Your Day</title></head><body><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify(
    { __DEFAULT_SCOPE__: { "webapp.video-detail": { itemInfo: { itemStruct: item } } } }
  )}</script></body></html>`;
const item = {
  id: ID,
  desc: "A boat in a bottle\n#boats",
  createTime: "1700000000",
  author: { uniqueId: "milo_demo", nickname: "Milo Carver" },
  video: { cover: "https://cdn.example/cover.image?x=1", playAddr: "https://cdn.example/video/?a=1", size: "5000" },
};

describe("TikTok addresses", () => {
  it("knows its hosts and the post an address names", () => {
    expect(isTikTokUrl("https://vm.tiktok.com/ZAbCdEfGh/")).toBe(true);
    expect(isTikTokUrl("https://tiktok.com.example.net/")).toBe(false);
    expect(tiktokPostId(`https://www.tiktok.com/@milo_demo/video/${ID}?lang=en`)).toBe(ID);
    expect(tiktokPostId("https://vm.tiktok.com/ZAbCdEfGh/")).toBe("");
  });
});

describe("parseTikTokPage", () => {
  it("reads the post, and names it by its own address when a short link led there", () => {
    const post = parseTikTokPage(page(item), "https://vm.tiktok.com/ZAbCdEfGh/");
    expect(post).toMatchObject({ video: "https://cdn.example/video/?a=1", bytes: 5000 });
    expect(post?.link).toEqual({
      url: `https://www.tiktok.com/@milo_demo/video/${ID}`,
      title: "Milo Carver: A boat in a bottle",
      description: "A boat in a bottle\n#boats",
      author: "Milo Carver",
      published: "2023-11-14T22:13:20.000Z",
      media: [{ url: "https://cdn.example/cover.image?x=1", kind: "image" }],
    });
  });

  it("keeps every photo of a photo post, and asks for no video", () => {
    const images = ["one", "two"].map((name) => ({ imageURL: { urlList: [`https://cdn.example/${name}.jpeg`] } }));
    const post = parseTikTokPage(page({ ...item, imagePost: { images } }), "https://www.tiktok.com/");
    expect(post?.link.media.map((m) => m.url)).toEqual(["https://cdn.example/one.jpeg", "https://cdn.example/two.jpeg"]);
    expect(post?.video).toBe("");
  });

  it("finds nothing on a page without a post", () => {
    expect(parseTikTokPage(page(undefined), "https://www.tiktok.com/")).toBeNull();
    expect(parseTikTokPage("<html></html>", "https://www.tiktok.com/")).toBeNull();
  });
});

describe("tiktokHeaders", () => {
  it("takes the token out of cookies given as a list or as one line", () => {
    const cookies = ["ttwid=1%7Cabc; path=/", "tt_chain_token=aBc+1/==; path=/; expires=Mon, 01 Jan 2029 00:00:00 GMT"];
    const wanted = { Referer: "https://www.tiktok.com/", Cookie: "tt_chain_token=aBc+1/==" };
    expect(tiktokHeaders(cookies)).toEqual(wanted);
    expect(tiktokHeaders(cookies.join(", "))).toEqual(wanted);
    expect(tiktokHeaders(undefined)).toEqual({ Referer: "https://www.tiktok.com/" });
  });
});
