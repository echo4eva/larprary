/* A tile a quarter showing is enough to be worth playing: by the time it is
   half on screen it should already be running, not just starting. */
const MIN_RATIO = 0.25;

/* How far beyond the viewport the observer reaches, as a share of its own
   height. This buys preload, not playback: a video half a screen out starts
   fetching so it is ready by the time it arrives. */
const PRELOAD_MARGIN = "50% 0px";

export interface Edges {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * The share of an element's area lying inside the root, from 0 to 1.
 *
 * IntersectionObserver reports its ratio against the *expanded* root, so once
 * a rootMargin is in play a tile a screen below the fold reports 1.0. That is
 * the right answer for preloading and the wrong one for playback, so play
 * eligibility is measured here against the true viewport instead.
 */
export function visibleRatio(rect: Edges, root: Edges): number {
  const area = (rect.bottom - rect.top) * (rect.right - rect.left);
  if (!(area > 0)) return 0;

  const height = Math.min(rect.bottom, root.bottom) - Math.max(rect.top, root.top);
  const width = Math.min(rect.right, root.right) - Math.max(rect.left, root.left);
  if (height <= 0 || width <= 0) return 0;

  return (height * width) / area;
}

export interface PlaybackCandidate {
  id: string;
  centerDistance: number;
  ratio: number;
  /** Going already, where stopping and starting again would be seen: it goes on while any of it shows. */
  held?: boolean;
}

/**
 * Everything sufficiently visible plays, nearest the centre of the viewport
 * first. If a video is in frame it should be moving, so max is unbounded by
 * default; it stays a parameter because the ordering is what decides who
 * survives should a cap ever be wanted back.
 */
export function choosePlaying(candidates: PlaybackCandidate[], max: number): string[] {
  return [...candidates]
    .filter((c) => c.ratio >= MIN_RATIO || (c.held && c.ratio > 0))
    .sort((a, b) => a.centerDistance - b.centerDistance)
    .slice(0, Math.max(0, max))
    .map((c) => c.id);
}

export type VisibilityAction = "pause" | "resume" | "none";

export interface VisibilityState {
  hidden: boolean;
  playing: boolean;
  /** True when this code paused it, as opposed to the viewer having done so. */
  suspended: boolean;
}

/**
 * What to do with a lone video when the window comes and goes.
 *
 * The wall's own videos are governed by what is on screen, so they need no
 * memory; the detail view's single video does, because it must come back
 * exactly as it was left. Resuming only what was suspended here is the whole
 * point: a video the viewer paused deliberately has to stay paused.
 */
export function visibilityAction({ hidden, playing, suspended }: VisibilityState): VisibilityAction {
  if (hidden) return playing ? "pause" : "none";
  return suspended ? "resume" : "none";
}

/**
 * Whether stopping this video should put its cover back.
 *
 * A `<video>` shows its poster only until playback first starts. After that
 * the element holds whatever frame it is on, and `pause()` does not undo
 * that — the poster is governed by an internal flag the spec raises on
 * `load()` and lowers when play begins. So the only way back to the cover is
 * to load the element again.
 *
 * Which is expensive to get wrong, because apply() calls stop() on every
 * element that is not playing, on every frame of a scroll. Hence three
 * conditions rather than one:
 *
 * - it has played, or there is no frame covering the poster to clear;
 * - it has a source, or load() would run the selection algorithm over
 *   nothing;
 * - it has a poster, and this is the one that bites — reloading a video with
 *   no poster raises the flag over nothing at all and leaves the tile blank,
 *   which is worse than the last frame it was showing.
 */
export function showsPosterAgain(video: {
  poster: string;
  hasSource: boolean;
  played: boolean;
}): boolean {
  return video.played && video.hasSource && video.poster !== "";
}

/* How often a video that should be moving and is not is started again before
   it is left for the next touch. */
const MAX_RETRIES = 5;

/* A video that ran this long, in milliseconds, was let play: a pause after it
   is a new one, not the last refusal again. */
const SETTLED_MS = 2000;

/**
 * How long to wait before starting a video again, in milliseconds, or null
 * once it has been tried enough.
 *
 * The system may refuse a video or pause it for a moment, as a phone does
 * while an app is opening or coming back. It may also mean it, in Low Power
 * Mode, and asking for ever would only spend the battery it is saving.
 */
export function retryDelay(tries: number): number | null {
  return tries < MAX_RETRIES ? 300 * 2 ** tries : null;
}

/* On touch: how often a scroll is followed, in milliseconds, and how far it
   may have come since for a video to be started in the middle of it. */
const FOLLOW_MS = 100;
const FLING_PX = 160;

/* On touch: the most that move at once. A phone or tablet has only so many
   video decoders to share, and past them none of the new ones start. */
const TOUCH_MAX = 12;

/* On touch: how many of those about to come into view are fetched ahead, out
   of what the ones in view leave of TOUCH_MAX. */
const AHEAD = 4;

/* A video that says it plays and stands still is stuck after this long: soon
   once it has a frame to go on to, later while it may still be loading. */
const STALLED_MS = 700;
const LOADING_MS = 2500;

/** What a video was seen doing, and since when. */
export interface Progress {
  time: number;
  since: number;
}

/** Follows a playing video's clock: what to remember, and whether it is stuck. */
export function followProgress(
  seen: Progress | undefined,
  time: number,
  loaded: boolean,
  now: number
): { seen: Progress; stuck: boolean } {
  if (!seen || seen.time !== time) return { seen: { time, since: now }, stuck: false };
  return { seen, stuck: now - seen.since >= (loaded ? STALLED_MS : LOADING_MS) };
}

type Playable = HTMLVideoElement | HTMLImageElement;

/**
 * Drives autoplay for video tiles and animated GIF tiles from one observer.
 *
 * Reduce Motion is not asked here. Windows reports it whenever its animation
 * effects are off, and a wall told to play its videos stood still there with
 * nothing to say why. Playing in view is only ever on because someone chose
 * it, and the pointer resting on a card is a request of its own.
 *
 * A GIF in an img tag cannot be paused, so stopping it means swapping the
 * src back to its still thumbnail; playing it means swapping in the
 * original. Video uses preload="none" until it nears the viewport.
 *
 * On touch a video holds its file only while it plays or is about to. One
 * that keeps it keeps a decoder too, and scrolled past enough of them a phone or tablet
 * has none left: the next says it is playing and never shows a frame.
 */
export class PlaybackController {
  private observer: IntersectionObserver | null = null;
  private ratios = new Map<Playable, number>();
  private enabled: boolean;
  private frame = 0;
  /**
   * What the pointer is over. A set, because a folder card holds several
   * covers and hovering the card should move all of them, as one tile's
   * single cover moves when it is hovered.
   */
  private hovered = new Set<Playable>();
  /** Videos that should be moving, whether or not the system lets them. */
  private wanted = new Set<HTMLVideoElement>();
  /** How often each has been started again since anyone last touched the app. */
  private tries = new Map<HTMLVideoElement, number>();
  private startedAt = new Map<HTMLVideoElement, number>();
  private progress = new Map<HTMLVideoElement, Progress>();
  private watch = 0;
  private followTimer = 0;
  private followedTop = 0;
  private timers = new Set<number>();
  /** The document listened to, since the wall may move to another window. */
  private readonly doc: Document;

