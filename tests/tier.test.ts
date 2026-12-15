import { describe, expect, it } from "vitest";
import { TABLET_MIN_PANE, layoutTier, standsAside } from "../src/core/tier";
import { SIDEBAR_MIN_PANE, sidebarVisible } from "../src/core/sidebar";
import { INSPECTOR_MIN_PANE, inspectorVisible } from "../src/core/inspector";

const PHONE = { mobile: true, phone: true };
const TABLET = { mobile: true, phone: false };
const DESKTOP = { mobile: false, phone: false };

describe("layoutTier", () => {
  it("calls a desktop app a desktop at every width", () => {
    for (const paneWidth of [320, 390, 600, 680, 720, 1024, 1200, 1920]) {
      expect(layoutTier({ ...DESKTOP, paneWidth })).toBe("desktop");
    }
  });

  it("calls a phone a phone however it is held", () => {
    // Landscape puts a phone past the width a rail would need. It is still a
    // hand-held screen, and a rail around a two-column wall is the wrong shape.
    for (const paneWidth of [0, 390, 430, 720, 932]) {
      expect(layoutTier({ ...PHONE, paneWidth })).toBe("phone");
    }
  });

  it("gives a tablet the tier its width has room for", () => {
    expect(layoutTier({ ...TABLET, paneWidth: 1024 })).toBe("tablet");
    expect(layoutTier({ ...TABLET, paneWidth: 1366 })).toBe("tablet");
    expect(layoutTier({ ...TABLET, paneWidth: TABLET_MIN_PANE })).toBe("tablet");
    // A tablet in split view is as narrow as a phone and asks for the same shape.
    expect(layoutTier({ ...TABLET, paneWidth: TABLET_MIN_PANE - 1 })).toBe("phone");
    expect(layoutTier({ ...TABLET, paneWidth: 390 })).toBe("phone");
    // A hidden tab reports 0. The widgets skip that measurement; if it ever
    // reached here it would ask for the phone's shape rather than claim a
    // rail has room it could not see.
    expect(layoutTier({ ...TABLET, paneWidth: 0 })).toBe("phone");
  });

  it("puts the tablet threshold where the rail's own threshold already is", () => {
    expect(TABLET_MIN_PANE).toBe(SIDEBAR_MIN_PANE);
  });
});

describe("standsAside", () => {
  it("always stands aside on a phone", () => {
    expect(standsAside("phone", 1024, SIDEBAR_MIN_PANE)).toBe(true);
  });

  it("leaves the rail and the panel beside the wall on a tablet", () => {
    expect(standsAside("tablet", 1024, SIDEBAR_MIN_PANE)).toBe(false);
    expect(standsAside("tablet", 1024, INSPECTOR_MIN_PANE)).toBe(false);
  });

  it("asks the width on a desktop", () => {
    expect(standsAside("desktop", 1200, SIDEBAR_MIN_PANE)).toBe(false);
    expect(standsAside("desktop", SIDEBAR_MIN_PANE - 1, SIDEBAR_MIN_PANE)).toBe(true);
    expect(standsAside("desktop", 600, INSPECTOR_MIN_PANE)).toBe(false);
    expect(standsAside("desktop", INSPECTOR_MIN_PANE - 1, INSPECTOR_MIN_PANE)).toBe(true);
  });

  it("closes the gap the hard-coded 680 left", () => {
    // 700 was a pane where the rail had stood aside and no drawer had taken
    // its place, so there was no rail at all.
    expect(standsAside("desktop", 700, SIDEBAR_MIN_PANE)).toBe(true);
  });

  it("answers the narrower questions the table and the reader ask", () => {
    // A phone keeps its compact shape however wide it is held, so its rows
    // carry the second line and its columns share the pane at any width.
    expect(standsAside("phone", 932, 640)).toBe(true);
    // A tablet at full width has the room for both; a narrow pane of any
    // tier has not.
    expect(standsAside("tablet", 1024, 640)).toBe(false);
    expect(standsAside("desktop", 600, 640)).toBe(true);
    expect(standsAside("tablet", TABLET_MIN_PANE - 1, TABLET_MIN_PANE)).toBe(true);
    expect(standsAside("tablet", 900, TABLET_MIN_PANE)).toBe(false);
  });

  it("puts the panel's column and its sheet on the same line", () => {
    // One threshold each way: exactly one of the two is true at every width,
    // so the panel is never both a column and a sheet, and never neither.
    for (const paneWidth of [320, 500, 559, 560, 600, 680, 720, 1200]) {
      expect(standsAside("desktop", paneWidth, INSPECTOR_MIN_PANE)).toBe(
        !inspectorVisible(paneWidth, false)
      );
      expect(standsAside("desktop", paneWidth, SIDEBAR_MIN_PANE)).toBe(
        !sidebarVisible(paneWidth, false)
      );
    }
  });
});
