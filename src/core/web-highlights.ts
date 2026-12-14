/**
 * Self-contained guest-page scripts injected into Obsidian Web Viewer's
 * `<webview>` to:
 * 1. Paint persistent colored highlights (`<mark class="hub-hl">`) across
 *    arbitrary DOM text nodes.
 * 2. Show a Readest-style Shadow-DOM floating selection popup right over mouse
 *    text selections (Highlight, Note, 8 color dots, Copy).
 * 3. Show an inline popover when clicking any existing `<mark class="hub-hl">`
 *    on the page (recolor, edit note in place, copy, remove).
 * 4. Smoothly jump to and flash any saved highlight.
 *
 * Host <-> guest communication uses Electron's built-in `<webview>`
 * `console-message` channel prefixed with `WEB_HIGHLIGHT_MSG_PREFIX`.
 */

import type { QuoteColor } from "./quotes";

export const WEB_HIGHLIGHT_MSG_PREFIX = "__HUB_HL_MSG__";

export interface WebHighlightSpec {
  idx: number;
  text: string;
  color: QuoteColor;
  note: string;
  /** CSS rgba/rgb background string for the highlight tint, e.g. "rgba(236, 72, 153, 0.28)". */
  bg: string;
  /** Stronger ring/outline tint used when jumping to a highlight. */
  ring: string;
}

export interface WebHighlightColorChoice {
  id: QuoteColor;
  label: string;
  swatch: string;
}

export interface WebHighlightTheme {
  bg: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  onAccent: string;
  danger: string;
}

export type WebHighlightMessage =
  | { type: "highlight"; text: string; color: QuoteColor; note?: string }
  | { type: "update"; idx: number; color?: QuoteColor; note?: string }
  | { type: "remove"; idx: number }
  | { type: "copy"; text: string };

