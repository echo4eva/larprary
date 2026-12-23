import type { ResolvedLink, ResolvedMedia } from "./resolve";

const HOSTS = new Set(["tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"]);

/** Whether an address is TikTok's, the short links its share button makes included. */
export function isTikTokUrl(url: string): boolean {
  try {
    return HOSTS.has(new URL(url).hostname.replace(/^www\./, "").toLowerCase());
  } catch {
    return false;
  }
}

/** The number of the post an address names, or "" for a short link or a profile. */
export function tiktokPostId(url: string): string {
  return isTikTokUrl(url) ? (/\/(?:video|photo)\/(\d{5,25})/.exec(url)?.[1] ?? "") : "";
}

export interface TikTokPost {
  link: ResolvedLink;
  /** The address of the video, which TikTok answers only as tiktokHeaders asks. */
  video: string;
  /** Its size in bytes, or 0 where TikTok does not say. */
  bytes: number;
}

type Json = Record<string, unknown>;

const asObject = (value: unknown): Json | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : null;
const asText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/**
 * A TikTok post, read from the data its own page is drawn from.
 *
 * The page names nothing in its Open Graph tags: its title is TikTok's motto
 * and it has no picture. Null when the page holds no post, being private,
 * removed, or changed in shape, and the page is then read like any other.
 */
export function parseTikTokPage(html: string, url: string): TikTokPost | null {
  const raw = /<script[^>]*\bid="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!raw) return null;
  let page: unknown;
  try {
    page = JSON.parse(raw);
  } catch {
    return null;
  }
  const detail = asObject(asObject(asObject(page)?.__DEFAULT_SCOPE__)?.["webapp.video-detail"]);
  const item = asObject(asObject(detail?.itemInfo)?.itemStruct);
  const id = asText(item?.id);
  if (!item || !id) return null;

  const author = asObject(item.author);
  const handle = asText(author?.uniqueId);
  const name = asText(author?.nickname) || handle;
  const text = asText(item.desc);
  const video = asObject(item.video);
  const cover = asText(video?.originCover) || asText(video?.cover);

  const slides = asObject(item.imagePost)?.images;
  const photos = (Array.isArray(slides) ? slides : []).flatMap((slide): string[] => {
    const list = asObject(asObject(slide)?.imageURL)?.urlList;
    const first = Array.isArray(list) ? asText(list[0]) : "";
    return first ? [first] : [];
  });
  const media: ResolvedMedia[] = (photos.length > 0 ? photos : cover ? [cover] : []).map((address) => ({
    url: address,
    kind: "image",
  }));

  const made = Number(item.createTime);
  return {
    link: {
      url: handle ? `https://www.tiktok.com/@${handle}/${photos.length > 0 ? "photo" : "video"}/${id}` : url,
      title: (text ? `${name || "TikTok"}: ${text.split("\n")[0]}` : name || "TikTok").slice(0, 120),
      description: text,
      author: name,
      published: made > 0 ? new Date(made * 1000).toISOString() : "",
      media,
    },
    video: photos.length > 0 ? "" : asText(video?.playAddr),
    bytes: Number(video?.size) || 0,
  };
}

/**
 * What TikTok's video server wants to see before it hands a video over: the
 * page it was read from, and the token that page set. Without either it
 * answers 403.
 */
export function tiktokHeaders(setCookie: unknown): Record<string, string> {
  const cookies = Array.isArray(setCookie) ? setCookie.join(", ") : typeof setCookie === "string" ? setCookie : "";
  const token = /\btt_chain_token=([^;,\s]+)/.exec(cookies)?.[1];
  return { Referer: "https://www.tiktok.com/", ...(token && { Cookie: `tt_chain_token=${token}` }) };
}

/** The same video from fxTikTok, a community service, for when TikTok does not answer. */
export function tiktokMirror(id: string): string {
  return `https://www.tnktok.com/generate/video/${id}.mp4`;
}
