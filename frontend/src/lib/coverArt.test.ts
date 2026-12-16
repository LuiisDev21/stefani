import { describe, expect, it } from "vitest";
import { COVER_SIZE, processCover } from "./coverArt";

function solid(size: number, r: number, g: number, b: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i += 1) {
    data[i * 4] = r;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = b;
    data[i * 4 + 3] = 255;
  }
  return data;
}

describe("processCover", () => {
  it("picks a readable red accent from a red cover and returns an opaque 64x64 texture", () => {
    const art = processCover(solid(COVER_SIZE, 230, 20, 20));
    expect(art.pixels).toHaveLength(COVER_SIZE * COVER_SIZE * 4);
    expect(art.pixels[3]).toBe(255);
    expect(art.accent[0]).toBeGreaterThan(230);
    expect(art.accent[1]).toBeLessThan(60);
    expect(art.accent[2]).toBeLessThan(60);
    expect(art.accent[0]).toBeGreaterThan(art.accent[1]);
    expect(art.brightness).toBeGreaterThan(0.25);
    expect(art.brightness).toBeLessThan(0.35);
    expect(art.average[0]).toBe(230);
  });

  it("keeps greyscale covers neutral without tinting them", () => {
    const input = solid(8, 70, 70, 70);
    const art = processCover(input, 8);
    expect(art.accent[0]).toBe(art.accent[1]);
    expect(art.accent[1]).toBe(art.accent[2]);
    for (let i = 0; i < art.pixels.length; i += 4) {
      expect(Math.abs(art.pixels[i] - art.pixels[i + 1])).toBeLessThanOrEqual(1);
      expect(Math.abs(art.pixels[i + 1] - art.pixels[i + 2])).toBeLessThanOrEqual(1);
    }
  });

  it("tints dark regions toward the accent and blurs neighbouring pixels", () => {
    const size = 12;
    const data = solid(size, 4, 4, 8);
    // A bright red block in the corner: vivid enough to choose the accent.
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        const i = (y * size + x) * 4;
        data[i] = 240;
        data[i + 1] = 20;
        data[i + 2] = 20;
      }
    }
    const art = processCover(data, size);
    expect(art.accent[0]).toBeGreaterThan(art.accent[1]);
    const topLeft = art.pixels[(0 * size + 0) * 4];
    const bottomRight = art.pixels[((size - 1) * size + (size - 1)) * 4];
    expect(topLeft).toBeGreaterThan(bottomRight);
    // Box blur spreads the bright corner into the dark field.
    const mid = art.pixels[((size / 2) * size + size / 2) * 4];
    expect(mid).toBeGreaterThan(4);
  });
});
