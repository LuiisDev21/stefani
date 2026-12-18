import { describe, expect, it } from "vitest";
import { CoverBeat } from "./useCoverPulse";

describe("cover beat detection", () => {
  it("pulses for separated peaks, not for sustained bass or silence", () => {
    const beat = new CoverBeat();
    expect(beat.sample(0, 0)).toBe(false);
    expect(beat.sample(75, 33)).toBe(true);
    expect(beat.sample(82, 66)).toBe(false);
    for (let time = 99; time < 790; time += 33) expect(beat.sample(82, time)).toBe(false);
    for (let time = 792; time < 990; time += 33) expect(beat.sample(0, time)).toBe(false);
    expect(beat.sample(77, 990)).toBe(true);
  });

  it("does not mistake the first sample or a quiet drift for an onset", () => {
    const beat = new CoverBeat();
    expect(beat.sample(68, 0)).toBe(false);
    for (let i = 1; i <= 12; i++) expect(beat.sample(68 + i, i * 33)).toBe(false);
  });
});
