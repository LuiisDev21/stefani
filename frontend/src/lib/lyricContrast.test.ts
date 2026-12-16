import { describe, expect, it } from "vitest";
import {
  buildImmersiveContrast,
  contrastRatio,
  LYRIC_BG_LUMA,
  relativeLuminance,
  srgbToLinear,
  linearToSrgb,
} from "./lyricContrast";

function grey(value: number): [number, number, number] {
  const v = Math.round(value);
  return [v, v, v];
}

describe("lyricContrast", () => {
  it("round-trips sRGB linearization and computes contrast ratios", () => {
    expect(linearToSrgb(srgbToLinear(0.42))).toBeCloseTo(0.42, 4);
    expect(contrastRatio([255, 255, 255], [0, 0, 0])).toBeCloseTo(21, 2);
    expect(relativeLuminance([255, 255, 255])).toBeCloseTo(1, 4);
    expect(contrastRatio([255, 255, 255], [255, 255, 255])).toBeCloseTo(1, 4);
  });

  it("raises the scrim for bright covers and keeps AA contrast for grey and white", () => {
    const bright = buildImmersiveContrast({ peak: 1 });
    const dark = buildImmersiveContrast({ peak: 0.12 });

    expect(bright.scrim.top).toBeGreaterThan(dark.scrim.top);
    expect(bright.scrim.mid).toBeGreaterThan(dark.scrim.mid);
    expect(bright.effectiveBackground).toBeLessThanOrEqual(LYRIC_BG_LUMA + 1e-6);
    expect(dark.scrim).toEqual({ top: 0.22, mid: 0.52, bottom: 0.9 });

    for (const palette of [bright, dark]) {
      const bg = grey(palette.effectiveBackground * 255);
      const muted = Number(palette.muted.match(/\d+/)?.[0] ?? 0);
      const faint = Number(palette.faint.match(/\d+/)?.[0] ?? 0);
      expect(palette.emphasis).toBe("#ffffff");
      expect(palette.glowRgb).toBe("255, 255, 255");
      expect(contrastRatio([255, 255, 255], bg)).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(grey(muted), bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(grey(faint), bg)).toBeGreaterThanOrEqual(3.5);
    }
  });
});
