import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AmbientBackdrop } from "./AmbientBackdrop";

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("AmbientBackdrop", () => {
  it("renders the fallback canvas and unmounts cleanly without animation frames", () => {
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    const { container, unmount } = render(<AmbientBackdrop active={false} />);
    expect(container.querySelector("canvas")).not.toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
    unmount();
    expect(raf).not.toHaveBeenCalled();
    raf.mockRestore();
  });

  it("stays inert while hidden and does not leak animation frames after cleanup", () => {
    let hidden = true;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event("visibilitychange"));
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    try {
      const { container, unmount } = render(<AmbientBackdrop active />);
      expect(container.querySelector("canvas")).not.toBeNull();
      expect(raf).not.toHaveBeenCalled();
      hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
      unmount();
      const after = raf.mock.calls.length;
      document.dispatchEvent(new Event("visibilitychange"));
      expect(raf.mock.calls.length).toBe(after);
    } finally {
      hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
      Reflect.deleteProperty(document, "hidden");
      raf.mockRestore();
    }
  });
});
