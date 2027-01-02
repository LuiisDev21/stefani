import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useThemeStore } from "../../stores/themeStore";
import { WavyProgress } from "./WavyProgress";

const onSeek = vi.fn();
const props = { valueMs: 4000, totalMs: 10000, onSeek };

function fakeMotion(matches: boolean) {
  return { matches, addEventListener: vi.fn(), removeEventListener: vi.fn() };
}

beforeEach(() => {
  useThemeStore.setState({ accentMode: "theme", coverAccent: null });
  onSeek.mockClear();
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue(fakeMotion(false)));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(SVGElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 300 } as DOMRect);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("WavyProgress", () => {
  it("tints the played portion and playhead only while using a cover color", () => {
    const { container } = render(<WavyProgress {...props} playing={false} />);
    const wave = container.querySelector("path")!;
    expect(wave).toHaveAttribute("stroke", "var(--color-ink)");
    act(() => useThemeStore.setState({ accentMode: "cover", coverAccent: "#db8b72" }));
    expect(wave).toHaveAttribute("stroke", "#db8b72");
    expect(container.querySelector("[data-wave-head]")).toHaveAttribute("fill", "#db8b72");
    expect(container.querySelector("[data-wave-start]")).toHaveAttribute("fill", "#db8b72");
    expect(container.querySelector("line")).toHaveAttribute("stroke", "var(--color-line-strong)");
    act(() => useThemeStore.setState({ accentMode: "theme" }));
    expect(wave).toHaveAttribute("stroke", "var(--color-ink)");
  });

  it("keeps the neutral immersive stroke with no usable cover", () => {
    useThemeStore.setState({ accentMode: "cover", coverAccent: null });
    const { container } = render(<WavyProgress {...props} tone="dark" playing={false} />);
    expect(container.querySelector("path")).toHaveAttribute("stroke", "rgba(255,255,255,0.95)");
    fireEvent.keyDown(screen.getByRole("slider"), { key: "ArrowRight" });
    expect(onSeek).toHaveBeenCalledWith(9000);
  });

  it("does not draw frame by frame while paused or with reduced motion", () => {
    const motion = fakeMotion(true);
    vi.mocked(window.matchMedia).mockReturnValue(motion as unknown as MediaQueryList);
    const raf = vi.spyOn(window, "requestAnimationFrame");
    const { container, rerender } = render(<WavyProgress {...props} />);
    expect(container.querySelector("path")).toHaveAttribute("d", "M3.4 14 H120.68");
    expect(raf).not.toHaveBeenCalled();
    rerender(<WavyProgress {...props} playing={false} valueMs={7000} />);
    expect(container.querySelector("path")).toHaveAttribute("d", "M3.4 14 H208.64");
    expect(raf).not.toHaveBeenCalled();
  });

  it("suspends hidden frames and resumes when the document becomes visible", () => {
    let hidden = true;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event("visibilitychange"));
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    try {
      const { unmount } = render(<WavyProgress {...props} playing />);
      expect(raf).not.toHaveBeenCalled();
      hidden = false;
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(raf).toHaveBeenCalled();
      unmount();
      const callsAfterUnmount = raf.mock.calls.length;
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(raf.mock.calls.length).toBe(callsAfterUnmount);
    } finally {
      hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
      Reflect.deleteProperty(document, "hidden");
      raf.mockRestore();
    }
  });
});
