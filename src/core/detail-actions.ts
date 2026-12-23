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
  id: "x";
  label: string;
  /** The same thing in the app's own address, which no browser answers. */
  address: string;
}

const X_HOSTS = new Set(["x.com", "twitter.com", "mobile.x.com", "mobile.twitter.com"]);

/**
 * The app that can be sent straight to this link, when there is one.
 *
 * Only a link with an address in the app's own scheme counts. The web address
 * may open in an app or in a browser, as the system pleases, and the button
 * must not promise an app it cannot reach: that is why Substack, and an X link
 * that is not a post, take the browser like any other link.
 */
export function nativeAppFor(url: string): NativeApp | null {
  if (!X_HOSTS.has(domainOf(url))) return null;
  const post = /^https?:\/\/[^/]+\/(?:[^/?#]+|i\/web)\/status(?:es)?\/(\d+)/i.exec(url);
  return post ? { id: "x", label: "X", address: `twitter://status?id=${post[1]}` } : null;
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
  /** How many saved pictures the full viewer can show. */
  pictures: number;
  /** The card shows a picture or a video rather than words. */
  pictured: boolean;
}

/** The row that changes what picture an item has. */
export function changePictureLabel(pictured: boolean): string {
  return pictured ? "Change picture" : "Add picture";
}

export type PrimaryAction =
  | { kind: "app"; app: NativeApp; label: string }
  /** `external`: a plain click goes to the system browser rather than
   * Obsidian's, which is what a touch screen always wants and a desktop only
   * asks for with a modifier held. */
  | { kind: "browser"; label: string; external: boolean }
  | { kind: "open"; label: string };

export type MoreRowId =
  | "pictures"
  | "properties"
  | "picture"
  | "reader-mode"
  | "note"
  | "offline"
  | "file"
  | "browser"
  | "read"
  | "cover"
  | "move"
  | "delete";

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

/** The row that opens the full viewer, where Open goes to the link instead. */
export function picturesLabel(count: number): string {
  return count === 1 ? "View picture" : "View pictures";
}

/** The facts the big Open button is decided from. */
export type PrimaryFacts = Pick<ActionFacts, "tier" | "source" | "inVault">;

/**
 * The one big button: what a tap opens, and what the label calls it.
 *
 * Kept apart from the rest of the plan so a caller that only draws that button
 * (the tablet's row pill) does not have to invent facts about the More menu.
 */
export function planPrimaryAction(facts: PrimaryFacts): PrimaryAction {
  const touch = facts.tier !== "desktop";
  const linked = facts.source !== "";
  const app = touch && linked ? nativeAppFor(facts.source) : null;
  if (!linked || (touch && facts.inVault)) return { kind: "open", label: "Open" };
  if (app) return { kind: "app", app, label: `Open in ${app.label}` };
  return {
    kind: "browser",
    label: watchedOnYoutube(facts.source) ? "Open on YouTube" : "Open in browser",
    external: touch,
  };
}

export function planDetailActions(facts: ActionFacts): ActionPlan {
  const touch = facts.tier !== "desktop";
  const linked = facts.source !== "";
  const primary = planPrimaryAction(facts);

  const more: MoreRow[] = [];
  if (facts.pictures > 0) {
    more.push({ id: "pictures", icon: "image", label: picturesLabel(facts.pictures) });
  }
  more.push({ id: "properties", icon: "pencil", label: "Edit properties" });
  more.push({ id: "picture", icon: "image-plus", label: changePictureLabel(facts.pictured) });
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

/** What the Open button of the tablet's inline details shows and is called. */
export interface InlineOpen {
  /** The one word on the button, whatever it opens. */
  text: "Open";
  /** Says where it goes: a browser, another app, or Obsidian's own reader. */
  icon: "globe" | "external-link" | "book-open";
  /** The tooltip and spoken name, which do name the destination. */
  name: string;
}

/**
 * The Open button on a selected tablet row and in the wall's inspector.
 *
 * It reads `Open` everywhere: `Open in browser` and `Open on YouTube` ran past
 * the button on a Small card, and a word that changed with the card's size
 * would make one button look like several. The icon and the name carry what the
 * panel's big button puts in words.
 */
export function planInlineOpen(facts: PrimaryFacts): InlineOpen {
  const primary = planPrimaryAction(facts);
  const icon =
    primary.kind === "app" ? "external-link" : primary.kind === "browser" ? "globe" : "book-open";
  return { text: "Open", icon, name: primary.label };
}

/**
 * The More menu on a selected tablet row.
 *
 * The expanded block under the row carries details only, so Delete moves here
 * from the block's foot: it is the last row, behind a rule, and still asks to
 * confirm. The panel's own More menu is above it, with the two things the
 * inline details have no button for: the browser, when Open goes elsewhere, and
 * the cover, when a video is `playing` there.
 */
export function planInlineRowMore(facts: ActionFacts, playing = false): MoreRow[] {
  const plan = planDetailActions(facts);
  const extra: MoreRow[] = [];
  if (plan.browser) extra.push({ id: "browser", icon: "globe", label: "Open in browser" });
  if (playing) extra.push({ id: "cover", icon: "camera", label: "Set frame as cover" });
  return [
    ...(plan.read ? [{ id: "read" as const, icon: "book-open", label: "Read in Obsidian" }] : []),
    ...plan.more,
    ...extra,
    // The Category row is only there where the place on screen does not say it.
    { id: "move", icon: "folder-input", label: "Move to category" },
    {
      id: "delete",
      icon: "trash-2",
      label: "Delete",
      separatorBefore: true,
      destructive: true,
    },
  ];
}
