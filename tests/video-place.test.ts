import { describe, expect, it } from "vitest";
import { VideoPlaces, placeToKeep } from "../src/core/video-place";

/** As much of a video as the class touches. */
class FakeVideo extends EventTarget {
  currentTime = 0;
  isConnected = true;
  constructor(public duration: number) {
    super();
  }
  start(): void {
    this.dispatchEvent(new Event("loadedmetadata"));
  }
  playTo(time: number): void {
    this.currentTime = time;
    this.dispatchEvent(new Event("timeupdate"));
  }
}

const places = (held: unknown = null) => {
  let disk = held;
  const store = new VideoPlaces(
    () => disk,
    (next) => {
      disk = JSON.parse(JSON.stringify(next));
    }
  );
  const open = (file: string, duration = 60): FakeVideo => {
    const video = new FakeVideo(duration);
    store.follow(video as unknown as HTMLVideoElement, file);
    video.start();
    return video;
  };
  return { open, disk: () => disk };
};

describe("placeToKeep", () => {
  it("keeps the middle of a video, not its ends, a short loop or a stream", () => {
    expect(placeToKeep(30, 60)).toBe(30);
    expect(placeToKeep(1, 60)).toBeNull();
    expect(placeToKeep(58.5, 60)).toBeNull();
    expect(placeToKeep(8, 15)).toBeNull();
    expect(placeToKeep(30, Infinity)).toBeNull();
  });
});

describe("VideoPlaces", () => {
  it("opens a video where it was left, also after a restart", () => {
    const first = places();
    first.open("a.mp4").playTo(25);
    expect(first.open("a.mp4").currentTime).toBe(25);
    expect(first.open("b.mp4").currentTime).toBe(0);
    expect(places(first.disk()).open("a.mp4").currentTime).toBe(25);
  });

  it("starts over after the end", () => {
    const { open } = places();
    const video = open("a.mp4");
    video.playTo(25);
    video.playTo(59);
    expect(open("a.mp4").currentTime).toBe(0);
  });

  it("lets the viewer lead while the card plays behind it, then follows it", () => {
    const { open } = places();
    const card = open("a.mp4");
    card.playTo(10);
    const viewer = open("a.mp4");
    viewer.playTo(40);
    card.playTo(12);
    expect(open("a.mp4").currentTime).toBe(40);

    const again = places();
    const behind = again.open("a.mp4");
    behind.playTo(10);
    const closing = again.open("a.mp4");
    closing.playTo(40);
    closing.isConnected = false;
    behind.playTo(12);
    expect(behind.currentTime).toBe(40);
  });

  it("starts from nothing when what was stored cannot be read", () => {
    expect(places({ a: 1 }).open("a.mp4").currentTime).toBe(0);
    expect(places([["a.mp4", "x"], 3]).open("a.mp4").currentTime).toBe(0);
  });
});
