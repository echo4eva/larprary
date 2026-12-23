import { appName } from "./core/app-name";
import { Notice, Platform, TFile, normalizePath } from "obsidian";
import type { App } from "obsidian";
import { epubPathOf, itemKindBadge, readPdfPage } from "./core/reading";
import { isReaderModeDomain } from "./core/web-progress";
import { openInDefaultBrowser } from "./core/system";
import { pdfPathOf } from "./core/pdf";
import type { MediaCache } from "./core/cache";
import type { TileModel } from "./core/tile";
import { VIEW_TYPE_EPUB } from "./epub-view";

export interface OpenOptions {
  /** Prefer Obsidian's built-in Web Viewer on desktop for web links. */
  preferWebViewer: boolean;
  /** Domains explicitly opted into Obsidian Web Viewer Reader Mode. */
  readerModeDomains?: string[];
  /** Explicitly force Reader Mode on this open (e.g. from the Inspector Reader button). */
  forceReaderMode?: boolean;
  /** Force opening in external system browser. */
  externalBrowser?: boolean;
  /** The link itself was asked for, so no file or note stands in for it. */
  openLink?: boolean;
  /** Open the clipping's Markdown note directly instead of Web Viewer. */
  preferMarkdown?: boolean;
  /** Fallback callback for opening Goko's image/video lightbox. */
  openLightbox?: (id: string) => void;
}

/**
 * Attempts to enable Obsidian Web Viewer's built-in Reader Mode once the page
 * finishes loading. Silently no-ops if already active or unavailable.
 */
function triggerWebViewerReaderMode(container: HTMLElement): void {
  const tryClick = (): boolean => {
    const buttons = Array.from(container.querySelectorAll<HTMLElement>("button, .clickable-icon"));
    const readerBtn = buttons.find((el) => {
      const label = (
        el.getAttribute("aria-label") ||
        el.getAttribute("title") ||
        ""
      ).toLowerCase();
      return label.includes("reader") || label.includes("read mode");
    });
    if (!readerBtn) return false;
    const active =
      readerBtn.classList.contains("is-active") ||
      readerBtn.getAttribute("aria-pressed") === "true";
    if (!active) readerBtn.click();
    return true;
  };

  const webview = container.querySelector("webview");
  if (webview) {
    const onReady = () => {
      window.setTimeout(() => tryClick(), 350);
    };
    webview.addEventListener("dom-ready", onReady, { once: true });
    return;
  }
  window.setTimeout(() => tryClick(), 900);
}

/**
 * Opens any URL in Obsidian's built-in Web Viewer core plugin (with Reader Mode
 * available in the tab toolbar). Returns false if Web Viewer is unavailable.
 */
export async function openInWebViewer(
  app: App,
  url: string,
  readerModeDomains: string[] = [],
  forceReaderMode = false
): Promise<boolean> {
  if (Platform.isMobile) return false;
  try {
    const leaf = app.workspace.getLeaf("tab");
    await leaf.setViewState({
      type: "webviewer",
      state: { url, navigate: true },
      active: true,
    });
    const ok = leaf.view.getViewType() === "webviewer";
    if (ok && (forceReaderMode || isReaderModeDomain(url, readerModeDomains))) {
      triggerWebViewerReaderMode(leaf.view.containerEl);
    }
    return ok;
  } catch {
    return false;
  }
}

/** Opens a note in Obsidian and jumps to a 1-based line number. */
export async function openNoteAtLine(app: App, notePath: string, line: number): Promise<void> {
  const file = app.vault.getAbstractFileByPath(normalizePath(notePath));
  if (!(file instanceof TFile)) {
    new Notice(`${appName()}: source note no longer exists`);
    return;
  }
  const leaf = app.workspace.getLeaf("tab");
  await leaf.openFile(file, { eState: { line: Math.max(0, line - 1) } });
}

/**
 * Unified in-Obsidian reader router:
 * - EPUB -> built-in foliate-js reader tab (Readest engine)
 * - PDF  -> Obsidian native PDF viewer tab
 * - Web  -> Obsidian Web Viewer tab (Reader Mode on desktop) or clipped Markdown on mobile
 * - Image/Video -> Goko's lightbox viewer
 */
export async function openHubItem(
  app: App,
  model: TileModel,
  cache: MediaCache,
  opts: OpenOptions
): Promise<void> {
  const rec = model.record;
  const kind = itemKindBadge(model).code;
  const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;

  if (opts.externalBrowser && rec.source) {
    openInDefaultBrowser(rec.source);
    return;
  }
  // Offline the page cannot load, and what is saved is the better answer.
  if (opts.openLink && rec.source && !isOffline) {
    if (!(await openInWebViewer(app, rec.source, opts.readerModeDomains))) {
      openInDefaultBrowser(rec.source);
    }
    return;
  }

  // 1. EPUB book -> open inside built-in foliate-js reader tab
  const epubPath = epubPathOf(rec) || (kind === "epub" ? model.filePath : null);
  if (epubPath) {
    const file = app.vault.getAbstractFileByPath(normalizePath(epubPath));
    if (file instanceof TFile) {
      const leaf = app.workspace.getLeaf("tab");
      await leaf.setViewState({
        type: VIEW_TYPE_EPUB,
        state: { file: file.path },
        active: true,
      });
      return;
    }
  }

  // 2. PDF document -> open inside Obsidian's native PDF viewer tab (resuming synced page)
  const pdfPath = pdfPathOf(rec, (key) => cache.get(key)?.file ?? "");
  if (pdfPath) {
    const file = app.vault.getAbstractFileByPath(normalizePath(pdfPath));
    if (file instanceof TFile) {
      const savedPage = readPdfPage(rec);
      await app.workspace
        .getLeaf("tab")
        .openFile(file, savedPage > 1 ? { eState: { subpath: `#page=${savedPage}` } } : undefined);
      return;
    }
  }

  // 3. Pure image or local video with no web article -> open Goko lightbox
  if ((kind === "image" || (kind === "video" && !rec.source)) && opts.openLightbox) {
    opts.openLightbox(model.id);
    return;
  }

  // 4. Web links, articles, social posts, YouTube links
  if (rec.source && opts.preferWebViewer && !opts.preferMarkdown && !isOffline) {
    const opened = await openInWebViewer(
      app,
      rec.source,
      opts.readerModeDomains ?? [],
      Boolean(opts.forceReaderMode)
    );
    if (opened) return;
  }

  // Fallback (and mobile / offline default): open clipped Markdown article right inside Obsidian
  const noteFile = app.vault.getAbstractFileByPath(normalizePath(rec.path));
  if (noteFile instanceof TFile) {
    if (isOffline && rec.source) {
      new Notice(`${appName()}: offline — opened saved note`);
    }
    await app.workspace.getLeaf("tab").openFile(noteFile);
    return;
  }

  if (rec.source) {
    openInDefaultBrowser(rec.source);
  }
}
