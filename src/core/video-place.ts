/**
 * Where a video was left, so that it goes on from there.
 *
 * Pure but for the element it is handed: storage is passed in.
 */

/** A shorter one is a loop to look at, not something to come back to. */
const WORTH_KEEPING = 20;
/** This close to either end, in seconds, it starts over. */
const AT_AN_END = 3;
/** Written out when it has moved this far, in seconds. */
const SAVE_EVERY = 2;
const MOST_KEPT = 200;

/** The place to go back to, or null for the start. */
export function placeToKeep(time: number, duration: number): number | null {
  if (!Number.isFinite(duration) || duration < WORTH_KEEPING) return null;
  return time < AT_AN_END || duration - time < AT_AN_END ? null : time;
}

export class VideoPlaces {
  private places: Map<string, number> | null = null;
  private saved = 0;
  /** The last one opened. The card's own goes on playing behind the viewer. */
  private latest: { video: HTMLVideoElement; file: string } | null = null;

  constructor(
    private load: () => unknown,
    private save: (places: Array<[string, number]>) => void
  ) {}

  /** Starts a video where its file was left, and keeps up with it from then on. */
  follow(video: HTMLVideoElement, file: string): void {
    this.latest = { video, file };
    const goBack = (): void => {
      const place = this.all().get(file);
      if (place !== undefined && placeToKeep(place, video.duration) !== null) {
        video.currentTime = place;
      }
    };
    let ready = false;
    video.addEventListener(
      "loadedmetadata",
      () => {
        goBack();
        ready = true;
      },
      { once: true }
    );
    video.addEventListener("timeupdate", () => {
      if (!ready || !video.isConnected) return;
      const other = this.latest;
      if (other && other.video !== video && other.file === file) {
        if (other.video.isConnected) return;
        // The viewer has closed: go on from where it got to.
        this.latest = { video, file };
        goBack();
        return;
      }
      this.keep(file, placeToKeep(video.currentTime, video.duration));
    });
  }

  private keep(file: string, place: number | null): void {
    const places = this.all();
    if (place === null) {
      if (places.delete(file)) this.write(0);
      return;
    }
    const isNew = !places.has(file);
    // Taken out first, so the one watched last is the last to be dropped.
    places.delete(file);
    places.set(file, place);
    for (const oldest of places.keys()) {
      if (places.size <= MOST_KEPT) break;
      places.delete(oldest);
    }
    if (isNew || Math.abs(place - this.saved) >= SAVE_EVERY) this.write(place);
  }

  private write(place: number): void {
    this.saved = place;
    this.save([...this.all()]);
  }

  private all(): Map<string, number> {
    if (!this.places) {
      const held = this.load();
      const entries: unknown[] = Array.isArray(held) ? held : [];
      this.places = new Map(
        entries.filter(
          (entry): entry is [string, number] =>
            Array.isArray(entry) && typeof entry[0] === "string" && typeof entry[1] === "number"
        )
      );
    }
    return this.places;
  }
}
