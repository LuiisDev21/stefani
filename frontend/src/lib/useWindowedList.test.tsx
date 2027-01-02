import { describe, expect, it } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useWindowedList, windowRange } from "./useWindowedList";

describe("windowRange", () => {
  it("returns a bounded window with overscan and clamps at the edges", () => {
    expect(windowRange(2000, 0, 600, 60, 100, 8)).toEqual({ start: 0, end: 19 });
    const middle = windowRange(2000, 3000, 600, 60, 100, 8);
    expect(middle.start).toBeLessThan(60);
    expect(middle.end).toBeGreaterThan(60);
    expect(middle.end - middle.start).toBeLessThanOrEqual(30);
    const last = windowRange(2000, 200000, 600, 60, 0, 8);
    expect(last.end).toBe(2000);
    expect(last.start).toBeLessThan(2000);
  });
});

describe("useWindowedList", () => {
  it("renders the full list below the threshold and windows large lists", () => {
    const small = renderHook(() => useWindowedList({ count: 50, rowHeight: 60 }));
    expect(small.result.current.windowed).toBe(false);
    expect(small.result.current.start).toBe(0);
    expect(small.result.current.end).toBe(50);

    const large = renderHook(() => useWindowedList({ count: 2000, rowHeight: 60 }));
    expect(large.result.current.windowed).toBe(true);
    expect(large.result.current.end - large.result.current.start).toBeLessThan(80);
    expect(large.result.current.topSpacer).toBe(0);
    expect(large.result.current.bottomSpacer).toBeGreaterThan(0);
  });

  it("pins a focused row inside the window", () => {
    const { result } = renderHook(() => useWindowedList({ count: 2000, rowHeight: 60 }));
    act(() => result.current.pin(1500));
    expect(result.current.start).toBeLessThanOrEqual(1500);
    expect(result.current.end).toBeGreaterThan(1500);
    act(() => result.current.pin(null));
  });
});
