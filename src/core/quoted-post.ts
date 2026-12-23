/**
 * A post that quotes another one: written into a note, and read back out.
 *
 * The form is the Web Clipper's own, a blockquote opened by who wrote it, so
 * a post clipped here and one clipped in the browser are read by the same
 * code:
 *
 *     > **Name @handle** · [2026-05-04](https://x.com/handle/status/1)
 *     >
 *     > What they wrote.
 *     >
 *     > ![](picture)
 */

/** Who wrote a post, and what. */
export interface PostWords {
  name: string;
  /** With its @, or "" when nothing says. */
  handle: string;
  text: string;
}

/** A clipped post that quotes another, as its card and its details show it. */
export interface QuotingPost extends PostWords {
  quoted: PostWords & { url: string };
}

/** The line a quoted post opens with. */
const HEADER = /^>\s*\*\*(.*?)\s*(@\w{1,30})\*\*\s*(?:·\s*(?:\[[^\]]*\]\(([^)\s]+)\)|\S+))?\s*$/m;
/** A line of the note that is a picture, a video or an address, not words. */
const NOT_WORDS = /^\s*(?:!\[|<\/?(?:video|source|img|figure|iframe)\b|\[(https?:\/\/[^\]]+)\]\(\1\)\s*$)/i;
const X_HOST = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([^/?#]+)/i;

/** The words of a stretch of a note, with its line breaks and no markup. */
function wordsOf(lines: readonly string[]): string {
  return lines
    .filter((line) => !NOT_WORDS.test(line))
    .map((line) =>
      line
        .replace(/!?\[\[[^\]]*\]\]/g, "")
        .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
        .replace(/\[([^\]]*)\]\([^)\s]*\)/g, "$1")
        .replace(/<[^>]+>/g, "")
        .replace(/\*\*|__/g, "")
        .replace(/\\([\\`*_{}[\]()#+\-.!~>|])/g, "$1")
        .trim()
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function authorOf(authors: readonly string[], source: string): { name: string; handle: string } {
  const first = (authors[0] ?? "").replace(/^\[\[|\]\]$/g, "").trim();
  const address = X_HOST.exec(first);
  const written = address ? `@${address[1]}` : first;
  const user = X_HOST.exec(source)?.[1] ?? "";
  const handle = user && user !== "i" ? `@${user}` : "";
  // A name that is a handle already says both.
  return written && !written.startsWith("@") ? { name: written, handle } : { name: written || handle, handle: "" };
}

/**
 * The quoting post in the body of a note, or null when it quotes nothing.
 * Only an X post's, and only above the note's own sections: a quote the
 * reader marked is filed in one, and so are the replies the Web Clipper keeps.
 */
export function readQuotingPost(
  body: string,
  source: string,
  authors: readonly string[]
): QuotingPost | null {
  if (!X_HOST.test(source)) return null;
  const heading = /^(?:## (?:Quotes|Notes|Comments)\b|---[ \t]*$)/m.exec(body);
  const top = heading ? body.slice(0, heading.index) : body;
  const header = HEADER.exec(top);
  if (!header) return null;

  const quoted: string[] = [];
  for (const line of top.slice(header.index + header[0].length).replace(/^\n/, "").split("\n")) {
    if (!line.startsWith(">")) break;
    quoted.push(line.replace(/^>\s?/, ""));
  }
  return {
    ...authorOf(authors, source),
    text: wordsOf(top.slice(0, header.index).split("\n")),
    quoted: {
      name: header[1].trim() || header[2],
      handle: header[1].trim() ? header[2] : "",
      url: header[3] ?? "",
      text: wordsOf(quoted),
    },
  };
}

/** The line a quoted post opens with in a note written here. */
function headerLine(quote: { author: string; handle: string; url: string; published: string }): string {
  const who = [quote.author.replace(/[*[\]]/g, "").trim(), quote.handle].filter(Boolean).join(" ");
  const time = new Date(quote.published);
  const day = Number.isNaN(time.getTime()) ? "" : time.toISOString().slice(0, 10);
  const when = quote.url ? ` · [${day || "Post"}](${quote.url})` : day ? ` · ${day}` : "";
  return `> **${who}**${when}`;
}

/** A quoted post as the lines of a note. `media` is its pictures' own lines. */
export function quoteLines(
  quote: { author: string; handle: string; url: string; published: string; text: string },
  media: readonly string[]
): string[] {
  const inside = [...(quote.text ? ["", ...quote.text.split("\n")] : []), ...media.flatMap((line) => (line ? ["", line] : []))];
  return [headerLine(quote), ...inside.map((line) => (line ? `> ${line}` : ">")), ""];
}

/** Where a quoted post starts in a note and where its last line ends, or null. */
export function quoteSpan(note: string): { start: number; end: number } | null {
  const header = HEADER.exec(note);
  if (!header) return null;
  let end = header.index + header[0].length;
  while (note[end] === "\n" && note[end + 1] === ">") {
    const next = note.indexOf("\n", end + 1);
    end = next < 0 ? note.length : next;
  }
  return { start: header.index, end };
}
