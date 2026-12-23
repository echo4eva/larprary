import { normalizePath } from "obsidian";
import type { App, TFile } from "obsidian";
import { appName } from "./core/app-name";
import { COPY_WIDTH, wantsCopy } from "./core/small-copy";

interface SmallCopy {
  /** The original's own, so one that has changed is drawn again. */
  mtime: number;
  /**
   * null where a copy would not be any lighter. Bytes rather than a Blob,
   * which iOS has lost from storage while keeping the entry.
   */
  data: ArrayBuffer | null;
}

const STORE = "copies";
/** The wall has been left alone for this long before the next copy is drawn. */
const QUIET_MS = 1500;
/** Between two copies, for whatever else the app has to do. */
const BREATH_MS = 200;

const rest = (ms: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, ms));

/**
 * Copies of the pictures on the wall at the size a card shows them, for a
 * phone or a tablet.
 *
 * What a picture takes to draw is its size in pixels, whatever its card's
 * is: one of 3000 by 4000 is 46 MB once opened, and a wall of them is more
 * than a tablet has to give. It throws pictures away and opens them again as
 * they come by, which is seen as empty cards and a wall that stutters.
 *
 * Kept in this device's own storage and never in the vault: they are of no
 * use to a computer, and nothing here is lost when the system clears them.
 */
export class SmallCopies {
  private db: Promise<IDBDatabase | null> | null = null;
  private urls = new Map<string, { mtime: number; url: string }>();
  private waiting = new Map<string, Array<(url: string) => void>>();
  private working = false;
  private movedAt = 0;
  private closed = false;

  constructor(
    private app: App,
    private busy: () => boolean
  ) {}

  /** The wall is being scrolled or touched, which comes before drawing copies for it. */
  moved(): void {
    this.movedAt = performance.now();
  }

  /** The copy of a file at hand, or "". */
  ready(path: string): string {
    const held = this.urls.get(path);
    return held && held.mtime === this.app.vault.getFileByPath(normalizePath(path))?.stat.mtime ? held.url : "";
  }

  /**
   * The copy kept of a file, or "" when there is none to use. `asked` says a
   * copy was looked into before, so a "" is final.
   */
  async kept(path: string): Promise<{ url: string; asked: boolean }> {
    const file = this.app.vault.getFileByPath(normalizePath(path));
    const held = file ? await this.read(path) : null;
    if (!file || !held || held.mtime !== file.stat.mtime) return { url: "", asked: false };
    return { url: held.data ? this.hold(path, file.stat.mtime, new Blob([held.data])) : "", asked: true };
  }

  /** Draws a copy when the wall is quiet, one at a time, and hands it over. */
  request(path: string, done: (url: string) => void): void {
    const waiting = this.waiting.get(path);
    if (waiting) waiting.push(done);
    else this.waiting.set(path, [done]);
    if (!this.working) void this.work();
  }

  close(): void {
    this.closed = true;
    this.waiting.clear();
    for (const { url } of this.urls.values()) URL.revokeObjectURL(url);
    this.urls.clear();
    void this.db?.then((db) => db?.close());
  }

  private hold(path: string, mtime: number, blob: Blob): string {
    const before = this.urls.get(path);
    if (before?.mtime === mtime) return before.url;
    if (before) URL.revokeObjectURL(before.url);
    if (this.closed) return "";
    const url = URL.createObjectURL(blob);
    this.urls.set(path, { mtime, url });
    return url;
  }

  private async work(): Promise<void> {
    this.working = true;
    try {
      while (this.waiting.size > 0 && !this.closed) {
        if (this.busy()) this.moved();
        const quiet = performance.now() - this.movedAt;
        if (quiet < QUIET_MS) {
          await rest(QUIET_MS - quiet);
          continue;
        }
        const [path, done] = this.waiting.entries().next().value as [string, Array<(url: string) => void>];
        const url = await this.make(path);
        this.waiting.delete(path);
        if (url) for (const hand of done) hand(url);
        await rest(BREATH_MS);
      }
    } finally {
      this.working = false;
    }
  }

  private async make(path: string): Promise<string> {
    const file = this.app.vault.getFileByPath(normalizePath(path));
    if (!file) return "";
    try {
      const { mtime } = file.stat;
      const blob = await this.draw(file);
      await this.write(path, { mtime, data: blob ? await blob.arrayBuffer() : null });
      return blob ? this.hold(path, mtime, blob) : "";
    } catch (error) {
      console.warn(`${appName()}: no small copy of ${path} (${String(error)})`);
      return "";
    }
  }

  private async draw(file: TFile): Promise<Blob | null> {
    const url = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)]));
    const image = new Image();
    const canvas = createEl("canvas");
    try {
      image.src = url;
      await image.decode();
      const { naturalWidth: width, naturalHeight: height } = image;
      if (!wantsCopy(width)) return null;
      canvas.width = COPY_WIDTH;
      canvas.height = Math.max(1, Math.round((height / width) * COPY_WIDTH));
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      // JPEG has no see-through, and WebP is not something every webview writes.
      const type = /^jpe?g$/i.test(file.extension) ? "image/jpeg" : "image/webp";
      return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
    } finally {
      // Let go of at once: a phone counts a canvas until it is collected.
      canvas.width = 0;
      canvas.height = 0;
      image.removeAttribute("src");
      URL.revokeObjectURL(url);
    }
  }

  private open(): Promise<IDBDatabase | null> {
    this.db ??= new Promise((resolve) => {
      const request = window.indexedDB.open(`goko-small-copies-${this.app.vault.getName()}`, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => {
        resolve(request.result);
        this.prune(request.result);
      };
      // Storage refused: every picture is then painted as it is.
      request.onerror = () => resolve(null);
    });
    return this.db;
  }

  /** Drops the copies of files that have left the vault. */
  private prune(db: IDBDatabase): void {
    const store = db.transaction(STORE, "readwrite").objectStore(STORE);
    const keys = store.getAllKeys();
    keys.onsuccess = () => {
      for (const key of keys.result) {
        if (typeof key === "string" && !this.app.vault.getFileByPath(normalizePath(key))) store.delete(key);
      }
    };
  }

  private async read(path: string): Promise<SmallCopy | null> {
    const db = await this.open();
    if (!db) return null;
    return new Promise((resolve) => {
      const request = db.transaction(STORE).objectStore(STORE).get(path);
      request.onsuccess = () => resolve((request.result as SmallCopy | undefined) ?? null);
      request.onerror = () => resolve(null);
    });
  }

  private async write(path: string, copy: SmallCopy): Promise<void> {
    const db = await this.open();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const transaction = db.transaction(STORE, "readwrite");
      transaction.objectStore(STORE).put(copy, path);
      transaction.oncomplete = () => resolve();
      // Out of room: the copy still serves until the app closes.
      transaction.onerror = transaction.onabort = () => resolve();
    });
  }
}
