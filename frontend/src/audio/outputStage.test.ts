import { describe, expect, it } from "vitest";
import { channelLevels, clampOutput, normalizationGain } from "./outputStage";

describe("listening controls", () => {
  it("preserves the stereo centre and attenuates only the opposite channel", () => {
    expect(channelLevels(0)).toEqual([1,1]);
    expect(channelLevels(-1)).toEqual([1,0]);
    expect(channelLevels(.25)).toEqual([.75,1]);
  });
  it("never raises quiet audio, and bounds the reduction on a very loud input", () => {
    expect(normalizationGain(.01)).toBe(1);
    expect(normalizationGain(.28)).toBeCloseTo(.5);
    expect(normalizationGain(1)).toBe(.355);
    expect(clampOutput({ balance: 150 })).toEqual({ balance: 100, normalize: false, mono: false, crossfade: false });
  });
});

