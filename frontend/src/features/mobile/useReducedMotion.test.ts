import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useReducedMotion } from "./useReducedMotion";

describe("useReducedMotion", () => {
  it("reads and follows prefers-reduced-motion", () => {
    const listeners: Array<() => void> = [];
    const media = {
      matches: false,
      addEventListener: (_: string, fn: () => void) => listeners.push(fn),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal("matchMedia", vi.fn(() => media));
    const { result, unmount } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
    media.matches = true;
    act(() => listeners.forEach((fn) => fn()));
    expect(result.current).toBe(true);
    unmount();
    vi.unstubAllGlobals();
  });
});
