/**
 * Pure EPUB metadata and cover extractor (ZIP + OPF XML).
 *
 * Reads `META-INF/container.xml` -> package OPF -> `<dc:title>`, `<dc:creator>`,
 * and cover image bytes (EPUB 3 `properties="cover-image"` or EPUB 2
 * `<meta name="cover" content="...">`), so dropped `.epub` files immediately
 * show real book titles, authors, and cover art in Library without waiting for
 * any external tool or browser render.
 */

import { nodeRequire } from "./system";

export interface EpubCover {
  bytes: Uint8Array;
  mime: string;
}

export interface EpubMeta {
  title: string;
  author: string;
  cover: EpubCover | null;
}

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  localOffset: number;
}

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LFH_SIG = 0x04034b50;

function readZipDirectory(buf: Uint8Array): Map<string, ZipEntry> {
  const entries = new Map<string, ZipEntry>();
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

  // Locate End of Central Directory (last 65KB max)
  const minPos = Math.max(0, buf.byteLength - 65557);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return entries;

  const cdCount = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder("utf-8");

  for (let i = 0; i < cdCount && offset + 46 <= buf.byteLength; i++) {
    if (view.getUint32(offset, true) !== CD_SIG) break;
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLen = view.getUint16(offset + 28, true);
    const extraLen = view.getUint16(offset + 30, true);
    const commentLen = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(buf.subarray(offset + 46, offset + 46 + nameLen));
    entries.set(name, { name, method, compressedSize, localOffset });
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  // Desktop Electron / Node: synchronous zlib.inflateRawSync
  const zlib = nodeRequire("zlib") as { inflateRawSync?: (buf: Uint8Array) => Uint8Array } | null;
  if (zlib?.inflateRawSync) {
    try {
      const out = zlib.inflateRawSync(data);
      return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
    } catch {
      return null;
    }
  }

  // Mobile / Web fallback: DecompressionStream("deflate-raw")
  if (typeof DecompressionStream !== "undefined") {
    try {
      const ds = new DecompressionStream("deflate-raw");
      const writer = ds.writable.getWriter();
      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      void writer.write(copy).then(() => writer.close());
      const reader = ds.readable.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          total += value.byteLength;
        }
      }
      const out = new Uint8Array(total);
      let pos = 0;
      for (const c of chunks) {
        out.set(c, pos);
        pos += c.byteLength;
      }
      return out;
    } catch {
      return null;
    }
  }

  return null;
}

async function readZipEntry(buf: Uint8Array, entry: ZipEntry): Promise<Uint8Array | null> {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const off = entry.localOffset;
  if (off + 30 > buf.byteLength || view.getUint32(off, true) !== LFH_SIG) return null;
  const nameLen = view.getUint16(off + 26, true);
  const extraLen = view.getUint16(off + 28, true);
  const dataStart = off + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > buf.byteLength) return null;
  const slice = buf.subarray(dataStart, dataEnd);
  if (entry.method === 0) return new Uint8Array(slice);
  if (entry.method === 8) return inflateRaw(slice);
  return null;
}

function unescapeXml(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\s+/g, " ")
    .trim();
}

function parseAttr(tag: string, name: string): string {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i");
  const m = re.exec(tag);
  return m ? unescapeXml(m[1] ?? m[2] ?? "") : "";
}

function resolveZipPath(baseFile: string, relHref: string): string {
  const cleanHref = decodeURIComponent(relHref.split("#")[0].split("?")[0]).replace(/^\/+/, "");
  const dirParts = baseFile.includes("/") ? baseFile.split("/").slice(0, -1) : [];
  for (const part of cleanHref.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") dirParts.pop();
    else dirParts.push(part);
  }
  return dirParts.join("/");
}

function inferImageMime(path: string, declared: string): string | null {
  const d = declared.trim().toLowerCase();
  if (d.startsWith("image/") && d !== "image/svg+xml") return d;
  const lower = path.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  return null;
}

