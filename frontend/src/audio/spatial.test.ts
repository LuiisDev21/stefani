import { describe, expect, it } from "vitest";
import { SPATIAL_MODES, clampAudioSettings, equalPowerGains } from "./settings";
import { channelLevels, normalizationGain } from "./outputStage";

describe("spatial and output graph safety", () => {
  it("never mutes the dry/wet path when activating or changing any spatial mode", () => {
    for (const mode of SPATIAL_MODES) {
      for (const mix of [0, 25, 50, 75, 100]) {
        const settings = clampAudioSettings({
          spatial: { enabled: true, mode, mix, intensity: 55, speed: 0.06, direction: 1, distance: 2.5, reverb: 22, width: 100 },
        });
        const { dry, wet } = equalPowerGains(settings.spatial.mix);
        expect(dry + wet).toBeGreaterThan(0.99);
        expect(dry * dry + wet * wet).toBeCloseTo(1, 6);
      }
    }
  });

  it("keeps at least one output channel audible across every balance and normalization setting", () => {
    for (const balance of [-100, -50, 0, 50, 100]) {
      const [left, right] = channelLevels(balance / 100);
      expect(left + right).toBeGreaterThan(0.99);
      expect(Math.max(left, right)).toBeGreaterThan(0.49);
    }
    expect(normalizationGain(0.28)).toBeGreaterThan(0);
    expect(normalizationGain(0.0001)).toBeGreaterThan(0);
  });
});
