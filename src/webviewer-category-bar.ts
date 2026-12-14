import { Menu, Platform, setIcon } from "obsidian";
import type { App, View, WorkspaceLeaf } from "obsidian";
import { CategoryModal } from "./category-modal";
import { canonicalLinkKey } from "./core/note-links";
import { validatePathName } from "./core/placement";
import type { ClippingRecord } from "./core/scan";
import type { GokoSettings } from "./core/settings";
import { gridColorVar, validateGridName } from "./core/spaces";
import type { GridSpace } from "./core/spaces";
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
  onSaveQuoteForUrl?: (url: string, quote: string) => Promise<void>;
  onRemoveQuoteForUrl?: (url: string, index: number) => Promise<void>;
}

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
  activeQuoteIndex: number;
  observer: MutationObserver | null;
  webview: ElectronWebviewEl | null;
  onWebviewEvent: (() => void) | null;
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
      activeQuoteIndex: -1,
      observer: null,
      webview: null,
      onWebviewEvent: null,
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
    if (tab.webview && tab.onWebviewEvent) {
      tab.webview.removeEventListener("did-navigate", tab.onWebviewEvent);
      tab.webview.removeEventListener("did-navigate-in-page", tab.onWebviewEvent);
      tab.webview.removeEventListener("dom-ready", tab.onWebviewEvent);
    }
    tab.webview = null;
    tab.onWebviewEvent = null;
  }

  private bindWebview(tab: AttachedTab): void {
    const wv = tab.view.containerEl.querySelector<ElectronWebviewEl>("webview");
    if (!wv || wv === tab.webview) return;
    this.unbindWebview(tab);
    const onNav = () => {
      this.mountButton(tab);
      this.paintButton(tab);
    };
    wv.addEventListener("did-navigate", onNav);
    wv.addEventListener("did-navigate-in-page", onNav);
    wv.addEventListener("dom-ready", onNav);
    tab.webview = wv;
    tab.onWebviewEvent = onNav;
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
    const quotes = record?.quotes ?? [];
    if (!view.saved && tab.sidebarOpen) {
      tab.sidebarOpen = false;
    }

    const tint = view.saved ? gridColorVar(view.color) : "";
    const paintKey = `${view.icon}|${view.label}|${tint}|${view.saved}|${isDone}|${quotes.length}|${quotes.join("\u001e")}|${tab.sidebarOpen}|${tab.activeQuoteIndex}|${tab.busy}|${view.tooltip}`;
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
    tab.quoteBtn.toggleClass("has-count", quotes.length > 0);
    tab.quoteBtn.toggleClass("is-active", tab.sidebarOpen);
    tab.quoteCountEl.setText(quotes.length > 0 ? String(quotes.length) : "");
    const quoteTip =
      quotes.length > 0
        ? `${quotes.length} saved ${quotes.length === 1 ? "quote" : "quotes"} · Select text to save, or click to ${tab.sidebarOpen ? "close" : "open"} Quotes sidebar`
        : "Select text to save quote, or click to open Quotes sidebar";
    tab.quoteBtn.setAttribute("aria-label", quoteTip);
    tab.quoteBtn.setAttribute("title", quoteTip);

    tab.doneBtn.toggleClass("is-hidden", !showActions || !this.handlers.onToggleDoneForUrl);
    tab.doneBtn.toggleClass("is-done", isDone);
    const doneLabel = isDone ? "Completed · click to mark reading" : "Mark as done";
    tab.doneBtn.setAttribute("aria-label", doneLabel);
    tab.doneBtn.setAttribute("title", doneLabel);

    if (showActions && tab.sidebarOpen) {
      this.mountAndPaintSidebar(tab, url, quotes);
    } else {
      this.unmountSidebar(tab);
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

  private async jumpToQuoteOnPage(tab: AttachedTab, quote: string): Promise<void> {
    const snippet = quote.slice(0, 96).trim();
    if (!snippet) return;
    if (tab.webview?.executeJavaScript) {
      try {
        const script = `(() => {
          const needle = ${JSON.stringify(snippet)};
          if (typeof window.find !== "function") return false;
          window.getSelection()?.removeAllRanges();
          let found = window.find(needle, false, false, true, false, false, false);
          if (!found && needle.length > 36) {
            found = window.find(needle.slice(0, 36), false, false, true, false, false, false);
          }
          if (!found) return false;
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0) {
            const el = sel.getRangeAt(0).startContainer.parentElement;
            el?.scrollIntoView({ behavior: "smooth", block: "center" });
          }
          return true;
        })()`;
        await tab.webview.executeJavaScript(script);
        return;
      } catch {
        // fall through to Reader Mode DOM search
      }
    }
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

  private mountAndPaintSidebar(tab: AttachedTab, url: string, quotes: string[]): void {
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

    tab.sidebar.empty();
    const head = tab.sidebar.createDiv({ cls: "hub-wv-quotes-head" });
    head.createDiv({
      cls: "hub-wv-quotes-title",
      text: quotes.length > 0 ? `Quotes (${quotes.length})` : "Quotes",
    });
    const closeBtn = head.createEl("button", {
      cls: "hub-wv-quotes-close",
      attr: { type: "button", "aria-label": "Close Quotes sidebar" },
    });
    setIcon(closeBtn, "x");
    closeBtn.onclick = (e) => {
      e.stopPropagation();
      tab.sidebarOpen = false;
      tab.lastPaintKey = "";
      this.paintButton(tab);
    };

    const saveBtn = tab.sidebar.createEl("button", {
      cls: "hub-wv-quotes-save",
      attr: { type: "button" },
    });
    setIcon(saveBtn.createSpan({ cls: "hub-wv-quotes-save-icon" }), "plus");
    saveBtn.createSpan({ text: "Save selection" });
    saveBtn.onclick = (e) => {
      e.stopPropagation();
      void this.handleSaveSelectionOnly(tab);
    };

    const list = tab.sidebar.createDiv({ cls: "hub-wv-quotes-list" });
    if (quotes.length === 0) {
      list.createDiv({
        cls: "hub-wv-quotes-empty",
        text: "Highlight any passage on this page and click Save selection.",
      });
      return;
    }

    quotes.forEach((quote, idx) => {
      const card = list.createDiv({
        cls: `hub-wv-quote-card${tab.activeQuoteIndex === idx ? " is-active" : ""}`,
      });
      card.onclick = () => {
        tab.activeQuoteIndex = idx;
        tab.lastPaintKey = "";
        this.paintButton(tab);
        void this.jumpToQuoteOnPage(tab, quote);
      };
      card.createDiv({ cls: "hub-wv-quote-card-text", text: quote });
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
        void this.jumpToQuoteOnPage(tab, quote);
      };

      actions.createSpan({ cls: "hub-quote-dot", text: "·" });

      const copyBtn = actions.createEl("button", {
        cls: "hub-quote-action-btn",
        text: "Copy",
        attr: { type: "button" },
      });
      copyBtn.onclick = (e) => {
        e.stopPropagation();
        void navigator.clipboard.writeText(quote).then(() => {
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
    await this.handlers.onSaveQuoteForUrl(url, quote);
    if (this.tabs.has(tab.view)) {
      tab.lastPaintKey = "";
      this.paintButton(tab);
    }
  }

  /**
   * Clicking the toolbar Quote button:
   * - If text is selected on the page -> saves the quote right away.
   * - If nothing is selected -> toggles the docked right Quotes sidebar.
   */
  private async handleQuoteButtonClick(tab: AttachedTab): Promise<void> {
    if (tab.busy || !this.handlers.onSaveQuoteForUrl) return;
    const url = this.currentUrl(tab) || tab.lastUrl;
    if (!isCategorizableUrl(url)) return;
    const quote = await this.readPageSelection(tab);
    if (quote) {
      await this.handlers.onSaveQuoteForUrl(url, quote);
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
