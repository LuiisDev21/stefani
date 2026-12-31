import { describe, expect, it } from "vitest";
import { adaptiveContext, windowClassForWidth } from "./useAdaptiveLayout";

describe("useAdaptiveLayout helpers", () => {
  it("maps widths to Material 3 Adaptive window classes", () => {
    expect(windowClassForWidth(320)).toBe("compact");
    expect(windowClassForWidth(599)).toBe("compact");
    expect(windowClassForWidth(600)).toBe("medium");
    expect(windowClassForWidth(839)).toBe("medium");
    expect(windowClassForWidth(840)).toBe("expanded");
    expect(windowClassForWidth(1280)).toBe("expanded");
  });

  it("derives orientation, two-pane and context fields", () => {
    const compact = adaptiveContext(360, 800, false, 1.3);
    expect(compact.windowClass).toBe("compact");
    expect(compact.orientation).toBe("portrait");
    expect(compact.twoPane).toBe(false);
    expect(compact.fontScale).toBe(1.3);
    expect(compact.insets).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });

    const landscape = adaptiveContext(800, 360, true, 1);
    expect(landscape.orientation).toBe("landscape");
    expect(landscape.twoPane).toBe(true);
    expect(landscape.reducedMotion).toBe(true);

    expect(adaptiveContext(1100, 800).windowClass).toBe("expanded");
  });
});
