/**
 * A board of design references: the `take` a clipping is saved for, and the
 * plain-text digest of a board that a design thread can read without opening
 * the notes.
 *
 * Self-contained by design. `bin/inspo` is a script with no build step and no
 * dependencies, and Node runs a `.ts` file by stripping its types, which
 * resolves an import only when it names the file exactly. So this module
 * imports nothing, and the script loads it directly. Everything here is pure
 * text in, text out, so it tests in vitest like the rest of core.
 */

/**
 * The frontmatter key holding one line on what to borrow from a reference.
 *
 * A clipping says what something is; this says what it is *for*. Kept as one
 * line because it is read on the card, in a strip along the bottom edge, and
 * a paragraph there would be a second title.
 */
export const TAKE_KEY = "take";

/**
 * A take as one line: line breaks and runs of spaces folded to single spaces,
 * ends trimmed. A YAML block scalar or a list arrives as one string or
 * several, and both read the same on a card and in the digest.
 */
export function takeText(value: unknown): string {
  const raw = Array.isArray(value) ? value.map(String).join(" ") : typeof value === "string" ? value : "";
  return raw.replace(/\s+/g, " ").trim();
}

/** One card of a board, as the digest names it. */
export interface BoardEntry {
  /** Path from the vault root. */
  path: string;
  title: string;
  take: string;
  tags: string[];
  /** The picture the card shows: the note's cover, or what it embeds. */
  image: string;
  source: string;
}

