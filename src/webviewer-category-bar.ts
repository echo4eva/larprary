import { Menu, Platform, setIcon } from "obsidian";
import type { App, View, WorkspaceLeaf } from "obsidian";
import { CategoryModal } from "./category-modal";
import { canonicalLinkKey } from "./core/note-links";
import { validatePathName } from "./core/placement";
import { QUOTE_COLORS, quoteColorCssVar, quoteColorLabel } from "./core/quotes";
import type { QuoteColor, QuoteEntry } from "./core/quotes";
import type { ClippingRecord } from "./core/scan";
import type { GokoSettings } from "./core/settings";
import { gridColorVar, validateGridName } from "./core/spaces";
import type { GridSpace } from "./core/spaces";
import {
  buildWebviewHighlightsScript,
  buildWebviewJumpHighlightScript,
  highlightTintsFromCssColor,
  parseWebHighlightMessage,
} from "./core/web-highlights";
import type {
  WebHighlightColorChoice,
  WebHighlightSpec,
  WebHighlightTheme,
} from "./core/web-highlights";
import {
  buildCategoryChoices,
  describeWebViewerButton,
  isCategorizableUrl,
} from "./core/webviewer-category";
import type { ClippingIndex } from "./index-store";

interface ElectronWebviewEl extends HTMLElement {
  getURL?: () => string;
  executeJavaScript?: (code: string) => Promise<unknown>;
}

export interface WebViewerCategoryHandlers {
  getSettings: () => GokoSettings;
  onCreateCategory: (space: GridSpace) => Promise<void>;
  onAssignUrlToCategory: (url: string, gridName: string, folderName: string) => Promise<void>;
  onToggleDoneForUrl?: (url: string) => Promise<void>;
  onSaveQuoteForUrl?: (url: string, quote: string, color?: QuoteColor, note?: string) => Promise<void>;
  onUpdateQuoteForUrl?: (url: string, index: number, patch: { color?: QuoteColor; note?: string }) => Promise<void>;
  onRemoveQuoteForUrl?: (url: string, index: number) => Promise<void>;
  onAddNoteForUrl?: (url: string, note: string) => Promise<void>;
  onUpdateNoteForUrl?: (url: string, index: number, note: string) => Promise<void>;
  onRemoveNoteForUrl?: (url: string, index: number) => Promise<void>;
}

type SidebarTabMode = "quotes" | "notes";
type QuoteFilterMode = "all" | "with-notes";

interface AttachedTab {
  view: View;
  bar: HTMLDivElement;
  button: HTMLButtonElement;
  iconEl: HTMLElement;
  labelEl: HTMLElement;
  quoteBtn: HTMLButtonElement;
  quoteIconEl: HTMLElement;
  quoteCountEl: HTMLElement;
  doneBtn: HTMLButtonElement;
  sidebar: HTMLElement;
  sidebarHost: HTMLElement | null;
  sidebarOpen: boolean;
  sidebarTab: SidebarTabMode;
  quoteQuery: string;
  quoteFilter: QuoteFilterMode;
  quoteColorFilter: QuoteColor | "all";
  activeQuoteIndex: number;
  selectedColor: QuoteColor;
  observer: MutationObserver | null;
  webview: ElectronWebviewEl | null;
  onWebviewEvent: (() => void) | null;
  onWebviewReady: (() => void) | null;
  onWebviewConsole: ((event: Event) => void) | null;
  highlightTimer: number | null;
  lastHighlightKey: string;
  busy: boolean;
  lastUrl: string;
  lastPaintKey: string;
}

/**
 * Injects a native "Add to category" icon+text button right beside Obsidian
 * Web Viewer's Reader View button (or in the Web Viewer header actions) so
 * links discovered while browsing from notes can be filed into a Library
 * category in one click.
 */
export class WebViewerCategoryBar {
  private tabs = new Map<View, AttachedTab>();

  constructor(
    private app: App,
    private index: ClippingIndex,
    private handlers: WebViewerCategoryHandlers
  ) {}

  /** Attaches to all open Web Viewer tabs and removes entries for closed tabs. */
  syncAll(): void {
    if (Platform.isMobile) return;
    const activeViews = new Set<View>();
    const leaves = this.app.workspace.getLeavesOfType("webviewer");
    for (const leaf of leaves) {
      if (!leaf.view || !leaf.view.containerEl.isConnected) continue;
      activeViews.add(leaf.view);
      this.attachToView(leaf.view);
    }
    for (const [view] of this.tabs) {
      if (!activeViews.has(view) || !view.containerEl.isConnected) {
        this.detachView(view);
      }
    }
  }

  /** Convenience entry point for active-leaf-change hooks. */
  attachToLeaf(leaf: WorkspaceLeaf | null): void {
    if (Platform.isMobile) return;
    if (leaf?.view && leaf.view.getViewType() === "webviewer") {
      this.attachToView(leaf.view);
    }
    this.syncAll();
  }

  /** Refreshes button labels/states across all mounted Web Viewer tabs (e.g. after index change). */
  refreshStates(): void {
    for (const tab of this.tabs.values()) {
      this.paintButton(tab);
    }
  }

  dispose(): void {
    for (const view of [...this.tabs.keys()]) {
      this.detachView(view);
    }
  }

