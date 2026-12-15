import { describe, expect, it } from "vitest";
import {
  LIFT_SLOP,
  beginLift,
  holdLift,
  liftTargetAt,
  liftTravel,
  moveLift,
  releaseLift,
  stillPressing,
} from "../src/core/lift";
import type { Lift, LiftTarget } from "../src/core/lift";

const at = (x: number, y: number) => ({ x, y });
const press = (ids: string[] = ["a"]) => beginLift(ids[0], ids, at(100, 100));
const held = (ids: string[] = ["a"]): Lift => holdLift(press(ids));

describe("beginLift", () => {
  it("starts as a press, with the finger where it landed", () => {
    const lift = beginLift("a", ["a", "b"], at(40, 60));
    expect(lift.phase).toBe("pressing");
    expect(lift.grabbed).toBe("a");
    expect(lift.ids).toEqual(["a", "b"]);
    expect(lift.origin).toEqual(at(40, 60));
    expect(lift.at).toEqual(at(40, 60));
  });

  it("keeps its own copy of what it carries", () => {
    const ids = ["a", "b"];
    const lift = beginLift("a", ids, at(0, 0));
    ids.push("c");
    expect(lift.ids).toEqual(["a", "b"]);
  });
});

describe("stillPressing", () => {
  it("survives a hand that is not perfectly still", () => {
    const lift = press();
    expect(stillPressing(lift, at(100 + LIFT_SLOP, 100))).toBe(true);
    expect(stillPressing(lift, at(100 - 6, 100 - 6))).toBe(true);
  });

  it("ends the moment the finger is scrolling rather than holding", () => {
    const lift = press();
    expect(stillPressing(lift, at(100 + LIFT_SLOP + 1, 100))).toBe(false);
    expect(stillPressing(lift, at(100, 100 + 40))).toBe(false);
  });

  it("has nothing left to say about a press that is already a lift", () => {
    expect(stillPressing(held(), at(100, 100))).toBe(false);
  });
});

describe("holdLift", () => {
  it("picks the thing up where it stands", () => {
    const lift = holdLift(press());
    expect(lift.phase).toBe("lifted");
    expect(lift.at).toEqual(at(100, 100));
  });

  it("never takes a drag back to a hold", () => {
    const dragging = moveLift(held(), at(200, 200));
    expect(dragging.phase).toBe("dragging");
    expect(holdLift(dragging).phase).toBe("dragging");
  });
});

describe("moveLift", () => {
  it("is a drag once a held thing travels past the slop", () => {
    const lifted = held();
    expect(moveLift(lifted, at(100 + LIFT_SLOP, 100)).phase).toBe("lifted");
    expect(moveLift(lifted, at(100 + LIFT_SLOP + 1, 100)).phase).toBe("dragging");
  });

  it("measures the travel from the press, not from where the hold fired", () => {
    const lift = holdLift(beginLift("a", ["a"], at(100, 100)));
    // Far from the press and nowhere near the last point: still a drag.
    expect(moveLift(lift, at(100, 100 + LIFT_SLOP * 2)).phase).toBe("dragging");
  });

  it("follows the finger without changing its mind", () => {
    const dragging = moveLift(held(), at(300, 200));
    const back = moveLift(dragging, at(100, 100));
    expect(back.phase).toBe("dragging");
    expect(back.at).toEqual(at(100, 100));
    expect(liftTravel(back, back.at)).toBe(0);
  });

  it("tracks the point of a press that has not lifted yet", () => {
    const lift = moveLift(press(), at(104, 96));
    expect(lift.phase).toBe("pressing");
    expect(lift.at).toEqual(at(104, 96));
  });
});

describe("releaseLift", () => {
  it("lets go of a carried thing as a drop", () => {
    expect(releaseLift(moveLift(held(), at(240, 100)))).toBe("drop");
  });

  it("asks for the press's own meaning when a hold never travelled", () => {
    // The card's menu: the same hold, answered on release so that moving the
    // finger can still turn it into a drag.
    expect(releaseLift(held())).toBe("menu");
  });

  it("leaves a tap alone", () => {
    expect(releaseLift(press())).toBe("none");
    expect(releaseLift(moveLift(press(), at(150, 150)))).toBe("none");
  });
});

describe("liftTargetAt", () => {
  const rows: LiftTarget[] = [
    { key: "inbox", left: 0, top: 100, width: 200, height: 40 },
    { key: "work", left: 0, top: 140, width: 200, height: 40 },
  ];

  it("finds the row under the point", () => {
    expect(liftTargetAt(rows, at(50, 120))).toBe("inbox");
    expect(liftTargetAt(rows, at(50, 160))).toBe("work");
  });

  it("gives the point on the line to one row rather than to neither", () => {
    expect(liftTargetAt(rows, at(50, 140))).toBe("work");
    expect(liftTargetAt(rows, at(0, 100))).toBe("inbox");
    expect(liftTargetAt(rows, at(200, 139))).toBe("inbox");
  });

  it("answers nothing off the rail, which is what makes a drop there a nothing", () => {
    expect(liftTargetAt(rows, at(250, 120))).toBeNull();
    expect(liftTargetAt(rows, at(50, 60))).toBeNull();
    expect(liftTargetAt([], at(50, 120))).toBeNull();
  });

  it("takes the one painted on top when two overlap", () => {
    const overlapping: LiftTarget[] = [
      { key: "under", left: 0, top: 100, width: 200, height: 60 },
      { key: "over", left: 0, top: 120, width: 200, height: 20 },
    ];
    expect(liftTargetAt(overlapping, at(50, 130))).toBe("over");
    expect(liftTargetAt(overlapping, at(50, 110))).toBe("under");
  });
});
