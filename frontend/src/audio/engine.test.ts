import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioEngine } from "./engine";
import { defaultAudioSettings } from "./settings";

function parameter(value = 0) {
  return {
    value,
    cancelScheduledValues: vi.fn(),
    cancelAndHoldAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
  };
}

function node() {
  return {
    connect: vi.fn((destination: unknown) => destination),
    disconnect: vi.fn(),
    gain: parameter(),
    frequency: parameter(),
    Q: parameter(),
    threshold: parameter(),
    knee: parameter(),
    ratio: parameter(),
    attack: parameter(),
    release: parameter(),
    positionX: parameter(),
    positionY: parameter(),
    positionZ: parameter(),
    panningModel: "HRTF",
    distanceModel: "inverse",
    refDistance: 1,
    rolloffFactor: 0.6,
    maxDistance: 30,
    coneInnerAngle: 360,
    fftSize: 2048,
    smoothingTimeConstant: 0.8,
    minDecibels: -90,
    maxDecibels: -10,
    channelCount: 1,
    channelCountMode: "explicit",
    channelInterpretation: "speakers",
    getFloatTimeDomainData: vi.fn(),
    getByteFrequencyData: vi.fn(),
    getFrequencyResponse: vi.fn(),
  };
}

class FakeAudioContext {
  currentTime = 0;
  state = "running";
  sampleRate = 44100;
  destination = node();
  createGain() { return node(); }
  createBiquadFilter() { return node(); }
  createPanner() { return node(); }
  createConvolver() { return node(); }
  createChannelSplitter() { return node(); }
  createChannelMerger() { return node(); }
  createDynamicsCompressor() { return node(); }
  createAnalyser() { return node(); }
  createMediaElementSource() { return node(); }
  createBuffer(_channels: number, length: number, rate: number) {
    return { duration: length / rate, getChannelData: () => new Float32Array(length) };
  }
  close() { return Promise.resolve(); }
  resume() { return Promise.resolve(); }
}

function spatialSettings(mode: "off" | "subtle" | "orbit" | "wide" | "immersive" | "custom") {
  const settings = defaultAudioSettings();
  settings.spatial.enabled = mode !== "off";
  settings.spatial.mode = mode;
  return settings;
}

let engine: AudioEngine;
let audio: HTMLAudioElement;

beforeEach(() => {
  vi.stubGlobal("AudioContext", FakeAudioContext);
  engine = new AudioEngine();
  audio = document.createElement("audio");
});

afterEach(() => {
  engine.dispose();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("AudioEngine spatial orbit scheduling", () => {
  it("runs the orbit interval only for orbit/immersive spatial modes and stops it on disable or dispose", () => {
    const setI = vi.spyOn(window, "setInterval");
    const clearI = vi.spyOn(window, "clearInterval");
    const status = engine.attach(audio);
    expect(status.supported).toBe(true);

    engine.apply(spatialSettings("orbit"));
    expect(setI).toHaveBeenCalledTimes(1);
    expect(clearI).not.toHaveBeenCalled();

    engine.apply(spatialSettings("wide"));
    expect(clearI).toHaveBeenCalledTimes(1);
    engine.apply(spatialSettings("subtle"));
    expect(setI).toHaveBeenCalledTimes(1);

    engine.apply(spatialSettings("immersive"));
    expect(setI).toHaveBeenCalledTimes(2);
    engine.apply(spatialSettings("off"));
    expect(clearI).toHaveBeenCalledTimes(2);
    engine.apply(spatialSettings("orbit"));
    expect(setI).toHaveBeenCalledTimes(3);
    engine.dispose();
    expect(clearI).toHaveBeenCalledTimes(3);
  });

  it("preserves crossfade output settings and keeps the analyser readable", () => {
    expect(engine.attach(audio).supported).toBe(true);
    const settings = defaultAudioSettings();
    settings.output = { normalize: false, mono: false, balance: 0, crossfade: true };
    engine.apply(settings);
    expect(engine.crossfadeEnabled()).toBe(true);
    expect(engine.readPosition()).toEqual({ x: expect.any(Number), y: expect.any(Number), z: expect.any(Number) });
    expect(engine.readSpectrum(new Uint8Array(64))).toBe(true);
    settings.output.crossfade = false;
    engine.apply(settings);
    expect(engine.crossfadeEnabled()).toBe(false);
  });
});
