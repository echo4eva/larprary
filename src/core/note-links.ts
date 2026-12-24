import { normalizeUrl } from "./normalize";
import { domainOf } from "./scan";

/** Normalizes a vault folder path (forward slashes, no leading/trailing slashes). */
export function normalizeFolderPath(raw: string): string {
  return raw.replace(/\\/g, "/").trim().replace(/^\/+|\/+$/g, "");
}

/**
 * True when `notePath` belongs to one of the configured scan folders.
 * An empty folder list means scan the whole vault.
 */
export function matchesScanFolders(notePath: string, folders: string[]): boolean {
  const clean = folders.map(normalizeFolderPath).filter(Boolean);
  if (clean.length === 0) return true;
  const normalizedNote = notePath.replace(/\\/g, "/").replace(/^\/+/, "");
  return clean.some((folder) => normalizedNote.startsWith(`${folder}/`));
}

/** Canonical key for matching web URLs across notes and clippings. */
export function canonicalLinkKey(url: string): string {
  const base = normalizeUrl(url);
  try {
    const parsed = new URL(base);
    parsed.hostname = parsed.hostname.replace(/^www\./i, "");
    parsed.hash = "";
    parsed.pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    // A post on X with one of its pictures open has an address of its own.
    if (/^((mobile\.)?twitter|(mobile\.)?x)\.com$/i.test(parsed.hostname)) {
      parsed.pathname = parsed.pathname.replace(/(\/status\/\d+)\/(photo|video)\/\d+$/, "$1");
    }
    for (const key of [...parsed.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ref$|mc_)/i.test(key)) parsed.searchParams.delete(key);
    }
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return base.replace(/\/+$/, "");
  }
}

export interface NoteLinkOccurrence {
  notePath: string;
  noteTitle: string;
  line: number;
  context: string;
  mtime: number;
}

export interface NoteLinkEntry {
  url: string;
  normalizedUrl: string;
  title: string;
  domain: string;
  occurrences: NoteLinkOccurrence[];
  latestMtime: number;
  savedPath: string | null;
}

const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/;
const MD_LINK = /(!?)\[([^\]]*)\]\(\s*(<?)(https?:\/\/[^\s)>]+)\3(?:\s+"[^"]*")?\s*\)/g;
const ANGLE_URL = /<(https?:\/\/[^\s>]+)>/g;
const BARE_URL = /https?:\/\/[^\s<>)\]"'`]+/g;

/** Trims trailing sentence punctuation commonly stuck to pasted bare URLs. */
function cleanBareUrl(raw: string): string {
  let url = raw;
  while (url.length > 0 && /[.,;:!?]$/.test(url)) {
    url = url.slice(0, -1);
  }
  // Balance unmatched closing parentheses, e.g. "(see https://example.com/a)".
  while (url.endsWith(")")) {
    const opens = (url.match(/\(/g) ?? []).length;
    const closes = (url.match(/\)/g) ?? []).length;
    if (closes > opens) url = url.slice(0, -1);
    else break;
  }
  return url;
}

function noteTitleFromPath(path: string): string {
  const name = path.split("/").pop() ?? path;
  return name.endsWith(".md") ? name.slice(0, -3) : name;
}

function fallbackTitle(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./i, "");
    const path = u.pathname.replace(/\/+$/, "");
    if (!path || path === "/") return host;
    const trimmed = path.length > 48 ? `${path.slice(0, 47)}\u2026` : path;
    return `${host}${trimmed}`;
  } catch {
    return url;
  }
}

const MD_LINK_CLEAN = /(!?)\[([^\]]*)\]\(\s*(<?)(https?:\/\/[^\s)>]+)\3(?:\s+"[^"]*")?\s*\)/g;

