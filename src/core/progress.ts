import { setIcon } from "obsidian";

export interface ProgressState {
  /** 0..1, or null for work whose length is unknown. */
  fraction: number | null;
  label: string;
  /**
   * How far through a job of known length, for work made of many things
   * rather than one thing with stages.
   */
  done?: number;
  total?: number;
  /** Called if the reader presses Stop. Absent means the job cannot stop. */
  onStop?: () => void;
}

/**
 * Quiet bottom-right status pill (modeled after Obsidian Sync) for background
 * clipping, media archiving, and AI describing. Stays completely out of the
 * way of the top toolbar, table rows, sidebar, and inspector.
 */
export class ProgressBar {
  private root: HTMLElement;
  private iconEl: HTMLElement;
  private text: HTMLElement;
  private count: HTMLElement;
  private stop: HTMLButtonElement;
  private fill: HTMLElement;
  private hideTimer = 0;
  private lastIcon = "";

  constructor(container: HTMLElement) {
    this.root = container.createDiv({ cls: "goko-progress" });
    const row = this.root.createDiv({ cls: "goko-progress-row" });
    this.iconEl = row.createSpan({ cls: "goko-progress-icon" });
    this.text = row.createSpan({ cls: "goko-progress-label" });
    this.count = row.createSpan({ cls: "goko-progress-count" });
    this.stop = row.createEl("button", { cls: "goko-progress-stop", text: "Stop" });
    this.stop.hide();
    const track = this.root.createDiv({ cls: "goko-progress-track" });
    this.fill = track.createDiv({ cls: "goko-progress-fill" });
  }

  private showIcon(name: "loader-2" | "check"): void {
    if (this.lastIcon === name) return;
    this.lastIcon = name;
    this.iconEl.empty();
    setIcon(this.iconEl, name);
  }

  set(state: ProgressState | null): void {
    window.clearTimeout(this.hideTimer);

    if (!state) {
      this.root.removeClass("is-visible");
      this.root.removeClass("is-done");
      this.stop.hide();
      return;
    }

    this.root.addClass("is-visible");
    this.root.removeClass("is-done");
    this.showIcon("loader-2");
    this.text.setText(state.label);

    const counted = state.total !== undefined && state.total > 1;
    this.count.setText(counted ? `${state.done ?? 0}/${state.total}` : "");
    this.root.toggleClass("is-counted", counted);

    this.stop.toggle(Boolean(state.onStop));
    this.stop.onclick = state.onStop ? () => state.onStop?.() : null;

    if (counted && state.total) {
      this.root.removeClass("is-indeterminate");
      const through = Math.min(1, Math.max(0, (state.done ?? 0) / state.total));
      this.fill.setCssStyles({ width: `${Math.round(through * 100)}%` });
      return;
    }

    if (state.fraction === null) {
      this.root.addClass("is-indeterminate");
      this.fill.setCssStyles({ width: "" });
      return;
    }

    this.root.removeClass("is-indeterminate");
    const pct = Math.round(Math.min(1, Math.max(0, state.fraction)) * 100);
    this.fill.setCssStyles({ width: `${pct}%` });
  }

  /** Fills to 100%, shows a brief checkmark, then fades out cleanly. */
  finish(label: string): void {
    window.clearTimeout(this.hideTimer);
    this.root.addClass("is-visible");
    this.root.addClass("is-done");
    this.root.removeClass("is-indeterminate");
    this.root.removeClass("is-counted");
    this.showIcon("check");
    this.text.setText(label);
    this.count.setText("");
    this.stop.hide();
    this.fill.setCssStyles({ width: "100%" });
    this.hideTimer = window.setTimeout(() => this.set(null), 1500);
  }

  destroy(): void {
    window.clearTimeout(this.hideTimer);
    this.root.remove();
  }
}
