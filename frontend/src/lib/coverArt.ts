export const COVER_SIZE = 64;

/**
 * Cover art reduced to the 64×64 texture the ambient backdrop samples.
 *
 * The pipeline is deliberately tiny and runs once per track: find the most
 * representative vivid hue (bucketed, so one noisy pixel cannot win), tint the
 * darkest areas toward it, then soften with three separable box-blur passes.
 * Greyscale covers keep a neutral accent and receive no tint.
 */
export interface CoverArt {
  /** 64×64 RGBA pixels, opaque. */
  pixels: Uint8Array;
  /** Readable accent colour, 0–255. */
  accent: [number, number, number];
  /** Plain average of the original cover, used as the CSS underlay. */
  average: [number, number, number];
  /** Average luminance of the original cover, 0–1. */
  brightness: number;
  /** Luminance of the brightest pixel after tint and blur, 0–1. */
  peak: number;
}

/** Shader dimming applied before the lyric scrim. */
export const AMBIENT_DIM = 0.6;

const TINT = 0.45;
const TINT_LUMA = 110 / 255;
const ACCENT_LUMA = 90 / 255;
const GREY_CHROMA = 0.05;
const VIVID_SHARE = 0.015;
const HUES = 12;

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);
const lumaOf = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Lift a colour to at least `target` luminance by mixing toward white. */
function liftToLuma(r: number, g: number, b: number, target: number): [number, number, number] {
  const luma = lumaOf(r, g, b);
  if (luma >= target) return [r, g, b];
  const t = (target - luma) / Math.max(1 - luma, 1e-6);
  return [r + (1 - r) * t, g + (1 - g) * t, b + (1 - b) * t];
}

/** Darken a colour to at most `target` luminance so it never glows over the sleeve. */
function dimToLuma(r: number, g: number, b: number, target: number): [number, number, number] {
  const luma = lumaOf(r, g, b);
  if (luma <= target || luma <= 1e-6) return [r, g, b];
  const scale = target / luma;
  return [r * scale, g * scale, b * scale];
}

function boxBlur(src: Float32Array<ArrayBufferLike>, size: number, radius: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const window = radius * 2 + 1;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dx = -radius; dx <= radius; dx += 1) {
        const sx = Math.min(size - 1, Math.max(0, x + dx));
        const index = (y * size + sx) * 3;
        r += src[index];
        g += src[index + 1];
        b += src[index + 2];
      }
      const index = (y * size + x) * 3;
      tmp[index] = r / window;
      tmp[index + 1] = g / window;
      tmp[index + 2] = b / window;
    }
  }

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = -radius; dy <= radius; dy += 1) {
        const sy = Math.min(size - 1, Math.max(0, y + dy));
        const index = (sy * size + x) * 3;
        r += tmp[index];
        g += tmp[index + 1];
        b += tmp[index + 2];
      }
      const index = (y * size + x) * 3;
      out[index] = r / window;
      out[index + 1] = g / window;
      out[index + 2] = b / window;
    }
  }
  return out;
}

export function processCover(input: Uint8ClampedArray | Uint8Array, size = COVER_SIZE): CoverArt {
  const count = size * size;
  const rgb = new Float32Array(count * 3);
  const bins = Array.from({ length: HUES }, () => ({ weight: 0, r: 0, g: 0, b: 0, count: 0 }));
  let brightness = 0;
  let chromaTotal = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;

  for (let i = 0; i < count; i += 1) {
    const r = input[i * 4] / 255;
    const g = input[i * 4 + 1] / 255;
    const b = input[i * 4 + 2] / 255;
    rgb[i * 3] = r;
    rgb[i * 3 + 1] = g;
    rgb[i * 3 + 2] = b;
    sumR += r;
    sumG += g;
    sumB += b;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const chroma = max - min;
    const luma = lumaOf(r, g, b);
    brightness += luma;
    chromaTotal += chroma;
    if (chroma <= GREY_CHROMA || max <= 0.05) continue;

    const saturation = chroma / max;
    if (saturation < 0.12) continue;
    let hue: number;
    if (max === r) {
      hue = (g - b) / chroma + (g < b ? 6 : 0);
    } else if (max === g) {
      hue = (b - r) / chroma + 2;
    } else {
      hue = (r - g) / chroma + 4;
    }
    const bin = bins[Math.min(HUES - 1, Math.floor((hue / 6) * HUES))];
    const weight = saturation * (luma * 0.7 + 0.15);
    bin.weight += weight;
    bin.r += r * weight;
    bin.g += g * weight;
    bin.b += b * weight;
    bin.count += 1;
  }

  brightness /= count;
  const meanChroma = chromaTotal / count;
  const colour = meanChroma < GREY_CHROMA ? 0 : Math.min(1, (meanChroma - GREY_CHROMA) / 0.2);
  const average: [number, number, number] = [
    Math.round(clamp01(sumR / count) * 255),
    Math.round(clamp01(sumG / count) * 255),
    Math.round(clamp01(sumB / count) * 255),
  ];

  let accent: [number, number, number] = [190, 190, 190];
  if (colour > 0) {
    let best = bins[0];
    for (const bin of bins) {
      if (bin.weight > best.weight) best = bin;
    }
    if (best.count > 0 && best.count / count >= VIVID_SHARE) {
      const raw: [number, number, number] = [
        best.r / best.weight,
        best.g / best.weight,
        best.b / best.weight,
      ];
      const lifted = liftToLuma(raw[0], raw[1], raw[2], ACCENT_LUMA);
      accent = lifted.map((channel) => Math.round(clamp01(channel) * 255)) as [number, number, number];
    }
  }

  if (colour > 0) {
    const accentRgb: [number, number, number] = [accent[0] / 255, accent[1] / 255, accent[2] / 255];
    const target = dimToLuma(accentRgb[0], accentRgb[1], accentRgb[2], TINT_LUMA);
    for (let i = 0; i < count; i += 1) {
      const r = rgb[i * 3];
      const g = rgb[i * 3 + 1];
      const b = rgb[i * 3 + 2];
      const dark = 1 - smoothstep(0, 0.5, lumaOf(r, g, b));
      const pull = dark * TINT * colour;
      rgb[i * 3] += (target[0] - r) * pull;
      rgb[i * 3 + 1] += (target[1] - g) * pull;
      rgb[i * 3 + 2] += (target[2] - b) * pull;
    }
  }

  let blurred: Float32Array<ArrayBufferLike> = rgb;
  for (let pass = 0; pass < 3; pass += 1) {
    blurred = boxBlur(blurred, size, 5);
  }

  const pixels = new Uint8Array(count * 4);
  let peak = 0;
  for (let i = 0; i < count; i += 1) {
    const r = clamp01(blurred[i * 3]);
    const g = clamp01(blurred[i * 3 + 1]);
    const b = clamp01(blurred[i * 3 + 2]);
    const luma = lumaOf(r, g, b);
    if (luma > peak) peak = luma;
    pixels[i * 4] = Math.round(r * 255);
    pixels[i * 4 + 1] = Math.round(g * 255);
    pixels[i * 4 + 2] = Math.round(b * 255);
    pixels[i * 4 + 3] = 255;
  }
  return { pixels, accent, average, brightness, peak };
}