/** Parses a `<webview>` `console-message` string if it carries a highlight action payload. */
export function parseWebHighlightMessage(raw: string): WebHighlightMessage | null {
  if (!raw || !raw.startsWith(WEB_HIGHLIGHT_MSG_PREFIX)) return null;
  try {
    const parsed = JSON.parse(raw.slice(WEB_HIGHLIGHT_MSG_PREFIX.length)) as Partial<WebHighlightMessage>;
    if (!parsed || typeof parsed !== "object" || typeof parsed.type !== "string") return null;
    if (parsed.type === "highlight" && typeof parsed.text === "string" && typeof parsed.color === "string") {
      return {
        type: "highlight",
        text: parsed.text,
        color: parsed.color as QuoteColor,
        note: typeof parsed.note === "string" ? parsed.note : undefined,
      };
    }
    if (parsed.type === "update" && typeof parsed.idx === "number") {
      return {
        type: "update",
        idx: parsed.idx,
        color: typeof parsed.color === "string" ? (parsed.color as QuoteColor) : undefined,
        note: typeof parsed.note === "string" ? parsed.note : undefined,
      };
    }
    if (parsed.type === "remove" && typeof parsed.idx === "number") {
      return { type: "remove", idx: parsed.idx };
    }
    if (parsed.type === "copy" && typeof parsed.text === "string") {
      return { type: "copy", text: parsed.text };
    }
  } catch {
    return null;
  }
  return null;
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
 * Builds an idempotent guest-page script that:
 * - Unwraps any prior `mark.hub-hl` marks and paints every saved quote cleanly.
 * - Installs (or refreshes) the Shadow-DOM floating selection popup and
 *   click-existing-highlight popover when `interactive` is true.
 */
export function buildWebviewHighlightsScript(
  specs: readonly WebHighlightSpec[],
  options?: {
    interactive?: boolean;
    defaultColor?: QuoteColor;
    colors?: readonly WebHighlightColorChoice[];
    theme?: WebHighlightTheme;
  }
): string {
  const interactive = Boolean(options?.interactive);
  const defaultColor = options?.defaultColor ?? "accent";
  const colors = options?.colors ?? [];
  const theme: WebHighlightTheme = options?.theme ?? {
    bg: "#1e1e1e",
    surface: "#2a2a2a",
    border: "rgba(255,255,255,0.14)",
    text: "#e5e5e5",
    muted: "#a3a3a3",
    accent: "#8b5cf6",
    onAccent: "#ffffff",
    danger: "#ef4444",
  };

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
          "cursor:pointer;transition:box-shadow 180ms ease;}" +
          "mark.hub-hl:hover{box-shadow:0 0 0 1px var(--hub-hl-ring);}" +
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
      const PREFIX = ${JSON.stringify(WEB_HIGHLIGHT_MSG_PREFIX)};
      const INTERACTIVE = ${JSON.stringify(interactive)};
      const DEFAULT_COLOR = ${JSON.stringify(defaultColor)};
      const COLORS = ${JSON.stringify(colors)};
      const THEME = ${JSON.stringify(theme)};

      // Store latest state on window so persistent listeners always read fresh quotes/colors.
      window.__HUB_HL_STATE__ = {
        items,
        interactive: INTERACTIVE,
        defaultColor: DEFAULT_COLOR,
        colors: COLORS,
        theme: THEME,
      };

      const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "SVG"]);
      const UI_HOST_ID = "hub-hl-ui-host";

      const buildIndex = () => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
          acceptNode(node) {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
            if (parent.closest("#" + UI_HOST_ID + ",script,style,noscript,textarea,input,svg")) {
              return NodeFilter.FILTER_REJECT;
            }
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

      // 3. Install Shadow-DOM interactive floating selection toolbar + existing-highlight popover once.
      const ensureUI = () => {
        let host = document.getElementById(UI_HOST_ID);
        if (!window.__HUB_HL_STATE__.interactive) {
          if (host) host.remove();
          return;
        }
        if (!host) {
          host = document.createElement("div");
          host.id = UI_HOST_ID;
          host.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;z-index:2147483646;pointer-events:none;";
          document.documentElement.appendChild(host);
          const shadow = host.attachShadow({ mode: "open" });
          const st = document.createElement("style");
          st.id = "hub-pop-style";
          shadow.appendChild(st);
          const wrap = document.createElement("div");
          wrap.id = "hub-pop-wrap";
          shadow.appendChild(wrap);
          host.__shadow = shadow;
        }
        const shadow = host.__shadow || host.shadowRoot;
        if (!shadow) return;
        const st = shadow.getElementById("hub-pop-style");
        const t = window.__HUB_HL_STATE__.theme;
        if (st) {
          st.textContent =
            "*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,sans-serif;}" +
            ".pop{position:fixed;pointer-events:auto;background:" + t.bg + ";color:" + t.text + ";" +
            "--pop-accent:" + t.accent + ";--pop-on-accent:" + t.onAccent + ";" +
            "border:1px solid " + t.border + ";border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,0.28);" +
            "padding:8px;display:flex;flex-direction:column;align-items:stretch;gap:8px;max-width:min(390px,calc(100vw - 16px));}" +
            ".row{display:flex;align-items:center;gap:4px;flex-wrap:nowrap;width:100%;}" +
            ".btn{appearance:none;border:none;background:transparent;color:" + t.text + ";font-size:12px;font-weight:500;" +
            "height:26px;padding:0 8px;border-radius:5px;cursor:pointer;display:inline-flex;align-items:center;gap:5px;white-space:nowrap;flex-shrink:0;}" +
            ".btn:hover{background:" + t.surface + ";}" +
            ".btn.primary{background:var(--pop-accent);color:var(--pop-on-accent);transition:background-color 110ms ease,color 110ms ease;}" +
            ".btn.primary:hover{filter:brightness(1.06);}" +
            ".btn.danger{color:" + t.muted + ";}" +
            ".btn.danger:hover{background:" + t.surface + ";color:" + t.danger + ";}" +
            ".sep{width:1px;height:16px;background:" + t.border + ";margin:0 2px;flex-shrink:0;}" +
            ".dots{display:flex;align-items:center;gap:5px;padding:0 2px;flex-shrink:0;}" +
            ".dot{width:15px;height:15px;border-radius:50%;border:none;padding:0;cursor:pointer;flex-shrink:0;" +
            "box-shadow:inset 0 0 0 1px rgba(0,0,0,0.18);transition:transform 90ms ease;}" +
            ".dot:hover{transform:scale(1.16);}" +
            ".dot.on{box-shadow:0 0 0 2px " + t.bg + ",0 0 0 3.5px " + t.text + ";}" +
            ".note-box{display:flex;flex-direction:column;align-items:stretch;gap:7px;width:100%;margin:0;padding:0;}" +
            ".ta{display:block;width:100%;min-width:100%;max-width:100%;margin:0;min-height:60px;max-height:160px;padding:7px 9px;border-radius:6px;" +
            "border:1px solid " + t.border + ";background:" + t.surface + ";color:" + t.text + ";" +
            "font-size:12.5px;line-height:1.45;resize:none;outline:none;transition:border-color 110ms ease;}" +
            ".ta:focus{border-color:var(--pop-accent);}" +
            ".ta::placeholder{color:" + t.muted + ";}" +
            ".foot{display:flex;align-items:center;justify-content:flex-end;gap:6px;width:100%;margin:0;padding:0;}";
        }

        const HANDLER_VER = 2;
        if (window.__HUB_HL_VER__ === HANDLER_VER) return;
        if (typeof window.__HUB_HL_CLEANUP__ === "function") {
          try { window.__HUB_HL_CLEANUP__(); } catch {}
        }
        window.__HUB_HL_VER__ = HANDLER_VER;
        window.__HUB_HL_BOUND__ = true;

        const contrastText = (colorStr, fallback) => {
          if (!colorStr) return fallback;
          let r, g, b;
          const hex = colorStr.trim().match(/^#([0-9a-f]{6})$/i);
          if (hex) {
            const n = parseInt(hex[1], 16);
            r = (n >> 16) & 255; g = (n >> 8) & 255; b = n & 255;
          } else {
            const rgb = colorStr.match(/rgba?\\(\\s*(\\d+)[,\\s]+(\\d+)[,\\s]+(\\d+)/i);
            if (rgb) { r = Number(rgb[1]); g = Number(rgb[2]); b = Number(rgb[3]); }
          }
          if (r === undefined) return fallback;
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          return lum > 0.62 ? "#111111" : "#ffffff";
        };

        const applyPopAccent = (pop, colorId) => {
          const stObj = window.__HUB_HL_STATE__;
          if (!stObj) return;
          const choice = stObj.colors.find((c) => c.id === colorId);
          const accent = colorId === "accent" || !choice ? stObj.theme.accent : choice.swatch;
          const onAccent =
            colorId === "accent" || !choice
              ? stObj.theme.onAccent
              : contrastText(accent, stObj.theme.onAccent);
          pop.style.setProperty("--pop-accent", accent);
          pop.style.setProperty("--pop-on-accent", onAccent);
        };

        const send = (payload) => {
          console.debug(PREFIX + JSON.stringify(payload));
        };

        const getWrap = () => {
          const h = document.getElementById(UI_HOST_ID);
          const sh = h && (h.__shadow || h.shadowRoot);
          return sh ? sh.getElementById("hub-pop-wrap") : null;
        };

        const hide = () => {
          const w = getWrap();
          if (w) w.innerHTML = "";
        };

        const place = (pop, rect) => {
          const w = getWrap();
          if (!w) return;
          w.innerHTML = "";
          w.appendChild(pop);
          const pr = pop.getBoundingClientRect();
          const pad = 8;
          let left = rect.left + rect.width / 2 - pr.width / 2;
          left = Math.max(pad, Math.min(window.innerWidth - pr.width - pad, left));
          let top = rect.top - pr.height - 8;
          if (top < pad) top = rect.bottom + 8;
          if (top + pr.height > window.innerHeight - pad) {
            top = Math.max(pad, window.innerHeight - pr.height - pad);
          }
          pop.style.left = Math.round(left) + "px";
          pop.style.top = Math.round(top) + "px";
        };

        const showSelectionPopup = (selText, rect) => {
          const state = window.__HUB_HL_STATE__;
          if (!state || !state.interactive) return;
          let chosenColor = state.defaultColor || "accent";

          const pop = document.createElement("div");
          pop.className = "pop";
          applyPopAccent(pop, chosenColor);
          pop.onmousedown = (ev) => {
            if (ev.target && ev.target.tagName !== "TEXTAREA") ev.preventDefault();
          };

          const row = document.createElement("div");
          row.className = "row";

          const hlBtn = document.createElement("button");
          hlBtn.className = "btn primary";
          hlBtn.textContent = "Highlight";
          hlBtn.onclick = (ev) => {
            ev.stopPropagation();
            send({ type: "highlight", text: selText, color: chosenColor });
            window.getSelection()?.removeAllRanges();
            hide();
          };
          row.appendChild(hlBtn);

          const noteBtn = document.createElement("button");
          noteBtn.className = "btn";
          noteBtn.textContent = "Note";
          row.appendChild(noteBtn);

          const sep1 = document.createElement("div");
          sep1.className = "sep";
          row.appendChild(sep1);

          const dots = document.createElement("div");
          dots.className = "dots";
          const dotEls = [];
          for (const c of state.colors) {
            const d = document.createElement("button");
            d.className = "dot" + (c.id === chosenColor ? " on" : "");
            d.style.backgroundColor = c.swatch;
            d.title = "Highlight " + c.label;
            d.onclick = (ev) => {
              ev.stopPropagation();
              chosenColor = c.id;
              state.defaultColor = c.id;
              for (const el of dotEls) el.classList.toggle("on", el === d);
              applyPopAccent(pop, c.id);
              // When the note composer is open, switch color in place without discarding the draft.
              if (pop.querySelector(".note-box")) return;
              send({ type: "highlight", text: selText, color: c.id });
              window.getSelection()?.removeAllRanges();
              hide();
            };
            dotEls.push(d);
            dots.appendChild(d);
          }
          row.appendChild(dots);

          const sep2 = document.createElement("div");
          sep2.className = "sep";
          row.appendChild(sep2);

          const copyBtn = document.createElement("button");
          copyBtn.className = "btn";
          copyBtn.textContent = "Copy";
          copyBtn.onclick = (ev) => {
            ev.stopPropagation();
            send({ type: "copy", text: selText });
            hide();
          };
          row.appendChild(copyBtn);

          pop.appendChild(row);

          noteBtn.onclick = (ev) => {
            ev.stopPropagation();
            if (pop.querySelector(".note-box")) return;
            const box = document.createElement("div");
            box.className = "note-box";
            const ta = document.createElement("textarea");
            ta.className = "ta";
            ta.placeholder = "Add a note for this highlight…";
            box.appendChild(ta);

            const foot = document.createElement("div");
            foot.className = "foot";
            const cancelBtn = document.createElement("button");
            cancelBtn.className = "btn";
            cancelBtn.textContent = "Cancel";
            cancelBtn.onclick = () => hide();

            const saveBtn = document.createElement("button");
            saveBtn.className = "btn primary";
            saveBtn.textContent = "Save highlight";
            const commit = () => {
              send({ type: "highlight", text: selText, color: chosenColor, note: ta.value.trim() });
              window.getSelection()?.removeAllRanges();
              hide();
            };
            saveBtn.onclick = commit;
            ta.onkeydown = (ke) => {
              ke.stopPropagation();
              if (ke.key === "Escape") { ke.preventDefault(); hide(); }
              else if (ke.key === "Enter" && (ke.metaKey || ke.ctrlKey)) { ke.preventDefault(); commit(); }
            };

            foot.appendChild(cancelBtn);
            foot.appendChild(saveBtn);
            box.appendChild(foot);
            pop.appendChild(box);
            // Re-clamp in case opening the note box pushed past bottom/right edge.
            const pr = pop.getBoundingClientRect();
            const pad = 8;
            if (pr.bottom > window.innerHeight - pad) {
              pop.style.top = Math.max(pad, Math.round(rect.top - pr.height - 8)) + "px";
            }
            if (pr.right > window.innerWidth - pad) {
              pop.style.left = Math.max(pad, Math.round(window.innerWidth - pr.width - pad)) + "px";
            }
            ta.focus();
          };

          place(pop, rect);
        };

        const showExistingHighlightPopover = (idx, rect) => {
          const state = window.__HUB_HL_STATE__;
          if (!state || !state.interactive) return;
          const entry = state.items.find((x) => x.idx === idx);
          if (!entry) return;

          let chosenColor = entry.color || "accent";
          const initialNote = entry.note || "";
          const pop = document.createElement("div");
          pop.className = "pop";
          applyPopAccent(pop, chosenColor);
          pop.onmousedown = (ev) => {
            if (ev.target && ev.target.tagName !== "TEXTAREA") ev.preventDefault();
          };

          const row = document.createElement("div");
          row.className = "row";

          let ta = null;
          const dots = document.createElement("div");
          dots.className = "dots";
          const dotEls = [];
          for (const c of state.colors) {
            const d = document.createElement("button");
            d.className = "dot" + (c.id === chosenColor ? " on" : "");
            d.style.backgroundColor = c.swatch;
            d.title = c.label;
            d.onclick = (ev) => {
              ev.stopPropagation();
              chosenColor = c.id;
              for (const el of dotEls) el.classList.toggle("on", el === d);
              applyPopAccent(pop, c.id);
              const sh = document.getElementById(UI_HOST_ID)?.shadowRoot;
              const editing = ta && ((sh && sh.activeElement === ta) || ta.value !== initialNote);
              if (editing) return;
              send({ type: "update", idx, color: c.id });
              hide();
            };
            dotEls.push(d);
            dots.appendChild(d);
          }
          row.appendChild(dots);

          const sep = document.createElement("div");
          sep.className = "sep";
          row.appendChild(sep);

          const copyBtn = document.createElement("button");
          copyBtn.className = "btn";
          copyBtn.textContent = "Copy";
          copyBtn.onclick = (ev) => {
            ev.stopPropagation();
            send({ type: "copy", text: entry.text });
            hide();
          };
          row.appendChild(copyBtn);

          const rmBtn = document.createElement("button");
          rmBtn.className = "btn danger";
          rmBtn.textContent = "Remove";
          rmBtn.onclick = (ev) => {
            ev.stopPropagation();
            send({ type: "remove", idx });
            hide();
          };
          row.appendChild(rmBtn);
          pop.appendChild(row);

          const box = document.createElement("div");
          box.className = "note-box";
          ta = document.createElement("textarea");
          ta.className = "ta";
          ta.placeholder = "Add a note for this highlight…";
          ta.value = initialNote;
          box.appendChild(ta);

          const foot = document.createElement("div");
          foot.className = "foot";
          const saveBtn = document.createElement("button");
          saveBtn.className = "btn primary";
          saveBtn.textContent = "Save note";
          const commitNote = () => {
            send({ type: "update", idx, color: chosenColor, note: ta.value.trim() });
            hide();
          };
          saveBtn.onclick = (ev) => {
            ev.stopPropagation();
            commitNote();
          };
          ta.onkeydown = (ke) => {
            ke.stopPropagation();
            if (ke.key === "Escape") { ke.preventDefault(); hide(); }
            else if (ke.key === "Enter" && (ke.metaKey || ke.ctrlKey)) { ke.preventDefault(); commitNote(); }
          };
          foot.appendChild(saveBtn);
          box.appendChild(foot);
          pop.appendChild(box);

          place(pop, rect);
        };

        let selTimer = 0;
        const inspectSelection = (ev) => {
          const hostEl = document.getElementById(UI_HOST_ID);
          if (hostEl && ev && ev.target && (ev.target === hostEl || hostEl.contains(ev.target))) return;
          window.clearTimeout(selTimer);
          selTimer = window.setTimeout(() => {
            const state = window.__HUB_HL_STATE__;
            if (!state || !state.interactive) return;
            const sel = window.getSelection();
            const text = sel ? sel.toString().replace(/\\s+/g, " ").trim() : "";
            if (!text || !sel || sel.rangeCount === 0 || sel.isCollapsed) return;
            const anchor = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
            if (anchor && anchor.closest && anchor.closest("input,textarea,[contenteditable='true']")) return;
            const range = sel.getRangeAt(0);
            const rect = range.getBoundingClientRect();
            if (!rect || (rect.width === 0 && rect.height === 0)) return;
            showSelectionPopup(text, rect);
          }, 45);
        };

        const onKeyUp = (ev) => {
          if (ev.key === "Escape") { hide(); return; }
          if (ev.shiftKey) inspectSelection(ev);
        };
        const onMouseDown = (ev) => {
          const hostEl = document.getElementById(UI_HOST_ID);
          if (hostEl && (ev.target === hostEl || (ev.composedPath && ev.composedPath().includes(hostEl)))) return;
          hide();
        };
        const onClick = (ev) => {
          const hostEl = document.getElementById(UI_HOST_ID);
          if (hostEl && (ev.target === hostEl || (ev.composedPath && ev.composedPath().includes(hostEl)))) return;
          const sel = window.getSelection();
          if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return;
          const mark = ev.target && ev.target.closest ? ev.target.closest("mark.hub-hl") : null;
          if (!mark) return;
          const rawIdx = mark.getAttribute("data-hub-hl-idx");
          const idx = rawIdx !== null ? Number(rawIdx) : -1;
          if (!Number.isFinite(idx) || idx < 0) return;
          ev.preventDefault();
          ev.stopPropagation();
          showExistingHighlightPopover(idx, mark.getBoundingClientRect());
        };
        const onScroll = () => {
          const w = getWrap();
          if (!w || !w.firstChild) return;
          // Keep open if the user is actively typing inside a note textarea.
          const sh = document.getElementById(UI_HOST_ID)?.shadowRoot;
          if (sh && sh.activeElement && sh.activeElement.tagName === "TEXTAREA") return;
          hide();
        };

        document.addEventListener("mouseup", inspectSelection, true);
        document.addEventListener("keyup", onKeyUp, true);
        document.addEventListener("mousedown", onMouseDown, true);
        document.addEventListener("click", onClick, true);
        window.addEventListener("scroll", onScroll, true);

        window.__HUB_HL_CLEANUP__ = () => {
          document.removeEventListener("mouseup", inspectSelection, true);
          document.removeEventListener("keyup", onKeyUp, true);
          document.removeEventListener("mousedown", onMouseDown, true);
          document.removeEventListener("click", onClick, true);
          window.removeEventListener("scroll", onScroll, true);
        };
      };

      ensureUI();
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
