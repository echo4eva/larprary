import { withAppName } from "./app-name";
import type { GokoSettings } from "./settings";
import { COPY, HEADINGS } from "./settings-copy";
import type { SharedClipTarget } from "./spaces";

/**
 * The note a new vault is handed on its first launch, and the one Open guide
 * brings back.
 *
 * At the root of the vault rather than in the clippings folder: anything in
 * there is a card on the wall, and a guide that turned up as the first
 * clipping would be the first thing to explain.
 */
export function guidePath(): string {
  return withAppName("How to use Library.md");
}

/** The settings the guide reads, so it names the folders this vault uses. */
export type GuideSettings = Pick<
  GokoSettings,
  "clippingsFolder" | "attachmentFolder" | "sharedClipTarget" | "homeGridName"
>;

/**
 * Whether this launch owes the vault the guide, from data.json as it was read,
 * before the defaults were laid over it.
 *
 * Nothing saved is a vault Library has never run in. Saved settings with no
 * `guideShown` in them are a vault that ran a version from before the guide
 * existed, and someone already clipping does not need to be told how after an
 * update. Once this version has saved, the key is always there and says for
 * itself.
 */
export function guideOwed(saved: unknown): boolean {
  if (saved === null || typeof saved !== "object") return true;
  const data = saved as Record<string, unknown>;
  if ("guideShown" in data) return data.guideShown !== true;
  return Object.keys(data).length === 0;
}

export type GuideStep = "create" | "open" | "none";

/**
 * What a launch does about the guide. A note already at that path is opened
 * and never written over: it may be one the person has made notes in, or one
 * a sync brought from another device.
 */
export function guideStep(owed: boolean, noteExists: boolean): GuideStep {
  if (!owed) return "none";
  return noteExists ? "open" : "create";
}

function folder(path: string): string {
  const trimmed = path.trim().replace(/^\/+|\/+$/g, "");
  return trimmed ? `\`${trimmed}\`` : "the root of the vault";
}

function sharedTarget(target: SharedClipTarget, home: string): string {
  switch (target) {
    case "home":
      return home;
    case "ask":
      return "the category you pick each time";
    default:
      return "the category you last had open";
  }
}

/**
 * The guide itself, as markdown.
 *
 * Folder names and the shared-clip target come from the settings as they are
 * when the note is written, so it describes this vault rather than the
 * defaults. It is a note, not a live view: change a folder afterwards and the
 * note says what it said, until it is deleted and Open guide writes it again.
 *
 * Anything it tells you to press or change is named exactly as it is
 * labelled, so what the note says is what the eye finds on screen.
 */
export function guideMarkdown(settings: GuideSettings): string {
  const home = settings.homeGridName;
  // No heading of its own: Obsidian already shows the file's name as the
  // note's title, and a second one under it reads as a mistake.
  const lines = [
    "Library is where you put stuff you find online: links, posts, pics, vids, PDFs and EPUBs. everything you save is a note in this vault.",
    "",
    "open it with the Library icon on the left, or run **Library: Open** from the command palette.",
    "",
    "## save something",
    "",
    "- **computer:** copy a link and press **Clip URL**, or drop a link or file on Library",
    "- **phone or tablet:** press **Clip URL**, paste the link, press **Clip**",
    "",
    "## sort it",
    "",
    `- anything without a category is in ${home}`,
    "- on the wall, drag a card onto a category in the sidebar. **Move to category** in its menu does the same",
    "- the **+** under the categories makes a new one",
    "",
    "## find it",
    "",
    "- **Table** and **Wall** show the same stuff, as rows or as cards",
    "- click or tap something to see its details. **Open** goes to the page or file",
    "- search looks through titles, tags, notes, quotes and the text of articles and PDFs",
    "- **Filter** narrows it down, and **Save view** keeps that filter in the sidebar",
    "",
    "## read it",
    "",
    "PDFs and EPUBs open in Obsidian. open the notes sidebar there, select text and press **Highlight** to save it as a quote, or press **Note** to write your own. on a computer it works on web pages too.",
    "",
    "## videos",
    "",
    `you only get the thumbnail until you turn on **${COPY.downloadVideos.name}** in the settings. youtube and some other sites also need yt-dlp and ffmpeg on a computer. get them under **${HEADINGS.tools}**.`,
    "",
    "## iphone and ipad share button",
    "",
    "make a shortcut in the Shortcuts app:",
    "",
    "1. turn on **Show in Share Sheet** and let it receive URLs",
    "2. add **Get URLs from Input**",
    "3. add **URL Encode**",
    "4. add **Open URLs** with `obsidian://larprary?url=` and then the encoded text",
    "",
    `what you share goes to ${sharedTarget(settings.sharedClipTarget, home)}. change that with **${COPY.sharedClipTarget.name}** in the settings.`,
    "",
    "## where your files are",
    "",
    `- notes: ${folder(settings.clippingsFolder)}`,
    `- pics and vids: ${folder(settings.attachmentFolder)}`,
    "",
    `you can delete this note. **${COPY.openGuide.button}** under **${HEADINGS.help}** in the settings makes a new one.`,
    "",
  ];
  return withAppName(lines.join("\n"));
}