  private attachToView(view: View): void {
    const existing = this.tabs.get(view);
    if (existing) {
      this.mountButton(existing);
      this.bindWebview(existing);
      this.paintButton(existing);
      return;
    }

    // Remove any orphaned bar/sidebar from a prior reload on the same DOM container.
    view.containerEl
      .querySelectorAll<HTMLElement>("[data-hub-wv-cat-btn], [data-hub-wv-quotes-sidebar]")
      .forEach((el) => el.remove());

    const doc = view.containerEl.doc;
    const bar = doc.createElement("div");
    bar.className = "hub-wv-bar";
    bar.setAttribute("data-hub-wv-cat-btn", "true");

    const button = doc.createElement("button");
    button.type = "button";
    button.className = "hub-wv-cat-btn";
    const iconEl = button.createSpan({ cls: "hub-wv-cat-icon" });
    const labelEl = button.createSpan({ cls: "hub-wv-cat-label" });
    bar.appendChild(button);

    const quoteBtn = doc.createElement("button");
    quoteBtn.type = "button";
    quoteBtn.className = "hub-wv-action-btn hub-wv-quote-btn is-hidden";
    quoteBtn.setAttribute("aria-label", "Save selected text as quote, or toggle Quotes sidebar");
    quoteBtn.setAttribute("title", "Save selected text as quote, or toggle Quotes sidebar");
    const quoteIconEl = quoteBtn.createSpan({ cls: "hub-wv-quote-icon" });
    setIcon(quoteIconEl, "quote");
    const quoteCountEl = quoteBtn.createSpan({ cls: "hub-wv-quote-count" });
    bar.appendChild(quoteBtn);

    const doneBtn = doc.createElement("button");
    doneBtn.type = "button";
    doneBtn.className = "hub-wv-action-btn is-hidden";
    doneBtn.setAttribute("aria-label", "Mark as done");
    doneBtn.setAttribute("title", "Mark as done");
    setIcon(doneBtn, "check");
    bar.appendChild(doneBtn);

    const sidebar = doc.createElement("aside");
    sidebar.className = "hub-wv-quotes-sidebar";
    sidebar.setAttribute("data-hub-wv-quotes-sidebar", "true");

    const tab: AttachedTab = {
      view,
      bar,
      button,
      iconEl,
      labelEl,
      quoteBtn,
      quoteIconEl,
      quoteCountEl,
      doneBtn,
      sidebar,
      sidebarHost: null,
      sidebarOpen: false,
      sidebarTab: "quotes",
      quoteQuery: "",
      quoteFilter: "all",
      quoteColorFilter: "all",
      activeQuoteIndex: -1,
      selectedColor: "accent",
      observer: null,
      webview: null,
      onWebviewEvent: null,
      onWebviewReady: null,
      onWebviewConsole: null,
      highlightTimer: null,
      lastHighlightKey: "",
      busy: false,
      lastUrl: "",
      lastPaintKey: "",
    };

    button.onclick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.handleClick(tab);
    };
    quoteBtn.onclick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      void this.handleQuoteButtonClick(tab);
    };
    doneBtn.onclick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      void this.handleToggleDone(tab);
    };

    this.tabs.set(view, tab);
    this.mountButton(tab);
    this.bindWebview(tab);
    this.paintButton(tab);

    // Watch for Obsidian mounting the Reader View button or <webview> after tab open.
    if (typeof MutationObserver !== "undefined") {
      let scheduled = false;
      const obs = new MutationObserver((records) => {
        if (scheduled || !view.containerEl.isConnected) return;
        const onlySelf = records.every(
          (r) => tab.bar.contains(r.target) || tab.sidebar.contains(r.target)
        );
        if (onlySelf) return;
        scheduled = true;
        window.requestAnimationFrame(() => {
          scheduled = false;
          if (!this.tabs.has(view) || !view.containerEl.isConnected) return;
          this.mountButton(tab);
          this.bindWebview(tab);
          this.paintButton(tab);
        });
      });
      obs.observe(view.containerEl, { childList: true, subtree: true });
      tab.observer = obs;
    }
  }

  private detachView(view: View): void {
    const tab = this.tabs.get(view);
    if (!tab) return;
    tab.observer?.disconnect();
    tab.observer = null;
    this.unbindWebview(tab);
    this.unmountSidebar(tab);
    tab.bar.remove();
    this.tabs.delete(view);
  }

  private unbindWebview(tab: AttachedTab): void {
    if (tab.highlightTimer !== null) {
      window.clearTimeout(tab.highlightTimer);
      tab.highlightTimer = null;
    }
    if (tab.webview && tab.onWebviewEvent) {
      tab.webview.removeEventListener("did-navigate", tab.onWebviewEvent);
      tab.webview.removeEventListener("did-navigate-in-page", tab.onWebviewEvent);
    }
    if (tab.webview && tab.onWebviewReady) {
      tab.webview.removeEventListener("dom-ready", tab.onWebviewReady);
    }
    if (tab.webview && tab.onWebviewConsole) {
      tab.webview.removeEventListener("console-message", tab.onWebviewConsole);
    }
    tab.webview = null;
    tab.onWebviewEvent = null;
    tab.onWebviewReady = null;
    tab.onWebviewConsole = null;
    tab.lastHighlightKey = "";
  }

  private bindWebview(tab: AttachedTab): void {
    const wv = tab.view.containerEl.querySelector<ElectronWebviewEl>("webview");
    if (!wv || wv === tab.webview) return;
    this.unbindWebview(tab);
    const onNav = () => {
      tab.lastHighlightKey = "";
      this.mountButton(tab);
      this.paintButton(tab);
    };
    const onReady = () => {
      tab.lastHighlightKey = "";
      this.mountButton(tab);
      this.paintButton(tab);
      this.scheduleHighlightSync(tab, true);
    };
    const onConsole = (event: Event) => {
      const msg = (event as Event & { message?: string }).message;
      if (typeof msg !== "string") return;
      const parsed = parseWebHighlightMessage(msg);
      if (!parsed) return;
      void this.handleGuestMessage(tab, parsed);
    };
    wv.addEventListener("did-navigate", onNav);
    wv.addEventListener("did-navigate-in-page", onNav);
    wv.addEventListener("dom-ready", onReady);
    wv.addEventListener("console-message", onConsole);
    tab.webview = wv;
    tab.onWebviewEvent = onNav;
    tab.onWebviewReady = onReady;
    tab.onWebviewConsole = onConsole;
  }

  private async handleGuestMessage(
    tab: AttachedTab,
    msg: NonNullable<ReturnType<typeof parseWebHighlightMessage>>
  ): Promise<void> {
    const url = this.currentUrl(tab) || tab.lastUrl;
    if (!isCategorizableUrl(url)) return;
    if (msg.type === "copy") {
      void navigator.clipboard.writeText(msg.text);
      return;
    }
    if (msg.type === "highlight") {
      tab.selectedColor = msg.color;
      await this.handlers.onSaveQuoteForUrl?.(url, msg.text, msg.color, msg.note);
      if (this.tabs.has(tab.view)) {
        tab.lastPaintKey = "";
        tab.lastHighlightKey = "";
        this.paintButton(tab);
      }
      return;
    }
    if (msg.type === "update") {
      const patch: { color?: QuoteColor; note?: string } = {};
      if (msg.color !== undefined) patch.color = msg.color;
      if (msg.note !== undefined) patch.note = msg.note;
      await this.handlers.onUpdateQuoteForUrl?.(url, msg.idx, patch);
      if (this.tabs.has(tab.view)) {
        tab.lastPaintKey = "";
        tab.lastHighlightKey = "";
        this.paintButton(tab);
      }
      return;
    }
    if (msg.type === "remove") {
      await this.handlers.onRemoveQuoteForUrl?.(url, msg.idx);
      if (this.tabs.has(tab.view)) {
        tab.activeQuoteIndex = -1;
        tab.lastPaintKey = "";
        tab.lastHighlightKey = "";
        this.paintButton(tab);
      }
    }
  }

  /**
   * Finds Obsidian Web Viewer's Reader View button inside the leaf container.
   */
  private findReaderButton(container: HTMLElement): HTMLElement | null {
    const buttons = Array.from(container.querySelectorAll<HTMLElement>("button, .clickable-icon"));
    return (
      buttons.find((el) => {
        if (el.closest("[data-hub-wv-cat-btn]")) return false;
        const label = (
          el.getAttribute("aria-label") ||
          el.getAttribute("title") ||
          ""
        ).toLowerCase();
        return label.includes("reader") || label.includes("read mode");
      }) ?? null
    );
  }

  /**
   * Anchors the bar right next to the Reader View button when present,
   * falling back to `.view-header .view-actions`, and finally a top-right pill.
   */
  private mountButton(tab: AttachedTab): void {
    const container = tab.view.containerEl;
    const readerBtn = this.findReaderButton(container);
    if (readerBtn?.parentElement) {
      tab.bar.removeClass("is-floating");
      if (tab.bar.parentElement !== readerBtn.parentElement || tab.bar.nextElementSibling !== readerBtn) {
        readerBtn.parentElement.insertBefore(tab.bar, readerBtn);
      }
      return;
    }

    const actions = container.querySelector<HTMLElement>(".view-header .view-actions");
    if (actions) {
      tab.bar.removeClass("is-floating");
      if (tab.bar.parentElement !== actions) {
        actions.insertBefore(tab.bar, actions.firstChild);
      }
      return;
    }

    const host = container.querySelector<HTMLElement>(".view-content") ?? container;
    tab.bar.addClass("is-floating");
    if (tab.bar.parentElement !== host) {
      host.appendChild(tab.bar);
    }
  }

  private currentUrl(tab: AttachedTab): string {
    try {
      const fromWv = tab.webview?.getURL?.();
      if (fromWv && isCategorizableUrl(fromWv)) return fromWv;
    } catch {
      // Ignore while webview is still initializing.
    }
    try {
      const st = tab.view.getState?.() as { url?: string } | undefined;
      if (typeof st?.url === "string" && isCategorizableUrl(st.url)) return st.url;
    } catch {
      // Ignore unavailable state.
    }
    return "";
  }

  private findRecordForUrl(url: string): ClippingRecord | null {
    if (!url) return null;
    const direct = this.index.bySource(url);
    if (direct) return direct;
    const key = canonicalLinkKey(url);
    for (const rec of this.index.records()) {
      if (rec.source && canonicalLinkKey(rec.source) === key) return rec;
    }
    return null;
  }

  private paintButton(tab: AttachedTab): void {
    const url = this.currentUrl(tab);
    const urlChanged = url !== tab.lastUrl;
    tab.lastUrl = url;
    if (urlChanged) tab.activeQuoteIndex = -1;
    const visible = isCategorizableUrl(url);
    tab.bar.toggleClass("is-hidden", !visible);
    if (!visible) {
      this.unmountSidebar(tab);
      return;
    }

    const settings = this.handlers.getSettings();
    const record = this.findRecordForUrl(url);
    const view = describeWebViewerButton(record, settings, tab.busy);
    const isDone = Boolean(
      record &&
        (record.properties.status ?? []).some((s) => s.trim().toLowerCase() === "done")
    );
    const entries: QuoteEntry[] =
      record?.quoteEntries ?? (record?.quotes ?? []).map((text) => ({ text }));
    const itemNotes: string[] = record?.itemNotes ?? [];
    if (!view.saved && tab.sidebarOpen) {
      tab.sidebarOpen = false;
    }

    const entriesSig = entries
      .map((q) => `${q.text}\u0001${q.color ?? ""}\u0001${q.note ?? ""}`)
      .join("\u001e");
    const notesSig = itemNotes.join("\u001e");
    const hlSig = `${url}|${view.saved}|${tab.selectedColor}|${entriesSig}`;
    if (hlSig !== tab.lastHighlightKey) {
      tab.lastHighlightKey = hlSig;
      void this.syncWebviewHighlights(tab, entries, view.saved);
    }

    const totalCount = entries.length + itemNotes.length;
    const tint = view.saved ? gridColorVar(view.color) : "";
    const paintKey = `${view.icon}|${view.label}|${tint}|${view.saved}|${isDone}|${entries.length}|${entriesSig}|${notesSig}|${tab.sidebarOpen}|${tab.sidebarTab}|${tab.quoteQuery}|${tab.quoteFilter}|${tab.quoteColorFilter}|${tab.activeQuoteIndex}|${tab.selectedColor}|${tab.busy}|${view.tooltip}`;
    if (paintKey === tab.lastPaintKey) return;
    tab.lastPaintKey = paintKey;

    tab.button.disabled = tab.busy;
    tab.button.toggleClass("is-saved", view.saved);
    tab.button.toggleClass("is-busy", tab.busy);
    tab.button.setAttribute("aria-label", view.tooltip);
    tab.button.setAttribute("title", view.tooltip);

    tab.iconEl.empty();
    setIcon(tab.iconEl, view.icon);
    tab.iconEl.style.color = tint || "";
    tab.labelEl.setText(view.label);

    const showActions = view.saved && !tab.busy;
    tab.quoteBtn.toggleClass("is-hidden", !showActions || !this.handlers.onSaveQuoteForUrl);
    tab.quoteBtn.toggleClass("has-count", totalCount > 0);
    tab.quoteBtn.toggleClass("is-active", tab.sidebarOpen);
    tab.quoteCountEl.setText(totalCount > 0 ? String(totalCount) : "");
    const quoteTip =
      totalCount > 0
        ? `${entries.length} ${entries.length === 1 ? "quote" : "quotes"}, ${itemNotes.length} ${itemNotes.length === 1 ? "note" : "notes"} · Click to ${tab.sidebarOpen ? "close" : "open"} sidebar`
        : "Highlight text on the page, or click to open Quotes & Notes sidebar";
    tab.quoteBtn.setAttribute("aria-label", quoteTip);
    tab.quoteBtn.setAttribute("title", quoteTip);

    tab.doneBtn.toggleClass("is-hidden", !showActions || !this.handlers.onToggleDoneForUrl);
    tab.doneBtn.toggleClass("is-done", isDone);
    const doneLabel = isDone ? "Completed · click to mark reading" : "Mark as done";
    tab.doneBtn.setAttribute("aria-label", doneLabel);
    tab.doneBtn.setAttribute("title", doneLabel);

    if (showActions && tab.sidebarOpen) {
      this.mountAndPaintSidebar(tab, url, entries, itemNotes);
    } else {
      this.unmountSidebar(tab);
    }
  }

  /** Resolves an Obsidian CSS variable (e.g. --interactive-accent) into a computed rgb() string. */
  private resolveThemeCssColor(tab: AttachedTab, cssVar: string): string {
    try {
      const doc = tab.view.containerEl.doc;
      const win = tab.view.containerEl.win;
      const probe = doc.createElement("span");
      probe.style.position = "absolute";
      probe.style.visibility = "hidden";
      probe.style.color = cssVar;
      doc.body.appendChild(probe);
      const computed = win.getComputedStyle(probe).color;
      probe.remove();
      return computed;
    } catch {
      return "";
    }
  }

  private resolveGuestTheme(tab: AttachedTab): WebHighlightTheme {
    const r = (v: string, fb: string): string => this.resolveThemeCssColor(tab, v) || fb;
    return {
      bg: r("var(--background-primary)", "#1e1e1e"),
      surface: r("var(--background-secondary)", "#2a2a2a"),
      border: r("var(--background-modifier-border)", "rgba(128,128,128,0.25)"),
      text: r("var(--text-normal)", "#e5e5e5"),
      muted: r("var(--text-muted)", "#999999"),
      accent: r("var(--interactive-accent)", "#8b5cf6"),
      onAccent: r("var(--text-on-accent)", "#ffffff"),
      danger: r("var(--text-error)", "#ef4444"),
    };
  }

  private resolveGuestColors(tab: AttachedTab): WebHighlightColorChoice[] {
    return QUOTE_COLORS.map((id) => ({
      id,
      label: quoteColorLabel(id),
      swatch: this.resolveThemeCssColor(tab, quoteColorCssVar(id)) || "#8b5cf6",
    }));
  }

  private scheduleHighlightSync(tab: AttachedTab, withRetry = false): void {
    if (tab.highlightTimer !== null) {
      window.clearTimeout(tab.highlightTimer);
      tab.highlightTimer = null;
    }
    const run = (): void => {
      if (!this.tabs.has(tab.view)) return;
      const url = this.currentUrl(tab) || tab.lastUrl;
      const record = this.findRecordForUrl(url);
      const entries: QuoteEntry[] =
        record?.quoteEntries ?? (record?.quotes ?? []).map((text) => ({ text }));
      void this.syncWebviewHighlights(tab, entries, Boolean(record));
    };
    run();
    if (withRetry) {
      // Retry once after SPA/Substack/Medium client hydration completes.
      tab.highlightTimer = window.setTimeout(() => {
        tab.highlightTimer = null;
        run();
      }, 650);
    }
  }

  private async syncWebviewHighlights(
    tab: AttachedTab,
    entries: QuoteEntry[],
    interactive = true
  ): Promise<void> {
    if (!tab.webview?.executeJavaScript) return;
    const specs: WebHighlightSpec[] = entries.map((entry, idx) => {
      const resolved = this.resolveThemeCssColor(tab, quoteColorCssVar(entry.color));
      const tints = highlightTintsFromCssColor(resolved);
      return {
        idx,
        text: entry.text,
        color: entry.color ?? "accent",
        note: entry.note ?? "",
        bg: tints.bg,
        ring: tints.ring,
      };
    });
    const script = buildWebviewHighlightsScript(specs, {
      interactive,
      defaultColor: tab.selectedColor,
      colors: this.resolveGuestColors(tab),
      theme: this.resolveGuestTheme(tab),
    });
    try {
      await tab.webview.executeJavaScript(script);
    } catch {
      // Ignore while webview is navigating or unloaded.
    }
  }

  private async clearWebviewSelection(tab: AttachedTab): Promise<void> {
    if (!tab.webview?.executeJavaScript) return;
    try {
      await tab.webview.executeJavaScript("window.getSelection && window.getSelection().removeAllRanges()");
    } catch {
      // ignore
    }
  }

  private async readPageSelection(tab: AttachedTab): Promise<string> {
    try {
      const domSel = tab.view.containerEl.doc.getSelection()?.toString()?.trim() ?? "";
      if (domSel) return domSel;
    } catch {
      // ignore
    }
    if (tab.webview?.executeJavaScript) {
      try {
        const res = await tab.webview.executeJavaScript(
          "(window.getSelection && window.getSelection().toString()) || ''"
        );
        if (typeof res === "string") return res.trim();
      } catch {
        // ignore cross-origin or unready webview
      }
    }
    return "";
  }

  private async jumpToQuoteOnPage(tab: AttachedTab, idx: number, quote: string): Promise<void> {
    const snippet = quote.slice(0, 96).trim();
    if (tab.webview?.executeJavaScript) {
      try {
        await tab.webview.executeJavaScript(buildWebviewJumpHighlightScript(idx, snippet));
        return;
      } catch {
        // fall through to Reader Mode DOM search
      }
    }
    if (!snippet) return;
    try {
      const win = tab.view.containerEl.win as Window & { find?: (...args: unknown[]) => boolean };
      win.find?.(snippet, false, false, true);
    } catch {
      // ignore
    }
  }

  private unmountSidebar(tab: AttachedTab): void {
    tab.sidebarHost?.removeClass("hub-wv-sidebar-rel");
    tab.sidebarHost?.removeClass("hub-wv-has-sidebar");
    tab.sidebarHost = null;
    const content = tab.view.containerEl.querySelector<HTMLElement>(".view-content");
    content?.removeClass("hub-wv-sidebar-rel");
    content?.removeClass("hub-wv-has-sidebar");
    tab.sidebar.style.top = "";
    if (tab.sidebar.isConnected) tab.sidebar.remove();
  }

  private resolveSidebarHost(tab: AttachedTab): { host: HTMLElement; topPx: number } | null {
    const content = tab.view.containerEl.querySelector<HTMLElement>(".view-content");
    if (!content) return null;

    // Prefer the webview's own wrapper below the URL bar when present so the
    // overlay drawer never covers Web Viewer controls and never resizes the page.
    const webview = content.querySelector<HTMLElement>("webview");
    if (
      webview?.parentElement &&
      content.contains(webview.parentElement) &&
      webview.parentElement !== content &&
      !webview.parentElement.contains(tab.bar)
    ) {
      return { host: webview.parentElement, topPx: 0 };
    }

    let topPx = 0;
    if (content.contains(tab.bar)) {
      let toolbarChild: HTMLElement | null = tab.bar;
      while (toolbarChild && toolbarChild.parentElement !== content) {
        toolbarChild = toolbarChild.parentElement;
      }
      const hostRect = content.getBoundingClientRect();
      const barRect = (toolbarChild ?? tab.bar).getBoundingClientRect();
      if (barRect.height > 0 && barRect.bottom > hostRect.top) {
        topPx = Math.max(0, Math.round(barRect.bottom - hostRect.top));
      }
    }
    return { host: content, topPx };
  }

  private mountAndPaintSidebar(
    tab: AttachedTab,
    url: string,
    entries: QuoteEntry[],
    itemNotes: string[]
  ): void {
    const target = this.resolveSidebarHost(tab);
    if (!target) return;
    const { host, topPx } = target;
    if (tab.sidebarHost && tab.sidebarHost !== host) {
      tab.sidebarHost.removeClass("hub-wv-sidebar-rel");
      tab.sidebarHost.removeClass("hub-wv-has-sidebar");
    }
    tab.sidebarHost = host;
    const pos = tab.view.containerEl.win.getComputedStyle(host).position;
    if (pos === "static" || !pos) {
      host.addClass("hub-wv-sidebar-rel");
    }
    tab.sidebar.style.top = topPx > 0 ? `${topPx}px` : "";
    if (tab.sidebar.parentElement !== host) {
      host.appendChild(tab.sidebar);
    }

    const activeSearch = tab.sidebar.querySelector<HTMLInputElement>(".hub-wv-quotes-search");
    const restoreSearchFocus = Boolean(
      activeSearch && tab.view.containerEl.doc.activeElement === activeSearch
    );
    const searchSelStart = activeSearch?.selectionStart ?? null;

    tab.sidebar.empty();
    const head = tab.sidebar.createDiv({ cls: "hub-wv-quotes-head" });
    const tabs = head.createDiv({ cls: "hub-wv-tabs" });

    const quotesTabBtn = tabs.createEl("button", {
      cls: `hub-wv-tab${tab.sidebarTab === "quotes" ? " is-active" : ""}`,
      text: entries.length > 0 ? `Quotes (${entries.length})` : "Quotes",
      attr: { type: "button" },
    });
    quotesTabBtn.onclick = (e) => {
      e.stopPropagation();
      if (tab.sidebarTab === "quotes") return;
      tab.sidebarTab = "quotes";
      tab.lastPaintKey = "";
      this.paintButton(tab);
    };

    const notesTabBtn = tabs.createEl("button", {
      cls: `hub-wv-tab${tab.sidebarTab === "notes" ? " is-active" : ""}`,
      text: itemNotes.length > 0 ? `Notes (${itemNotes.length})` : "Notes",
      attr: { type: "button" },
    });
    notesTabBtn.onclick = (e) => {
      e.stopPropagation();
      if (tab.sidebarTab === "notes") return;
      tab.sidebarTab = "notes";
      tab.lastPaintKey = "";
      this.paintButton(tab);
    };

    const closeBtn = head.createEl("button", {
      cls: "hub-wv-quotes-close",
      attr: { type: "button", "aria-label": "Close sidebar" },
    });
    setIcon(closeBtn, "x");
    closeBtn.onclick = (e) => {
      e.stopPropagation();
      tab.sidebarOpen = false;
      tab.lastPaintKey = "";
      this.paintButton(tab);
    };

    if (tab.sidebarTab === "notes") {
      this.paintNotesTab(tab, url, itemNotes);
      return;
    }

    this.paintQuotesTab(tab, url, entries, restoreSearchFocus, searchSelStart);
  }

  private paintQuotesTab(
    tab: AttachedTab,
    url: string,
    entries: QuoteEntry[],
    restoreSearchFocus: boolean,
    searchSelStart: number | null
  ): void {
    const saveBtn = tab.sidebar.createEl("button", {
      cls: "hub-wv-quotes-save",
      attr: { type: "button" },
    });
    setIcon(saveBtn.createSpan({ cls: "hub-wv-quotes-save-icon" }), "plus");
    saveBtn.createSpan({ text: "Highlight selection" });
    saveBtn.onclick = (e) => {
      e.stopPropagation();
      void this.handleSaveSelectionOnly(tab);
    };

    // Compact highlight color row (defaults to the user's Obsidian accent color)
    const palette = tab.sidebar.createDiv({ cls: "hub-wv-hl-colors" });
    for (const color of QUOTE_COLORS) {
      const label = quoteColorLabel(color);
      const dot = palette.createEl("button", {
        cls: `hub-wv-hl-dot${tab.selectedColor === color ? " is-selected" : ""}`,
        attr: { type: "button", "aria-label": `${label} highlight`, title: label },
      });
      dot.style.backgroundColor = quoteColorCssVar(color);
      dot.onclick = (e) => {
        e.stopPropagation();
        tab.selectedColor = color;
        tab.lastPaintKey = "";
        this.paintButton(tab);
      };
    }

    // Readest-style search + filter bar (shown once there is at least 1 highlight)
    if (entries.length > 0) {
      const controls = tab.sidebar.createDiv({ cls: "hub-wv-quotes-controls" });
      const search = controls.createEl("input", {
        type: "search",
        cls: "hub-wv-quotes-search",
        attr: { placeholder: "Search quotes & notes…" },
      });
      search.value = tab.quoteQuery;
      search.oninput = () => {
        tab.quoteQuery = search.value;
        tab.lastPaintKey = "";
        this.paintButton(tab);
      };
      if (restoreSearchFocus) {
        window.requestAnimationFrame(() => {
          search.focus();
          if (searchSelStart !== null) {
            search.setSelectionRange(searchSelStart, searchSelStart);
          }
        });
      }

      const filterRow = controls.createDiv({ cls: "hub-wv-quotes-filters" });
      const withNotesCount = entries.filter((q) => Boolean(q.note)).length;
      const allPill = filterRow.createEl("button", {
        cls: `hub-wv-filter-pill${tab.quoteFilter === "all" && tab.quoteColorFilter === "all" ? " is-active" : ""}`,
        text: "All",
        attr: { type: "button" },
      });
      allPill.onclick = (e) => {
        e.stopPropagation();
        tab.quoteFilter = "all";
        tab.quoteColorFilter = "all";
        tab.lastPaintKey = "";
        this.paintButton(tab);
      };

      const notesPill = filterRow.createEl("button", {
        cls: `hub-wv-filter-pill${tab.quoteFilter === "with-notes" ? " is-active" : ""}`,
        text: withNotesCount > 0 ? `With notes (${withNotesCount})` : "With notes",
        attr: { type: "button" },
      });
      notesPill.onclick = (e) => {
        e.stopPropagation();
        tab.quoteFilter = tab.quoteFilter === "with-notes" ? "all" : "with-notes";
        tab.lastPaintKey = "";
        this.paintButton(tab);
      };

      const usedColors = [...new Set(entries.map((e) => e.color ?? "accent"))];
      if (usedColors.length > 1) {
        const colorFilters = filterRow.createDiv({ cls: "hub-wv-filter-colors" });
        for (const color of usedColors) {
          const btn = colorFilters.createEl("button", {
            cls: `hub-wv-filter-dot${tab.quoteColorFilter === color ? " is-active" : ""}`,
            attr: {
              type: "button",
              title: `Filter by ${quoteColorLabel(color)}`,
              "aria-label": `Filter by ${quoteColorLabel(color)}`,
            },
          });
          btn.style.backgroundColor = quoteColorCssVar(color);
          btn.onclick = (e) => {
            e.stopPropagation();
            tab.quoteColorFilter = tab.quoteColorFilter === color ? "all" : color;
            tab.lastPaintKey = "";
            this.paintButton(tab);
          };
        }
      }
    }

    const q = tab.quoteQuery.trim().toLowerCase();
    const indexed = entries
      .map((entry, idx) => ({ entry, idx }))
      .filter(({ entry }) => {
        if (tab.quoteFilter === "with-notes" && !entry.note) return false;
        if (tab.quoteColorFilter !== "all" && (entry.color ?? "accent") !== tab.quoteColorFilter) {
          return false;
        }
        if (q) {
          const hay = `${entry.text} ${entry.note ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    const list = tab.sidebar.createDiv({ cls: "hub-wv-quotes-list" });
    if (entries.length === 0) {
      list.createDiv({
        cls: "hub-wv-quotes-empty",
        text: "Select any text on the page to highlight or add a note.",
      });
      return;
    }
    if (indexed.length === 0) {
      list.createDiv({
        cls: "hub-wv-quotes-empty",
        text: "No highlights match this filter.",
      });
      return;
    }

    indexed.forEach(({ entry, idx }) => {
      const card = list.createDiv({
        cls: `hub-wv-quote-card${tab.activeQuoteIndex === idx ? " is-active" : ""}`,
      });
      card.style.setProperty("--hub-q-color", quoteColorCssVar(entry.color));
      card.onclick = () => {
        tab.activeQuoteIndex = idx;
        tab.lastPaintKey = "";
        this.paintButton(tab);
        void this.jumpToQuoteOnPage(tab, idx, entry.text);
      };
      card.createDiv({ cls: "hub-wv-quote-card-text", text: entry.text });

      const noteHost = card.createDiv({ cls: "hub-quote-note-host" });
      const mountInlineNote = (autoFocus: boolean): void => {
        noteHost.empty();
        const area = noteHost.createEl("textarea", {
          cls: "hub-quote-note-input",
          attr: { rows: "1", placeholder: "Add a note…", "aria-label": "Quote note" },
        });
        let held = entry.note ?? "";
        area.value = held;
        const fit = (): void => {
          area.style.height = "auto";
          area.style.height = `${Math.max(22, area.scrollHeight)}px`;
        };
        fit();
        window.requestAnimationFrame(() => {
          if (area.isConnected) fit();
        });
        const commit = (save: boolean): void => {
          const next = area.value.replace(/\s+/g, " ").trim();
          if (!save) {
            area.value = held;
            if (!held) noteHost.empty();
            else fit();
            return;
          }
          if (next === held) {
            if (!held) noteHost.empty();
            else fit();
            return;
          }
          held = next;
          area.value = next;
          if (!next) noteHost.empty();
          else fit();
          void this.handlers.onUpdateQuoteForUrl?.(url, idx, { note: next });
        };
        area.onclick = (e) => e.stopPropagation();
        area.oninput = () => fit();
        area.onblur = () => commit(true);
        area.onkeydown = (e: KeyboardEvent) => {
          e.stopPropagation();
          if (e.key === "Escape") {
            e.preventDefault();
            commit(false);
            area.blur();
          } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            commit(true);
            area.blur();
          }
        };
        if (autoFocus) area.focus();
      };
      if (entry.note) mountInlineNote(false);

      const actions = card.createDiv({ cls: "hub-wv-quote-card-actions" });

      const jumpBtn = actions.createEl("button", {
        cls: "hub-quote-action-btn",
        text: "Jump",
        attr: { type: "button" },
      });
      jumpBtn.onclick = (e) => {
        e.stopPropagation();
        tab.activeQuoteIndex = idx;
        tab.lastPaintKey = "";
        this.paintButton(tab);
        void this.jumpToQuoteOnPage(tab, idx, entry.text);
      };

      if (this.handlers.onUpdateQuoteForUrl) {
        actions.createSpan({ cls: "hub-quote-dot", text: "·" });
        const noteBtn = actions.createEl("button", {
          cls: "hub-quote-action-btn",
          text: entry.note ? "Edit note" : "Note",
          attr: { type: "button" },
        });
        noteBtn.onclick = (e) => {
          e.stopPropagation();
          const existing = noteHost.querySelector<HTMLTextAreaElement>("textarea");
          if (existing) existing.focus();
          else mountInlineNote(true);
        };

        actions.createSpan({ cls: "hub-quote-dot", text: "·" });
        const colorBtn = actions.createEl("button", {
          cls: "hub-quote-action-btn hub-quote-color-btn",
          attr: { type: "button", title: `Highlight color: ${quoteColorLabel(entry.color)}` },
        });
        const swatch = colorBtn.createSpan({ cls: "hub-quote-color-dot" });
        swatch.style.backgroundColor = quoteColorCssVar(entry.color);
        colorBtn.createSpan({ text: "Color" });
        colorBtn.onclick = (e) => {
          e.stopPropagation();
          const menu = new Menu();
          const current = entry.color ?? "accent";
          for (const color of QUOTE_COLORS) {
            menu.addItem((item) => {
              item
                .setTitle(quoteColorLabel(color))
                .setIcon("circle")
                .setChecked(current === color)
                .onClick(() => {
                  void this.handlers.onUpdateQuoteForUrl?.(url, idx, { color });
                });
              const iconEl = (item as unknown as { iconEl?: HTMLElement }).iconEl;
              if (iconEl) iconEl.style.color = quoteColorCssVar(color);
            });
          }
          const rect = colorBtn.getBoundingClientRect();
          menu.showAtPosition({ x: Math.round(rect.left), y: Math.round(rect.bottom + 4) });
        };
      }

      actions.createSpan({ cls: "hub-quote-dot", text: "·" });

      const copyBtn = actions.createEl("button", {
        cls: "hub-quote-action-btn",
        text: "Copy",
        attr: { type: "button" },
      });
      copyBtn.onclick = (e) => {
        e.stopPropagation();
        void navigator.clipboard.writeText(entry.text).then(() => {
          copyBtn.setText("Copied");
          window.setTimeout(() => {
            if (copyBtn.isConnected) copyBtn.setText("Copy");
          }, 1200);
        });
      };

      if (this.handlers.onRemoveQuoteForUrl) {
        actions.createSpan({ cls: "hub-quote-dot", text: "·" });
        const rmBtn = actions.createEl("button", {
          cls: "hub-quote-action-btn is-remove",
          text: "Remove",
          attr: { type: "button" },
        });
        rmBtn.onclick = (e) => {
          e.stopPropagation();
          void this.handlers.onRemoveQuoteForUrl?.(url, idx).then(() => {
            if (this.tabs.has(tab.view)) {
              tab.activeQuoteIndex = -1;
              tab.lastPaintKey = "";
              this.paintButton(tab);
            }
          });
        };
      }
    });
  }

  private paintNotesTab(tab: AttachedTab, url: string, itemNotes: string[]): void {
    const composer = tab.sidebar.createDiv({ cls: "hub-wv-note-composer" });
    const draft = composer.createEl("textarea", {
      cls: "hub-wv-note-draft",
      attr: { rows: "2", placeholder: "Write a note…", "aria-label": "New note" },
    });
    const fitDraft = (): void => {
      draft.style.height = "auto";
      draft.style.height = `${Math.max(48, Math.min(140, draft.scrollHeight))}px`;
    };
    draft.oninput = () => fitDraft();

    const submitDraft = (): void => {
      const clean = draft.value.replace(/\s+/g, " ").trim();
      if (!clean) return;
      draft.value = "";
      fitDraft();
      void this.handlers.onAddNoteForUrl?.(url, clean);
    };
    draft.onkeydown = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        submitDraft();
      }
    };

    const addBtn = composer.createEl("button", {
      cls: "hub-wv-quotes-save",
      attr: { type: "button" },
    });
    setIcon(addBtn.createSpan({ cls: "hub-wv-quotes-save-icon" }), "plus");
    addBtn.createSpan({ text: "Add note" });
    addBtn.onclick = (e) => {
      e.stopPropagation();
      submitDraft();
    };

    const list = tab.sidebar.createDiv({ cls: "hub-wv-quotes-list" });
    if (itemNotes.length === 0) {
      list.createDiv({
        cls: "hub-wv-quotes-empty",
        text: "Jot down thoughts or reflections as you read.",
      });
      return;
    }

    itemNotes.forEach((text, idx) => {
      const card = list.createDiv({ cls: "hub-item-note-card" });
      const area = card.createEl("textarea", {
        cls: "hub-item-note-input",
        attr: { rows: "1", "aria-label": `Note ${idx + 1}` },
      });
      let held = text;
      area.value = held;
      const fit = (): void => {
        area.style.height = "auto";
        area.style.height = `${Math.max(22, area.scrollHeight)}px`;
      };
      fit();
      window.requestAnimationFrame(() => {
        if (area.isConnected) fit();
      });
      const commit = (save: boolean): void => {
        const next = area.value.replace(/\s+/g, " ").trim();
        if (!save) {
          area.value = held;
          fit();
          return;
        }
        if (next === held) {
          fit();
          return;
        }
        held = next;
        area.value = next;
        fit();
        void this.handlers.onUpdateNoteForUrl?.(url, idx, next);
      };
      area.oninput = () => fit();
      area.onblur = () => commit(true);
      area.onkeydown = (e: KeyboardEvent) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          commit(false);
          area.blur();
        } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          commit(true);
          area.blur();
        }
      };

      const actions = card.createDiv({ cls: "hub-wv-quote-card-actions" });
      const copyBtn = actions.createEl("button", {
        cls: "hub-quote-action-btn",
        text: "Copy",
        attr: { type: "button" },
      });
      copyBtn.onclick = (e) => {
        e.stopPropagation();
        void navigator.clipboard.writeText(held).then(() => {
          copyBtn.setText("Copied");
          window.setTimeout(() => {
            if (copyBtn.isConnected) copyBtn.setText("Copy");
          }, 1200);
        });
      };

      if (this.handlers.onRemoveNoteForUrl) {
        actions.createSpan({ cls: "hub-quote-dot", text: "·" });
        const rmBtn = actions.createEl("button", {
          cls: "hub-quote-action-btn is-remove",
          text: "Remove",
          attr: { type: "button" },
        });
        rmBtn.onclick = (e) => {
          e.stopPropagation();
          void this.handlers.onRemoveNoteForUrl?.(url, idx);
        };
      }
    });
  }

  private async handleToggleDone(tab: AttachedTab): Promise<void> {
    if (tab.busy || !this.handlers.onToggleDoneForUrl) return;
    const url = this.currentUrl(tab) || tab.lastUrl;
    if (!isCategorizableUrl(url)) return;
    await this.handlers.onToggleDoneForUrl(url);
    if (this.tabs.has(tab.view)) this.paintButton(tab);
  }

  private async handleSaveSelectionOnly(tab: AttachedTab): Promise<void> {
    if (tab.busy || !this.handlers.onSaveQuoteForUrl) return;
    const url = this.currentUrl(tab) || tab.lastUrl;
    if (!isCategorizableUrl(url)) return;
    const quote = await this.readPageSelection(tab);
    await this.handlers.onSaveQuoteForUrl(url, quote, tab.selectedColor);
    if (quote) await this.clearWebviewSelection(tab);
    if (this.tabs.has(tab.view)) {
      tab.lastPaintKey = "";
      this.paintButton(tab);
    }
  }

  /**
   * Clicking the toolbar Quote button:
   * - If text is selected on the page -> highlights & saves it right away.
   * - If nothing is selected -> toggles the docked right Quotes sidebar.
   */
  private async handleQuoteButtonClick(tab: AttachedTab): Promise<void> {
    if (tab.busy || !this.handlers.onSaveQuoteForUrl) return;
    const url = this.currentUrl(tab) || tab.lastUrl;
    if (!isCategorizableUrl(url)) return;
    const quote = await this.readPageSelection(tab);
    if (quote) {
      await this.handlers.onSaveQuoteForUrl(url, quote, tab.selectedColor);
      await this.clearWebviewSelection(tab);
      if (this.tabs.has(tab.view)) {
        tab.lastPaintKey = "";
        this.paintButton(tab);
      }
      return;
    }
    tab.sidebarOpen = !tab.sidebarOpen;
    tab.lastPaintKey = "";
    this.paintButton(tab);
  }

  private handleClick(tab: AttachedTab): void {
    if (tab.busy) return;
    const url = this.currentUrl(tab) || tab.lastUrl;
    if (!isCategorizableUrl(url)) return;

    const settings = this.handlers.getSettings();
    const { hasCustomCategories, choices } = buildCategoryChoices(settings);

    // No custom categories exist yet: jump straight into creating one, then file the page there.
    if (!hasCustomCategories) {
      this.openCreateCategoryModal(tab, url);
      return;
    }

    const record = this.findRecordForUrl(url);
    const homeName = settings.homeGridName || "Inbox";
    const currentPlace = record ? `${record.grid || homeName}::${record.folder || ""}` : null;

    const menu = new Menu();
    const customChoices = choices.filter((c) => !c.isInbox);
    const inboxChoice = choices.find((c) => c.isInbox);

    for (const choice of customChoices) {
      menu.addItem((item) => {
        item
          .setTitle(choice.label)
          .setIcon(choice.icon)
          .setChecked(currentPlace === `${choice.gridName}::${choice.folderName}`)
          .onClick(() => void this.assign(tab, url, choice.gridName, choice.folderName));
        const tint = gridColorVar(choice.color);
        if (tint) {
          const iconEl = (item as unknown as { iconEl?: HTMLElement }).iconEl;
          if (iconEl) iconEl.style.color = tint;
        }
      });
    }

    if (inboxChoice) {
      menu.addSeparator();
      menu.addItem((item) =>
        item
          .setTitle(inboxChoice.label)
          .setIcon(inboxChoice.icon)
          .setChecked(currentPlace === `${inboxChoice.gridName}::`)
          .onClick(() => void this.assign(tab, url, inboxChoice.gridName, ""))
      );
    }

    menu.addSeparator();
    menu.addItem((item) =>
      item
        .setTitle("New category\u2026")
        .setIcon("plus")
        .onClick(() => this.openCreateCategoryModal(tab, url))
    );

    const rect = tab.button.getBoundingClientRect();
    menu.showAtPosition({ x: Math.round(rect.left), y: Math.round(rect.bottom + 4) });
  }

  private openCreateCategoryModal(tab: AttachedTab, url: string): void {
    const settings = this.handlers.getSettings();
    const existingNames = settings.grids.map((g) => g.name);
    new CategoryModal(this.app, {
      validateName: (raw) =>
        validateGridName(raw, existingNames, settings.homeGridName) ??
        (settings.gridsFollowFolders ? validatePathName(raw, [], "category name") : null),
      onSubmit: async (next) => {
        await this.handlers.onCreateCategory(next);
        await this.assign(tab, url, next.name, "");
      },
    }).open();
  }

  private async assign(
    tab: AttachedTab,
    url: string,
    gridName: string,
    folderName: string
  ): Promise<void> {
    if (tab.busy) return;
    tab.busy = true;
    this.paintButton(tab);
    try {
      await this.handlers.onAssignUrlToCategory(url, gridName, folderName);
    } finally {
      tab.busy = false;
      if (this.tabs.has(tab.view)) this.paintButton(tab);
    }
  }
}
