import { describe, expect, it } from "vitest";
import {
  TABLET_OPEN_ROW_HEIGHT,
  coveredCells,
  RETAP_GUARD_MS,
  pinsInlineBlock,
  progressFromPointer,
  progressPillLabel,
  showsInlineBlock,
  retapClosesRow,
  showsInlineReadingBar,
  showsRowMore,
  showsTabletRowBar,
  sliceInlineQuotes,
  statusForProgress,
  statusPillTap,
  statusPillWords,
  WALL_NARROW_LANE_WIDTH,
  wallPillWidths,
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

  it("leaves a desktop and a phone to their own containers", () => {
    // A desktop keeps the column beside the wall, a phone its sheet: neither
    // has a table with the width to spare, and neither is changed by this.
    expect(showsInlineBlock({ ...ONE_ROW, tier: "desktop" })).toBe(false);
    expect(showsInlineBlock({ ...ONE_ROW, tier: "phone" })).toBe(false);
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
  it("leaves the block in the row it belongs to on a tablet", () => {
    // A thumb dragging the list expects the piece it opened to travel with the
    // row underneath it; a block that holds its place fights the drag.
    expect(pinsInlineBlock("tablet")).toBe(false);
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

describe("showsTabletRowBar", () => {
  it("matches the tablet inline expanded row and uses the 52pt selected height", () => {
    expect(TABLET_OPEN_ROW_HEIGHT).toBe(52);
    expect(showsTabletRowBar(ONE_ROW)).toBe(true);
    expect(showsTabletRowBar({ ...ONE_ROW, tier: "desktop" })).toBe(false);
    expect(showsTabletRowBar({ ...ONE_ROW, tier: "phone" })).toBe(false);
    expect(showsTabletRowBar({ ...ONE_ROW, selectionCount: 2 })).toBe(false);
    expect(showsTabletRowBar({ ...ONE_ROW, selectionMode: true })).toBe(false);
    expect(showsTabletRowBar({ ...ONE_ROW, inspectorHidden: true })).toBe(false);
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
  it("reads Unread at 0, Reading with the percentage from 1 to 99, and Done at 100", () => {
    expect(progressPillLabel(0)).toBe("Unread");
    expect(progressPillLabel(1)).toBe("Reading 1%");
    expect(progressPillLabel(45)).toBe("Reading 45%");
    expect(progressPillLabel(99)).toBe("Reading 99%");
    expect(progressPillLabel(100)).toBe("Done");
  });

  it("clamps and rounds what it is given", () => {
    expect(progressPillLabel(-10)).toBe("Unread");
    expect(progressPillLabel(240)).toBe("Done");
    expect(progressPillLabel(44.6)).toBe("Reading 45%");
    expect(progressPillLabel(0.2)).toBe("Unread");
  });

  it("drops the word Reading in a lane narrower than 280 and keeps it from 280", () => {
    expect(progressPillLabel(45, 279)).toBe("45%");
    expect(progressPillLabel(45, 280)).toBe("Reading 45%");
    expect(progressPillLabel(45, 298)).toBe("Reading 45%");
    expect(progressPillLabel(45, 223)).toBe("45%");
    expect(progressPillLabel(45, 91)).toBe("45%");
    expect(progressPillLabel(1, 223)).toBe("1%");
    expect(progressPillLabel(99, 223)).toBe("99%");
  });

  it("leaves Unread and Done as they are at any width", () => {
    for (const width of [91, 223, 279, 280, 298]) {
      expect(progressPillLabel(0, width)).toBe("Unread");
      expect(progressPillLabel(100, width)).toBe("Done");
    }
  });

  it("keeps the long form when the width is not known", () => {
    expect(progressPillLabel(45, undefined)).toBe("Reading 45%");
    expect(progressPillLabel(45, null)).toBe("Reading 45%");
    expect(progressPillLabel(45, 0)).toBe("Reading 45%");
    expect(progressPillLabel(45, Number.NaN)).toBe("Reading 45%");
  });
});

describe("statusPillWords", () => {
  it("writes Ref. in a lane narrower than 280 and the full word from 280", () => {
    expect(statusPillWords(279).reference).toBe("Ref.");
    expect(statusPillWords(280).reference).toBe("Reference");
  });

  it("takes the wall's own cut when it is given one", () => {
    expect(statusPillWords(295, WALL_NARROW_LANE_WIDTH).reference).toBe("Ref.");
    expect(statusPillWords(296, WALL_NARROW_LANE_WIDTH).reference).toBe("Reference");
    expect(progressPillLabel(45, 295, WALL_NARROW_LANE_WIDTH)).toBe("45%");
    expect(progressPillLabel(45, 296, WALL_NARROW_LANE_WIDTH)).toBe("Reading 45%");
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

describe("sliceInlineQuotes", () => {
  it("returns all entries without a toggle when 0 or 1 quote exists", () => {
    expect(sliceInlineQuotes([], false)).toEqual({ visible: [], hiddenCount: 0, toggleLabel: "" });
    expect(sliceInlineQuotes(["q1"], false)).toEqual({
      visible: ["q1"],
      hiddenCount: 0,
      toggleLabel: "",
    });
  });

  it("shows only the first quote and a Show all N label when collapsed", () => {
    expect(sliceInlineQuotes(["q1", "q2", "q3"], false)).toEqual({
      visible: ["q1"],
      hiddenCount: 2,
      toggleLabel: "Show all 3",
    });
  });

  it("shows all quotes and a Show less label when expanded", () => {
    expect(sliceInlineQuotes(["q1", "q2", "q3"], true)).toEqual({
      visible: ["q1", "q2", "q3"],
      hiddenCount: 0,
      toggleLabel: "Show less",
    });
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

// The widths of the pill words in pt at 11.5 pt type, weight 600 (the lit
// pill's), measured with the system interface font. A pill's box adds 10 pt:
// 1 pt of border and 4 pt of padding on each side.
const PILL_CHROME = 10;
const READING_99_WORD = 76;
const REFERENCE_WORD = 58;

describe("wallPillWidths", () => {
  it("shares what the icon column and gaps leave over, 1 : 1.25 : 1", () => {
    const w = wallPillWidths(298);
    // 298 - 28 padding - 28 icon column - 12 gaps = 230.
    expect(w.seen + w.progress + w.reference).toBeCloseTo(230, 5);
    expect(w.progress / w.seen).toBeCloseTo(1.25, 5);
  });

  it("gives Medium's pills room for the long words", () => {
    const w = wallPillWidths(298);
    expect(w.progress).toBeGreaterThanOrEqual(READING_99_WORD + PILL_CHROME);
    expect(w.reference).toBeGreaterThanOrEqual(REFERENCE_WORD + PILL_CHROME);
  });

  it("holds the same room at the narrow threshold, which is where the words stop being used", () => {
    const w = wallPillWidths(WALL_NARROW_LANE_WIDTH);
    expect(w.progress).toBeGreaterThanOrEqual(READING_99_WORD + PILL_CHROME);
    expect(w.reference).toBeGreaterThanOrEqual(REFERENCE_WORD + PILL_CHROME);
  });

  it("is too tight for the word Reading in Small's 251 lane, which writes 45%", () => {
    expect(wallPillWidths(251).progress).toBeLessThan(READING_99_WORD + PILL_CHROME);
  });

  it("never goes negative in a lane narrower than its own furniture", () => {
    expect(wallPillWidths(40).progress).toBe(0);
  });
});
