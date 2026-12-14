import { describe, expect, it } from "vitest";
import { parsePinResource } from "../src/core/pinterest";
import { parseFxTweet, parsePageMeta, supportsSourceDownload } from "../src/core/resolve";
import { DEFAULT_SETTINGS } from "../src/core/settings";

describe("downloadVideos setting (thumbnail-only default)", () => {
  it("defaults to off so videos keep only their thumbnail image", () => {
    expect(DEFAULT_SETTINGS.downloadVideos).toBe(false);
  });

  it("blocks yt-dlp and webview video downloads across every video platform when off", () => {
    const urls = [
      "https://www.youtube.com/watch?v=Hn4pRs9W-Yc",
      "https://www.youtube.com/shorts/Vt7kLm2Qx_a",
      "https://youtu.be/Hn4pRs9W-Yc",
      "https://x.com/user/status/1834567012345678901",
      "https://twitter.com/user/status/1834567012345678901",
      "https://www.instagram.com/reel/Cq1Wx2Ey3Rz/",
      "https://www.tiktok.com/@someone/video/7234567890123456789",
      "https://vimeo.com/123456789",
      "https://www.threads.com/@someone/post/AbCdEf123",
      "https://www.reddit.com/r/videos/comments/abc123/test/",
      "https://bsky.app/profile/example.bsky.social/post/3k2abc",
    ];
    for (const url of urls) {
      expect(
        supportsSourceDownload(url, { downloadVideos: false, youtubeVideoMinutes: 10 }),
        url
      ).toBe(false);
    }
    // Re-enabling restores platform video downloads
    expect(
      supportsSourceDownload("https://www.youtube.com/shorts/Vt7kLm2Qx_a", {
        downloadVideos: true,
        youtubeVideoMinutes: 0,
      })
    ).toBe(true);
    expect(
      supportsSourceDownload("https://x.com/user/status/1834567012345678901", {
        downloadVideos: true,
      })
    ).toBe(true);
  });

  it("uses only the video thumbnail_url for X/Twitter videos and GIFs when downloadVideos is off", () => {
    const video = {
      type: "video",
      url: "https://video.twimg.com/amplify_video/1/vid/720x1280/clip.mp4",
      thumbnail_url: "https://pbs.twimg.com/amplify_video_thumb/1/img/thumb.jpg",
    };
    const gif = {
      type: "gif",
      url: "https://video.twimg.com/tweet_video/loop.mp4",
      thumbnail_url: "https://pbs.twimg.com/tweet_video_thumb/loop.jpg",
    };
    const photo = {
      type: "photo",
      url: "https://pbs.twimg.com/media/photo1.jpg",
    };
    const payload = {
      tweet: {
        url: "https://x.com/example/status/1834567012345678901",
        text: "Video post",
        created_at: "Tue Sep 22 10:00:00 +0000 2026",
        author: { name: "Example" },
        media: { videos: [video, gif], photos: [photo], all: [video, gif, photo] },
      },
    };

    const thumbOnly = parseFxTweet(payload, "", { downloadVideos: false })!;
    expect(thumbOnly.media).toEqual([
      { url: video.thumbnail_url, kind: "image" },
      { url: gif.thumbnail_url, kind: "image" },
      { url: photo.url, kind: "image" },
    ]);

    const withVideo = parseFxTweet(payload, "", { downloadVideos: true })!;
    expect(withVideo.media[0]).toEqual({ url: video.url, kind: "video" });
  });

  it("skips og:video and keeps og:image in parsePageMeta when downloadVideos is off", () => {
    const html = `
      <meta property="og:title" content="Demo">
      <meta property="og:video" content="https://cdn.example.com/clip.mp4">
      <meta property="og:video:type" content="video/mp4">
      <meta property="og:image" content="https://cdn.example.com/poster.jpg">
    `;
    const thumbOnly = parsePageMeta(html, "https://example.com/post", { downloadVideos: false });
    expect(thumbOnly.media).toEqual([{ url: "https://cdn.example.com/poster.jpg", kind: "image" }]);

    const withVideo = parsePageMeta(html, "https://example.com/post", { downloadVideos: true });
    expect(withVideo.media[0]).toEqual({ url: "https://cdn.example.com/clip.mp4", kind: "video" });
  });

  it("keeps only the poster image for Pinterest video pins when downloadVideos is off", () => {
    const payload = {
      resource_response: {
        data: {
          title: "Animated poster",
          images: {
            "736x": { url: "https://i.pinimg.com/736x/ab/cd/ef/poster.jpg", width: 736 },
          },
          videos: {
            video_list: {
              V_720P: {
                url: "https://v1.pinimg.com/videos/mc/720p/ab/cd/ef/clip.mp4",
                thumbnail: "https://i.pinimg.com/videos/thumbnails/originals/ab/cd/ef/thumb.jpg",
              },
            },
          },
        },
      },
    };

    const thumbOnly = parsePinResource(payload, "1234567890", { downloadVideos: false })!;
    expect(thumbOnly.sourceVideoUrl).toBeUndefined();
    expect(thumbOnly.media).toEqual([
      { url: "https://i.pinimg.com/1200x/ab/cd/ef/poster.jpg", kind: "image" },
    ]);

    const withVideo = parsePinResource(payload, "1234567890", { downloadVideos: true })!;
    expect(withVideo.sourceVideoUrl).toBe("https://v1.pinimg.com/videos/mc/720p/ab/cd/ef/clip.mp4");
  });
});
