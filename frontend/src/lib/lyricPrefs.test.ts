import { describe, expect, it } from "vitest";
import {
  clampLyricScale,
  defaultLyricPrefs,
  LYRIC_PREFS_STORAGE_KEY,
  parseLyricPrefs,
  readLyricPrefs,
  writeLyricPrefs,
} from "./lyricPrefs";

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    storage: {
      getItem: (key: string) => (data.has(key) ? (data.get(key) as string) : null),
      setItem: (key: string, value: string) => {
        data.set(key, String(value));
      },
    },
  };
}

describe("clampLyricScale", () => {
  it("snaps to the nearest 5 and clamps to 90..130", () => {
    expect(clampLyricScale(150)).toBe(130);
    expect(clampLyricScale(10)).toBe(90);
    expect(clampLyricScale(107)).toBe(105);
    expect(clampLyricScale(100)).toBe(100);
    expect(clampLyricScale(Number.NaN)).toBe(100);
  });
});

describe("defaultLyricPrefs", () => {
  it("enables glow and animation without reduced motion", () => {
    expect(defaultLyricPrefs(false)).toEqual({ scale: 100, glow: true, animate: true });
  });

  it("turns glow and animation off with reduced motion", () => {
    expect(defaultLyricPrefs(true)).toEqual({ scale: 100, glow: false, animate: false });
  });
});

describe("parseLyricPrefs", () => {
  it("falls back to the defaults for missing or garbage input", () => {
    expect(parseLyricPrefs(null, false)).toEqual({ scale: 100, glow: true, animate: true });
    expect(parseLyricPrefs("not json", false)).toEqual({ scale: 100, glow: true, animate: true });
    expect(parseLyricPrefs("42", true)).toEqual({ scale: 100, glow: false, animate: false });
  });

  it("clamps stored scales and keeps stored booleans", () => {
    expect(parseLyricPrefs(JSON.stringify({ scale: 150, glow: false, animate: false }), false)).toEqual({
      scale: 130,
      glow: false,
      animate: false,
    });
    expect(parseLyricPrefs(JSON.stringify({ scale: 10, glow: true, animate: true }), true)).toEqual({
      scale: 90,
      glow: true,
      animate: true,
    });
    expect(parseLyricPrefs(JSON.stringify({ scale: 107 }), false)).toEqual({
      scale: 105,
      glow: true,
      animate: true,
    });
    expect(parseLyricPrefs(JSON.stringify({ scale: "big", glow: "yes" }), false)).toEqual({
      scale: 100,
      glow: true,
      animate: true,
    });
  });
});

describe("readLyricPrefs / writeLyricPrefs", () => {
  it("round-trips through a storage", () => {
    const { storage } = memoryStore();
    expect(readLyricPrefs(storage)).toEqual({ scale: 100, glow: true, animate: true });

    writeLyricPrefs({ scale: 115, glow: false, animate: true }, storage);
    expect(JSON.parse(storage.getItem(LYRIC_PREFS_STORAGE_KEY) as string)).toEqual({
      scale: 115,
      glow: false,
      animate: true,
    });
    expect(readLyricPrefs(storage)).toEqual({ scale: 115, glow: false, animate: true });
  });

  it("returns defaults without storage or with a throwing storage", () => {
    expect(readLyricPrefs(null)).toEqual({ scale: 100, glow: true, animate: true });
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readLyricPrefs(broken)).toEqual({ scale: 100, glow: true, animate: true });
    expect(() => writeLyricPrefs({ scale: 110, glow: true, animate: true }, broken)).not.toThrow();
  });
});
