import { afterEach, describe, expect, it, vi } from "vitest";
import { sendAndroidPlayback } from "./androidBridge";

afterEach(() => {
  delete (window as unknown as { wails?: unknown }).wails;
});

describe("sendAndroidPlayback", () => {
  it("forwards the player state to the Android bridge as JSON", () => {
    const stefaniPlayback = vi.fn();
    (window as unknown as { wails: { stefaniPlayback: typeof stefaniPlayback } }).wails = { stefaniPlayback };
    sendAndroidPlayback({
      state: "playing",
      title: "Slow Morning",
      artist: "Stefani Studio",
      durationMs: 53000,
      positionMs: 12000,
    });
    expect(stefaniPlayback).toHaveBeenCalledTimes(1);
    expect(JSON.parse(stefaniPlayback.mock.calls[0][0])).toEqual({
      state: "playing",
      title: "Slow Morning",
      artist: "Stefani Studio",
      durationMs: 53000,
      positionMs: 12000,
    });
  });

  it("is a no-op outside the Android app", () => {
    expect(() => sendAndroidPlayback({ state: "stopped" })).not.toThrow();
  });
});
