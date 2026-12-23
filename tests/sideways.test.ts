import { describe, expect, it } from "vitest";
import { dragAxis, flickSpeed, glide } from "../src/core/sideways";

describe("dragAxis", () => {
  it("waits, then goes by the larger direction", () => {
    expect(dragAxis(2, 1)).toBeNull();
    expect(dragAxis(-9, 6)).toBe("sideways");
    expect(dragAxis(6, -9)).toBe("vertical");
  });

  it("takes an even diagonal for sideways, and settles before the browser does", () => {
    expect(dragAxis(5, 5)).toBe("sideways");
    expect(dragAxis(2, -9)).toBe("vertical");
    expect(dragAxis(9, 0)).toBe("sideways");
  });
});

describe("flickSpeed", () => {
  it("reads the last tenth of a second, not the whole drag", () => {
    const samples = [
      { x: 0, t: 0 },
      { x: 10, t: 400 },
      { x: 60, t: 450 },
    ];
    expect(flickSpeed(samples, 455)).toBeCloseTo(1);
  });

  it("is nothing for a finger that stopped before it lifted", () => {
    expect(flickSpeed([{ x: 0, t: 0 }, { x: 80, t: 40 }], 300)).toBe(0);
    expect(flickSpeed([], 0)).toBe(0);
  });
});

describe("glide", () => {
  it("covers the same ground at any frame rate, and ends", () => {
    const run = (dt: number): { left: number; frames: number } => {
      let speed = 1.5;
      let left = 0;
      let frames = 0;
      while (speed !== 0 && frames < 1000) {
        const step = glide(speed, dt);
        left += step.by;
        speed = step.speed;
        frames++;
      }
      return { left, frames };
    };
    const at60 = run(16.7);
    const at120 = run(8.3);
    expect(Math.abs(at60.left - at120.left)).toBeLessThan(5);
    expect(at60.frames).toBeLessThan(180);
  });
});
