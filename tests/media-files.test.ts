import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WallMediaFiles } from "../src/core/media-files";

const MB = 1024 * 1024;

function setUp(sizes: Record<string, number>) {
  const reads: string[] = [];
  const finish: Array<() => void> = [];
  const files = new WallMediaFiles({
    stat: (path) => (path in sizes ? { mtime: 1, size: sizes[path] } : null),
    read: (path) =>
      new Promise((resolve) => {
        reads.push(path);
        finish.push(() => resolve(new ArrayBuffer(1)));
      }),
    resource: (path) => `vault:${path}`,
  });
  const next = async () => {
    finish.shift()?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { files, reads, next };
}

describe("WallMediaFiles", () => {
  const revoked: string[] = [];
  let made = 0;
  beforeEach(() => {
    made = 0;
    revoked.length = 0;
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:${++made}`);
    vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => void revoked.push(url));
  });
  afterEach(() => vi.restoreAllMocks());

  it("reads one at a time, and one asked for again while it is read only once", async () => {
    const { files, reads, next } = setUp({ "a.mp4": MB, "b.mp4": MB });
    files.want(["a.mp4", "b.mp4"]);
    files.want(["a.mp4", "b.mp4"]);
    expect(reads).toEqual(["a.mp4"]);
    await next();
    await next();
    expect(reads).toEqual(["a.mp4", "b.mp4"]);
    expect(files.url("a.mp4")).toBe("blob:1");
    expect(revoked).toEqual([]);
  });

  it("leaves what is no longer wanted unread", async () => {
    const { files, reads, next } = setUp({ "a.mp4": MB, "b.mp4": MB, "c.mp4": MB });
    files.want(["a.mp4", "b.mp4"]);
    files.want(["c.mp4"]);
    await next();
    await next();
    expect(reads).toEqual(["a.mp4", "c.mp4"]);
  });

  it("plays a very large file, and one that would not play from memory, from the vault", () => {
    const { files } = setUp({ "long.mp4": 90 * MB, "odd.mp4": MB });
    expect(files.url("long.mp4")).toBe("vault:long.mp4");
    files.refuse("odd.mp4");
    expect(files.url("odd.mp4")).toBe("vault:odd.mp4");
  });

  it("makes room without taking a file that is still wanted", async () => {
    const sizes = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`${i}.mp4`, 38 * MB]));
    const { files, next } = setUp(sizes);
    files.want(["0.mp4", "1.mp4", "2.mp4", "3.mp4"]);
    for (let i = 0; i < 4; i++) await next();
    files.want(["0.mp4", "4.mp4"]);
    await next();
    expect(files.url("0.mp4")).not.toBe("");
    expect(files.url("4.mp4")).not.toBe("");
    expect(files.url("1.mp4")).toBe("");
  });
});
