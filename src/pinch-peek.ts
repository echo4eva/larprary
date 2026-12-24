import { pinchCamera, pinchMidpoint, pinchSpan } from "./core/camera";
import type { Camera, PinchStart, Point } from "./core/camera";

/** What a pinch may lift: a card's picture, a folder's, or one in opened details. */
const MEDIA = ".goko-tile img, .goko-tile video, .goko-inspector-image";
/** Smaller than this it is an icon or an avatar. */
const MIN_SIDE = 48;
const MAX_ZOOM = 6;
const SETTLE_MS = 200;

type Media = HTMLImageElement | HTMLVideoElement;

function mediaAt(doc: Document, at: Point): Media | null {
  const big = (el: Element | null | undefined): el is Media => {
    const box = el?.getBoundingClientRect();
    return Boolean(box && box.width >= MIN_SIDE && box.height >= MIN_SIDE);
  };
  const under = doc.elementsFromPoint(at.x, at.y);
  const hit = under.find((el) => el.matches(MEDIA) && big(el));
  if (hit) return hit as Media;
  // Its marks and badges may lie over it, and it may not take a pointer at all.
  const media = under.map((el) => el.closest(".goko-tile")?.querySelector<Media>(".goko-media")).find(big);
  const box = media?.getBoundingClientRect();
  return box && at.y >= box.top && at.y <= box.bottom ? (media ?? null) : null;
}

/**
 * Pinching a picture or a video lifts it off its card and enlarges it under
 * the fingers, past the card's edges and over the bars. Letting go puts it
 * back, so nothing on the wall has moved, opened or changed size.
 *
 * Returns what takes it off again.
 */
export function installPinchPeek(root: HTMLElement): () => void {
  let media: Media | null = null;
  let lifted: HTMLElement | null = null;
  let stopDrawing: () => void = () => {};
  let start: PinchStart | null = null;
  let camera: Camera = { x: 0, y: 0, zoom: 1 };
  let origin: Point = { x: 0, y: 0 };

  const fingers = (event: TouchEvent): [Point, Point] => {
    const at = (touch: Touch): Point => ({ x: touch.clientX - origin.x, y: touch.clientY - origin.y });
    return [at(event.touches[0]), at(event.touches[1])];
  };

  /** A moving copy: a second player would ask for a second decoder, and start from the beginning. */
  const copyOf = (from: Media): HTMLElement => {
    if (from instanceof HTMLImageElement) {
      const image = root.doc.body.createEl("img", { cls: "goko-pinched" });
      image.src = from.currentSrc || from.src;
      // The card may be showing a small copy, and this is for looking closer.
      const { full } = from.dataset;
      if (full && image.src !== full) {
        const sharp = new Image();
        sharp.src = full;
        void sharp.decode().then(
          () => {
            if (image.isConnected) image.src = full;
          },
          () => {}
        );
      }
      return image;
    }
    const canvas = root.doc.body.createEl("canvas", { cls: "goko-pinched" });
    const context = canvas.getContext("2d");
    const under = from.previousElementSibling;
    const still = under instanceof HTMLImageElement ? under : null;
    let frame = 0;
    const draw = (): void => {
      const playing = from.readyState >= 2;
      const source = playing ? from : still?.complete ? still : null;
      const width = playing ? from.videoWidth : (still?.naturalWidth ?? 0);
      const height = playing ? from.videoHeight : (still?.naturalHeight ?? 0);
      if (source && width > 0) {
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        context?.drawImage(source, 0, 0, width, height);
      }
      frame = window.requestAnimationFrame(draw);
    };
    draw();
    stopDrawing = () => window.cancelAnimationFrame(frame);
    return canvas;
  };

  const place = (): void => {
    if (lifted) lifted.style.transform = `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`;
  };

  const drop = (): void => {
    stopDrawing();
    stopDrawing = () => {};
    lifted?.remove();
    media?.removeClass("is-pinched");
    media?.previousElementSibling?.removeClass("is-under-pinch");
    lifted = null;
    media = null;
    start = null;
  };

  const settle = (): void => {
    if (!lifted || !start) return;
    start = null;
    const going = lifted;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    going.animate([{ transform: going.style.transform }, { transform: "none" }], {
      duration: still ? 0 : SETTLE_MS,
      easing: "ease-out",
      fill: "forwards",
    }).onfinish = () => {
      // Another pinch may have begun meanwhile, and put this one away itself.
      if (lifted === going) drop();
    };
  };

  const onStart = (event: TouchEvent): void => {
    if (event.touches.length !== 2) {
      settle();
      return;
    }
    origin = { x: 0, y: 0 };
    const [a, b] = fingers(event);
    const found = mediaAt(root.doc, pinchMidpoint(a, b));
    if (!found) return;
    drop();
    // Or the wall scrolls with the two fingers instead.
    if (event.cancelable) event.preventDefault();
    media = found;
    const box = found.getBoundingClientRect();
    const look = getComputedStyle(found);
    origin = { x: box.left, y: box.top };
    camera = { x: 0, y: 0, zoom: 1 };
    lifted = copyOf(found);
    lifted.setCssStyles({
      left: `${box.left}px`,
      top: `${box.top}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
      objectFit: look.objectFit,
      objectPosition: look.objectPosition,
    });
    found.addClass("is-pinched");
    found.previousElementSibling?.addClass("is-under-pinch");
    const pair = fingers(event);
    start = { camera, span: pinchSpan(...pair), midpoint: pinchMidpoint(...pair) };
  };

  const onMove = (event: TouchEvent): void => {
    if (!start || event.touches.length < 2) return;
    if (event.cancelable) event.preventDefault();
    camera = pinchCamera(start, ...fingers(event), 1, MAX_ZOOM);
    place();
  };

  const onEnd = (event: TouchEvent): void => {
    if (event.touches.length < 2) settle();
  };

  // Captured, as the wall keeps its touches from everything above it.
  const options = { capture: true, passive: false };
  root.addEventListener("touchstart", onStart, options);
  root.addEventListener("touchmove", onMove, options);
  root.addEventListener("touchend", onEnd, options);
  root.addEventListener("touchcancel", onEnd, options);
  return () => {
    drop();
    root.removeEventListener("touchstart", onStart, options);
    root.removeEventListener("touchmove", onMove, options);
    root.removeEventListener("touchend", onEnd, options);
    root.removeEventListener("touchcancel", onEnd, options);
  };
}