function cleanContext(line: string, url: string): string {
  return line
    .replace(MD_LINK_CLEAN, (_m, _bang, label: string) => label || "")
    .replace(url, "")
    .replace(/^[\s\-*+>0-9.)#]+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
}

/** Strips inline code spans while preserving character positions. */
function maskInlineCode(line: string): string {
  return line.replace(/`+[^`]*`+/g, (m) => " ".repeat(m.length));
}

export interface RawNoteLink {
  url: string;
  title: string;
  notePath: string;
  noteTitle: string;
  line: number;
  context: string;
  mtime: number;
}

/**
 * Extracts all external http(s) links from a single Markdown note:
 * both `[label](https://...)` links and bare pasted `https://...` URLs.
 * Skips YAML frontmatter, fenced code blocks, inline code, and markdown image embeds.
 */
export function extractLinksFromMarkdown(
  content: string,
  notePath: string,
  mtime: number
): RawNoteLink[] {
  const fmMatch = FRONTMATTER.exec(content);
  const startOffset = fmMatch ? fmMatch[0].length : 0;
  const startLine = fmMatch ? fmMatch[0].split(/\r?\n/).length - 1 : 0;
  const body = content.slice(startOffset);
  const lines = body.split(/\r?\n/);
  const noteTitle = noteTitleFromPath(notePath);
  const out: RawNoteLink[] = [];

  let fence: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const fenceMatch = /^\s*(`{3,}|~{3,})/.exec(rawLine);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!fence) fence = marker;
      else if (fence === marker) fence = null;
      continue;
    }
    if (fence) continue;

    const line = maskInlineCode(rawLine);
    const lineNumber = startLine + i + 1;
    const consumed: Array<[number, number]> = [];

    // 1. Markdown links [label](url); skip image embeds ![alt](url).
    MD_LINK.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = MD_LINK.exec(line)) !== null) {
      consumed.push([m.index, m.index + m[0].length]);
      if (m[1] === "!") continue;
      const url = m[4].trim();
      const label = m[2].trim();
      out.push({
        url,
        title: label && !/^https?:\/\//i.test(label) ? label : fallbackTitle(url),
        notePath,
        noteTitle,
        line: lineNumber,
        context: cleanContext(rawLine, url),
        mtime,
      });
    }

    const overlaps = (start: number, end: number): boolean =>
      consumed.some(([a, b]) => start < b && end > a);

    // 2. Angle-bracket URLs <https://...>
    ANGLE_URL.lastIndex = 0;
    while ((m = ANGLE_URL.exec(line)) !== null) {
      if (overlaps(m.index, m.index + m[0].length)) continue;
      consumed.push([m.index, m.index + m[0].length]);
      const url = m[1].trim();
      out.push({
        url,
        title: fallbackTitle(url),
        notePath,
        noteTitle,
        line: lineNumber,
        context: cleanContext(rawLine, url),
        mtime,
      });
    }

    // 3. Bare pasted URLs https://...
    BARE_URL.lastIndex = 0;
    while ((m = BARE_URL.exec(line)) !== null) {
      const end = m.index + m[0].length;
      if (overlaps(m.index, end)) continue;
      const url = cleanBareUrl(m[0]);
      if (!/^https?:\/\/[^/\s]+/i.test(url)) continue;
      out.push({
        url,
        title: fallbackTitle(url),
        notePath,
        noteTitle,
        line: lineNumber,
        context: cleanContext(rawLine, url),
        mtime,
      });
    }
  }

  return out;
}

/**
 * Deduplicates links across notes by normalized URL, keeping every source note
 * and marking any URL already saved in the Hub's Clippings folder.
 */
export function aggregateNoteLinks(
  rawLinks: RawNoteLink[],
  savedByUrl: Map<string, string>
): NoteLinkEntry[] {
  const byNorm = new Map<string, NoteLinkEntry>();

  for (const hit of rawLinks) {
    const norm = canonicalLinkKey(hit.url);
    const existing = byNorm.get(norm);
    const occ: NoteLinkOccurrence = {
      notePath: hit.notePath,
      noteTitle: hit.noteTitle,
      line: hit.line,
      context: hit.context,
      mtime: hit.mtime,
    };

    if (!existing) {
      byNorm.set(norm, {
        url: hit.url,
        normalizedUrl: norm,
        title: hit.title,
        domain: domainOf(hit.url),
        occurrences: [occ],
        latestMtime: hit.mtime,
        savedPath: savedByUrl.get(norm) ?? null,
      });
      continue;
    }

    // Upgrade fallback URL title to a real human label when another note gave one.
    if (existing.title === fallbackTitle(existing.url) && hit.title !== fallbackTitle(hit.url)) {
      existing.title = hit.title;
    }
    if (!existing.occurrences.some((o) => o.notePath === occ.notePath && o.line === occ.line)) {
      existing.occurrences.push(occ);
    }
    if (hit.mtime > existing.latestMtime) existing.latestMtime = hit.mtime;
  }

  const entries = [...byNorm.values()];
  for (const entry of entries) {
    entry.occurrences.sort((a, b) => b.mtime - a.mtime);
  }
  entries.sort((a, b) => b.latestMtime - a.latestMtime || a.title.localeCompare(b.title));
  return entries;
}

/** Adds canonical keys for `urls` into the archived From Notes list (deduplicated). */
export function archiveNoteLinkKeys(
  existing: readonly string[],
  urls: readonly string[]
): string[] {
  const next = new Set(existing);
  for (const url of urls) {
    const key = canonicalLinkKey(url);
    if (key) next.add(key);
  }
  return [...next];
}

/** Removes canonical keys for `urls` from the archived From Notes list. */
export function unarchiveNoteLinkKeys(
  existing: readonly string[],
  urls: readonly string[]
): string[] {
  const drop = new Set(urls.map((u) => canonicalLinkKey(u)).filter(Boolean));
  if (drop.size === 0) return [...existing];
  return existing.filter((key) => !drop.has(key));
}
