import { beforeEach, describe, expect, it, vi } from "vitest";

const attach = vi.hoisted(() =>
  vi.fn(() => ({ supported: true, hrtf: false })),
);

vi.mock("../audio/engine", () => ({
  audioEngine: { attach, apply: vi.fn(), load: vi.fn() },
}));
vi.mock("../lib/api", () => ({
  api: { audioSettings: vi.fn().mockResolvedValue(null) },
}));
vi.mock("./playerStore", () => ({
  ensureAudioElement: vi.fn(() => ({})),
}));

import { useAudio } from "./audioStore";
import { setAndroidPlatform } from "../lib/platform";

beforeEach(() => {
  attach.mockClear();
  useAudio.setState({ loaded: false, unsupported: null });
  setAndroidPlatform(false);
});

describe("audioStore.load", () => {
  it("skips Web Audio on Android and reports native playback", async () => {
    setAndroidPlatform(true);
    await useAudio.getState().load();
    expect(attach).not.toHaveBeenCalled();
    expect(useAudio.getState().unsupported).toContain("Android");
  });

  it("attaches the Web Audio graph on desktop", async () => {
    await useAudio.getState().load();
    expect(attach).toHaveBeenCalledTimes(1);
    expect(useAudio.getState().unsupported).toBeNull();
  });
});
