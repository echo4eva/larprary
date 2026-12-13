import { domainOf } from "./scan";

/**
 * Interactive web apps where Mozilla Readability Reader Mode hurts more than helps.
 * Regular blogs, personal websites, docs, and news articles auto-enable Reader Mode.
 */
const READER_MODE_SKIP_HOSTS = new Set([
  "youtube.com",
  "youtu.be",
  "vimeo.com",
  "twitch.tv",
  "x.com",
  "twitter.com",
  "instagram.com",
  "threads.net",
  "bsky.app",
  "github.com",
  "gitlab.com",
  "figma.com",
  "penpot.app",
  "are.na",
  "pinterest.com",
  "reddit.com",
  "news.ycombinator.com",
  "docs.google.com",
  "notion.so",
]);

/** True when a URL is likely a readable article/blog suitable for auto Reader Mode. */
export function shouldAutoReaderMode(url: string): boolean {
  const host = domainOf(url);
  if (!host) return false;
  if (READER_MODE_SKIP_HOSTS.has(host)) return false;
  for (const skip of READER_MODE_SKIP_HOSTS) {
    if (host.endsWith(`.${skip}`)) return false;
  }
  return true;
}

/**
 * Computes reading completion fraction (0..1) strictly across the detected
 * main article content bounds [contentTop, contentTop + contentHeight],
 * ignoring site headers above and comment sections/footers below.
 */
export function computeContentFraction(
  scrollY: number,
  viewportHeight: number,
  contentTop: number,
  contentHeight: number
): number {
  if (!Number.isFinite(contentHeight) || contentHeight <= 0 || viewportHeight <= 0) {
    return 0;
  }
  const contentBottom = contentTop + contentHeight;
  const viewportBottom = scrollY + viewportHeight;

  // Short article that fits completely in one screen: count as read once scrolled or viewed.
  if (contentHeight <= viewportHeight * 1.05) {
    return scrollY > 10 ? 1 : 0;
  }

  // Still at the very top (or above the article hero/header).
  if (scrollY <= Math.max(0, contentTop) + 12) {
    return 0;
  }

  // Bottom of the article content has entered the viewport -> 100% done,
  // even when 2,000px of comments/footer remain below.
  if (viewportBottom >= contentBottom - 36) {
    return 1;
  }

  const startScroll = Math.max(0, contentTop);
  const endScroll = Math.max(startScroll + 1, contentBottom - viewportHeight);
  const raw = (scrollY - startScroll) / (endScroll - startScroll);
  return Math.max(0, Math.min(1, raw));
}

/**
 * Self-contained guest-page script evaluated inside Obsidian's Web Viewer `<webview>`.
 * Locates the true main article container (ignoring nav, header, footer, aside,
 * comments, and related-post blocks) and reports accurate content scroll progress.
 */
export const WEBVIEW_CONTENT_PROGRESS_SCRIPT = `(() => {
  try {
    const IGNORE_SEL = 'nav, header, footer, aside, [role="navigation"], [role="banner"], [role="contentinfo"], [role="complementary"], #comments, .comments, .comment-section, .related, .related-posts, .sidebar, .toc';
    const isIgnored = (el) => {
      if (!el || el.nodeType !== 1) return true;
      const cls = ((el.className && typeof el.className === 'string' ? el.className : '') + ' ' + (el.id || '')).toLowerCase();
      if (/\\b(comment|comments|disqus|footer|navbar|sidebar|related|recommend|newsletter|share-bar)\\b/.test(cls)) return true;
      return false;
    };

    const rectOf = (el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top + window.scrollY, bottom: r.bottom + window.scrollY, height: r.height };
    };

    const scoreEl = (el) => {
      if (!el || isIgnored(el)) return 0;
      const r = el.getBoundingClientRect();
      if (r.width < 220 || r.height < 140) return 0;
      const ps = el.querySelectorAll('p, li, pre, blockquote');
      let textLen = 0;
      let linkLen = 0;
      for (const p of ps) {
        if (p.closest(IGNORE_SEL)) continue;
        const t = (p.innerText || '').trim().length;
        if (t < 25) continue;
        textLen += t;
        for (const a of p.querySelectorAll('a')) linkLen += (a.innerText || '').trim().length;
      }
      if (textLen < 120) return 0;
      const linkRatio = linkLen / Math.max(1, textLen);
      return textLen * Math.max(0.15, 1 - linkRatio);
    };

    // 1. Prefer semantic article/main containers first.
    let best = null;
    let bestScore = 0;
    const semantic = document.querySelectorAll('article, main, [role="main"], .post-content, .article-content, .entry-content, .prose');
    for (const el of semantic) {
      const s = scoreEl(el);
      if (s > bestScore) { bestScore = s; best = el; }
    }

    // 2. Fallback: score visible block containers by prose density.
    if (!best) {
      const blocks = document.querySelectorAll('section, div');
      for (const el of blocks) {
        if (el.children.length > 60) continue;
        const s = scoreEl(el);
        if (s > bestScore) { bestScore = s; best = el; }
      }
    }

    let contentTop = 0;
    let contentBottom = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0);

    if (best) {
      const br = rectOf(best);
      contentTop = Math.max(0, br.top);
      contentBottom = br.bottom;

      // Trim trailing comments/footer/related blocks nested inside the article container.
      const trailing = best.querySelectorAll(IGNORE_SEL);
      for (const t of trailing) {
        const tr = rectOf(t);
        if (tr.height > 80 && tr.top > contentTop + (br.height * 0.45) && tr.bottom >= contentBottom - 120) {
          contentBottom = Math.min(contentBottom, tr.top);
        }
      }
    }

    const contentHeight = Math.max(1, contentBottom - contentTop);
    const vh = window.innerHeight || 1;
    const sy = window.scrollY || document.documentElement.scrollTop || 0;

    return {
      url: window.location.href || '',
      scrollY: sy,
      viewportHeight: vh,
      contentTop,
      contentHeight,
      foundArticle: Boolean(best),
    };
  } catch (e) {
    return null;
  }
})()`;

/** Builds a guest-page script to restore scroll position to a saved fraction inside the article. */
export function buildWebviewRestoreScript(fraction: number): string {
  const clamped = Math.max(0, Math.min(0.98, fraction));
  return `(() => {
    try {
      const target = document.querySelector('article, main, [role="main"], .post-content, .article-content, .entry-content, .prose');
      const vh = window.innerHeight || 800;
      let top = 0;
      let height = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0);
      if (target) {
        const r = target.getBoundingClientRect();
        if (r.height > vh) {
          top = Math.max(0, r.top + window.scrollY);
          height = r.height;
        }
      }
      const span = Math.max(0, height - vh);
      if (span > 40) {
        window.scrollTo({ top: Math.round(top + span * ${clamped}), behavior: 'instant' });
      }
    } catch {}
  })()`;
}
