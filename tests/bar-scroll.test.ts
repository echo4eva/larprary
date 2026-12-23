import { describe, expect, it } from "vitest";
import { barsAtRest, stepBarScroll } from "../src/core/bar-scroll";
import type { BarScroll } from "../src/core/bar-scroll";

const BARS = 90;
const VIEW = 700;

function scroll(tops: number[], from: BarScroll = barsAtRest(), maxScroll = 5000): BarScroll {
  return tops.reduce(
    (state, scrollTop) => stepBarScroll(state, { scrollTop, maxScroll, viewport: VIEW, bars: BARS }),
    from
  );
}

describe("stepBarScroll", () => {
  it("hides the bars on the way down, and only once past them", () => {
    expect(scroll([0, 40, 80]).hidden).toBe(false);
    expect(scroll([0, 40, 80, 100, 130]).hidden).toBe(true);
  });

  it("brings them back after a small scroll up, however far down", () => {
    const down = scroll([0, 200, 400, 600, 800, 1000]);
    expect(down.hidden).toBe(true);
    expect(scroll([980, 960], down).hidden).toBe(true);
    expect(scroll([980, 960, 950], down).hidden).toBe(false);
  });

  it("counts only the way up since the last turn", () => {
    const down = scroll([0, 200, 400, 600, 800, 1000]);
    expect(scroll([970, 1000, 970, 1000, 970], down).hidden).toBe(true);
  });

  it("does not flicker on a finger that wavers", () => {
    const down = scroll([0, 200, 400]);
    expect(scroll([396, 402, 397, 403], down).hidden).toBe(true);
    const up = scroll([370, 340], down);
    expect(up.hidden).toBe(false);
    expect(scroll([350, 342, 352], up).hidden).toBe(false);
  });

  it("always has them at the top", () => {
    const down = scroll([0, 200, 400]);
    expect(scroll([BARS], down).hidden).toBe(false);
    expect(scroll([-30], down).hidden).toBe(false);
  });

  it("does not take the spring back from the bottom for a scroll up", () => {
    const end = scroll([4600, 4900, 5000, 5060]);
    expect(end.hidden).toBe(true);
    expect(scroll([5030, 5000], end).hidden).toBe(true);
  });

  it("leaves them as they are when the list is put somewhere", () => {
    expect(scroll([0, 3000]).hidden).toBe(false);
    expect(scroll([3000]).hidden).toBe(false);
    const down = scroll([0, 200, 400, 600, 1000]);
    expect(scroll([3000], down).hidden).toBe(true);
  });

  it("keeps them where the list barely scrolls", () => {
    expect(scroll([0, 30, 60, 80], barsAtRest(), 60).hidden).toBe(false);
  });
});
