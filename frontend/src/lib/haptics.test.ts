import { beforeEach, describe, expect, it, vi } from "vitest";
import { haptic, resetHapticThrottle } from "./haptics";

describe("haptics", () => {
  beforeEach(() => {
    resetHapticThrottle();
    delete (window as unknown as { wails?: unknown }).wails;
  });

  it("is a no-op without the Android bridge", () => {
    expect(haptic("selection", 1000)).toBe(false);
  });

  it("forwards supported types to the Android bridge", () => {
    const stefaniHaptic = vi.fn();
    (window as unknown as { wails: { stefaniHaptic: typeof stefaniHaptic } }).wails = { stefaniHaptic };
    expect(haptic("impact-medium", 1000)).toBe(true);
    expect(stefaniHaptic).toHaveBeenCalledWith("impact-medium");
  });

  it("throttles repeated calls in the same window", () => {
    const stefaniHaptic = vi.fn();
    (window as unknown as { wails: { stefaniHaptic: typeof stefaniHaptic } }).wails = { stefaniHaptic };
    expect(haptic("selection", 2000)).toBe(true);
    expect(haptic("selection", 2010)).toBe(false);
    expect(haptic("selection", 2045)).toBe(true);
    expect(stefaniHaptic).toHaveBeenCalledTimes(2);
  });

  it("swallows bridge failures", () => {
    (window as unknown as { wails: { stefaniHaptic: () => void } }).wails = {
      stefaniHaptic: () => { throw new Error("no vibrator"); },
    };
    expect(haptic("error", 3000)).toBe(false);
  });
});
