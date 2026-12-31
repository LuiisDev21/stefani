import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// The Wails runtime starts a DOM polling interval at import time; in jsdom it
// can fire after a test environment is torn down. Keep the runtime surface the
// UI tests touch, without the drag-handler polling.
vi.mock("@wailsio/runtime", () => ({
  Events: { On: vi.fn(() => () => {}), Emit: vi.fn(() => Promise.resolve()) },
  Window: { IsMaximised: vi.fn(() => Promise.resolve(false)) },
  System: { IsMac: vi.fn(() => false) },
}));

// jsdom has no media playback; components under test only need the element to
// exist and to expose the properties the store touches. Node tests (the
// offline audio renders) have no window at all, so this is guarded.
if (typeof window !== "undefined" && typeof window.HTMLMediaElement !== "undefined") {
  Object.defineProperty(window.HTMLMediaElement.prototype, "play", {
    configurable: true,
    value: () => Promise.resolve(),
  });
  Object.defineProperty(window.HTMLMediaElement.prototype, "pause", {
    configurable: true,
    value: () => undefined,
  });
  Object.defineProperty(window.HTMLMediaElement.prototype, "load", {
    configurable: true,
    value: () => undefined,
  });
}
