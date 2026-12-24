import { App, Platform, setIcon } from "obsidian";
import { keyIs } from "./core/keys";
import { startsMuted } from "./core/video-sound";
import {
  KEY_ZOOM_STEP,
  pinchCamera,
  pinchFactor,
  pinchMidpoint,
  pinchSpan,
  staleTouches,
  zoomAt,
} from "./core/camera";
import type { PinchStart, Point } from "./core/camera";
import { resourceUrl } from "./convert";
import type { Camera, Size } from "./core/camera";
import { indexOfTile, reelLabel, stepIndex, swipeDirection } from "./core/carousel";
import { paintCardMeta } from "./card-meta";
import type { MetaWrites } from "./card-meta";
import { FieldGuard } from "./field-guard";
import { ignoreSwipe } from "./tier";
import { visibilityAction } from "./core/playback";
import { isHttpUrl } from "./core/resolve";
import type { TileModel } from "./core/tile";
import { previewOf } from "./core/tile";
import { attachTip } from "./core/tip";
import { systemAvailable } from "./core/system";
import { SAVE_A_COPY, canShareFiles } from "./core/share";
import { clampPan, detailLayout, fitZoomRange } from "./core/viewer";
import type { DetailLayout } from "./core/viewer";
import { watchedOnYoutube } from "./core/youtube";

export interface DetailActions {
  /** Starts a video where it was left. */
  resumeVideo: (video: HTMLVideoElement, file: string) => void;
  onExport: (id: string) => void;
  onReveal: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenNote: (id: string) => void;
  /**
   * Opens the property rows, anchored at the button that asked. The view owns
   * the menu and the single writer behind it, so this passes the request on
   * rather than editing anything here: the licence to write a note the plugin
   * did not create stays in one place, with one gate.
   */
  onEditProperties: (id: string, x: number, y: number) => void;
  /**
   * Opens one property's value picker, anchored at the row that asked.
   *
   * Separate from onEditProperties, which offers every property and is what
   * the action bar's button wants. A click on a row already says which
   * property is meant, and making the reader pick it again from a list is the
   * step this removes.
   */
  onEditProperty: (id: string, key: string, x: number, y: number) => void;
  /**
   * Writes one prose property whole. A picker lists values to choose among;
   * a note is written, not chosen, so it needs its own way through the same
   * gate. An empty value clears the key.
   */
  onEditText: (id: string, key: string, value: string) => void;
  /** The card's title, quotes and notes, written as the side panel writes them. */
  writes: Omit<MetaWrites, "onEditProperty" | "onEditText">;
  /** Whether the wall has another card on that side of this one. */
  hasNeighbor: (id: string, direction: -1 | 1) => boolean;
  /**
   * Makes the picture now showing the one the wall shows for this clipping.
   *
   * `media` is the frame's own path or URL. Passed rather than looked up,
   * because which frame is showing is this view's own business and nothing
   * outside it can answer.
   */
  onMakeCover: (id: string, media: string) => void;
  /** Whether a menu is up, so the overlay can leave the keyboard to it. */
  isMenuOpen: () => boolean;
  /**
   * Whether this pane is a phone's or a tablet's, where there is no pointer
   * to hover and so no tip to read a button by. The words go on the button
   * instead, which is also the only way the browser is offered there.
   */
  isTouch: () => boolean;
  /** Whether the clipping is in the wall's selection. */
  isSelected: (id: string) => boolean;
  /**
   * Puts the clipping in the wall's selection or takes it out, so cards can
   * be picked while walking through them here and are still picked on the
   * wall when this closes.
   */
  onToggleSelect: (id: string) => void;
  /** Copies the picture on the stage, whole, to the clipboard. */
  onCopyImage: (model: TileModel) => void;
  /** A right click on the picture, for the menu of what can be done to it. */
  onMediaMenu: (model: TileModel, x: number, y: number) => void;
}

const FIT: Camera = { x: 0, y: 0, zoom: 1 };
/** Kept free between a stacked picture and its details for the reel's strip. */
const REEL_ROOM = 72;

/**
 * True pixel size of the media, so the stage can be built at the right
 * shape from the first frame. Resolves immediately for anything the grid
 * already decoded, which is the common case, and gives up quickly rather
 * than holding the open hostage to a slow network.
 */
function naturalSize(
  url: string,
  kind: "image" | "video",
  fallback: { width: number; height: number },
  timeoutMs = 220
): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (size: { width: number; height: number }): void => {
      if (settled) return;
      settled = true;
      resolve(size.width > 0 && size.height > 0 ? size : fallback);
    };

    const timer = window.setTimeout(() => finish(fallback), timeoutMs);
    const done = (size: { width: number; height: number }): void => {
      window.clearTimeout(timer);
      finish(size);
    };

    if (kind === "video") {
      const video = createEl("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => done({ width: video.videoWidth, height: video.videoHeight });
      video.onerror = () => done(fallback);
      video.src = url;
      return;
    }

    const image = new Image();
    if (image.complete && image.naturalWidth > 0) {
      done({ width: image.naturalWidth, height: image.naturalHeight });
      return;
    }
    image.onload = () => done({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => done(fallback);
    image.src = url;
    // A decoded image reports its size synchronously once src is assigned.
    if (image.complete && image.naturalWidth > 0) {
      done({ width: image.naturalWidth, height: image.naturalHeight });
    }
  });
}