/** A list that was written as `[a, b]` on one line, or as `- a` lines. */
function listFrom(value: string, block: string[]): string[] {
  const inline = value.trim().replace(/^\[(.*)\]$/, "$1");
  const items = value.trim().startsWith("[") ? inline.split(",") : block;
  const out: string[] = [];
  for (const item of items) {
    const clean = unquote(item).trim().replace(/^#+/, "");
    if (clean) out.push(clean);
  }
  return out;
}

/** A frontmatter scalar, without the quotes YAML writes around it. */
function unquote(value: string): string {
  const text = value.trim();
  const quoted = /^"(.*)"$/.exec(text) ?? /^'(.*)'$/.exec(text);
  if (!quoted) return text;
  return quoted[1].replace(/\\(["\\])/g, "$1");
}

/**
 * The frontmatter of a note, as the handful of keys a board reads. Not a YAML
 * parser: a vault's notes are written by the clipper and by the plugin, so the
 * shapes are `key: value`, `key:` then `- item`, and the one-line list.
 */
export function frontmatterOf(note: string): Record<string, string | string[]> {
  const lines = note.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") return {};
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
  if (end < 0) return {};

  const out: Record<string, string | string[]> = {};
  let listKey = "";
  for (const line of lines.slice(1, end)) {
    const item = /^\s+-\s*(.*)$/.exec(line) ?? /^-\s+(.*)$/.exec(line);
    if (item && listKey) {
      const held = out[listKey];
      const list = Array.isArray(held) ? held : [];
      list.push(unquote(item[1]));
      out[listKey] = list;
      continue;
    }
    const pair = /^([A-Za-z0-9_-]+)\s*:(.*)$/.exec(line);
    if (!pair) continue;
    const key = pair[1];
    const value = pair[2].trim();
    if (!value) {
      listKey = key;
      out[key] = [];
      continue;
    }
    listKey = "";
    out[key] = key === "tags" ? listFrom(value, []) : unquote(value);
  }
  return out;
}

/** The picture a note shows: its cover, else what it embeds first. */
function imageOf(frontmatter: Record<string, string | string[]>, body: string): string {
  const cover = frontmatter.cover;
  if (typeof cover === "string" && cover) return cover;
  const media = frontmatter.media;
  if (typeof media === "string" && media) return media;
  if (Array.isArray(media) && media[0]) return media[0];
  const embed = /!\[\[([^\]|#]+)/.exec(body);
  if (embed) return embed[1].trim();
  const link = /!\[[^\]]*\]\(\s*<?([^)\s>]+)/.exec(body);
  return link ? link[1] : "";
}

/** The part of a note after its frontmatter. */
function bodyOf(note: string): string {
  const lines = note.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") return note;
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
  return end < 0 ? "" : lines.slice(end + 1).join("\n");
}

/** The name a file goes by when its note has no title. */
function basenameOf(path: string): string {
  const name = path.split("/").pop() ?? path;
  return name.replace(/\.md$/i, "");
}

/** One note, read as a board card. */
export function boardEntry(path: string, note: string): BoardEntry {
  const frontmatter = frontmatterOf(note);
  const body = bodyOf(note);
  const title = typeof frontmatter.title === "string" ? frontmatter.title : "";
  const tags = frontmatter.tags;
  return {
    path,
    title: title.trim() || basenameOf(path),
    take: takeText(frontmatter[TAKE_KEY]),
    tags: Array.isArray(tags) ? tags : typeof tags === "string" && tags ? [tags] : [],
    image: imageOf(frontmatter, body),
    source: typeof frontmatter.source === "string" ? frontmatter.source : "",
  };
}

/** Whether a card belongs on the board asked for. */
export function onBoard(note: string, board: string): boolean {
  const grid = frontmatterOf(note).grid;
  return typeof grid === "string" && grid.trim().toLowerCase() === board.trim().toLowerCase();
}

/**
 * The board as a design thread reads it: the title with its tags, then the
 * take, the picture and where it came from. Four short lines a card, so a
 * dozen cards still fit in a screen of text.
 */
export function boardText(board: string, entries: readonly BoardEntry[]): string {
  const count = entries.length;
  const lines = [`${board}: ${count} ${count === 1 ? "card" : "cards"}`, ""];
  for (const entry of entries) {
    const tags = entry.tags.length > 0 ? ` (${entry.tags.join(", ")})` : "";
    lines.push(`${entry.title}${tags}`);
    if (entry.take) lines.push(`  take: ${entry.take}`);
    if (entry.image) lines.push(`  image: ${entry.image}`);
    if (entry.source) lines.push(`  source: ${entry.source}`);
    lines.push("");
  }
  return lines.join("\n").replace(/\n+$/, "\n");
}

/** Where a card sits in the digest: by title, then by path, so runs agree. */
export function sortEntries(entries: readonly BoardEntry[]): BoardEntry[] {
  return [...entries].sort((a, b) => {
    const byTitle = a.title.localeCompare(b.title, "en", { sensitivity: "base" });
    return byTitle !== 0 ? byTitle : a.path.localeCompare(b.path);
  });
}

export interface InspoArgs {
  vault: string;
  board: string;
  /** 0 for every card on the board. */
  limit: number;
  json: boolean;
  help: boolean;
  /** Set when an argument does not parse, said to the person as it is. */
  error: string;
}

export const INSPO_DEFAULT_VAULT = "~/Documents/small";
export const INSPO_DEFAULT_BOARD = "inspiration";

export const INSPO_USAGE = [
  "Usage: bin/inspo [vault] [--board <category>] [--limit N] [--json]",
  "",
  `Reads the vault's clippings folder and prints every note in one category.`,
  `Vault: $INSPO_VAULT, else the first argument, else ${INSPO_DEFAULT_VAULT}.`,
  `Category: ${INSPO_DEFAULT_BOARD} unless --board names another.`,
].join("\n");

/**
 * The script's arguments, parsed. `home` is put in front of a leading `~`,
 * and `envVault` is what `$INSPO_VAULT` held: the environment is read by the
 * script, since nothing in core knows what one is.
 */
export function parseInspoArgs(
  argv: readonly string[],
  home: string,
  envVault = ""
): InspoArgs {
  const args: InspoArgs = {
    vault: "",
    board: INSPO_DEFAULT_BOARD,
    limit: 0,
    json: false,
    help: false,
    error: "",
  };
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const [flag, inline] = arg.startsWith("--") ? splitFlag(arg) : ["", ""];
    if (flag === "--board") {
      const value = inline || argv[++i] || "";
      if (!value) args.error = "--board needs a category name";
      args.board = value;
    } else if (flag === "--limit") {
      const value = inline || argv[++i] || "";
      const n = Number(value);
      if (!Number.isInteger(n) || n < 1) args.error = "--limit needs a whole number of 1 or more";
      else args.limit = n;
    } else if (flag === "--json") {
      args.json = true;
    } else if (flag === "--help" || flag === "-h") {
      args.help = true;
    } else if (arg.startsWith("-")) {
      args.error = `unknown option ${arg}`;
    } else {
      positional.push(arg);
    }
  }

  const chosen = positional[0] || envVault || INSPO_DEFAULT_VAULT;
  args.vault = chosen === "~" ? home : chosen.startsWith("~/") ? home + chosen.slice(1) : chosen;
  return args;
}

function splitFlag(arg: string): [string, string] {
  const eq = arg.indexOf("=");
  return eq < 0 ? [arg, ""] : [arg.slice(0, eq), arg.slice(eq + 1)];
}
