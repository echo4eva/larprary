import { describe, expect, it } from "vitest";
import {
  coveredCells,
  RETAP_GUARD_MS,
  pinsInlineBlock,
  progressFromPointer,
  progressPillLabel,
  progressPillName,
  showsInlineBlock,
  retapClosesRow,
  revealOpened,
  showsInlineReadingBar,
  showsRowMore,
  statusForProgress,
  statusPillTap,
  statusPillWords,
} from "../src/core/inline-block";

const ONE_ROW = {
  tier: "tablet" as const,
  tableShowing: true,
  selectionCount: 1,
  selectionMode: false,
  inspectorHidden: false,
};

describe("showsInlineBlock", () => {
  it("gives the tablet's table a block under the row it picked", () => {
    expect(showsInlineBlock(ONE_ROW)).toBe(true);
  });

  it("gives a phone the same block and leaves a desktop its column", () => {
    expect(showsInlineBlock({ ...ONE_ROW, tier: "phone" })).toBe(true);
    expect(showsInlineBlock({ ...ONE_ROW, tier: "desktop" })).toBe(false);
  });

  it("opens nothing in the wall or the From Notes feed", () => {
    expect(showsInlineBlock({ ...ONE_ROW, tableShowing: false })).toBe(false);
  });

  it("describes exactly one row", () => {
    expect(showsInlineBlock({ ...ONE_ROW, selectionCount: 0 })).toBe(false);
    expect(showsInlineBlock({ ...ONE_ROW, selectionCount: 2 })).toBe(false);
  });

  it("stays shut while a set is being picked", () => {
    // Picking rows is the selection bar's business; a block that covers the
    // rows being swept is in the way of the sweep.
    expect(showsInlineBlock({ ...ONE_ROW, selectionMode: true })).toBe(false);
  });

  it("stays shut when the Inspector is switched off", () => {
    // The block is the same panel, so the menu's toggle reaches it.
    expect(showsInlineBlock({ ...ONE_ROW, inspectorHidden: true })).toBe(false);
  });
});

describe("pinsInlineBlock", () => {
  it("leaves the block in the row it belongs to under a finger", () => {
    // A thumb dragging the list expects the piece it opened to travel with the
    // row underneath it; a block that holds its place fights the drag.
    expect(pinsInlineBlock("tablet")).toBe(false);
    expect(pinsInlineBlock("phone")).toBe(false);
  });

  it("keeps the pinned block a desktop was drawn with", () => {
    expect(pinsInlineBlock("desktop")).toBe(true);
  });

  it("only ever paints a block where it stays in its row", () => {
    // The block is the tablet's inspector, so the change reaches every block
    // that opens today; the desktop's pinned path is the one left as it was.
    for (const tier of ["phone", "tablet", "desktop"] as const) {
      if (showsInlineBlock({ ...ONE_ROW, tier })) expect(pinsInlineBlock(tier)).toBe(false);
    }
  });
});

describe("showsInlineReadingBar", () => {
  it("shows the bar whenever the progress pill is lit", () => {
    for (const status of ["unread", "reading", "done"] as const) {
      expect(showsInlineReadingBar(status)).toBe(true);
    }
  });

  it("hides the bar for Seen, Reference and an unset status", () => {
    for (const status of ["none", "seen", "reference"] as const) {
      expect(showsInlineReadingBar(status)).toBe(false);
    }
  });
});

describe("progressPillLabel", () => {
  it("reads Unread at 0, the percentage from 1 to 99, and Done at 100", () => {
    expect([0, 1, 45, 99, 100].map(progressPillLabel)).toEqual(["Unread", "1%", "45%", "99%", "Done"]);
  });

  it("clamps and rounds what it is given", () => {
    expect([-10, 240, 44.6, 0.2].map(progressPillLabel)).toEqual(["Unread", "Done", "45%", "Unread"]);
  });
});

describe("progressPillName", () => {
  it("says what a bare percentage is of", () => {
    expect([0, 45, 100].map(progressPillName)).toEqual(["Unread", "Reading 45%", "Done"]);
  });
});

