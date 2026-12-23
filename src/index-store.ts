import type { App, TFile } from "obsidian";
import type { Placement } from "./core/placement";
import { ClippingRecord, scanClipping, splitFrontmatter } from "./core/scan";
import { cleanUrl } from "./core/resolve";
import { withFileTime } from "./core/dates";
import { newestFirst } from "./core/order";

/** How many notes are read at once as the library is opened. */
const READ_AT_ONCE = 32;

export function isInFolder(path: string, folder: string): boolean {
  if (!path.toLowerCase().endsWith(".md")) return false;
  const prefix = folder.endsWith("/") ? folder : folder + "/";
  if (!path.startsWith(prefix)) return false;
  const name = path.slice(path.lastIndexOf("/") + 1);
  return !name.startsWith("_");
}

export function sortRecords(records: ClippingRecord[]): ClippingRecord[] {
  return [...records].sort(newestFirst);
}

/**
 * The records in an order that has nothing to do with when they arrived.
 *
 * Seeded, so the wall does not reorder itself on every repaint: a shuffle is
 * something the reader asks for, and one they ask for again to get a new one.
 * Fisher–Yates over a copy, with a small LCG for the seed — quality of the
 * randomness is beside the point here, repeatability is the point.
 */
export function shuffleRecords(records: ClippingRecord[], seed: number): ClippingRecord[] {
  const out = [...records];
  let state = (seed >>> 0) || 1;
  const next = (): number => {
    // Numerical Recipes' LCG constants; period 2^32, fine for a wall.
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export class ClippingIndex {
  private byPath = new Map<string, ClippingRecord>();
  /**
   * Note path by the address it was clipped from, so "have I got this
   * already?" is a lookup.
   *
   * Capture asked that question by walking records(), which sorts the whole
   * map because every ingest drops the sort cache below. One clip made by
   * hand never noticed; a backfill of a thousand pins pays a thousand full
   * sorts of a growing map before it has written anything.
   *
   * Keyed on cleanUrl, the same normalisation capture compares with, so the
   * two cannot disagree about what counts as the same address. Clippings
   * with no source are left out: they are not the same thing as each other.
   */
  private pathBySource = new Map<string, string>();
  private listeners: Array<() => void> = [];
  /** sortRecords copies and sorts the whole map, and records() has several
      callers per repaint. Dropped on every mutation below. */
  private sorted: ClippingRecord[] | null = null;

  /**
   * parseYaml is injected rather than imported. A value import from obsidian
   * would stop vitest resolving this file at all, taking isInFolder and
   * sortRecords down with it; the type-only imports above are erased at build
   * time and cost nothing.
   */
  constructor(
    private app: App,
    private folder: () => string,
    private parseYaml: (yaml: string) => unknown,
    /**
     * Where the path says a clipping is filed, or null to believe the
     * frontmatter. Injected rather than read from settings, so this file
     * still loads under vitest and so there is exactly one place that
     * decides which model is in force (placement-service.ts).
     */
    private placementOf: ((path: string) => Placement | null) | null = null
  ) {}

  records(): ClippingRecord[] {
    if (!this.sorted) this.sorted = sortRecords([...this.byPath.values()]);
    return this.sorted;
  }

  get(path: string): ClippingRecord | undefined {
    return this.byPath.get(path);
  }

  /** The clipping already made from this address, or undefined for none. */
  bySource(url: string): ClippingRecord | undefined {
    const path = this.pathBySource.get(cleanUrl(url));
    return path ? this.byPath.get(path) : undefined;
  }

  onChange(cb: () => void): () => void {
    this.listeners.push(cb);
    return () => {
      const idx = this.listeners.indexOf(cb);
      if (idx >= 0) this.listeners.splice(idx, 1);
    };
  }

  private emit(): void {
    for (const cb of [...this.listeners]) cb();
  }

  async rebuild(): Promise<void> {
    this.byPath.clear();
    this.pathBySource.clear();
    this.sorted = null;
    const files = this.app.vault
      .getMarkdownFiles()
      .filter((f) => isInFolder(f.path, this.folder()));
    // Several at once: on a phone each read is a trip to the app and back, and
    // one after another they are most of what opening a large library takes.
    // Taken in order still, since of two notes with one address the last wins.
    for (let at = 0; at < files.length; at += READ_AT_ONCE) {
      const some = files.slice(at, at + READ_AT_ONCE);
      const read = await Promise.all(
        some.map(async (file) => ({ file, mtime: file.stat?.mtime, body: await this.app.vault.cachedRead(file) }))
      );
      for (const { file, mtime, body } of read) {
        // Deleted or moved away meanwhile, which has been answered already.
        if (this.app.vault.getFileByPath(file.path) !== file || !isInFolder(file.path, this.folder())) continue;
        // One saved while its neighbours were read is read again.
        if (file.stat?.mtime === mtime) this.take(file, body);
        else await this.ingest(file);
      }
    }
    this.emit();
  }

  async ingest(file: TFile, fresh = false): Promise<boolean> {
    if (!isInFolder(file.path, this.folder())) return false;
    const body =
      fresh && typeof this.app.vault.read === "function"
        ? await this.app.vault.read(file)
        : await this.app.vault.cachedRead(file);
    return this.take(file, body);
  }

  /** Files what a note says. False when it says what it did before. */
  private take(file: TFile, body: string): boolean {
    const record = scanClipping(
      file.path,
      this.frontmatterOf(file, body),
      body,
      (link) => this.app.metadataCache.getFirstLinkpathDest(link, file.path)?.path ?? null
    );
    // In folder mode the path is the answer and the keys are ignored. Left in
    // the note rather than stripped: turning the mode off must give the vault
    // back exactly as it was, and a key nothing reads is harmless.
    const placement = this.placementOf?.(file.path);
    const next = placement ? { ...record, grid: placement.grid, folder: placement.folder } : record;
    if (file.stat) next.created = withFileTime(next.created, [file.stat.ctime, file.stat.mtime]);
    const prev = this.byPath.get(file.path);
    if (prev && JSON.stringify(prev) === JSON.stringify(next)) return false;
    this.byPath.set(file.path, next);
    if (prev) this.forgetSource(prev);
    const key = cleanUrl(next.source);
    if (key) this.pathBySource.set(key, file.path);
    this.sorted = null;
    return true;
  }

  /**
   * Drops the address a note was filed under, once it has another or is gone.
   *
   * A note's source can change, since the frontmatter is editable, and a
   * stale address would keep answering for it. Two notes clipped from one
   * address is a duplicate the wall tolerates; the last one ingested holds
   * the key, and the other leaving does not take it away.
   */
  private forgetSource(record: ClippingRecord): void {
    const key = cleanUrl(record.source);
    if (this.pathBySource.get(key) === record.path) this.pathBySource.delete(key);
  }

  /**
   * Frontmatter for a file, without waiting on the metadata cache.
   *
   * The cache resolves after the write, so a note just created by capture or
   * by the Web Clipper has none. That is not cosmetic here: every route
   * pickCover has to a cover runs through frontmatter, and a captured note
   * embeds its media as local wikilinks that the body scan does not collect,
   * so with no frontmatter there is no cover and the clipping cannot render
   * at all. Waiting for Obsidian to parse a note we just wrote ourselves is
   * what put the several second gap between the progress bar finishing and
   * the tile appearing. The body is already in hand, so read it from there.
   */
  private frontmatterOf(file: TFile, body: string): Record<string, unknown> {
    // Parse fresh YAML straight from the file body first so edits made via
    // processFrontMatter or vault.modify take effect immediately without
    // reading stale data from Obsidian's asynchronous metadataCache.
    const { yaml } = splitFrontmatter(body);
    if (yaml) {
      try {
        const parsed: unknown = this.parseYaml(yaml);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // Half-written yaml mid-edit: fall back to metadataCache below.
      }
    }

    const cached = this.app.metadataCache.getFileCache(file)?.frontmatter;
    return cached && Object.keys(cached).length > 0 ? cached : {};
  }

  async handleModify(file: TFile): Promise<void> {
    if (!isInFolder(file.path, this.folder())) return;
    const changed = await this.ingest(file, true);
    if (changed) this.emit();
  }

  handleDelete(path: string): void {
    const gone = this.byPath.get(path);
    if (!gone) return;
    this.byPath.delete(path);
    this.forgetSource(gone);
    this.sorted = null;
    this.emit();
  }

  async handleRename(file: TFile, oldPath: string): Promise<void> {
    const had = this.byPath.get(oldPath);
    if (had) {
      this.byPath.delete(oldPath);
      this.forgetSource(had);
    }
    this.sorted = null;
    await this.ingest(file);
    if (had || this.byPath.has(file.path)) this.emit();
  }
}
