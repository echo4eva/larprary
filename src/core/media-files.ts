import type { MediaFiles } from "./playback";

/** The vault, as far as it is needed here. */
export interface MediaVault {
  stat(path: string): { mtime: number; size: number } | null;
  read(path: string): Promise<ArrayBuffer>;
  /** Where the vault itself serves a file. */
  resource(path: string): string;
}

/** Held at most, in bytes. The ones wanted longest ago go first. */
const HOLD_BYTES = 160 * 1024 * 1024;
/** A file past this is played from the vault: it would take most of what may be held. */
const FILE_BYTES = 40 * 1024 * 1024;

const TYPES: Readonly<Record<string, string>> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  ogv: "video/ogg",
  gif: "image/gif",
  webp: "image/webp",
  apng: "image/apng",
  png: "image/png",
};

/**
 * The videos and GIFs of a phone's or a tablet's wall, read once and played
 * from memory.
 *
 * Obsidian hands a phone its files from the app's own main thread, and a
 * video asks for its file in many pieces, some of them all the rest of it. A
 * few starting together leave nothing over for the fingers, and a player that
 * waits its turn shows a frame and stops. Read whole, a file is asked for
 * once, and one at a time.
 */
export class WallMediaFiles implements MediaFiles {
  onReady: () => void = () => {};
  /** Oldest use first. */
  private held = new Map<string, { mtime: number; url: string; size: number }>();
  private refused = new Set<string>();
  private queue: string[] = [];
  private wanted = new Set<string>();
  /** The one being read now, which must not be asked for a second time. */
  private reading = "";
  private closed = false;

  constructor(private vault: MediaVault) {}

  get busy(): boolean {
    return this.reading !== "";
  }

  url(path: string): string {
    const file = this.vault.stat(path);
    if (!file) return "";
    if (this.refused.has(path) || file.size > FILE_BYTES) return this.vault.resource(path);
    const held = this.held.get(path);
    if (!held || held.mtime !== file.mtime) return "";
    this.held.delete(path);
    this.held.set(path, held);
    return held.url;
  }

  want(paths: readonly string[]): void {
    this.wanted = new Set(paths);
    this.queue = [...this.wanted].filter((path) => path !== this.reading && !this.url(path));
    if (!this.reading) void this.read();
  }

  refuse(path: string): void {
    this.refused.add(path);
  }

  close(): void {
    this.closed = true;
    this.queue = [];
    for (const { url } of this.held.values()) URL.revokeObjectURL(url);
    this.held.clear();
  }

  private async read(): Promise<void> {
    try {
      for (let path = this.queue.shift(); path !== undefined; path = this.queue.shift()) {
        this.reading = path;
        const file = this.vault.stat(path);
        if (!file) continue;
        const { mtime, size } = file;
        try {
          const data = await this.vault.read(path);
          if (this.closed) return;
          this.hold(path, mtime, size, new Blob([data], { type: TYPES[path.split(".").pop()?.toLowerCase() ?? ""] ?? "" }));
        } catch {
          this.refuse(path);
        }
        this.reading = "";
        this.onReady();
      }
    } finally {
      this.reading = "";
    }
  }

  private hold(path: string, mtime: number, size: number, blob: Blob): void {
    const before = this.held.get(path);
    if (before) URL.revokeObjectURL(before.url);
    this.held.delete(path);
    this.held.set(path, { mtime, size, url: URL.createObjectURL(blob) });
    let total = 0;
    for (const one of this.held.values()) total += one.size;
    for (const [old, one] of this.held) {
      if (total <= HOLD_BYTES) break;
      if (old === path || this.wanted.has(old)) continue;
      URL.revokeObjectURL(one.url);
      this.held.delete(old);
      total -= one.size;
    }
  }
}