/** Full-bleed view of a single clipping over the wall, one short fade away. */
export class DetailView {
  private root: HTMLElement | null = null;
  private stage: HTMLElement | null = null;
  /** Carries the zoom transform, inside the stage that clips it. */
  private layer: HTMLElement | null = null;
  /** The two steps along the wall, by the side they go to. */
  private steps: Array<{ direction: -1 | 1; button: HTMLButtonElement }> = [];
  /** Which open or step is the latest. A picture's size is waited for, and a
      quicker step after it must not be painted over by the slower one. */
  private turn = 0;
  private onKey: ((event: KeyboardEvent) => void) | null = null;
  /**
   * Watches the window while a video is on the stage, so it stops with it.
   *
   * The wall's PlaybackController is switched off while the detail view is
   * up, and this video was never registered with it in the first place, so
   * without this a minimised app would go on decoding it, sound and all.
   */
  private onVisibility: (() => void) | null = null;
  /** True only when the pause was ours to undo, not the viewer's. */
  private suspended = false;
  private closing = false;

  /** The media's true size, kept so the pane can be refitted on resize. */
  private natural: Size = { width: 0, height: 0 };
  private meta: HTMLElement | null = null;
  /** Holds a repaint of the details back while one of them is being typed in. */
  private guard: FieldGuard | null = null;

  private view: Camera = { ...FIT };
  private range = { min: 1, max: 1 };
  private frame: { width: number; height: number } = { width: 0, height: 0 };
  /**
   * The stage's top left in client coordinates, worked out once from the
   * layout rather than measured per event. Measuring meant a
   * getBoundingClientRect on every wheel tick, immediately after the previous
   * tick had written a transform, which forces a synchronous style flush each
   * time. That read-after-write is what made zooming hitch.
   */
  private stageClient = { x: 0, y: 0 };
  private applyFrame = 0;
  private dragging = false;
  private zoomedNow = false;
  private dragFrom = { x: 0, y: 0, viewX: 0, viewY: 0 };
  /** Live touches on the stage, by pointer id. Two of them are a pinch. */
  private touches = new Map<number, Point>();
  private pinchStart: PinchStart | null = null;
  /**
   * Unmuting one video keeps the sound on for the clips stepped to next, so a
   * run of them can be watched with sound. Leaving full screen forgets it.
   */
  private soundOn = false;
  private hotkeys: Array<{ match: (event: KeyboardEvent) => boolean; run: () => void }> = [];

  constructor(
    private app: App,
    private container: HTMLElement,
    private actions: DetailActions,
    /** The filter properties, read fresh so the panel follows a settings
        change without the view being rebuilt. */
    private properties: () => string[],
    /** Whether videos open without sound, read fresh like the properties. */
    private openMuted: () => boolean,
    /**
     * Every media the clipping holds, as tiles. Injected rather than computed
     * here: it needs the media cache, and this view is deliberately ignorant
     * of everything but the model it was handed.
     */
    private reelFor: (model: TileModel) => TileModel[] = () => [],
    /**
     * Whether a property may be written, read fresh for the same reason the
     * filter list is: the licence lives in settings, and this view should not
     * cache a copy of it.
     */
    private editable: (key: string) => boolean = () => false
  ) {}

  get isOpen(): boolean {
    return this.root !== null;
  }

  /** Whether this opens as a sheet rather than over the whole wall. */
  private sheet = false;

  /**
   * Where the next open draws, and how: over the whole wall,
   * or inside a sheet the view slides up from the bottom, with
   * the wall showing in a band above it. The layout is worked out against
   * whichever element this is, so the picture and its details sit the same
   * way in both. Ignored while open.
   */
  present(container: HTMLElement, sheet: boolean): void {
    if (this.root) return;
    this.container = container;
    this.sheet = sheet;
  }

  /**
   * In a sheet, how the view takes the sheet down before the contents go,
   * so it slides away full rather than empty. Called with the teardown.
   */
  beforeClose: ((done: () => void) => void) | null = null;

  /** Which clipping the stage is showing, for the wall to hand back a fresh copy of. */
  get currentId(): string | null {
    return this.current?.id ?? null;
  }

  /**
   * Repaints the details panel for a fresh copy of the clipping on the stage.
   *
   * The panel is built once, when the clipping opens, from the record as it
   * was then. A description written while it is open — the model's summary
   * and tags landing a few seconds after Describe was pressed — changed the
   * note and the wall behind the overlay, and the panel went on showing the
   * old record: Categories read as empty over a note that had five. The wall
   * calls this on every refresh; the picture and the reel are left alone,
   * since the record changing is not the picture changing.
   */
  refreshMeta(model: TileModel): void {
    if (!this.root || !this.current || this.current.id !== model.id) return;
    this.current = model;
    if (!this.guard?.ready()) return;
    const bounds = this.container.getBoundingClientRect();
    const layout = detailLayout(this.natural, { width: bounds.width, height: bounds.height });
    this.guard.paint(() => {
      this.meta?.remove();
      this.paintMeta(model, layout);
    });
  }

  private resource(path: string): string {
    return resourceUrl(this.app.vault, path) || path;
  }

  /** Fires once the picture is up, so the wall behind it can rest. */
  onStageReady: (() => void) | null = null;
  /** Asked to move one step along the wall when an arrow key is pressed. */
  onNavigate: ((current: TileModel, direction: -1 | 1) => void) | null = null;
  /** The clipping on the stage right now, which navigation steps from. */
  private current: TileModel | null = null;
  /**
   * The clipping's own media, and which of them is showing.
   *
   * Held for the life of one clipping rather than recomputed per step, so the
   * count under the picture cannot change as you walk through it.
   */
  private reel: TileModel[] = [];
  private reelIndex = 0;
  /**
   * Whether the strip is showing its thumbnails rather than its dots. Two
   * reasons it might be, kept apart: the pointer is over it, which a repaint
   * mid-step would otherwise forget until the pointer moved; or it was
   * tapped open on a phone, where nothing hovers and the tap is the only way.
   */
  private reelHover = false;
  private reelPinned = false;
  /** Fires once the overlay is gone. */
  onClosed: (() => void) | null = null;

