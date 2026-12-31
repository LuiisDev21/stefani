import { describe, expect, it } from "vitest";
import { resolveSwipe } from "./useSwipeGesture";

describe("resolveSwipe", () => {
  it("recognizes vertical swipes past the threshold", () => {
    expect(resolveSwipe(4, -60, 48)).toBe("up");
    expect(resolveSwipe(-3, 52, 48)).toBe("down");
  });

  it("ignores short or horizontal-dominant gestures", () => {
    expect(resolveSwipe(0, 20, 48)).toBeNull();
    expect(resolveSwipe(90, -20, 48)).toBeNull();
  });

  it("recognizes horizontal swipes when configured", () => {
    expect(resolveSwipe(-70, 4, 48, "horizontal")).toBe("left");
    expect(resolveSwipe(70, 4, 48, "horizontal")).toBe("right");
    expect(resolveSwipe(10, -70, 48, "horizontal")).toBeNull();
  });
});