/** Parses title, author, and cover image out of an EPUB binary buffer. */
export async function extractEpubMeta(buffer: ArrayBuffer): Promise<EpubMeta | null> {
  const buf = new Uint8Array(buffer);
  const entries = readZipDirectory(buf);
  if (entries.size === 0) return null;

  const decoder = new TextDecoder("utf-8");
  const containerEntry = entries.get("META-INF/container.xml");
  if (!containerEntry) return null;
  const containerBytes = await readZipEntry(buf, containerEntry);
  if (!containerBytes) return null;

  const containerXml = decoder.decode(containerBytes);
  const rootMatch = /<rootfile\b[^>]*>/i.exec(containerXml);
  const opfPath = rootMatch ? parseAttr(rootMatch[0], "full-path") : "";
  if (!opfPath) return null;

  const opfEntry = entries.get(opfPath);
  if (!opfEntry) return null;
  const opfBytes = await readZipEntry(buf, opfEntry);
  if (!opfBytes) return null;

  const opfXml = decoder.decode(opfBytes);

  // Title: first <dc:title>...</dc:title>
  const titleMatch = /<(?:dc:)?title\b[^>]*>([\s\S]*?)<\/(?:dc:)?title>/i.exec(opfXml);
  const title = titleMatch ? unescapeXml(titleMatch[1].replace(/<[^>]+>/g, "")) : "";

  // Author(s): all <dc:creator>...</dc:creator>
  const authors: string[] = [];
  const creatorRe = /<(?:dc:)?creator\b[^>]*>([\s\S]*?)<\/(?:dc:)?creator>/gi;
  let cm: RegExpExecArray | null;
  while ((cm = creatorRe.exec(opfXml)) !== null) {
    const a = unescapeXml(cm[1].replace(/<[^>]+>/g, ""));
    if (a && !authors.includes(a)) authors.push(a);
  }

  // Cover id from EPUB 2 <meta name="cover" content="..."/>
  let metaCoverId = "";
  const metaRe = /<meta\b[^>]*>/gi;
  let mm: RegExpExecArray | null;
  while ((mm = metaRe.exec(opfXml)) !== null) {
    const tag = mm[0];
    if (parseAttr(tag, "name").toLowerCase() === "cover") {
      metaCoverId = parseAttr(tag, "content");
      if (metaCoverId) break;
    }
  }

  // Scan manifest <item .../> tags
  let coverHref = "";
  let coverMime = "";
  let fallbackHref = "";
  let fallbackMime = "";
  const itemRe = /<item\b[^>]*>/gi;
  let im: RegExpExecArray | null;
  while ((im = itemRe.exec(opfXml)) !== null) {
    const tag = im[0];
    const id = parseAttr(tag, "id");
    const href = parseAttr(tag, "href");
    const mediaType = parseAttr(tag, "media-type");
    const props = parseAttr(tag, "properties").toLowerCase().split(/\s+/);
    if (!href) continue;

    if (props.includes("cover-image")) {
      coverHref = href;
      coverMime = mediaType;
      break;
    }
    if (metaCoverId && id === metaCoverId) {
      coverHref = href;
      coverMime = mediaType;
    } else if (
      !fallbackHref &&
      (id.toLowerCase() === "cover" || id.toLowerCase() === "cover-image") &&
      inferImageMime(href, mediaType)
    ) {
      fallbackHref = href;
      fallbackMime = mediaType;
    }
  }

  const chosenHref = coverHref || fallbackHref;
  const chosenMime = coverHref ? coverMime : fallbackMime;
  let cover: EpubCover | null = null;
  if (chosenHref) {
    const resolvedPath = resolveZipPath(opfPath, chosenHref);
    const coverEntry = entries.get(resolvedPath);
    const mime = inferImageMime(resolvedPath, chosenMime);
    if (coverEntry && mime) {
      const coverBytes = await readZipEntry(buf, coverEntry);
      if (coverBytes && coverBytes.byteLength > 0) {
        cover = { bytes: coverBytes, mime };
      }
    }
  }

  return { title, author: authors.join(", "), cover };
}
