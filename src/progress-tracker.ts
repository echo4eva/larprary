import { MarkdownView, TFile, normalizePath } from "obsidian";
import type { App, View, WorkspaceLeaf } from "obsidian";
import { canonicalLinkKey } from "./core/note-links";
import { epubPathOf, progressUpdate, readProgress, readStatus } from "./core/reading";
import {
  WEBVIEW_CONTENT_PROGRESS_SCRIPT,
  buildWebviewRestoreScript,
  computeContentFraction,
} from "./core/web-progress";
import type { ClippingIndex } from "./index-store";

interface PendingWrite {
  timer: number;
  fraction: number;
  cfi?: string;
}

interface ElectronWebviewEl extends HTMLElement {
  getURL?: () => string;
  executeJavaScript?: (code: string, userGesture?: boolean) => Promise<unknown>;
}

interface WebviewScrollSample {
  url: string;
  scrollY: number;
  viewportHeight: number;
  contentTop: number;
  contentHeight: number;
}

/**
 * Automatically tracks reading progress for clipped Markdown articles, PDFs,
 * EPUBs, and Obsidian Web Viewer tabs, writing debounced updates to YAML
 * frontmatter so completion syncs cleanly across devices via Obsidian Sync.
 */
export class ProgressTracker {
  private pending = new Map<string, PendingWrite>();
  private cleanupScroll: (() => void) | null = null;
  private pollTimer = 0;
  private restoredUrls = new Set<string>();

  constructor(
    private app: App,
    private index: ClippingIndex,
    private clippingsFolder: () => string
  ) {}

  /** Finds the clipping note associated with an attached PDF or EPUB file path. */
  findClippingForAttachment(attachmentPath: string): string | null {
    const target = normalizePath(attachmentPath);
    for (const rec of this.index.records()) {
      if (epubPathOf(rec) === target) return rec.path;
      for (const m of rec.media) {
        if (normalizePath(m.url) === target) return rec.path;
      }
      for (const val of rec.properties.file ?? []) {
        if (normalizePath(val) === target) return rec.path;
      }
    }
    return null;
  }

  /** Finds the clipping note whose `source` matches the live web URL. */
  findClippingForUrl(url: string): string | null {
    if (!url || !/^https?:\/\//i.test(url)) return null;
    const key = canonicalLinkKey(url);
    for (const rec of this.index.records()) {
      if (rec.source && canonicalLinkKey(rec.source) === key) return rec.path;
    }
    return null;
  }

  /** Attaches scroll/page tracking whenever the active Obsidian workspace leaf changes. */
  attachToLeaf(leaf: WorkspaceLeaf | null): void {
    this.detachCurrent();
    if (!leaf) return;

    const view = leaf.view;
    if (view instanceof MarkdownView && view.file) {
      const folder = normalizePath(this.clippingsFolder()).replace(/\/+$/, "");
      if (view.file.path.startsWith(`${folder}/`)) {
        this.watchMarkdown(view);
      }
      return;
    }

    const viewType = view.getViewType();
    if (viewType === "pdf") {
      const file = (view as unknown as { file?: TFile }).file;
      if (file instanceof TFile) {
        const clippingPath = this.findClippingForAttachment(file.path);
        if (clippingPath) this.watchPdf(view.containerEl, clippingPath);
      }
      return;
    }

    if (viewType === "webviewer") {
      this.watchWebViewer(view);
    }
  }

  /** Called by the built-in EPUB reader, Web Viewer tracker, or manual progress controls. */
  recordProgress(clippingPath: string, fraction: number, cfi?: string): void {
    const clamped = Math.max(0, Math.min(1, fraction));
    const prev = this.pending.get(clippingPath);
    if (prev) window.clearTimeout(prev.timer);

    const timer = window.setTimeout(() => {
      this.pending.delete(clippingPath);
      void this.flush(clippingPath, clamped, cfi);
    }, 1800);
    this.pending.set(clippingPath, { timer, fraction: clamped, cfi });
  }

  dispose(): void {
    this.detachCurrent();
    for (const entry of this.pending.values()) window.clearTimeout(entry.timer);
    this.pending.clear();
  }

  private detachCurrent(): void {
    if (this.cleanupScroll) {
      this.cleanupScroll();
      this.cleanupScroll = null;
    }
    if (this.pollTimer) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = 0;
    }
  }

  private watchMarkdown(view: MarkdownView): void {
    const path = view.file?.path;
    if (!path) return;

    const scroller =
      view.containerEl.querySelector<HTMLElement>(".markdown-preview-view") ??
      view.containerEl.querySelector<HTMLElement>(".cm-scroller");
    if (!scroller) return;

    const onScroll = () => {
      const max = scroller.scrollHeight - scroller.clientHeight;
      if (max <= 40) return;
      const fraction = scroller.scrollTop / max;
      if (fraction >= 0.03) this.recordProgress(path, fraction);
    };

    scroller.addEventListener("scroll", onScroll, { passive: true });
    this.cleanupScroll = () => scroller.removeEventListener("scroll", onScroll);
  }