describe("statusPillWords", () => {
  it("writes Ref. in a lane narrower than 296 and the full word from 296", () => {
    expect(statusPillWords(295).reference).toBe("Ref.");
    expect(statusPillWords(296).reference).toBe("Reference");
  });

  it("keeps the word in Medium's 298 lane and shortens it in Small's 251 and Extra small's 127", () => {
    expect(statusPillWords(298).reference).toBe("Reference");
    expect(statusPillWords(251).reference).toBe("Ref.");
    expect(statusPillWords(127).reference).toBe("Ref.");
  });

  it("keeps the full word when the width is not known", () => {
    expect(statusPillWords().reference).toBe("Reference");
    expect(statusPillWords(null).reference).toBe("Reference");
    expect(statusPillWords(0).reference).toBe("Reference");
    expect(statusPillWords(Number.NaN).reference).toBe("Reference");
  });

  it("leaves Seen alone", () => {
    expect(statusPillWords(100).seen).toBe("Seen");
  });
});

describe("statusPillTap", () => {
  it("clears the status when the lit progress pill is tapped", () => {
    for (const current of ["unread", "reading", "done"] as const) {
      expect(statusPillTap(current, "progress", 45)).toEqual({ status: "none", progress: 0 });
    }
  });

  it("returns to the progress scale at the saved percentage", () => {
    for (const current of ["none", "seen", "reference"] as const) {
      expect(statusPillTap(current, "progress", 45)).toEqual({ status: "reading", progress: 45 });
      expect(statusPillTap(current, "progress", 100)).toEqual({ status: "done", progress: 100 });
    }
  });

  it("returns to Unread 0 when nothing is saved", () => {
    expect(statusPillTap("seen", "progress", 0)).toEqual({ status: "unread", progress: 0 });
    expect(statusPillTap("none", "progress", 0)).toEqual({ status: "unread", progress: 0 });
    expect(statusPillTap("reference", "progress", Number.NaN)).toEqual({
      status: "unread",
      progress: 0,
    });
  });

  it("selects Seen and Reference with no progress, and clears them when lit", () => {
    expect(statusPillTap("none", "seen", 45)).toEqual({ status: "seen", progress: 0 });
    expect(statusPillTap("reading", "seen", 45)).toEqual({ status: "seen", progress: 0 });
    expect(statusPillTap("seen", "seen", 0)).toEqual({ status: "none", progress: 0 });
    expect(statusPillTap("done", "reference", 100)).toEqual({ status: "reference", progress: 0 });
    expect(statusPillTap("reference", "reference", 0)).toEqual({ status: "none", progress: 0 });
    expect(statusPillTap("seen", "reference", 0)).toEqual({ status: "reference", progress: 0 });
  });
});

describe("coveredCells", () => {
  const cells = [
    { key: "hub-col-check", right: 40 },
    { key: "hub-col-title", right: 500 },
    { key: "hub-col-source", right: 640 },
    { key: "hub-col-progress", right: 820 },
    { key: "hub-col-added", right: 940 },
  ];

  it("hides every column that reaches under the buttons", () => {
    expect(coveredCells(cells, 760)).toEqual(["hub-col-progress", "hub-col-added"]);
  });

  it("hides a column that is only partly under the buttons", () => {
    expect(coveredCells(cells, 819)).toEqual(["hub-col-progress", "hub-col-added"]);
  });

  it("leaves a column that ends exactly where the buttons begin", () => {
    expect(coveredCells(cells, 820)).toEqual(["hub-col-added"]);
  });

  it("never hides the checkbox or the title, even on a very narrow pane", () => {
    expect(coveredCells(cells, 0)).toEqual([
      "hub-col-source",
      "hub-col-progress",
      "hub-col-added",
    ]);
  });
});

describe("progressFromPointer", () => {
  // A 300 px bar whose handle is 20 px wide runs 280 px, starting 10 px in.
  it("maps the ends of the bar to 0 and 100", () => {
    expect(progressFromPointer(100 + 10, 100, 300, 20)).toBe(0);
    expect(progressFromPointer(100 + 290, 100, 300, 20)).toBe(100);
  });

  it("clamps a finger that slides past either end", () => {
    expect(progressFromPointer(0, 100, 300, 20)).toBe(0);
    expect(progressFromPointer(900, 100, 300, 20)).toBe(100);
  });

  it("snaps to steps of five", () => {
    expect(progressFromPointer(100 + 10 + 140, 100, 300, 20)).toBe(50);
    expect(progressFromPointer(100 + 10 + 143, 100, 300, 20)).toBe(50);
    expect(progressFromPointer(100 + 10 + 150, 100, 300, 20)).toBe(55);
  });

  it("reads 0 when the bar is no wider than its handle", () => {
    expect(progressFromPointer(50, 0, 20, 20)).toBe(0);
  });
});

