import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { defaultAudioSettings } from "../../audio/settings";

const audioState = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const attach = vi.hoisted(() => vi.fn(() => ({ supported: true, hrtf: false })));

vi.mock("../../stores/audioStore", () => ({
  useAudio: Object.assign(
    (selector: (state: Record<string, unknown>) => unknown) => selector(audioState.current),
    { getState: () => audioState.current },
  ),
}));
vi.mock("../../stores/playerStore", () => ({ ensureAudioElement: vi.fn(() => ({})) }));
vi.mock("../../audio/engine", () => ({
  audioEngine: {
    attach,
    apply: vi.fn(),
    frequencyResponse: vi.fn(() => null),
    readPosition: vi.fn(() => ({ x: 0, y: 0, z: 0 })),
    readSpectrum: vi.fn(() => false),
    getContext: vi.fn(),
  },
}));
vi.mock("./OutputPanel", () => ({ OutputPanel: () => <div data-testid="output-panel" /> }));
const android = vi.hoisted(() => ({ value: false }));
vi.mock("../../lib/platform", () => ({ isAndroidPlatform: () => android.value }));

import { AudioPanel } from "./AudioPanel";

function state(overrides: Record<string, unknown> = {}) {
  return {
    settings: defaultAudioSettings(),
    loaded: true,
    unsupported: null,
    processingEnabled: true,
    hrtf: false,
    setEqEnabled: vi.fn(),
    setPreset: vi.fn(),
    setBand: vi.fn(),
    setPreamp: vi.fn(),
    resetEq: vi.fn(),
    setSpatialEnabled: vi.fn(),
    setSpatialMode: vi.fn(),
    setSpatial: vi.fn(),
    resetSpatial: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  android.value = false;
  audioState.current = state();
  for (const name of ["scrollIntoView", "hasPointerCapture", "releasePointerCapture", "setPointerCapture"]) {
    if (!(name in Element.prototype)) Object.defineProperty(Element.prototype, name, { configurable: true, value: () => false });
  }
  class IntersectionObserverMock {
    observe() {}
    disconnect() {}
  }
  (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = IntersectionObserverMock;
});

afterEach(() => cleanup());

describe("AudioPanel spatial controls", () => {
  it("renders the six modes and calls the spatial setters with the expected values", () => {
    const settings = defaultAudioSettings();
    settings.spatial.enabled = true;
    settings.spatial.mode = "subtle";
    const setters = state({ settings });
    audioState.current = setters;
    render(<AudioPanel />);

    expect(screen.getByTestId("output-panel")).toBeInTheDocument();
    for (const label of ["Apagado", "Suave", "Órbita", "Ancho", "Inmersivo", "Personalizado"]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole("button", { name: "Órbita" }));
    expect(setters.setSpatialMode).toHaveBeenCalledWith("orbit");
    fireEvent.click(screen.getByRole("button", { name: "Sentido horario" }));
    expect(setters.setSpatial).toHaveBeenCalledWith("direction", -1);
    fireEvent.change(screen.getByRole("slider", { name: "Intensidad espacial" }), { target: { value: "80" } });
    expect(setters.setSpatial).toHaveBeenCalledWith("intensity", 80);
    fireEvent.change(screen.getByRole("slider", { name: "Amplitud estéreo" }), { target: { value: "150" } });
    expect(setters.setSpatial).toHaveBeenCalledWith("width", 150);
  });

  it("shows the non-blocking notice and disables effects when processing is unavailable", () => {
    const disabled = state({ unsupported: "Android no pudo abrir el procesamiento de audio local.", processingEnabled: false });
    audioState.current = disabled;
    render(<AudioPanel />);

    expect(screen.getByText(/Android no pudo abrir el procesamiento de audio local/)).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Ecualizador" })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "Audio espacial" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Órbita" })).toBeDisabled();
    expect(screen.getByRole("slider", { name: "Intensidad espacial" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Restablecer el ecualizador" })).toBeDisabled();
  });

  it("attaches the graph on Android only when processing was confirmed", () => {
    android.value = true;
    audioState.current = state({ processingEnabled: true });
    render(<AudioPanel />);
    expect(attach).toHaveBeenCalledTimes(1);
  });

  it("does not attach the graph on Android when processing fell back", () => {
    android.value = true;
    audioState.current = state({ processingEnabled: false, unsupported: "sin loopback" });
    render(<AudioPanel />);
    expect(attach).not.toHaveBeenCalled();
  });

  it("does not schedule spectrum or radar frames while the document is hidden", () => {
    const settings = defaultAudioSettings();
    settings.spatial.enabled = true;
    settings.spatial.mode = "orbit";
    audioState.current = state({ settings });
    let hidden = true;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event("visibilitychange"));
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    try {
      const { unmount } = render(<AudioPanel />);
      expect(raf).not.toHaveBeenCalled();
      hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
      expect(raf).toHaveBeenCalled();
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

describe("AudioPanel EQ and lifecycle", () => {
  it("stays hidden until the audio store is loaded", () => {
    audioState.current = state({ loaded: false });
    render(<AudioPanel />);
    expect(screen.queryByTestId("output-panel")).toBeNull();
    expect(screen.queryByRole("switch", { name: "Ecualizador" })).toBeNull();
  });

  it("wires EQ, preamp, reset and keeps output controls visible", () => {
    const settings = defaultAudioSettings();
    settings.eq.enabled = true;
    const setters = state({ settings });
    audioState.current = setters;
    render(<AudioPanel />);

    expect(screen.getByTestId("output-panel")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "Ecualizador" }));
    expect(setters.setEqEnabled).toHaveBeenCalledWith(false);
    fireEvent.change(screen.getByRole("slider", { name: "Banda 31 hercios" }), { target: { value: "6" } });
    expect(setters.setBand).toHaveBeenCalledWith(0, 6);
    fireEvent.change(screen.getByRole("slider", { name: "Preamplificador" }), { target: { value: "18" } });
    expect(setters.setPreamp).toHaveBeenCalledWith(6);
    fireEvent.click(screen.getByRole("button", { name: "Restablecer el ecualizador" }));
    expect(setters.resetEq).toHaveBeenCalled();
  });

  it("reuses the spectrum buffer and draws at most ~30 fps", async () => {
    const { act } = await import("@testing-library/react");
    const engine = await import("../../audio/engine");
    const readSpectrum = vi.spyOn(engine.audioEngine, "readSpectrum").mockReturnValue(false);
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      fillStyle: "",
    } as unknown as CanvasRenderingContext2D);
    class VisibleObserver {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
      }
      disconnect() {}
    }
    vi.stubGlobal("IntersectionObserver", VisibleObserver);
    const frames: FrameRequestCallback[] = [];
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    audioState.current = state();
    const { unmount } = render(<AudioPanel />);
    await vi.waitFor(() => expect(frames.length).toBeGreaterThan(0));
    const run = (timestamp: number) => {
      act(() => {
        const callback = frames.shift();
        callback?.(timestamp);
      });
    };
    run(0);
    run(16);
    expect(readSpectrum).not.toHaveBeenCalled();
    run(40);
    expect(readSpectrum).toHaveBeenCalledTimes(1);
    const firstBuffer = readSpectrum.mock.calls[0][0];
    run(50);
    run(80);
    expect(readSpectrum).toHaveBeenCalledTimes(2);
    expect(readSpectrum.mock.calls[1][0]).toBe(firstBuffer);
    unmount();
    getContext.mockRestore();
    raf.mockRestore();
    readSpectrum.mockRestore();
  });
});
