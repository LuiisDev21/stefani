import { beforeEach, describe, expect, it, vi } from "vitest";

const attach = vi.hoisted(() =>
  vi.fn(() => ({ supported: true, hrtf: false })),
);
const apply = vi.hoisted(() => vi.fn());
const setAudioProcessing = vi.hoisted(() => vi.fn());
const audioCapabilities = vi.hoisted(() => vi.fn());
const saveAudioSettings = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock("../audio/engine", () => ({
  audioEngine: { attach, apply, load: vi.fn() },
}));
vi.mock("../lib/api", () => ({
  api: { audioSettings: vi.fn().mockResolvedValue(null), audioCapabilities, saveAudioSettings },
}));
vi.mock("./playerStore", () => ({
  ensureAudioElement: vi.fn(() => ({})),
  setAudioProcessing,
}));

import { useAudio } from "./audioStore";
import { setAndroidPlatform } from "../lib/platform";
import { defaultAudioSettings } from "../audio/settings";

beforeEach(() => {
  attach.mockClear();
  setAudioProcessing.mockClear();
  audioCapabilities.mockReset();
  vi.unstubAllGlobals();
  useAudio.setState({ loaded: false, unsupported: null, processingEnabled: false });
  setAndroidPlatform(false);
});

describe("audioStore.load", () => {
  it("falls back to native playback on Android when the loopback probe fails", async () => {
    setAndroidPlatform(true);
    audioCapabilities.mockResolvedValue({ processed: true, probeUrl: "http://127.0.0.1:1/health?token=x" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await useAudio.getState().load();
    expect(attach).not.toHaveBeenCalled();
    expect(setAudioProcessing).toHaveBeenLastCalledWith(false);
    expect(useAudio.getState().processingEnabled).toBe(false);
    expect(useAudio.getState().unsupported).toBeTruthy();
  });

  it("attaches Web Audio on Android after a successful loopback probe", async () => {
    setAndroidPlatform(true);
    audioCapabilities.mockResolvedValue({ processed: true, probeUrl: "http://127.0.0.1:1/health?token=x" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    await useAudio.getState().load();
    expect(attach).toHaveBeenCalledTimes(1);
    expect(setAudioProcessing).toHaveBeenLastCalledWith(true);
    expect(useAudio.getState().processingEnabled).toBe(true);
    expect(useAudio.getState().unsupported).toBeNull();
  });

  it("attaches the Web Audio graph on desktop", async () => {
    await useAudio.getState().load();
    expect(attach).toHaveBeenCalledTimes(1);
    expect(setAudioProcessing).toHaveBeenLastCalledWith(true);
    expect(useAudio.getState().unsupported).toBeNull();
  });
});

describe("audioStore spatial persistence", () => {
  it("applies and persists spatial changes immediately, even while effects are in fallback", () => {
    vi.useFakeTimers();
    saveAudioSettings.mockClear();
    apply.mockClear();
    useAudio.setState({
      settings: defaultAudioSettings(),
      loaded: true,
      processingEnabled: false,
      unsupported: "sin loopback",
    });

    useAudio.getState().setSpatialMode("orbit");
    useAudio.getState().setSpatial("intensity", 75);
    expect(useAudio.getState().settings.spatial.mode).toBe("orbit");
    expect(useAudio.getState().settings.spatial.intensity).toBe(75);
    expect(apply).toHaveBeenCalled();

    vi.advanceTimersByTime(400);
    expect(saveAudioSettings).toHaveBeenCalled();
    const saved = JSON.parse(saveAudioSettings.mock.calls.at(-1)![0] as string);
    expect(saved.spatial.mode).toBe("orbit");
    expect(saved.spatial.intensity).toBe(75);
    expect(useAudio.getState().unsupported).toBe("sin loopback");
    vi.useRealTimers();
  });
});
