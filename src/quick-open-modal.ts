/**
 * Native Obsidian FuzzySuggestModal for opening any Library clipping from anywhere
 * in Obsidian, even when the Library tab is not open.
 */

import { appName } from "./core/app-name";
import { App, FuzzySuggestModal } from "obsidian";
import type { FuzzyMatch } from "obsidian";
import { domainOf } from "./core/scan";
import type { ClippingRecord } from "./core/scan";

export class QuickOpenClippingModal extends FuzzySuggestModal<ClippingRecord> {
  private readonly records: ClippingRecord[];
  private readonly onPick: (record: ClippingRecord, external: boolean) => void;

  constructor(
    app: App,
    records: ClippingRecord[],
    onPick: (record: ClippingRecord, external: boolean) => void
  ) {
    super(app);
    this.records = records;
    this.onPick = onPick;
    this.setPlaceholder(`Quick-open a ${appName()} item by title, domain, tag, or quote…`);
    this.setInstructions([
      { command: "↑↓", purpose: "navigate" },
      { command: "↵", purpose: "open" },
      { command: "⌘/Ctrl ↵", purpose: "open in browser" },
      { command: "esc", purpose: "close" },
    ]);
  }

  getItems(): ClippingRecord[] {
    return this.records;
  }

  getItemText(item: ClippingRecord): string {
    const tags = [...(item.properties.tags ?? []), ...item.categories].join(" ");
    const domain = domainOf(item.source);
    const place = [item.grid, item.folder].filter(Boolean).join(" / ");
    return `${item.title || "Untitled"} ${domain} ${place} ${tags}`.trim();
  }

  renderSuggestion(match: FuzzyMatch<ClippingRecord>, el: HTMLElement): void {
    const item = match.item;
    el.addClass("hub-qo-row");
    el.createDiv({ cls: "hub-qo-title", text: item.title || "Untitled" });
    const subParts: string[] = [];
    const dom = domainOf(item.source);
    if (dom) subParts.push(dom);
    const place = [item.grid, item.folder].filter(Boolean).join(" / ");
    if (place) subParts.push(place);
    const tags = [...(item.properties.tags ?? []), ...item.categories]
      .map((t) => t.trim().replace(/^#+/, ""))
      .filter(Boolean)
      .slice(0, 4);
    if (tags.length > 0) subParts.push(tags.map((t) => `#${t}`).join(" "));
    if (subParts.length > 0) {
      el.createDiv({ cls: "hub-qo-sub", text: subParts.join(" · ") });
    }
  }

  onChooseItem(item: ClippingRecord, evt: MouseEvent | KeyboardEvent): void {
    const external = Boolean(evt.metaKey || evt.ctrlKey || evt.altKey);
    this.onPick(item, external);
  }
}
