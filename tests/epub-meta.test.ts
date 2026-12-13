import { describe, expect, it } from "vitest";
import { deflateRawSync } from "zlib";
import { extractEpubMeta } from "../src/core/epub-meta";

/** Minimal valid ZIP builder for testing EPUB extraction without external deps. */
function makeZip(files: Array<{ name: string; data: Uint8Array; deflate?: boolean }>): ArrayBuffer {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const method = f.deflate ? 8 : 0;
    const payload = f.deflate ? new Uint8Array(deflateRawSync(f.data)) : f.data;

    const lfh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, method, true);
    lv.setUint32(18, payload.length, true);
    lv.setUint32(22, f.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lfh.set(nameBytes, 30);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, method, true);
    cv.setUint32(20, payload.length, true);
    cv.setUint32(24, f.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);

    localParts.push(lfh, payload);
    cdParts.push(cd);
    offset += lfh.length + payload.length;
  }

  const cdSize = cdParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + cdSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const part of [...localParts, ...cdParts, eocd]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out.buffer;
}

describe("extractEpubMeta", () => {
  const enc = new TextEncoder();

  it("extracts title, authors, and EPUB 3 cover-image from deflated ZIP entries", async () => {
    const fakeJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
    const zip = makeZip([
      {
        name: "META-INF/container.xml",
        data: enc.encode(
          `<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`
        ),
        deflate: true,
      },
      {
        name: "OEBPS/content.opf",
        data: enc.encode(`
          <package>
            <metadata>
              <dc:title>Designing Data-Intensive &amp; Reliable Systems</dc:title>
              <dc:creator>Martin Kleppmann</dc:creator>
            </metadata>
            <manifest>
              <item id="cov" href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"/>
            </manifest>
          </package>
        `),
        deflate: true,
      },
      {
        name: "OEBPS/images/cover.jpg",
        data: fakeJpg,
        deflate: false,
      },
    ]);

    const meta = await extractEpubMeta(zip);
    expect(meta).not.toBeNull();
    expect(meta?.title).toBe("Designing Data-Intensive & Reliable Systems");
    expect(meta?.author).toBe("Martin Kleppmann");
    expect(meta?.cover?.mime).toBe("image/jpeg");
    expect(Array.from(meta?.cover?.bytes ?? [])).toEqual(Array.from(fakeJpg));
  });

  it("extracts EPUB 2 cover referenced via meta name='cover'", async () => {
    const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 9, 8, 7]);
    const zip = makeZip([
      {
        name: "META-INF/container.xml",
        data: enc.encode(`<container><rootfile full-path="content.opf"/></container>`),
      },
      {
        name: "content.opf",
        data: enc.encode(`
          <package>
            <metadata>
              <dc:title>The Timeless Way of Building</dc:title>
              <dc:creator>Christopher Alexander</dc:creator>
              <meta content="cover-img" name="cover"/>
            </metadata>
            <manifest>
              <item id="cover-img" href="cover.png" media-type="image/png"/>
            </manifest>
          </package>
        `),
      },
      {
        name: "cover.png",
        data: fakePng,
        deflate: true,
      },
    ]);

    const meta = await extractEpubMeta(zip);
    expect(meta?.title).toBe("The Timeless Way of Building");
    expect(meta?.author).toBe("Christopher Alexander");
    expect(meta?.cover?.mime).toBe("image/png");
    expect(Array.from(meta?.cover?.bytes ?? [])).toEqual(Array.from(fakePng));
  });

  it("returns null for non-ZIP buffers", async () => {
    expect(await extractEpubMeta(enc.encode("not a zip").buffer)).toBeNull();
  });
});
