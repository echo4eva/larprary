/**
 * Self-contained guest-page scripts injected into Obsidian Web Viewer's
 * `<webview>` to paint persistent colored highlights (`<mark class="hub-hl">`)
 * across arbitrary DOM text nodes and smoothly jump/flash to any highlight.
 */

export interface WebHighlightSpec {
  idx: number;
  text: string;
  /** CSS rgba/rgb background string for the highlight tint, e.g. "rgba(236, 72, 153, 0.28)". */
  bg: string;
  /** Stronger ring/outline tint used when jumping to a highlight. */
  ring: string;
}

/**
 * Parses an `rgb(r, g, b)` or `rgba(r, g, b, a)` or `#rrggbb` color string
 * into translucent highlight background & focus-ring RGBA strings.
 */
export function highlightTintsFromCssColor(
  cssColor: string,
  fallbackRgb: [number, number, number] = [139, 92, 246]
): { bg: string; ring: string } {
  const rgb = parseRgb(cssColor) ?? fallbackRgb;
  const [r, g, b] = rgb;
  return {
    bg: `rgba(${r}, ${g}, ${b}, 0.28)`,
    ring: `rgba(${r}, ${g}, ${b}, 0.82)`,
  };
}

function parseRgb(raw: string): [number, number, number] | null {
  const s = (raw || "").trim();
  const rgbMatch = /^rgba?\(\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)/i.exec(s);
  if (rgbMatch) {
    return [
      Math.max(0, Math.min(255, Math.round(Number(rgbMatch[1])))),
      Math.max(0, Math.min(255, Math.round(Number(rgbMatch[2])))),
      Math.max(0, Math.min(255, Math.round(Number(rgbMatch[3])))),
    ];
  }
  const hexMatch = /^#([0-9a-f]{6})$/i.exec(s);
  if (hexMatch) {
    const n = parseInt(hexMatch[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const shortHex = /^#([0-9a-f]{3})$/i.exec(s);
  if (shortHex) {
    const h = shortHex[1];
    return [
      parseInt(h[0] + h[0], 16),
      parseInt(h[1] + h[1], 16),
      parseInt(h[2] + h[2], 16),
    ];
  }
  return null;
}

/**
 * Builds an idempotent guest-page script that unwraps any previous
 * `mark.hub-hl` highlights and wraps every matching saved quote in
 * `<mark class="hub-hl" data-hub-hl-idx="...">'` across text-node boundaries.
 */
export function buildWebviewHighlightsScript(specs: readonly WebHighlightSpec[]): string {
  return `(() => {
    try {
      const root = document.body;
      if (!root) return 0;

      // 1. Ensure highlight styles exist once.
      const STYLE_ID = "hub-hl-style";
      if (!document.getElementById(STYLE_ID)) {
        const st = document.createElement("style");
        st.id = STYLE_ID;
        st.textContent =
          "mark.hub-hl{background:var(--hub-hl-bg)!important;color:inherit!important;" +
          "border-radius:3px;padding:1px 0;box-decoration-break:clone;-webkit-box-decoration-break:clone;" +
          "transition:box-shadow 180ms ease;}" +
          "mark.hub-hl.is-flash{box-shadow:0 0 0 2px var(--hub-hl-ring)!important;}";
        (document.head || document.documentElement).appendChild(st);
      }

      // 2. Unwrap any previous marks cleanly so re-syncing is 100% idempotent.
      const prevMarks = Array.from(root.querySelectorAll("mark.hub-hl"));
      const touchedParents = new Set();
      for (const m of prevMarks) {
        const p = m.parentNode;
        if (!p) continue;
        while (m.firstChild) p.insertBefore(m.firstChild, m);
        p.removeChild(m);
        touchedParents.add(p);
      }
      for (const p of touchedParents) {
        if (p && typeof p.normalize === "function") p.normalize();
      }

      const items = ${JSON.stringify(specs)};
      if (!items || items.length === 0) return 0;

      const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "SVG"]);

      // Build a normalized-whitespace character index mapping back to DOM Text nodes.
      const buildIndex = () => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
          acceptNode(node) {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
            if (parent.closest("script,style,noscript,textarea,input,svg")) return NodeFilter.FILTER_REJECT;
            if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_SKIP;
            return NodeFilter.FILTER_ACCEPT;
          }
        });
        const chars = [];
        const nodes = [];
        const offsets = [];
        let lastWasSpace = true;
        let cur;
        while ((cur = walker.nextNode())) {
          const val = cur.nodeValue || "";
          for (let i = 0; i < val.length; i++) {
            const ch = val[i];
            if (/\\s/.test(ch)) {
              if (!lastWasSpace) {
                chars.push(" ");
                nodes.push(cur);
                offsets.push(i);
                lastWasSpace = true;
              }
            } else {
              chars.push(ch);
              nodes.push(cur);
              offsets.push(i);
              lastWasSpace = false;
            }
          }
          if (!lastWasSpace) {
            chars.push(" ");
            nodes.push(cur);
            offsets.push(val.length);
            lastWasSpace = true;
          }
        }
        return { text: chars.join(""), nodes, offsets };
      };

      let painted = 0;
      for (const item of items) {
        const needle = (item.text || "").replace(/\\s+/g, " ").trim();
        if (!needle || needle.length < 2) continue;

        const idx = buildIndex();
        let start = idx.text.indexOf(needle);
        if (start === -1) {
          start = idx.text.toLowerCase().indexOf(needle.toLowerCase());
        }
        if (start === -1 && needle.length > 64) {
          const shortNeedle = needle.slice(0, 64);
          start = idx.text.toLowerCase().indexOf(shortNeedle.toLowerCase());
          if (start !== -1) {
            // Fall back to highlighting the matched prefix if the site split the tail.
            const end = Math.min(idx.text.length, start + shortNeedle.length);
            if (wrapRange(idx, start, end, item)) painted++;
            continue;
          }
        }
        if (start === -1) continue;
        const end = start + needle.length;
        if (wrapRange(idx, start, end, item)) painted++;
      }

      function wrapRange(idx, start, end, item) {
        // Group consecutive character indices by DOM Text node.
        const segs = [];
        for (let i = start; i < end && i < idx.nodes.length; i++) {
          const node = idx.nodes[i];
          const off = idx.offsets[i];
          if (!node || !node.parentNode) continue;
          const maxOff = (node.nodeValue || "").length;
          if (off >= maxOff) continue;
          const prev = segs[segs.length - 1];
          if (prev && prev.node === node) {
            prev.end = Math.max(prev.end, off + 1);
          } else {
            segs.push({ node, start: off, end: off + 1 });
          }
        }
        if (segs.length === 0) return false;
        // Wrap from last segment to first so earlier splits don't invalidate offsets.
        for (let s = segs.length - 1; s >= 0; s--) {
          const seg = segs[s];
          const node = seg.node;
          if (!node.parentNode) continue;
          const len = (node.nodeValue || "").length;
          const a = Math.max(0, Math.min(len, seg.start));
          const b = Math.max(a, Math.min(len, seg.end));
          if (b <= a) continue;
          let target = node;
          if (a > 0) target = target.splitText(a);
          if (b - a < (target.nodeValue || "").length) target.splitText(b - a);
          const mark = document.createElement("mark");
          mark.className = "hub-hl";
          mark.setAttribute("data-hub-hl-idx", String(item.idx));
          mark.style.setProperty("--hub-hl-bg", item.bg);
          mark.style.setProperty("--hub-hl-ring", item.ring);
          target.parentNode.insertBefore(mark, target);
          mark.appendChild(target);
        }
        return true;
      }

      return painted;
    } catch {
      return 0;
    }
  })()`;
}

/**
 * Scrolls smoothly to the painted `<mark class="hub-hl" data-hub-hl-idx="...">`
 * and briefly pulses its ring, falling back to `window.find` if not painted.
 */
export function buildWebviewJumpHighlightScript(idx: number, snippet: string): string {
  return `(() => {
    try {
      const marks = Array.from(document.querySelectorAll('mark.hub-hl[data-hub-hl-idx="${idx}"]'));
      if (marks.length > 0) {
        marks[0].scrollIntoView({ behavior: "smooth", block: "center" });
        for (const m of marks) m.classList.add("is-flash");
        window.setTimeout(() => {
          for (const m of marks) m.classList.remove("is-flash");
        }, 950);
        return true;
      }
      const needle = ${JSON.stringify(snippet)};
      if (typeof window.find !== "function" || !needle) return false;
      window.getSelection()?.removeAllRanges();
      let found = window.find(needle, false, false, true, false, false, false);
      if (!found && needle.length > 36) {
        found = window.find(needle.slice(0, 36), false, false, true, false, false, false);
      }
      if (!found) return false;
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const el = sel.getRangeAt(0).startContainer.parentElement;
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return true;
    } catch {
      return false;
    }
  })()`;
}
