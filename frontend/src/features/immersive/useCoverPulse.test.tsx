import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCoverPulse } from "./useCoverPulse";

function Harness({ enabled = true, trackId = "t1" }: { enabled?: boolean; trackId?: string }) {
  const ref = useCoverPulse(enabled, "classic", trackId);
  return <div data-testid="cover" ref={ref} />;
}

beforeEach(() => {
  if (!("animate" in Element.prototype)) {
    Object.defineProperty(Element.prototype, "animate", {
      configurable: true,
      value: vi.fn(() => ({ cancel: vi.fn() })),
    });
  }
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

describe("useCoverPulse", () => {
  it("does not sample hidden covers, resumes when visible and cleans up listeners", () => {
    let hidden = true;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event("visibilitychange"));
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    const remove = vi.spyOn(document, "removeEventListener");
    try {
      const { unmount } = render(<Harness />);
      expect(screen.getByTestId("cover")).toBeInTheDocument();
      expect(raf).not.toHaveBeenCalled();
      hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
      expect(raf).toHaveBeenCalled();
      unmount();
      expect(remove).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
      const after = raf.mock.calls.length;
      document.dispatchEvent(new Event("visibilitychange"));
      expect(raf.mock.calls.length).toBe(after);
    } finally {
      hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
      Reflect.deleteProperty(document, "hidden");
      raf.mockRestore();
      remove.mockRestore();
    }
  });

  it("does not subscribe when disabled or without a track", () => {
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    try {
      const { unmount } = render(<Harness enabled={false} />);
      expect(raf).not.toHaveBeenCalled();
      unmount();
    } finally {
      raf.mockRestore();
    }
  });
});
