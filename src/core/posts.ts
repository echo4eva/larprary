/**
 * Posts of sites whose pages say less than the post holds: Bluesky names a
 * playlist for a video and an avatar for a picture, pixiv a card drawn for
 * sharing, and Reddit nothing. Each has a public address of its own that says
 * the rest, and it is asked instead. When it does not answer as expected, the
 * page is read like any other.
 */
import { decodeEntities } from "./page-cover";
import type { ResolvedLink, ResolvedMedia } from "./resolve";

type Json = Record<string, unknown>;

const asObject = (value: unknown): Json | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : null;
const asText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const asList = (value: unknown): Json[] =>
  (Array.isArray(value) ? value : []).map(asObject).filter((item) => item !== null);
const image = (url: string): ResolvedMedia[] => (url ? [{ url, kind: "image" }] : []);

function parse(body: string): Json | null {
  try {
    return asObject(JSON.parse(body));
  } catch {
    return null;
  }
}

function pathOn(url: string, hosts: RegExp): string | null {
  try {
    const parsed = new URL(url);
    return hosts.test(parsed.hostname.toLowerCase()) ? parsed.pathname : null;
  } catch {
    return null;
  }
}

/** A site whose posts are read from somewhere other than their page. */
export interface PostReader {
  /** What to ask for the post at `url`. */
  address: string;
  read: (body: string) => ResolvedLink | null;
}

/** How a post at `url` is read, or null when its page is as good as anything. */
export function postReader(url: string): PostReader | null {
  return blueskyReader(url) ?? pixivReader(url) ?? redditReader(url);
}

function blueskyReader(url: string): PostReader | null {
  const match = /^\/profile\/([\w.:-]+)\/post\/(\w+)/.exec(pathOn(url, /^bsky\.app$/) ?? "");
  if (!match) return null;
  const uri = `at://${match[1]}/app.bsky.feed.post/${match[2]}`;
  return {
    address: `https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?uri=${encodeURIComponent(uri)}&depth=0&parentHeight=0`,
    read: (body) => readBluesky(body, `https://bsky.app/profile/${match[1]}/post/${match[2]}`),
  };
}

function readBluesky(body: string, url: string): ResolvedLink | null {
  const post = asObject(asObject(parse(body)?.thread)?.post);
  const author = asObject(post?.author);
  const did = asText(author?.did);
  if (!post || !did) return null;
  const record = asObject(post.record);
  const text = asText(record?.text);
  const name = asText(author?.displayName) || asText(author?.handle);

  // A post that quotes another and has pictures of its own keeps them one
  // level further in.
  const outer = asObject(post.embed);
  const embed = asObject(outer?.media) ?? outer;
  const pictures = [...asList(embed?.images), ...asList(embed?.items)].map((item) => asText(item.fullsize));
  const cid = asText(embed?.playlist) ? asText(embed?.cid) : "";
  const still = asText(embed?.thumbnail) || asText(asObject(embed?.external)?.thumb);

  const link: ResolvedLink = {
    url,
    title: (text ? `${name}: ${text.split("\n")[0]}` : name).slice(0, 120),
    description: text,
    author: name,
    published: asText(record?.createdAt),
    media: (pictures.length > 0 ? pictures : [still]).flatMap(image),
  };
  // The file as it was posted. What the page plays is a playlist of pieces.
  if (cid) {
    link.sourceVideoUrl = `https://bsky.social/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${cid}`;
  }
  return link;
}

function pixivReader(url: string): PostReader | null {
  const id = /^\/(?:[a-z]{2}\/)?artworks\/(\d+)/.exec(pathOn(url, /^(?:www\.)?pixiv\.net$/) ?? "")?.[1];
  if (!id) return null;
  return {
    address: `https://www.pixiv.net/ajax/illust/${id}`,
    read: (body) => readPixiv(body, `https://www.pixiv.net/en/artworks/${id}`),
  };
}