  async open(model: TileModel): Promise<void> {
    // A clipping with no picture has nothing for this view to show: it is a
    // viewer for one image or one video, full screen, with the reel beside
    // it. Its content is the note, and Obsidian renders a note better than
    // a lightbox would. The wall routes such a card to the note instead and
    // never gets here; this is the guard that says so out loud.
    if (model.kind === "note") return;

    this.close(true);
    const turn = ++this.turn;
    this.current = model;
    this.loadReel(model);

    const url = model.remote ? model.filePath : this.resource(model.filePath);
    const size = await naturalSize(url, model.kind, {
      width: model.width,
      height: model.height,
    });
    if (turn !== this.turn) return;

    this.root = this.container.createDiv({ cls: "goko-detail" });
    this.root.toggleClass("is-sheet", this.sheet);
    this.container.toggleClass("has-lightbox", !this.sheet);
    this.guard = new FieldGuard(
      this.root,
      () => {
        if (this.current) this.refreshMeta(this.current);
      },
      { scroller: ".goko-detail-meta" }
    );
    const backdrop = this.root.createDiv({ cls: "goko-detail-backdrop" });
    // In a sheet this is the sheet's own ground, where a click is a click
    // inside it; the band of wall above the sheet is what closes it.
    backdrop.onclick = () => {
      if (!this.sheet) this.close();
    };

    // Above the picture: the way back on the left, the wall's previous and
    // next card on the right. A sheet has its close above it.
    if (!this.sheet) {
      const back = this.root.createEl("button", { cls: "goko-detail-back" });
      setIcon(back, "arrow-left");
      attachTip(back, "Back", "\u238b");
      back.onclick = () => this.close();
    }
    const steps = this.root.createDiv({ cls: "goko-detail-steps" });
    this.steps = ([-1, 1] as const).map((direction) => {
      const button = steps.createEl("button", {
        cls: "goko-detail-step",
        attr: { type: "button" },
      });
      setIcon(button, direction < 0 ? "chevron-left" : "chevron-right");
      attachTip(
        button,
        direction < 0 ? "Previous item" : "Next item",
        direction < 0 ? "\u2190" : "\u2192"
      );
      button.onclick = () => {
        if (this.current) this.onNavigate?.(this.current, direction);
      };
      return { direction, button };
    });

    this.stage = this.root.createDiv({ cls: "goko-detail-stage" });
    // Panning a picture and swiping the reel are both sideways drags.
    ignoreSwipe(this.stage);
    this.stage.addEventListener("contextmenu", (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (this.current) this.actions.onMediaMenu(this.current, event.clientX, event.clientY);
    });
    this.layer = this.stage.createDiv({ cls: "goko-detail-zoom" });
    this.view = { ...FIT };
    this.dragging = false;

    const bounds = this.container.getBoundingClientRect();
    this.natural = size;
    const layout = detailLayout(size, { width: bounds.width, height: bounds.height });
    this.place(layout, bounds);

    this.paintAll(model, layout);

    this.onStageReady?.();
    this.zoomedNow = false;
    this.applyView();
    this.installGestures();

    this.onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) {
        return;
      }

      // A menu opened from the bar owns the keyboard while it is up. Both
      // handlers are capture-phase on document and this one was registered
      // first, so without standing aside Escape would throw away the whole
      // overlay instead of the panel in front of it.
      if (this.actions.isMenuOpen()) return;

      // Registered in the capture phase, so stopping here also spares the
      // grid's own document-level handlers, which would otherwise act on a
      // selection sitting invisible behind this overlay.
      const take = (run: () => void): void => {
        event.preventDefault();
        event.stopPropagation();
        run();
      };

      if (event.key === "Escape") return take(() => this.close());

      // Left and right walk the wall without leaving the overlay, in the
      // order the wall is showing, filters and sort included.
      const current = this.current;
      if (current && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        const direction = event.key === "ArrowRight" ? 1 : -1;
        return take(() => this.onNavigate?.(current, direction));
      }