describe("statusForProgress", () => {
  it("settles 0 as unread, 100 as done and anything between as reading", () => {
    expect(statusForProgress(0)).toBe("unread");
    expect(statusForProgress(5)).toBe("reading");
    expect(statusForProgress(95)).toBe("reading");
    expect(statusForProgress(100)).toBe("done");
  });
});

describe("showsRowMore", () => {
  it("gives a tablet's picked row the button and no other row", () => {
    expect(showsRowMore("tablet", true)).toBe(true);
    expect(showsRowMore("tablet", false)).toBe(false);
  });

  it("leaves a phone's and a desktop's rows as they were", () => {
    expect(showsRowMore("phone", false)).toBe(true);
    expect(showsRowMore("desktop", false)).toBe(true);
  });
});

describe("retapClosesRow", () => {
  const TAP = { rowOpen: true, tappedOpenRow: true, modified: false, sinceOpened: RETAP_GUARD_MS };

  it("closes the open row when it is tapped again", () => {
    expect(retapClosesRow(TAP)).toBe(true);
  });

  it("waits out a double-tap, which opens the item instead", () => {
    expect(retapClosesRow({ ...TAP, sinceOpened: RETAP_GUARD_MS - 1 })).toBe(false);
  });

  it("does nothing when no row is open or another row is tapped", () => {
    expect(retapClosesRow({ ...TAP, rowOpen: false })).toBe(false);
    expect(retapClosesRow({ ...TAP, tappedOpenRow: false })).toBe(false);
  });

  it("leaves a modified tap to range and open handling", () => {
    expect(retapClosesRow({ ...TAP, modified: true })).toBe(false);
  });
});

describe("revealOpened", () => {
  const view = { top: 60, bars: 140, barsGo: () => true, passed: false, bottom: 700 };

  it("stays put when the details already fit", () => {
    expect(revealOpened(view, 300, 690)).toBe(0);
  });

  it("scrolls just far enough to show their end", () => {
    expect(revealOpened(view, 500, 900)).toBe(208);
  });

  it("stops when the row they belong to reaches the top", () => {
    expect(revealOpened(view, 500, 1400)).toBe(440);
  });

  it("takes the bars away when the room under them is too little", () => {
    expect(revealOpened(view, 220, 1400)).toBe(160);
    expect(revealOpened(view, 210, 800)).toBe(141);
    expect(revealOpened(view, 200, 800)).toBe(141);
  });

  it("uses all the room once the bars are away", () => {
    expect(revealOpened({ ...view, bars: 0 }, 120, 800)).toBe(60);
    expect(revealOpened({ ...view, bars: 0 }, 400, 800)).toBe(108);
  });

  it("stops at the bars while they are in use", () => {
    expect(revealOpened({ ...view, barsGo: () => false }, 500, 1400)).toBe(300);
    expect(revealOpened({ ...view, barsGo: () => false }, 200, 800)).toBe(0);
  });

  it("scrolls up to an item whose top is cut off", () => {
    expect(revealOpened(view, 300, 400, 150)).toBe(-58);
    expect(revealOpened({ ...view, bars: 0, passed: true }, 300, 400, 20)).toBe(-48);
  });

  it("stops on the way up when the details reach the bottom", () => {
    expect(revealOpened({ ...view, barsGo: () => false }, 300, 650, -400)).toBe(-42);
    expect(revealOpened({ ...view, passed: true }, 300, 650, -400)).toBe(-42);
  });

  it("sends the bars away when an item cut off by them only fits without", () => {
    const passed = { ...view, passed: true };
    expect(revealOpened(passed, 300, 690, 150)).toBe(-1);
    expect(revealOpened(passed, 154, 752, 154)).toBe(60);
  });

  it("holds the bars away while it scrolls up without them, and leaves them be where they fit", () => {
    let asked = 0;
    const barsGo = (): boolean => ++asked > 0;
    revealOpened({ ...view, barsGo }, 300, 400, 150);
    expect(asked).toBe(0);
    revealOpened({ ...view, barsGo, bars: 0, passed: true }, 300, 400, 20);
    expect(asked).toBe(1);
  });

  it("stays put when the whole item is on screen", () => {
    expect(revealOpened(view, 300, 690, 200)).toBe(0);
    expect(revealOpened({ ...view, bars: 0 }, 300, 690, 60)).toBe(0);
  });

  it("leaves a row no scroll could clear of the bars where it is", () => {
    expect(revealOpened(view, 190, 1400)).toBe(0);
  });
});
