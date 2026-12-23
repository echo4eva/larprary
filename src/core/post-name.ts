/**
 * What a downloaded file is called after: who posted it and which post it is.
 */

/** Who posted something and the site's own name for the post. */
export interface PostName {
  /** "" when neither the address nor the page says. */
  artist: string;
  id: string;
}

/**
 * How each site writes a post's address: its host, and a path naming the post
 * and, where the site puts it there, the account.
 */
const SITES: ReadonlyArray<[host: RegExp, path: RegExp]> = [
  [/^(?:mobile\.)?(?:x|twitter)\.com$/, /^\/(?:i(?:\/web)?|(?<artist>\w{1,15}))\/status(?:es)?\/(?<id>\d{5,25})/],
  [/^(?:m\.)?instagram\.com$|^instagr\.am$/, /^\/(?:(?<artist>[\w.]+)\/)?(?:p|reels?|tv)\/(?<id>[\w-]{5,32})/],
  [/^threads\.(?:net|com)$/, /^\/@(?<artist>[\w.]+)\/post\/(?<id>[\w-]+)/],
  [/^(?:m\.)?tiktok\.com$/, /^\/@(?<artist>[\w.]*)\/(?:video|photo)\/(?<id>\d{5,25})/],
  [/^bsky\.app$/, /^\/profile\/(?:did:[\w:.-]+|(?<artist>[\w.-]+))\/post\/(?<id>\w+)/],
  [/^pixiv\.net$/, /^\/(?:[a-z]{2}\/)?artworks\/(?<id>\d+)/],
  [/^(?:(?:old|new|m|np|sh)\.)?reddit\.com$/, /^\/(?:r|user)\/[\w-]+\/comments\/(?<id>\w+)/],
  [/^(?:m\.|music\.)?youtube\.com$/, /^\/(?:shorts|live|embed)\/(?<id>[\w-]{11})/],
  [/^youtu\.be$/, /^\/(?<id>[\w-]{11})/],
  [/^(?:[a-z]{2}\.)?pinterest\.[a-z.]{2,6}$/, /^\/pin\/(?:[^/]*--)?(?<id>\d+)/],
  [/^tumblr\.com$/, /^\/(?<artist>[\w-]+)\/(?<id>\d{6,})/],
  [/^(?<artist>[\w-]+)\.tumblr\.com$/, /^\/(?:post|image)\/(?<id>\d{6,})/],
  [/^deviantart\.com$/, /^\/(?<artist>[\w-]+)\/art\/(?:[^/]*-)?(?<id>\d+)/],
  [/^artstation\.com$/, /^\/artwork\/(?<id>\w+)/],
  [/^behance\.net$/, /^\/gallery\/(?<id>\d+)/],
  [/^dribbble\.com$/, /^\/shots\/(?<id>\d+)/],
  [/^flickr\.com$/, /^\/photos\/(?<artist>[\w@-]+)\/(?<id>\d+)/],
  [/^vimeo\.com$/, /^\/(?<id>\d{5,})/],
  // Mastodon and its kin, which anyone may run under a name of their own.
  [/./, /^\/@(?<artist>[\w.-]+)(?:@[\w.-]+)?\/(?<id>\d{15,20})$/],
];

const MAX_ARTIST = 40;

/** A name as a file can carry it, in whatever script it is written. */
function fileSafe(name: string): string {
  return [...name.normalize("NFC").replace(/[^\p{L}\p{M}\p{N}._-]+/gu, "-")]
    .slice(0, MAX_ARTIST)
    .join("")
    .replace(/^[.-]+|[.-]+$/g, "");
}

/**
 * The post at an address, or null for a page that is not one.
 *
 * @param author who the page said it is by, for the sites whose addresses do
 * not: a link in a note, an @ and Reddit's u/ are taken off it.
 */
export function postNameOf(url: string, author = ""): PostName | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const watched = /^(?:m\.|music\.)?youtube\.com$/.test(host) ? parsed.searchParams.get("v") : null;
  const path = watched && /^[\w-]{11}$/.test(watched) ? `/shorts/${watched}` : parsed.pathname;
  for (const [hosts, paths] of SITES) {
    const at = hosts.exec(host);
    const post = at && paths.exec(path);
    if (!at || !post?.groups?.id) continue;
    const said = author.replace(/^\s*\[\[|\]\]\s*$/g, "").replace(/^(?:.*\|)?\s*(?:@|u\/)?/, "");
    const artist = post.groups.artist || at.groups?.artist || said;
    return { artist: fileSafe(artist), id: post.groups.id };
  }
  return null;
}

/**
 * The file name a hash is given: `artist-post~hash`, or the hash alone where
 * there is no post to name.
 *
 * The hash stays because it is what finds a file again from its address, and
 * what tells the pictures of one post apart. The tilde is what marks it: a
 * dash and twelve digits could be the date in a photo's own name.
 */
export function namedHash(hash: string, post: PostName | null | undefined): string {
  return post ? `${[post.artist, post.id].filter(Boolean).join("-")}~${hash}` : hash;
}

const NAMED = /^(?:.*~)?([0-9a-f]{12})(-video)?(?=[-.])/;
/** The pictures made from a file, which carry its name. */
const DERIVED = /\.(?:poster|still|thumb)\.webp$|\.preview\.png$/i;

/** The hash in a downloaded file's name, or "" when it is not one. */
export function hashInName(name: string): string {
  return NAMED.exec(name)?.[1] ?? "";
}

/**
 * Which download a file is, as `hash` or `hash-video`; "" for a file made
 * from one and for any other.
 */
export function downloadInName(name: string): string {
  const match = DERIVED.test(name) ? null : NAMED.exec(name);
  return match ? match[1] + (match[2] ?? "") : "";
}
