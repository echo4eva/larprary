import { TFile, normalizePath } from "obsidian";
import type { App } from "obsidian";
import {
  aggregateNoteLinks,
  canonicalLinkKey,
  extractLinksFromMarkdown,
  matchesScanFolders,
} from "./core/note-links";
import type { NoteLinkEntry, RawNoteLink } from "./core/note-links";
import type { ClippingIndex } from "./index-store";

interface CachedNote {
  mtime: number;
  hits: RawNoteLink[];
}

/**
 * Scans Markdown notes outside the clippings folder for external URLs
 * (both bare pasted URLs and Markdown links) to power the virtual "From Notes" view.
 */
export class NoteLinksService {
  private cache = new Map<string, CachedNote>();
  private entries: NoteLinkEntry[] = [];
  private listeners = new Set<() => void>();
  private scanPromise: Promise<void> | null = null;
  private pendingRescan = false;
  private dirty = true;
  private lastSavedSignature = "";

  constructor(
    private app: App,
    private clippingsFolder: () => string,
    private index: ClippingIndex
  ) {}

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  private isExcluded(path: string): boolean {
    const folder = normalizePath(this.clippingsFolder()).replace(/\/+$/, "");
    if (folder && (path === folder || path.startsWith(`${folder}/`))) return true;
    return false;
  }

  /** Current deduplicated links across notes, newest first (optionally filtered by folders). */
  list(folders?: string[]): NoteLinkEntry[] {
    if (!folders || folders.length === 0) return this.entries;
    return this.entries.filter((entry) =>
      entry.occurrences.some((occ) => matchesScanFolders(occ.notePath, folders))
    );
  }

  /** Count of unsaved, non-archived, non-pending links matching the active folder filter. */
  unsavedCount(
    folders?: string[],
    archivedKeys?: readonly string[],
    pendingKeys?: ReadonlySet<string>
  ): number {
    const rows = this.list(folders);
    const archived = archivedKeys && archivedKeys.length > 0 ? new Set(archivedKeys) : null;
    const hasPending = Boolean(pendingKeys && pendingKeys.size > 0);
    let n = 0;
    for (const e of rows) {
      if (
        !e.savedPath &&
        !(archived && archived.has(e.normalizedUrl)) &&
        !(hasPending && pendingKeys!.has(e.normalizedUrl))
      ) {
        n++;
      }
    }
    return n;
  }

  markDirty(): void {
    this.dirty = true;
  }

  async ensureScanned(): Promise<NoteLinkEntry[]> {
    if (this.scanPromise) {
      await this.scanPromise;
      return this.entries;
    }
    if (!this.dirty && this.entries.length > 0) return this.entries;
    await this.scanAll();
    return this.entries;
  }

  async scanAll(): Promise<void> {
    if (this.scanPromise) {
      this.pendingRescan = true;
      return this.scanPromise;
    }
    const run = (async () => {
      try {
        const files = this.app.vault.getMarkdownFiles();
        const seen = new Set<string>();

        for (const file of files) {
          if (this.isExcluded(file.path)) continue;
          seen.add(file.path);
          const prev = this.cache.get(file.path);
          if (prev && prev.mtime === file.stat.mtime) continue;
          try {
            const content = await this.app.vault.cachedRead(file);
            this.cache.set(file.path, {
              mtime: file.stat.mtime,
              hits: extractLinksFromMarkdown(content, file.path, file.stat.mtime),
            });
          } catch {
            // Skip unreadable files without breaking the rest of the scan.
          }
        }

        for (const path of [...this.cache.keys()]) {
          if (!seen.has(path)) this.cache.delete(path);
        }

        this.rebuild();
        this.dirty = false;
        this.emit();
      } finally {
        this.scanPromise = null;
        if (this.pendingRescan) {
          this.pendingRescan = false;
          void this.scanAll();
        }
      }
    })();
    this.scanPromise = run;
    return run;
  }

  async onFileChanged(file: TFile): Promise<void> {
    if (file.extension !== "md") return;
    const clipFolder = normalizePath(this.clippingsFolder()).replace(/\/+$/, "");
    if (clipFolder && (file.path === clipFolder || file.path.startsWith(`${clipFolder}/`))) {
      // A clipping changed: only re-aggregate note links if the set of saved source URLs changed
      // (progress/tag/note edits do not affect From Notes badges).
      const saved = this.buildSavedMap();
      if (saved.signature === this.lastSavedSignature) return;
      this.rebuild(saved);
      this.emit();
      return;
    }
    if (this.isExcluded(file.path)) {
      if (this.cache.delete(file.path)) {
        this.rebuild();
        this.emit();
      }
      return;
    }
    try {
      const content = await this.app.vault.cachedRead(file);
      this.cache.set(file.path, {
        mtime: file.stat.mtime,
        hits: extractLinksFromMarkdown(content, file.path, file.stat.mtime),
      });
      this.rebuild();
      this.emit();
    } catch {
      // Ignore transient read errors during sync.
    }
  }

  onFileDeleted(path: string): void {
    if (this.cache.delete(path)) {
      this.rebuild();
      this.emit();
    }
  }

  onFileRenamed(oldPath: string, file: TFile): void {
    this.cache.delete(oldPath);
    void this.onFileChanged(file);
  }

  private buildSavedMap(): { map: Map<string, string>; signature: string } {
    const map = new Map<string, string>();
    const pairs: string[] = [];
    for (const rec of this.index.records()) {
      if (rec.source) {
        const key = canonicalLinkKey(rec.source);
        map.set(key, rec.path);
        pairs.push(`${key}=${rec.path}`);
      }
    }
    pairs.sort();
    return { map, signature: pairs.join("\n") };
  }

  private rebuild(precomputed?: { map: Map<string, string>; signature: string }): void {
    const saved = precomputed ?? this.buildSavedMap();
    this.lastSavedSignature = saved.signature;
    const allHits: RawNoteLink[] = [];
    for (const cached of this.cache.values()) {
      for (const hit of cached.hits) allHits.push(hit);
    }
    this.entries = aggregateNoteLinks(allHits, saved.map);
  }
}