function readPixiv(body: string, url: string): ResolvedLink | null {
  const work = asObject(parse(body)?.body);
  // Held back from anyone not signed in, as adult work is.
  const first = asText(asObject(work?.urls)?.regular);
  if (!work || !first) return null;
  // One address stands for every page: they differ by their number alone.
  const pages = first.includes("_p0_") ? Math.max(1, Number(work.pageCount) || 1) : 1;
  return {
    url,
    title: asText(work.title).slice(0, 120) || "pixiv",
    description: decodeEntities(asText(work.description).replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")).trim(),
    author: asText(work.userName),
    published: asText(work.createDate),
    media: Array.from({ length: pages }, (_, page) => ({ url: first.replace("_p0_", `_p${page}_`), kind: "image" })),
  };
}

const REDDIT_HOST = /^(?:(?:www|old|new|m|np|sh)\.)?reddit\.com$/;

/** The post a link made by Reddit's share button leads to, out of the page it opens. */
export function redditShared(html: string): string {
  const path = /\/(?:r|user)\/[\w-]+\/comments\/\w+/.exec(html)?.[0];
  return path ? `https://www.reddit.com${path}/` : "";
}

export function isRedditShare(url: string): boolean {
  return /^\/(?:r|u|user)\/[\w-]+\/s\/\w+/.test(pathOn(url, REDDIT_HOST) ?? "");
}

function redditReader(url: string): PostReader | null {
  const path = /^\/(?:r|user)\/[\w-]+\/comments\/\w+(?:\/[^/?#]+)?/.exec(pathOn(url, REDDIT_HOST) ?? "")?.[0];
  if (!path) return null;
  return {
    address: `https://embed.reddit.com${path}/`,
    read: (body) => readReddit(body, `https://www.reddit.com${path}/`),
  };
}

/** The tallest video worth keeping for a card, in the lines Reddit counts. */
const REDDIT_LINES = 1000;

/** The embed Reddit draws for other websites, which is where it shows a post to anyone. */
function readReddit(html: string, url: string): ResolvedLink | null {
  const start = html.indexOf('id="embed-container"');
  const data = /"post":(\{[^{}]*\})/.exec(decodeEntities(html))?.[1];
  const post = data ? parse(data) : null;
  if (!post || start < 0) return null;
  // Twice: a list kept in an attribute is escaped as JSON inside it.
  const shown = decodeEntities(html.slice(start)).replace(/\\u0026/g, "&");
  const heading = /<(h1|shreddit-embed-title)\b[^>]*>([\s\S]*?)<\/\1>/.exec(shown)?.[2] ?? "";
  const title = decodeEntities(heading.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
  if (!title) return null;

  // Every picture by the name of its file, which Reddit serves whole from
  // another host. The previews in the page are signed for one size.
  const files = new Set<string>();
  const own = asText(post.url);
  if (/^https:\/\/i\.redd\.it\/\w+\.\w+$/.test(own)) files.add(own);
  for (const [, file] of shown.matchAll(/https:\/\/(?:cf\.)?preview\.redd\.it\/(?:[\w-]+-v0-)?(\w+\.(?:jpe?g|png|gif|webp))/g)) {
    files.add(`https://i.redd.it/${file}`);
  }
  const poster = /\bposter="([^"]+)"/.exec(shown)?.[1] ?? "";
  const made = Number(post.created_timestamp);
  const user = /\/user\/([\w-]+)/.exec(shown)?.[1];

  const link: ResolvedLink = {
    url,
    title: title.slice(0, 120),
    // What a post that only points elsewhere points at.
    description: asText(post.type) === "link" && files.size === 0 ? own : "",
    author: user ? `u/${user}` : "",
    published: made > 0 ? new Date(made).toISOString() : "",
    media: asText(post.type) === "video" || files.size === 0 ? image(poster) : [...files].flatMap(image),
  };
  // Whole files, picture and sound in one. Newer videos come in pieces only,
  // and those are left to yt-dlp.
  const videos = [...shown.matchAll(/https:\/\/packaged-media\.redd\.it\/[^"'\s<\\]*res_(\d+)p\.mp4[^"'\s<\\]*/g)]
    .map(([address, lines]) => ({ address, lines: Number(lines) }))
    .sort((a, b) => a.lines - b.lines);
  const best = videos.filter((video) => video.lines <= REDDIT_LINES).pop() ?? videos[0];
  if (best) link.sourceVideoUrl = best.address;
  return link;
}