  constructor(
    private root: HTMLElement,
    enabled: boolean,
    private touch = false
  ) {
    this.enabled = enabled;

    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const element = entry.target as Playable;
          this.ratios.set(element, entry.intersectionRatio);
          if (entry.intersectionRatio > 0 && element instanceof HTMLVideoElement && !this.waitsForPlay(element)) {
            if (element.preload === "none") element.preload = "metadata";
            const pending = element.dataset.src;
            if (pending && !element.src) element.src = pending;
          }
        }
        this.follow();
      },
      { root, rootMargin: PRELOAD_MARGIN, threshold: [0, 0.25, 0.5, 0.75, 1] }
    );

    this.doc = this.root.doc;
    this.doc.addEventListener("visibilitychange", this.onVisibility);
    // Captured, since neither the end of a tap nor a video's own pause
    // reliably reaches the wall otherwise.
    this.doc.addEventListener("pointerup", this.onGesture, true);
    this.doc.addEventListener("click", this.onGesture, true);
    this.root.addEventListener("pause", this.onPause, true);
    this.root.addEventListener("timeupdate", this.onTime, true);
  }

  private onTime = (event: Event): void => {
    const video = event.target as HTMLVideoElement;
    if (video.currentTime > 0 && this.wanted.has(video)) this.show(video);
  };

  /** Lays a video over its picture once it has a frame to show. */
  private show(video: HTMLVideoElement): void {
    if (!video.dataset.still || video.hasClass("is-showing")) return;
    video.addClass("is-showing");
    // The next may be fetched now that this one is going.
    this.follow();
  }

  private onVisibility = (): void => {
    if (this.doc.hidden) {
      this.stopAll();
      return;
    }
    this.tries.clear();
    this.schedule();
  };

  /**
   * Starts what the system would not. A phone may allow a video only from a
   * touch, so this plays here and now, not on the next frame.
   */
  private onGesture = (): void => {
    this.tries.clear();
    for (const video of this.wanted) if (video.paused) this.play(video);
  };

  /** A pause nobody here asked for: stop() takes a video out of wanted first. */
  private onPause = (event: Event): void => {
    const video = event.target as HTMLVideoElement;
    if (!this.wanted.has(video)) return;
    if (performance.now() - (this.startedAt.get(video) ?? Infinity) > SETTLED_MS) this.tries.delete(video);
    this.playLater(video);
  };

  private playLater(video: HTMLVideoElement): void {
    const tries = this.tries.get(video) ?? 0;
    const delay = retryDelay(tries);
    if (delay === null) return;
    this.tries.set(video, tries + 1);
    const timer = window.setTimeout(() => {
      this.timers.delete(timer);
      if (!this.wanted.has(video) || !video.isConnected) return;
      if (video.error) this.startOver(video);
      else if (video.paused) this.play(video);
    }, delay);
    this.timers.add(timer);
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.enabled) {
      this.schedule();
      return;
    }
    this.stopAll();
    // stopAll has just stopped the card under the pointer along with the rest.
    // Turning autoplay off while hovering something should leave that one
    // playing, or the setting would appear to take a card away rather than
    // stop the wall running by itself.
    this.playHovered();
  }

  /**
   * The card the pointer is over, played even when autoplay is off.
   *
   * With autoplay on this decides nothing: everything in frame is already
   * playing and apply() owns it. With autoplay off it is the only way a video
   * moves at all, which is the point of it. The setting is a request that the
   * wall not run by itself, not a refusal to ever show you a video.
   */
  hover(element: Playable | Playable[] | null): void {
    const next = new Set<Playable>(
      element === null ? [] : Array.isArray(element) ? element : [element]
    );
    if (next.size === this.hovered.size && [...next].every((e) => this.hovered.has(e))) return;
    const previous = this.hovered;
    this.hovered = next;

    if (this.enabled) return;
    for (const element of previous) if (!next.has(element)) this.stop(element);
    this.playHovered();
  }

  private playHovered(): void {
    // From the beginning, every time. Pausing where it stopped and carrying
    // on from there is what a player does, and this is not a player: the
    // pointer arriving is a request to see the clip, and a clip that resumes
    // three seconds in has answered a question nobody asked. It also made the
    // wall feel stateful — the same card behaved differently depending on how
    // long you had hovered it an hour ago.
    for (const element of this.hovered) this.play(element, true);
  }

  /**
   * Brings one element in line with the wall after its file was swapped in
   * place. A swap paints a GIF on its still, which is right on a wall whose
   * autoplay is off, unless the pointer is on it; with autoplay on, apply()
   * decides, or the GIF would stand still until the next scroll.
   */
  settle(element: Playable): void {
    if (!this.ratios.has(element)) return;
    if (this.enabled) {
      this.schedule();
      return;
    }
    if (this.hovered.has(element)) this.play(element);
    else this.stop(element);
  }

  /**
   * The wall moved under its cards. The observer alone cannot say so: it
   * reports a card coming near the screen, not the one already near it that
   * then comes into view.
   */
  follow(): void {
    if (!this.enabled) return;
    if (!this.touch) {
      this.schedule();
      return;
    }
    if (this.followTimer) return;
    this.followTimer = window.setTimeout(() => {
      this.followTimer = 0;
      this.schedule();
    }, FOLLOW_MS);
  }

  /** On touch a video is fetched to be played, unless its file is what sizes or draws its card. */
  private waitsForPlay(video: HTMLVideoElement): boolean {
    return this.touch && Boolean(video.dataset.still) && Boolean(video.dataset.src) && !video.dataset.sizing;
  }

  /** Lets go of a video's file, and its decoder with it. The card shows its picture. */
  private unload(video: HTMLVideoElement): void {
    if (!video.hasAttribute("src")) return;
    video.removeClass("is-showing");
    video.removeAttribute("src");
    video.load();
  }

  /** On touch: out of view and coming back or coming soon, it waits with its file at hand. */
  private standBy(video: HTMLVideoElement): void {
    this.letGo(video);
    if (!video.paused) video.pause();
    if (video.hasAttribute("src")) return;
    video.preload = "auto";
    video.src = video.dataset.src ?? "";
  }

  /** Playing again would go on from where it is stuck, so its file is read afresh. */
  private startOver(video: HTMLVideoElement): void {
    if (this.waitsForPlay(video)) this.unload(video);
    else video.load();
    this.play(video);
  }

  /** Starts again whatever says it plays and stands still. */
  private checkProgress = (): void => {
    if (this.wanted.size === 0) {
      window.clearInterval(this.watch);
      this.watch = 0;
      return;
    }
    const now = performance.now();
    for (const video of this.wanted) {
      if (video.paused) continue;
      const { seen, stuck } = followProgress(this.progress.get(video), video.currentTime, video.readyState >= 3, now);
      this.progress.set(video, seen);
      if (!stuck) continue;
      this.progress.delete(video);
      const tries = this.tries.get(video) ?? 0;
      if (tries >= MAX_RETRIES) continue;
      this.tries.set(video, tries + 1);
      this.startOver(video);
    }
  };

  observe(element: Playable): void {
    if (this.ratios.has(element)) return;
    this.ratios.set(element, 0);
    this.observer?.observe(element);
  }

  forget(element: Playable): void {
    this.observer?.unobserve(element);
    this.ratios.delete(element);
    this.hovered.delete(element);
    this.stop(element);
  }

  /** Drops elements that are no longer in the document, after recycling. */
  prune(): void {
    for (const element of [...this.ratios.keys()]) {
      if (!element.isConnected) {
        this.observer?.unobserve(element);
        this.ratios.delete(element);
        if (element instanceof HTMLVideoElement) {
          this.letGo(element);
          this.startedAt.delete(element);
          if (this.touch) this.unload(element);
        }
        // Tiles are pooled, so the element the pointer was over can be taken
        // out from under it by a repaint rather than by the pointer leaving.
        this.hovered.delete(element);
      }
    }
  }

  /** No longer wanted: whatever it was refused or stuck on starts from nothing next time. */
  private letGo(video: HTMLVideoElement): void {
    this.wanted.delete(video);
    this.tries.delete(video);
    this.progress.delete(video);
  }

  private play(element: Playable, fromStart = false): void {
    if (element instanceof HTMLVideoElement) {
      // Guarded: rewinding a video that is already at the start makes the
      // browser reload the first frame, which shows as a flicker on a wall
      // where apply() runs on every scroll.
      if (fromStart && element.currentTime > 0) element.currentTime = 0;
      this.wanted.add(element);
      if (!this.watch) this.watch = window.setInterval(this.checkProgress, 350);
      // In view before the observer had its say: a jump down the wall.
      if (!element.src && element.dataset.src) element.src = element.dataset.src;
      if (element.paused) {
        void element.play().then(
          () => {
            this.startedAt.set(element, performance.now());
            if (!element.dataset.still || !("requestVideoFrameCallback" in element)) return;
            element.requestVideoFrameCallback(() => {
              if (this.wanted.has(element) && element.hasAttribute("src")) this.show(element);
            });
          },
          () => {
            if (this.wanted.has(element)) this.playLater(element);
          }
        );
      }
      // Recorded rather than inferred from currentTime, which is 0 both
      // before a clip starts and a frame after it does. This is the spec's
      // own show-poster flag, kept where we can read it.
      element.dataset.played = "1";
      return;
    }
    const original = element.dataset.animatedSrc;
    if (original && element.src !== original) element.src = original;
  }

  private stop(element: Playable): void {
    if (element instanceof HTMLVideoElement) {
      this.letGo(element);
      if (!element.paused) element.pause();
      if (this.waitsForPlay(element)) {
        delete element.dataset.played;
        this.unload(element);
        return;
      }
      if (
        showsPosterAgain({
          poster: element.poster,
          hasSource: Boolean(element.src),
          played: Boolean(element.dataset.played),
        })
      ) {
        // Cleared first, so this is a transition rather than something that
        // runs again on every frame apply() spends deciding this element is
        // still not playing.
        delete element.dataset.played;
        // Stop, not pause: back to nought and back to the cover, which for a
        // card whose cover was chosen by hand is the whole point of having
        // chosen one.
        element.load();
      }
      return;
    }
    const still = element.dataset.stillSrc;
    if (still && element.src !== still) element.src = still;
  }

  private stopAll(): void {
    for (const element of this.ratios.keys()) this.stop(element);
  }

  private schedule(): void {
    if (this.frame) return;
    this.frame = window.requestAnimationFrame(() => {
      this.frame = 0;
      this.apply();
    });
  }

  private apply(): void {
    if (!this.enabled) return;

    const rootRect = this.root.getBoundingClientRect();
    const rootCenter = rootRect.top + rootRect.height / 2;
    const elements = [...this.ratios.keys()];

    const candidates = elements.map((element, index) => {
      const rect = element.getBoundingClientRect();
      return {
        id: String(index),
        centerDistance: Math.abs(rect.top + rect.height / 2 - rootCenter),
        ratio: visibleRatio(rect, rootRect),
        held: this.touch && element instanceof HTMLVideoElement && this.wanted.has(element),
      };
    });

    const playing = new Set(choosePlaying(candidates, this.touch ? TOUCH_MAX : Number.POSITIVE_INFINITY));
    const top = this.root.scrollTop;
    const flung = this.touch && Math.abs(top - this.followedTop) > FLING_PX;
    this.followedTop = top;
    const ahead = this.touch ? this.ahead(elements, candidates, playing, rootRect.height, flung) : new Set<HTMLVideoElement>();
    // Those leaving first, so what they held is free for those arriving.
    elements.forEach((element, index) => {
      if (!playing.has(String(index)) && !(element instanceof HTMLVideoElement && ahead.has(element))) this.stop(element);
    });
    if (flung) {
      this.follow();
      return;
    }
    elements.forEach((element, index) => {
      if (playing.has(String(index))) this.play(element);
    });
    for (const video of ahead) this.standBy(video);
  }

  /**
   * On touch: the videos just out of view that may have their files at hand.
   * New ones only once everything in view is going, which comes first.
   */
  private ahead(
    elements: readonly Playable[],
    candidates: readonly PlaybackCandidate[],
    playing: ReadonlySet<string>,
    reach: number,
    flung: boolean
  ): Set<HTMLVideoElement> {
    const settled =
      !flung &&
      elements.every(
        (element, index) =>
          !playing.has(String(index)) || !(element instanceof HTMLVideoElement) || (!element.paused && element.readyState >= 3)
      );
    const near = candidates
      .filter((c) => !playing.has(c.id) && c.centerDistance <= reach)
      .sort((a, b) => a.centerDistance - b.centerDistance)
      .map((c) => elements[Number(c.id)])
      .filter(
        (element): element is HTMLVideoElement =>
          element instanceof HTMLVideoElement && this.waitsForPlay(element) && (settled || element.hasAttribute("src"))
      );
    return new Set(near.slice(0, Math.max(0, Math.min(AHEAD, TOUCH_MAX - playing.size))));
  }

  /** What each video on the wall is doing, for Copy diagnostics. */
  report(): string[] {
    const root = this.root.getBoundingClientRect();
    const lines = [`videos play ${this.enabled ? "in view" : "on hover"}, document ${this.doc.hidden ? "hidden" : "visible"}`];
    for (const element of this.ratios.keys()) {
      if (!(element instanceof HTMLVideoElement)) continue;
      const file = decodeURIComponent((element.src || element.dataset.src || "").split(/[?#]/)[0].split("/").pop() ?? "");
      const shown = Math.round(visibleRatio(element.getBoundingClientRect(), root) * 100);
      const failed = element.error ? `, error ${element.error.code} ${element.error.message}` : "";
      lines.push(
        `video ${file}: ${shown}% in view, ${element.paused ? "paused" : "playing"}, thumbnail ${element.dataset.still || element.poster ? "yes" : "no"}, ready ${element.readyState}, tried again ${this.tries.get(element) ?? 0}${failed}`
      );
    }
    return lines;
  }

  destroy(): void {
    this.doc.removeEventListener("visibilitychange", this.onVisibility);
    this.doc.removeEventListener("pointerup", this.onGesture, true);
    this.doc.removeEventListener("click", this.onGesture, true);
    this.root.removeEventListener("pause", this.onPause, true);
    this.root.removeEventListener("timeupdate", this.onTime, true);
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers.clear();
    this.wanted.clear();
    this.tries.clear();
    this.startedAt.clear();
    this.progress.clear();
    window.clearInterval(this.watch);
    window.clearTimeout(this.followTimer);
    if (this.frame) window.cancelAnimationFrame(this.frame);
    this.observer?.disconnect();
    this.observer = null;
    this.ratios.clear();
    this.hovered.clear();
  }
}
