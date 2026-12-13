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
}

export interface WebViewerCategoryHandlers {
  getSettings: () => GokoSettings;
  onCreateCategory: (space: GridSpace) => Promise<void>;
  onAssignUrlToCategory: (url: string, gridName: string, folderName: string) => Promise<void>;
}

interface AttachedTab {
  view: View;
  button: HTMLButtonElement;
  iconEl: HTMLElement;
  labelEl: HTMLElement;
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

    // Remove any orphaned button from a prior reload on the same DOM container.
    view.containerEl
      .querySelectorAll<HTMLElement>("[data-hub-wv-cat-btn]")
      .forEach((el) => el.remove());

    const button = view.containerEl.doc.createElement("button");
    button.type = "button";
    button.className = "hub-wv-cat-btn";
    button.setAttribute("data-hub-wv-cat-btn", "true");
    const iconEl = button.createSpan({ cls: "hub-wv-cat-icon" });
    const labelEl = button.createSpan({ cls: "hub-wv-cat-label" });

    const tab: AttachedTab = {
      view,
      button,
      iconEl,
      labelEl,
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

    this.tabs.set(view, tab);
    this.mountButton(tab);
    this.bindWebview(tab);
    this.paintButton(tab);

    // Watch for Obsidian mounting the Reader View button or <webview> after tab open.
    if (typeof MutationObserver !== "undefined") {
      let scheduled = false;
      const obs = new MutationObserver((records) => {
        if (scheduled || !view.containerEl.isConnected) return;
        const onlySelf = records.every((r) => tab.button.contains(r.target));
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
    tab.button.remove();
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
        if (el.hasAttribute("data-hub-wv-cat-btn")) return false;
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
   * Anchors the button right next to the Reader View button when present,
   * falling back to `.view-header .view-actions`, and finally a top-right pill.
   */
  private mountButton(tab: AttachedTab): void {
    const container = tab.view.containerEl;
    const readerBtn = this.findReaderButton(container);
    if (readerBtn?.parentElement) {
      tab.button.removeClass("is-floating");
      if (tab.button.parentElement !== readerBtn.parentElement || tab.button.nextElementSibling !== readerBtn) {
        readerBtn.parentElement.insertBefore(tab.button, readerBtn);
      }
      return;
    }

    const actions = container.querySelector<HTMLElement>(".view-header .view-actions");
    if (actions) {
      tab.button.removeClass("is-floating");
      if (tab.button.parentElement !== actions) {
        actions.insertBefore(tab.button, actions.firstChild);
      }
      return;
    }

    const host = container.querySelector<HTMLElement>(".view-content") ?? container;
    tab.button.addClass("is-floating");
    if (tab.button.parentElement !== host) {
      host.appendChild(tab.button);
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
    tab.lastUrl = url;
    const visible = isCategorizableUrl(url);
    tab.button.toggleClass("is-hidden", !visible);
    if (!visible) return;

    const settings = this.handlers.getSettings();
    const record = this.findRecordForUrl(url);
    const view = describeWebViewerButton(record, settings, tab.busy);

    const tint = view.saved ? gridColorVar(view.color) : "";
    const paintKey = `${view.icon}|${view.label}|${tint}|${view.saved}|${tab.busy}|${view.tooltip}`;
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
