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
export const GUIDE_PATH = "Goko — start here.md";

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
    "Library keeps what you save from the web: links, posts, pictures, videos, PDFs and EPUBs. Each one is a note in this vault.",
    "",
    "Open it from the Library icon in the ribbon, or run **Library: Open** from the command palette.",
    "",
    "## Save on a phone or tablet",
    "",
    "Press **Clip URL** at the top, paste the link, and press **Clip**. You can pick a category and tags first.",
    "",
    "To save from another app, make a shortcut once in the iOS Shortcuts app:",
    "",
    "1. Name it **Save to Library**, turn on **Show in Share Sheet**, and let it receive URLs.",
    "2. Add **Get URLs from Input**.",
    "3. Add **URL Encode** on the result.",
    "4. Add **Open URLs** with `obsidian://goko?url=` followed by the encoded text.",
    "",
    "Then share from any app and pick **Save to Library**.",
    "",
    `Shared links go to ${sharedTarget(settings.sharedClipTarget, home)}. **${COPY.sharedClipTarget.name}** in Library's settings changes that.`,
    "",
    "## Save on a computer",
    "",
    "- Copy a link and press **Clip URL**, or paste it into Library.",
    "- Drop a link, picture, video, PDF or EPUB onto Library.",
    "",
    "## Look around",
    "",
    "- **Table** and **Wall** show the same items, as rows or as cards.",
    "- Tap an item to open its details in place. On a computer they open in a panel on the right. **Open** goes to the page or file itself.",
    "- The search field looks through titles, tags, notes, quotes and the text of articles and PDFs.",
    "- **Filter** narrows by tag, category, status and more. **Save view** keeps a filter in the sidebar.",
    "",
    "## Sort",
    "",
    "- The sidebar lists your categories. On a phone, the button at the top left opens it. The **+** under the categories makes a new one.",
    "- A category can hold subcategories: **New subcategory…** in its menu.",
    "- **Move to category** in an item's menu files it.",
    `- Items without a category are in ${home}.`,
    "- Tags are in an item's details. The **+** beside them adds one.",
    "- A status says where you are with an item: **Unread**, **Reading**, **Seen**, **Done** or **Reference**. The buttons above the items show one status at a time.",
    `- **Domain rules** give every clip from a site the same properties, such as \`dribbble.com categories: design\`. They are under **${COPY.domainRules.name}** in Library's settings.`,
    "",
    "## Read and quote",
    "",
    "PDFs and EPUBs open inside Obsidian. Open the notes sidebar there, select text and press **Highlight** to keep it as a quote, or press **Note** to write your own. On a computer, web pages in the Web Viewer have the same sidebar.",
    "",
    "Quotes and notes show in the item's details and are saved in its note.",
    "",
    "## Where the files are",
    "",
    `- Notes go to ${folder(settings.clippingsFolder)}.`,
    `- Pictures and videos go to ${folder(settings.attachmentFolder)}.`,
    "",
    `**${COPY.clippingsFolder.name}** and **${COPY.attachmentFolder.name}** in Library's settings change that.`,
    "",
    `A video keeps only its picture until you turn on **${COPY.downloadVideos.name}**. Videos from sites like YouTube also need yt-dlp and ffmpeg on a computer, which are under **${HEADINGS.tools}** in the settings.`,
    "",
    `Library connects only to the sites you clip, to \`api.fxtwitter.com\` for posts on X, to \`tnktok.com\` when TikTok refuses a video, and to an AI provider if you set one up. **${COPY.useResolvers.name}** turns those two off.`,
    "",
    `You can delete this note. **${COPY.openGuide.button}**, in the command palette and in Library's settings under **${HEADINGS.help}**, writes it again.`,
    "",
  ];
  return withAppName(lines.join("\n"));
}