      // Up and down walk the pictures of one clipping, where left and right
      // walk the wall. Kept apart on purpose: a post's four pictures and the
      // wall's next card are different places to go, and one pair of arrows
      // doing both — turning the page until the reel runs out, then jumping to
      // another clipping — makes the same keystroke mean two things.
      if (this.reel.length > 1 && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
        const direction = event.key === "ArrowDown" ? 1 : -1;
        return take(() => void this.stepReel(direction));
      }

      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key === "0") return take(() => this.setView({ ...FIT }));
      if (mod && (event.key === "=" || event.key === "+")) {
        return take(() => this.zoomStep(KEY_ZOOM_STEP));
      }
      if (mod && event.key === "-") return take(() => this.zoomStep(1 / KEY_ZOOM_STEP));

      for (const hotkey of this.hotkeys) {
        if (hotkey.match(event)) return take(hotkey.run);
      }
    };
    this.container.doc.addEventListener("keydown", this.onKey, true);
  }

  /**
   * Loads the clipping's media reel and puts the showing picture in its place.
   *
   * Called on open and on every step along the wall, since each clipping has
   * its own reel. A clipping whose reel came back empty — or holds only the
   * one picture — leaves the chrome hidden and behaves exactly as before.
   */
  private loadReel(model: TileModel): void {
    this.reel = this.reelFor(model);
    this.reelPinned = false;
    this.reelIndex = indexOfTile(this.reel, model);
  }

  /**
   * Everything the overlay draws for one clipping, in one place.
   *
   * Both entry points paint the same things: open() builds the overlay around
   * it, show() reuses one that already exists. The list lives here rather than
   * being written twice, and not for tidiness — the filmstrip shipped
   * invisible because it was added to show() and not to open(), so a
   * clipping's other pictures were reachable only by pressing a key that
   * nothing on screen suggested. A step added here cannot reach one path and
   * miss the other.
   */
  private paintAll(model: TileModel, layout: DetailLayout): void {
    this.paintMedia(model);
    this.paintMeta(model, layout);
    this.paintActions(model);
    this.paintReel();
    for (const { direction, button } of this.steps) {
      button.disabled = !this.actions.hasNeighbor(model.id, direction);
    }
    this.placeChrome(layout);
  }

  /**
   * Centres the filmstrip and the action bar under the picture rather than
   * under the overlay. Beside a details column the two centres differ by
   * half the column's width, and a strip centred on the overlay ran under
   * the column's last rows — the summary was being read through thumbnails.
   *
   * Under a stacked picture the strip has a line of its own above the details.
   * Down by the bar it covered most of what a phone can show of them.
   */
  private placeChrome(layout: DetailLayout): void {
    if (!this.root) return;
    const centre = layout.stage.x + layout.stage.w / 2;
    const strip = this.root.querySelector<HTMLElement>(".goko-reel-strip");
    if (strip) {
      strip.style.left = `${centre}px`;
      strip.style.maxWidth = `${Math.max(200, layout.stage.w - 24)}px`;
      const stacked = layout.mode === "stacked";
      strip.style.top = stacked ? `${layout.stage.y + layout.stage.h + 6}px` : "";
      strip.style.bottom = stacked ? "auto" : "";
      this.syncStrip(strip);
    }
    const bar = this.root.querySelector<HTMLElement>(".goko-detail-actions");
    // With words in it, on a touch screen, the bar is as wide as the pane and
    // would run off the side of a picture that sits to the left.
    if (bar && !this.actions.isTouch()) bar.style.left = `${centre}px`;
  }

  /** Dots until pointed at or tapped, and thumbnails throughout where the strip
      has a line of its own under the picture. */
  private syncStrip(strip: HTMLElement): void {
    const stacked = this.root?.hasClass("is-stacked") ?? false;
    strip.toggleClass("is-expanded", stacked || this.reelPinned || this.reelHover);
  }

  /**
   * Draws the filmstrip, or nothing when the clipping holds one picture.
   *
   * A strip of the pictures themselves rather than a pair of arrows. Arrows
   * page through something you cannot see, so a four-picture post gives no
   * reason to press them twice and no way to reach the fourth except by
   * pressing three times; a strip says what is there, and one click reaches
   * any of it. The arrow keys and the swipe stay for walking it in order.
   */
  private paintReel(): void {
    if (!this.root || this.reel.length < 2) return;

    const strip = this.root.createDiv({ cls: "goko-reel-strip" });
    strip.createDiv({
      cls: "goko-reel-count",
      text: reelLabel(this.reelIndex, this.reel.length),
    });

    // At rest the strip is a row of dots, the same stepper the tile on the
    // wall wears; the thumbnails unfold from it while the pointer is over
    // it. Twelve thumbnails standing open under the picture were a second
    // picture, and the dots say as much — how many, which one — in a line.
    const box = strip.createDiv({ cls: "goko-reel-box" });
    box.style.setProperty("--goko-reel-n", String(this.reel.length));
    const dots = box.createDiv({ cls: "goko-reel-dots" });
    this.reel.forEach((_tile, index) => {
      dots.createSpan({ cls: index === this.reelIndex ? "goko-reel-dot is-on" : "goko-reel-dot" });
    });
    // A phone has no hover: the pill itself is the handle. Open, the click
    // lands on a thumbnail instead, which stops it before it gets here.
    box.onclick = (event) => {
      event.stopPropagation();
      this.reelPinned = !this.reelPinned;
      this.syncStrip(strip);
    };
    strip.onpointerenter = () => {
      this.reelHover = true;
      this.syncStrip(strip);
    };
    strip.onpointerleave = () => {
      this.reelHover = false;
      this.syncStrip(strip);
    };

    const rail = box.createDiv({ cls: "goko-reel-rail" });
    this.reel.forEach((tile, index) => {
      const thumb = rail.createEl("button", {
        cls: index === this.reelIndex ? "goko-reel-thumb is-on" : "goko-reel-thumb",
      });
      const preview = previewOf(tile);
      if (preview) {
        const image = thumb.createEl("img");
        image.decoding = "async";
        image.alt = "";
        image.src = this.resource(preview.path) || preview.path;
      }
      thumb.setAttr("aria-label", `Image ${index + 1} of ${this.reel.length}`);
      thumb.onclick = (event) => {
        // The backdrop closes the overlay on any click that reaches it.
        event.stopPropagation();
        void this.showFrame(index);
      };
    });
  }

  /**
   * Shows another of the clipping's pictures.
   *
   * show() rebuilds the stage and the details from whatever model it is given,
   * which is all a step needs. It keeps the reel rather than reloading it: the
   * clipping has not changed, and reloading would re-derive the same list and
   * then look up the new picture's place in it, which is the number we already
   * have.
   */
  private async stepReel(direction: -1 | 1): Promise<void> {
    if (this.reel.length < 2) return;
    await this.showFrame(stepIndex(this.reelIndex, this.reel.length, direction));
  }

  /** Shows one frame of the reel by its place in the strip. */
  private async showFrame(index: number): Promise<void> {
    if (index === this.reelIndex || index < 0 || index >= this.reel.length) return;
    this.reelIndex = index;
    await this.show(this.reel[index], false);
  }

  private paintMedia(model: TileModel): void {
    const host = this.layer;
    if (!host) return;

    if (model.kind === "video") {
      const video = host.createEl("video", { cls: "goko-detail-media" });
      this.actions.resumeVideo(video, model.filePath);
      video.src = model.remote ? model.filePath : this.resource(model.filePath);
      // Desktop only fades Chromium's control bar in on hover, but iOS
      // parks its overlay on top of the video from the first frame. So on
      // mobile the video opens bare — it is already playing on a loop — and
      // the first tap summons the native controls for scrubbing and sound.
      video.controls = !Platform.isMobile;
      if (Platform.isMobile) {
        video.addEventListener("click", () => (video.controls = true), { once: true });
      }
      // Muting queues a volumechange that the listener below still receives,
      // as the event fires in a later task. It changes nothing: the handler
      // reads video.muted, the value set here, and a video starts muted only
      // while soundOn is already off. Starting with sound fires no event, a
      // new element being unmuted already. After that only the viewer's own
      // controls fire it: taking the element out of the page does not.
      video.muted = startsMuted(this.openMuted(), this.soundOn);
      video.addEventListener("volumechange", () => {
        if (video.isConnected) this.soundOn = !video.muted;
      });
      video.autoplay = true;
      video.loop = true;
      video.playsInline = true;
      if (model.posterPath) video.poster = this.resource(model.posterPath);
      this.watchVisibility(video);
      return;
    }

    const image = host.createEl("img", { cls: "goko-detail-media" });
    image.src = model.remote ? model.filePath : this.resource(model.filePath);
    image.decoding = "async";
  }

  /** Parity with the wall: nothing plays behind a window you cannot see. */
  private watchVisibility(video: HTMLVideoElement): void {
    this.onVisibility = () => {
      const action = visibilityAction({
        hidden: this.container.doc.hidden,
        playing: !video.paused,
        suspended: this.suspended,
      });
      if (action === "pause") {
        video.pause();
        this.suspended = true;
      } else if (action === "resume") {
        this.suspended = false;
        void video.play().catch(() => undefined);
      }
    };
    this.container.doc.addEventListener("visibilitychange", this.onVisibility);
  }

  private stopWatchingVisibility(): void {
    if (this.onVisibility) {
      this.container.doc.removeEventListener("visibilitychange", this.onVisibility);
    }
    this.onVisibility = null;
    this.suspended = false;
  }

  /**
   * Swaps the overlay to another clipping in place: the media, details and
   * actions are rebuilt for the new model and the zoom returns to fit.
   *
   * @param reload whether the reel belongs to a different clipping now. True
   * for a step along the wall, which lands on another note; false for a step
   * within one clipping's own pictures, where the reel is already right.
   */
  async show(model: TileModel, reload = true): Promise<void> {
    if (!this.root || !this.stage || !this.layer || this.closing) return;
    if (model.kind === "note") return;
    const turn = ++this.turn;
    this.current = model;
    if (reload) this.loadReel(model);

    // The outgoing video goes quiet before the new media arrives.
    this.stopWatchingVisibility();
    this.suspended = false;

    const url = model.remote ? model.filePath : this.resource(model.filePath);
    const size = await naturalSize(url, model.kind, {
      width: model.width,
      height: model.height,
    });
    if (turn !== this.turn || !this.root || !this.stage || !this.layer || this.closing) return;

    this.natural = size;
    this.view = { ...FIT };
    this.dragging = false;
    this.zoomedNow = false;
    this.touches.clear();
    this.pinchStart = null;
    this.cancelApply();

    const bounds = this.container.getBoundingClientRect();
    const layout = detailLayout(size, { width: bounds.width, height: bounds.height });

    this.layer.empty();
    this.meta?.remove();
    this.root.querySelector(".goko-detail-actions")?.remove();
    this.root.querySelector(".goko-reel-strip")?.remove();
    this.hotkeys = [];

    this.place(layout, bounds);
    this.applyView();
    this.paintAll(model, layout);
  }

  /**
   * Puts the stage and the details where a layout says, and works out
   * everything that hangs off the stage's rect: the frame zoom pans within,
   * its client offset, and how far the media can be zoomed inside it.
   */
  private place(layout: DetailLayout, bounds: DOMRect): void {
    if (!this.root || !this.stage) return;
    const target = layout.stage;
    this.stage.style.left = `${target.x}px`;
    this.stage.style.top = `${target.y}px`;
    this.stage.style.width = `${target.w}px`;
    this.stage.style.height = `${target.h}px`;

    this.frame = { width: target.w, height: target.h };
    this.stageClient = { x: bounds.left + target.x, y: bounds.top + target.y };
    this.range = fitZoomRange(this.natural, { width: target.w, height: target.h });
    this.root.toggleClass("is-zoomable", this.range.max > this.range.min);
    // Stacked is a narrow pane: the stylesheet gives the details room to
    // clear the action bar they would otherwise run under.
    this.root.toggleClass("is-stacked", layout.mode === "stacked");

    if (this.meta) this.placeMeta(this.meta, layout);
    this.placeChrome(layout);
  }

  /**
   * Beside the picture in a wide pane, sat against its edge rather than in a
   * fixed column; under it in a narrow one, past the reel's strip when there
   * is one. Either way the panel runs to the bottom of the overlay and
   * scrolls, since the details can outrun the picture.
   */
  private placeMeta(panel: HTMLElement, layout: DetailLayout): void {
    const strip = layout.mode === "stacked" && this.reel.length > 1 ? REEL_ROOM : 0;
    panel.style.width = `${layout.meta.width}px`;
    panel.style.left = `${layout.meta.x}px`;
    panel.style.top = `${layout.meta.y + strip}px`;
  }

  /**
   * Refits the picture and its details to the pane as it is now. The view
   * calls this from its resize observer, so dragging the tab into a wider
   * pane, or the sidebar narrower, rearranges the overlay in place instead
   * of leaving it in the shape of the pane it opened in.
   */
  relayout(): void {
    if (!this.root || !this.stage || this.closing) return;
    const bounds = this.container.getBoundingClientRect();
    // A pane that has been hidden has no size to fit; it will be asked
    // again when it comes back.
    if (!(bounds.width > 0 && bounds.height > 0)) return;

    this.place(detailLayout(this.natural, bounds), bounds);

    // Back to fit: the zoom range was worked out against the old frame, and
    // a pan offset in the old frame's pixels means nothing in the new one.
    this.dragging = false;
    this.view = { ...FIT };
    this.cancelApply();
    this.applyView();
  }

  private paintMeta(model: TileModel, layout: DetailLayout): void {
    if (!this.root) return;
    const panel = this.root.createDiv({ cls: "goko-detail-meta goko-inline-meta" });
    this.placeMeta(panel, layout);
    this.meta = panel;

    // The rows themselves are shared with the inspector, which shows the same
    // facts about the same clipping beside the wall and inside it. What is
    // left here is where the panel sits.
    paintCardMeta(
      panel,
      model,
      { properties: this.properties, editable: this.editable, resource: (path) => this.resource(path) },
      {
        onEditProperty: (id, key, x, y) => this.actions.onEditProperty(id, key, x, y),
        onEditText: (id, key, value) => this.actions.onEditText(id, key, value),
        ...this.actions.writes,
      },
      { iconRows: true }
    );
  }

  private paintActions(model: TileModel): void {
    if (!this.root) return;
    const bar = this.root.createDiv({ cls: "goko-detail-actions" });

    // Every tip advertises a key, so every key is bound below. A label
    // promising a shortcut that does nothing is worse than no label.
    const touch = this.actions.isTouch();
    const add = (
      icon: string,
      label: string,
      shortcut: string,
      match: (event: KeyboardEvent) => boolean,
      run: () => void
    ): HTMLElement => {
      const button = bar.createEl("button", { cls: "goko-detail-button" });
      setIcon(button, icon);
      // A tip waits for a hover a finger never gives it, so on a touch screen
      // the label is drawn in the bar. Its shortcut stays out of the words:
      // the key still works where there is a keyboard, and naming it here
      // would be naming something most of these screens do not have.
      if (touch) button.createSpan({ cls: "goko-detail-button-label", text: label });
      else attachTip(button, label, shortcut);
      button.onclick = (event: MouseEvent) => {
        event.stopPropagation();
        run();
      };
      this.hotkeys.push({ match, run });
      return button;
    };

    /* Groups the bar by what a button acts on, matching the rules in the
       wall's context menu so the two surfaces read the same way round. */
    const rule = (): void => {
      bar.createDiv({ cls: "goko-bar-divider" });
    };

    const mod = (event: KeyboardEvent): boolean => event.metaKey || event.ctrlKey;

    // First, because it is what a walk through the wall with the arrows is
    // for when it is for picking: Space, and the next card. The cards stay
    // picked on the wall behind, for the selection bar to act on.
    const picked = (): boolean => this.actions.isSelected(model.id);
    const select = add(
      "check-circle",
      "Select",
      "Space",
      (event) => event.key === " " && !mod(event) && !event.shiftKey,
      () => {
        this.actions.onToggleSelect(model.id);
        select.toggleClass("is-on", picked());
      }
    );
    select.toggleClass("is-on", picked());

    rule();

    add(
      "file-text",
      "Open note",
      "\u23ce",
      (event) => event.key === "Enter" && !mod(event),
      () => {
        this.actions.onOpenNote(model.id);
        this.close();
      }
    );
    // Needs nothing from the view: the browser is its own destination, so
    // this stays out of DetailActions rather than growing the interface.
    if (isHttpUrl(model.record.source)) {
      add(
        "globe",
        // Named for where it goes when that is where the video is: an
        // ordinary YouTube video is not in the vault, and this is how to
        // watch it.
        watchedOnYoutube(model.record.source) ? "Open on YouTube" : "Open in browser",
        "B",
        (event) => !mod(event) && !event.shiftKey && keyIs(event, "b"),
        () => window.open(model.record.source)
      );
    }
    if (model.kind === "image") {
      add(
        "clipboard-copy",
        "Copy image",
        "\u2318C",
        // Not while text in the details is selected: then ⌘C is copying that.
        (event) =>
          mod(event) && !event.shiftKey && keyIs(event, "c") && !this.container.win.getSelection()?.toString(),
        () => this.actions.onCopyImage(model)
      );
    }
    // Both mean something different on a phone, which has no Downloads
    // folder and no file manager. Export goes to the share sheet there, and
    // only where the host has one: a control that cannot work would answer a
    // tap with an apology. Reveal opens the file in a tab instead.
    const onDisk = systemAvailable();
    if (onDisk || canShareFiles(navigator)) {
      add(
        "download",
        onDisk ? "Export to Downloads" : SAVE_A_COPY,
        "\u2318E",
        (event) => mod(event) && !event.shiftKey && keyIs(event, "e"),
        () => this.actions.onExport(model.id)
      );
    }
    add(
      onDisk ? "folder" : "file",
      onDisk ? "Show in system explorer" : "Open file",
      "\u2318\u21e7R",
      (event) => mod(event) && event.shiftKey && keyIs(event, "r"),
      () => {
        // The tab would open behind this overlay, so it closes first, the
        // way Open note does. The file manager comes up in front on its own.
        if (!onDisk) this.close();
        this.actions.onReveal(model.id);
      }
    );

    rule();

    // Anchored at the button's top edge rather than the pointer, so the panel
    // has a fixed home whether it was opened by click or by key. placeMenu
    // flips it up over the bar, since there is never room below.
    let properties: HTMLElement | null = null;
    const openProperties = (): void => {
      const rect = properties?.getBoundingClientRect();
      if (!rect) return;
      this.actions.onEditProperties(model.id, rect.left + rect.width / 2, rect.top);
    };
    // Shown whether or not anything is editable. Which keys those are is the
    // gate's business, and it refuses in one place with a reason; re-deciding
    // it here would be the same rule written twice, free to drift.
    properties = add(
      "sliders-horizontal",
      "Properties",
      "P",
      (event) => !mod(event) && !event.shiftKey && keyIs(event, "p"),
      openProperties
    );

    // Only where there is a choice. A clipping with one picture has no other
    // frame for this to mean, and the wall already shows the one it has.
    if (this.reel.length > 1) {
      const already = model.record.cover === model.filePath;
      const button = add(
        already ? "check" : "image",
        already ? "Shown on the wall" : "Make cover",
        already ? "" : "C",
        (event) => !already && !mod(event) && !event.shiftKey && keyIs(event, "c"),
        () => {
          if (already) return;
          this.actions.onMakeCover(model.id, model.filePath);
        }
      );
      button.toggleClass("is-on", already);
    }

    rule();

    add(
      "trash-2",
      "Delete",
      "\u232b",
      (event) => (event.key === "Backspace" || event.key === "Delete") && !mod(event),
      () => {
        this.close();
        this.actions.onDelete(model.id);
      }
    );
  }

  private canZoom(): boolean {
    return this.range.max > this.range.min;
  }

  /** Client coordinates to stage-local, which is also the zoom layer's own
      untransformed space since the layer is inset 0 with a 0 0 origin. */
  private stagePoint(clientX: number, clientY: number): { x: number; y: number } {
    return { x: clientX - this.stageClient.x, y: clientY - this.stageClient.y };
  }

  /**
   * Records where the view should be. The write is deferred to the next
   * frame: a trackpad delivers wheel and pointer events faster than the
   * display refreshes, and every extra transform written between two frames
   * is work whose result is thrown away before anything sees it.
   */
  private setView(next: Camera): void {
    const zoom = Math.min(this.range.max, Math.max(this.range.min, next.zoom));
    this.view = clampPan({ ...next, zoom }, this.frame);

    if (this.applyFrame) return;
    this.applyFrame = window.requestAnimationFrame(() => {
      this.applyFrame = 0;
      this.applyView();
    });
  }

  private applyView(): void {
    if (!this.layer) return;
    const { x, y, zoom } = this.view;
    // translate3d rather than translate: it keeps the layer on the compositor
    // for certain, instead of relying on will-change alone.
    this.layer.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${zoom})`;

    // Guarded, so a gesture is not invalidating styles on the whole overlay
    // on every frame to set a class that has not changed.
    const zoomed = zoom > this.range.min + 0.001;
    if (zoomed !== this.zoomedNow) {
      this.zoomedNow = zoomed;
      this.root?.toggleClass("is-zoomed", zoomed);
    }
  }

  private cancelApply(): void {
    if (this.applyFrame) window.cancelAnimationFrame(this.applyFrame);
    this.applyFrame = 0;
  }

  private zoomStep(factor: number): void {
    if (!this.canZoom()) return;
    const centre = { x: this.frame.width / 2, y: this.frame.height / 2 };
    this.setView(zoomAt(this.view, factor, centre, this.range.min, this.range.max));
  }

  private installGestures(): void {
    const root = this.root;
    const stage = this.stage;
    if (!root || !stage) return;

    root.addEventListener(
      "wheel",
      (event: WheelEvent) => {
        if (!this.canZoom()) return;

        // Trackpad pinch and cmd/ctrl+wheel both arrive with ctrlKey set.
        if (event.ctrlKey || event.metaKey) {
          event.preventDefault();
          this.setView(
            zoomAt(
              this.view,
              pinchFactor(event.deltaY),
              this.stagePoint(event.clientX, event.clientY),
              this.range.min,
              this.range.max
            )
          );
          return;
        }

        // At fit there is nowhere to pan, so a plain scroll is left alone
        // rather than absorbed into nothing.
        if (this.view.zoom <= this.range.min) return;
        event.preventDefault();
        this.setView({
          ...this.view,
          x: this.view.x - event.deltaX,
          y: this.view.y - event.deltaY,
        });
      },
      { passive: false }
    );

    stage.addEventListener("dblclick", (event: MouseEvent) => {
      if (!this.canZoom()) return;
      event.preventDefault();
      event.stopPropagation();

      if (this.view.zoom > this.range.min) {
        this.setView({ ...FIT });
        return;
      }
      this.setView(
        zoomAt(
          this.view,
          this.range.max / this.view.zoom,
          this.stagePoint(event.clientX, event.clientY),
          this.range.min,
          this.range.max
        )
      );
    });

    /*
     * Two fingers zoom the picture.
     *
     * Everything below is drag-panning, which needs the view already zoomed
     * in to have anywhere to go, so on a phone there was no way to zoom in
     * the first place: the only route was the wheel. This is the way in.
     *
     * Measured in stage-local coordinates because that is the space the
     * zoom layer's own transform lives in, and routed through setView like
     * every other change, so it inherits the clamping, the frame deferral
     * and the single transform write.
     */
    const pinchPoints = (): [Point, Point] | null => {
      const live = [...this.touches.values()];
      return live.length >= 2 ? [live[0], live[1]] : null;
    };

    stage.addEventListener("pointerdown", (event: PointerEvent) => {
      if (event.pointerType !== "touch" || !this.canZoom()) return;
      // A primary touch means no other finger is down: anything still
      // tracked was orphaned by a lift iOS never delivered, and pairing
      // this finger with it would turn a drag into a pinch. Same guard as
      // the wall's.
      if (staleTouches(event.isPrimary, this.touches.size)) {
        this.touches.clear();
        this.pinchStart = null;
      }
      this.touches.set(
        event.pointerId,
        this.stagePoint(event.clientX, event.clientY)
      );
      const pair = pinchPoints();
      if (!pair) return;

      // A second finger ends any drag in progress: the gesture has become a
      // zoom, and letting the pan carry on would fight the anchor.
      this.dragging = false;
      root.removeClass("is-panning");
      this.pinchStart = {
        camera: this.view,
        span: pinchSpan(pair[0], pair[1]),
        midpoint: pinchMidpoint(pair[0], pair[1]),
      };
      stage.setPointerCapture(event.pointerId);
    });

    stage.addEventListener("pointermove", (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      if (!this.touches.has(event.pointerId)) return;
      this.touches.set(
        event.pointerId,
        this.stagePoint(event.clientX, event.clientY)
      );

      const pair = pinchPoints();
      if (!pair || !this.pinchStart) return;
      event.preventDefault();
      this.setView(
        pinchCamera(this.pinchStart, pair[0], pair[1], this.range.min, this.range.max)
      );
    });

    const endPinch = (event: PointerEvent): void => {
      if (event.pointerType !== "touch") return;
      if (!this.touches.delete(event.pointerId)) return;
      if (stage.hasPointerCapture(event.pointerId)) {
        stage.releasePointerCapture(event.pointerId);
      }

      const pair = pinchPoints();
      if (!pair) {
        this.pinchStart = null;
        return;
      }
      // Still two fingers down, so rebase rather than carry on measuring
      // against a finger that has gone.
      this.pinchStart = {
        camera: this.view,
        span: pinchSpan(pair[0], pair[1]),
        midpoint: pinchMidpoint(pair[0], pair[1]),
      };
    };

    stage.addEventListener("pointerup", endPinch);
    stage.addEventListener("pointercancel", endPinch);

    stage.addEventListener("pointerdown", (event: PointerEvent) => {
      // A pinch owns the gesture once a second finger is down.
      if (this.touches.size >= 2) return;
      if (this.view.zoom <= this.range.min) return;
      // A video fills the stage, so a drag here would land on its controls.
      // Zoom and scroll-panning still work; only drag-panning steps aside.
      if (event.target instanceof HTMLVideoElement) return;
      event.preventDefault();
      this.dragging = true;
      this.dragFrom = {
        x: event.clientX,
        y: event.clientY,
        viewX: this.view.x,
        viewY: this.view.y,
      };
      stage.setPointerCapture(event.pointerId);
      root.addClass("is-panning");
    });

    stage.addEventListener("pointermove", (event: PointerEvent) => {
      if (!this.dragging) return;
      event.preventDefault();
      this.setView({
        ...this.view,
        x: this.dragFrom.viewX + (event.clientX - this.dragFrom.x),
        y: this.dragFrom.viewY + (event.clientY - this.dragFrom.y),
      });
    });

    const endDrag = (event: PointerEvent): void => {
      if (!this.dragging) return;
      this.dragging = false;
      if (stage.hasPointerCapture(event.pointerId)) {
        stage.releasePointerCapture(event.pointerId);
      }
      root.removeClass("is-panning");
    };
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);

    // Swiping the reel, which is only ever ambiguous with panning, and is not
    // ambiguous at all: the drag handler above stands down while the picture
    // fits the stage, and this one stands down once it does not. Zoomed in you
    // are moving the picture; zoomed out there is nowhere to move it to, so the
    // gesture belongs to the reel.
    let swipeFrom: { x: number; y: number; id: number } | null = null;

    stage.addEventListener("pointerdown", (event: PointerEvent) => {
      swipeFrom = null;
      if (this.touches.size >= 2) return;
      if (this.reel.length < 2 || this.view.zoom > this.range.min) return;
      // The video's own controls are a target for taps, not for page turns.
      if (event.target instanceof HTMLVideoElement) return;
      swipeFrom = { x: event.clientX, y: event.clientY, id: event.pointerId };
    });

    const endSwipe = (event: PointerEvent): void => {
      const from = swipeFrom;
      swipeFrom = null;
      if (!from || from.id !== event.pointerId) return;
      // A pinch that started as one finger is a zoom, not a swipe.
      if (this.touches.size >= 2) return;
      const direction = swipeDirection(event.clientX - from.x, event.clientY - from.y);
      if (direction) void this.stepReel(direction);
    };
    stage.addEventListener("pointerup", endSwipe);
    stage.addEventListener("pointercancel", () => (swipeFrom = null));
  }

  close(immediate = false): void {
    // A picture still being measured is given up on as well.
    this.turn += 1;
    if (!this.root) return;
    if (immediate || !this.sheet || !this.beforeClose) {
      this.teardown();
      return;
    }
    if (this.closing) return;
    this.closing = true;
    if (this.onKey) this.container.doc.removeEventListener("keydown", this.onKey, true);
    this.onKey = null;
    this.beforeClose(() => this.teardown());
  }

  private teardown(): void {
    // A field left with the overlay is saved like one left by a tap.
    const active = this.container.doc.activeElement;
    if (active?.instanceOf(HTMLElement) && this.meta?.contains(active)) active.blur();
    this.cancelApply();
    this.soundOn = false;
    if (this.onKey) this.container.doc.removeEventListener("keydown", this.onKey, true);
    this.onKey = null;
    this.stopWatchingVisibility();
    this.guard?.destroy();
    this.guard = null;
    this.root?.remove();
    this.root = null;
    this.container.removeClass("has-lightbox");
    this.stage = null;
    this.layer = null;
    this.steps = [];
    this.meta = null;
    this.hotkeys = [];
    this.current = null;
    this.dragging = false;
    this.view = { ...FIT };
    this.closing = false;
    this.onClosed?.();
  }
}
