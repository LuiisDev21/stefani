import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveAndroidArtwork, sendAndroidPlayback } from "./androidBridge";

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
      artworkUrl: "https://example.test/cover.jpg",
    });
    expect(stefaniPlayback).toHaveBeenCalledTimes(1);
    expect(JSON.parse(stefaniPlayback.mock.calls[0][0])).toEqual({
      state: "playing",
      title: "Slow Morning",
      artist: "Stefani Studio",
      durationMs: 53000,
      positionMs: 12000,
      artworkUrl: "https://example.test/cover.jpg",
    });
  });

  it("is a no-op outside the Android app", () => {
    expect(() => sendAndroidPlayback({ state: "stopped" })).not.toThrow();
  });
});

describe("resolveAndroidArtwork", () => {
  it("passes public URLs and data URLs through for the service to load", async () => {
    await expect(resolveAndroidArtwork("https://example.test/cover.jpg")).resolves.toBe(
      "https://example.test/cover.jpg",
    );
    await expect(resolveAndroidArtwork("data:image/png;base64,AAAA")).resolves.toBe(
      "data:image/png;base64,AAAA",
    );
    await expect(resolveAndroidArtwork("")).resolves.toBe("");
  });

  it("fetches relative covers and returns a data URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const result = await resolveAndroidArtwork("/media/cover");
      expect(fetchMock).toHaveBeenCalledWith("/media/cover");
      expect(result.startsWith("data:image/png;base64,")).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