  private watchPdf(container: HTMLElement, clippingPath: string): void {
    let lastFraction = -1;
    const sample = () => {
      const pageInput = container.querySelector<HTMLInputElement>("input.pdf-page-input");
      const totalEl = container.querySelector<HTMLElement>(".pdf-page-numbers");
      if (pageInput && totalEl) {
        const cur = Number(pageInput.value);
        const m = /(\d+)/.exec(totalEl.textContent ?? "");
        const total = m ? Number(m[1]) : 0;
        if (cur > 0 && total > 0) {
          const frac = cur / total;
          if (Math.abs(frac - lastFraction) >= 0.02) {
            lastFraction = frac;
            this.recordProgress(clippingPath, frac);
          }
          return;
        }
      }
      const scroller = container.querySelector<HTMLElement>(".pdf-viewer-container");
      if (!scroller) return;
      const max = scroller.scrollHeight - scroller.clientHeight;
      if (max <= 40) return;
      const frac = scroller.scrollTop / max;
      if (Math.abs(frac - lastFraction) >= 0.03) {
        lastFraction = frac;
        this.recordProgress(clippingPath, frac);
      }
    };
    this.pollTimer = window.setInterval(sample, 2000);
  }

  /**
   * Tracks reading progress inside Obsidian's built-in Web Viewer tab:
   * - Matches the live URL back to the exact clipping in the Hub (so clicking
   *   away to another site never overwrites the original clipping's progress).
   * - Uses content-boundary detection (ignoring header, nav, footer, comments)
   *   inside `<webview>` AND handles Obsidian's native Reader Mode container.
   * - Restores saved scroll position once when reopening a partially read link.
   */
  private watchWebViewer(view: View): void {
    let lastKey = "";
    let lastFraction = -1;
    let inFlight = false;

    const viewStateUrl = (): string => {
      try {
        const st = view.getState?.() as { url?: string } | undefined;
        return typeof st?.url === "string" ? st.url : "";
      } catch {
        return "";
      }
    };

    const sample = async (): Promise<void> => {
      if (inFlight || !view.containerEl.isConnected) return;
      inFlight = true;
      try {
        // 1. Check if Obsidian's built-in Reader Mode rendered a local DOM container.
        const readerScroller = view.containerEl.querySelector<HTMLElement>(
          ".webviewer-reader, .webview-reader, .markdown-reading-view .markdown-preview-view"
        );
        if (readerScroller && readerScroller.offsetParent !== null) {
          const url = viewStateUrl();
          const clippingPath = this.findClippingForUrl(url);
          if (clippingPath) {
            const max = readerScroller.scrollHeight - readerScroller.clientHeight;
            if (max > 40) {
              const frac = Math.max(0, Math.min(1, readerScroller.scrollTop / max));
              const key = `${clippingPath}:reader`;
              if (key !== lastKey || Math.abs(frac - lastFraction) >= 0.02) {
                lastKey = key;
                lastFraction = frac;
                if (frac >= 0.03) this.recordProgress(clippingPath, frac);
              }
            }
          }
          return;
        }

        // 2. Live Electron `<webview>`: detect true main-article bounds & scroll fraction.
        const webview = view.containerEl.querySelector<ElectronWebviewEl>("webview");
        if (!webview || typeof webview.executeJavaScript !== "function") return;

        const raw = (await webview.executeJavaScript(
          WEBVIEW_CONTENT_PROGRESS_SCRIPT,
          false
        )) as WebviewScrollSample | null;
        if (!raw) return;

        const liveUrl = raw.url || webview.getURL?.() || viewStateUrl();
        const clippingPath = this.findClippingForUrl(liveUrl);
        if (!clippingPath) return;

        // Restore saved scroll position once when reopening a partially read link.
        const restoreKey = `${clippingPath}:${canonicalLinkKey(liveUrl)}`;
        if (!this.restoredUrls.has(restoreKey) && raw.scrollY < 24) {
          this.restoredUrls.add(restoreKey);
          const rec = this.index.get(clippingPath);
          if (rec) {
            const savedPct = readProgress(rec);
            if (savedPct >= 3 && savedPct <= 94) {
              await webview.executeJavaScript(buildWebviewRestoreScript(savedPct / 100), false);
              lastKey = restoreKey;
              lastFraction = savedPct / 100;
              return;
            }
          }
        }

        const frac = computeContentFraction(
          raw.scrollY,
          raw.viewportHeight,
          raw.contentTop,
          raw.contentHeight
        );
        if (restoreKey !== lastKey || Math.abs(frac - lastFraction) >= 0.02) {
          lastKey = restoreKey;
          lastFraction = frac;
          if (frac >= 0.03) this.recordProgress(clippingPath, frac);
        }
      } catch {
        // Ignore transient webview errors while a page is still navigating or loading.
      } finally {
        inFlight = false;
      }
    };

    this.pollTimer = window.setInterval(() => void sample(), 1800);
  }

  private async flush(clippingPath: string, fraction: number, cfi?: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(clippingPath));
    if (!(file instanceof TFile)) return;
    const record = this.index.get(file.path);
    const currentStatus = record ? readStatus(record) : "unread";
    const currentProgress = record ? readProgress(record, currentStatus) : 0;
    const next = progressUpdate(currentStatus, fraction);

    // Avoid redundant frontmatter writes that churn Obsidian Sync.
    const progressChanged = Math.abs(next.progress - currentProgress) >= 2;
    const statusChanged = next.status !== currentStatus;
    if (!progressChanged && !statusChanged && !cfi) return;

    try {
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        fm.status = next.status;
        fm.progress = next.progress;
        if (cfi) fm.epub_cfi = cfi;
      });
    } catch {
      // Ignore write conflicts during background sync.
    }
  }
}
