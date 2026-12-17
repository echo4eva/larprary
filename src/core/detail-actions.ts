/**
 * Which actions a selected card offers, and what the big one is.
 *
 * One large Open button comes first, because most taps on a card are Open.
 * What it opens depends on the screen: on a phone or a tablet the app that
 * owns the link's host comes first and the browser is the fallback beneath it,
 * and on a desktop the browser is first and Read, the way into Obsidian's
 * reader, sits under it. Read is not offered on a phone or a tablet, which has
 * no reader to open. Delete and a More menu are the quiet pair at the foot;
 * everything that is not one of the big buttons is a row in More.
 *
 * Pure: the shell reads the platform and the card, this decides, and the
 * shell draws what it is told.
 */

import type { LayoutTier } from "./tier";
import { domainOf } from "./scan";
import { watchedOnYoutube } from "./youtube";

/** An app that can take a link in place of the browser. */
export interface NativeApp {
  id: "x" | "substack";
  label: string;
}

const X_HOSTS = new Set(["x.com", "twitter.com", "mobile.x.com", "mobile.twitter.com"]);

/**
 * The app that owns this link's host, when there is one.
 *
 * X is its four hosts; Substack is substack.com and everything under it. A
 * publication on its own domain is not recognised: nothing in the address says
 * it is a Substack, so it takes the browser like any other link.
 */
export function nativeAppFor(url: string): NativeApp | null {
  const host = domainOf(url);
  if (!host) return null;
  if (X_HOSTS.has(host)) return { id: "x", label: "X" };
  if (host === "substack.com" || host.endsWith(".substack.com")) {
    return { id: "substack", label: "Substack" };
  }
  return null;
}

export interface ActionFacts {
  tier: LayoutTier;
  /** The clipping's source address, or empty for a file with no link. */
  source: string;
  /** A PDF or other file that is read inside the vault, not on the web. */
  inVault: boolean;
  /** An offline copy of the page is already saved in the note. */
  hasOffline: boolean;
  /** The source's domain is opted into Reader Mode. */
  readerModeOptedIn: boolean;
  /** The clipping has a file in the vault of its own to open. */
  hasFile: boolean;
  /** The platform has a file manager to show the file in. */
  canReveal: boolean;
}

export type PrimaryAction =
  | { kind: "app"; app: NativeApp; label: string }
  /** `external`: a plain click goes to the system browser rather than
   * Obsidian's, which is what a touch screen always wants and a desktop only
   * asks for with a modifier held. */
  | { kind: "browser"; label: string; external: boolean }
  | { kind: "open"; label: string };

export type MoreRowId = "reader-mode" | "note" | "offline" | "file" | "delete";

export interface MoreRow {
  id: MoreRowId;
  icon: string;
  label: string;
  /** Set on a row that is a switch. */
  checked?: boolean;
  /** The domain a reader mode row switches. */
  host?: string;
  /** Draw a divider rule immediately above this menu item. */
  separatorBefore?: boolean;
  /** Style this menu item as destructive (red). */
  destructive?: boolean;
}

export interface ActionPlan {
  primary: PrimaryAction;
  /** Open in browser as its own button under an app-first or vault-first Open. */
  browser: boolean;
  read: boolean;
  more: MoreRow[];
}

export interface InlineRowActionPlan {
  primary: PrimaryAction;
  /** The selected tablet row pill always uses the globe icon. */
  primaryIcon: "globe";
  more: MoreRow[];
}

export function planDetailActions(facts: ActionFacts): ActionPlan {
  const touch = facts.tier !== "desktop";
  const linked = facts.source !== "";
  const app = touch && linked ? nativeAppFor(facts.source) : null;

  let primary: PrimaryAction;
  if (!linked || (touch && facts.inVault)) {
    primary = { kind: "open", label: "Open" };
  } else if (app) {
    primary = { kind: "app", app, label: `Open in ${app.label}` };
  } else {
    primary = {
      kind: "browser",
      label: watchedOnYoutube(facts.source) ? "Open on YouTube" : "Open in browser",
      external: touch,
    };
  }

  const more: MoreRow[] = [];
  more.push({ id: "note", icon: "file-text", label: "Open note" });
  if (linked) {
    more.push({
      id: "offline",
      icon: "download",
      label: facts.hasOffline ? "Refresh offline copy" : "Save offline copy",
    });
  }
  if (facts.hasFile) {
    more.push(
      facts.canReveal
        ? { id: "file", icon: "folder-open", label: "Show in system explorer" }
        : { id: "file", icon: "file", label: "Open file" }
    );
  }
  const host = linked ? domainOf(facts.source) : "";
  if (!touch && host) {
    more.push({
      id: "reader-mode",
      icon: "glasses",
      label: `Always use Reader Mode for ${host}`,
      checked: facts.readerModeOptedIn,
      host,
    });
  }

  return {
    primary,
    browser: touch && linked && primary.kind !== "browser",
    read: !touch && linked,
    more,
  };
}

/**
 * Actions for the tablet inline expanded row bar.
 *
 * The expanded block under the row carries details only, so the primary Open
 * pill (with the globe icon) and the More button sit on the selected row itself,
 * and Delete moves to the foot of the More menu behind a divider rule.
 */
export function planInlineRowActions(facts: ActionFacts): InlineRowActionPlan {
  const base = planDetailActions(facts);
  return {
    primary: base.primary,
    primaryIcon: "globe",
    more: [
      ...base.more,
      {
        id: "delete",
        icon: "trash-2",
        label: "Delete",
        separatorBefore: true,
        destructive: true,
      },
    ],
  };
}
