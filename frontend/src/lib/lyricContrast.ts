import { AMBIENT_DIM, type CoverArt } from "./coverArt";

export interface ImmersiveScrim {
  top: number;
  mid: number;
  bottom: number;
}

export interface LyricContrastPalette {
  /** White emphasis; always pure white in the immersive player. */
  emphasis: string;
  /** Grey for unsung words and every line without emphasis. */
  muted: string;
  /** Slightly dimmer grey for translations and notes. */
  faint: string;
  /** Channels used by the soft white glow. */
  glowRgb: string;
  /** Black scrim alphas at the top, 55 % and bottom of the backdrop. */
  scrim: ImmersiveScrim;
  /** Worst-case displayed background luminance behind the lyrics, 0–1 (sRGB). */
  effectiveBackground: number;
}

/** Ceiling for the displayed background luminance behind lyrics. */
export const LYRIC_BG_LUMA = 0.16;
const BASE_SCRIM: ImmersiveScrim = { top: 0.22, mid: 0.52, bottom: 0.9 };

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);

export function srgbToLinear(value: number): number {
  const v = clamp01(value);
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

export function linearToSrgb(value: number): number {
  const v = clamp01(value);
  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
}

/** WCAG relative luminance from an sRGB colour, channels 0–255. */
export function relativeLuminance(rgb: [number, number, number]): number {
  return (
    0.2126 * srgbToLinear(rgb[0] / 255) +
    0.7152 * srgbToLinear(rgb[1] / 255) +
    0.0722 * srgbToLinear(rgb[2] / 255)
  );
}

export function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

function greyForRatio(ratio: number, backgroundSrgb: number): number {
  const bgLinear = srgbToLinear(backgroundSrgb);
  // A small margin keeps 8-bit rounding and compositing above the target.
  const needed = (ratio + 0.05) * (bgLinear + 0.05) - 0.05;
  // Round the grey channel up so integer output never falls below the ratio.
  return Math.min(255, Math.max(0, Math.ceil(clamp01(linearToSrgb(needed)) * 255)));
}

/**
 * Contrast-aware palette for the immersive lyrics.
 *
 * The processed cover's brightest pixel is multiplied by the shader dim; if it
 * still exceeds the luminance ceiling, the black scrim is raised just enough
 * to bring it down. Grey levels for the non-emphasised text are then chosen to
 * keep WCAG AA (4.5:1) against that worst-case background, and notes/faint
 * text keep at least 3.5:1. Dark covers keep the light base scrim so their
 * colours remain visible.
 */
export function buildImmersiveContrast(
  art: Pick<CoverArt, "peak"> | null,
): LyricContrastPalette {
  const peak = art && Number.isFinite(art.peak) ? clamp01(art.peak) : 0.25;
  // 1.08 headroom for the shader's saturation/contrast lift.
  const basePeak = Math.min(1, peak * AMBIENT_DIM * 1.08);
  const needed = basePeak > LYRIC_BG_LUMA ? 1 - LYRIC_BG_LUMA / basePeak : 0;
  const top = Math.max(BASE_SCRIM.top, Math.min(0.86, needed));
  const mid = Math.max(BASE_SCRIM.mid, Math.min(0.93, needed + 0.06));
  const bottom = Math.max(BASE_SCRIM.bottom, Math.min(0.97, needed + 0.22));
  const effectiveBackground = Math.min(LYRIC_BG_LUMA, basePeak * (1 - top));
  const mutedValue = greyForRatio(4.5, effectiveBackground);
  const faintValue = greyForRatio(3.5, effectiveBackground);
  return {
    emphasis: "#ffffff",
    muted: `rgb(${mutedValue}, ${mutedValue}, ${mutedValue})`,
    faint: `rgb(${faintValue}, ${faintValue}, ${faintValue})`,
    glowRgb: "255, 255, 255",
    scrim: { top, mid, bottom },
    effectiveBackground,
  };
}

/** CSS custom properties consumed by the lyric renderer. */
export function lyricPaletteStyle(palette: LyricContrastPalette): Record<string, string> {
  return {
    "--lyric-emphasis": palette.emphasis,
    "--lyric-dim": palette.muted,
    "--lyric-faint": palette.faint,
    "--lyric-glow-rgb": palette.glowRgb,
  };
}
