import { describe, expect, it } from "vitest";
import {
  clampLyricScale,
  defaultLyricPrefs,
  LYRIC_PREFS_STORAGE_KEY,
  parseLyricPrefs,
  readLyricPrefs,
  writeLyricPrefs,
} from "./lyricPrefs";

const BASE = {
  scale: 100,
  glow: true,
  animate: true,
  pronunciation: true,
  translation: true,
};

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
  it("enables glow and animation without reduced motion and shows both glosses", () => {
    expect(defaultLyricPrefs(false)).toEqual(BASE);
  });

  it("turns glow and animation off with reduced motion", () => {
    expect(defaultLyricPrefs(true)).toEqual({ ...BASE, glow: false, animate: false });
  });
});

describe("parseLyricPrefs", () => {
  it("falls back to the defaults for missing or garbage input", () => {
    expect(parseLyricPrefs(null, false)).toEqual(BASE);
    expect(parseLyricPrefs("not json", false)).toEqual(BASE);
    expect(parseLyricPrefs("42", true)).toEqual({ ...BASE, glow: false, animate: false });
  });

  it("clamps stored scales and keeps stored booleans", () => {
    expect(parseLyricPrefs(JSON.stringify({ scale: 150, glow: false, animate: false }), false)).toEqual({
      ...BASE,
      scale: 130,
      glow: false,
      animate: false,
    });
    expect(parseLyricPrefs(JSON.stringify({ scale: 10, glow: true, animate: true }), true)).toEqual({
      ...BASE,
      scale: 90,
    });
    expect(parseLyricPrefs(JSON.stringify({ scale: 107 }), false)).toEqual({ ...BASE, scale: 105 });
    expect(parseLyricPrefs(JSON.stringify({ scale: "big", glow: "yes" }), false)).toEqual(BASE);
  });

  it("keeps the pronunciation and translation switches when stored", () => {
    const parsed = parseLyricPrefs(JSON.stringify({ pronunciation: false, translation: false }), false);
    expect(parsed.pronunciation).toBe(false);
    expect(parsed.translation).toBe(false);
    expect(parseLyricPrefs(JSON.stringify({ pronunciation: "no" }), false).pronunciation).toBe(true);
  });
});

describe("readLyricPrefs / writeLyricPrefs", () => {
  it("round-trips through a storage", () => {
    const { storage } = memoryStore();
    expect(readLyricPrefs(storage)).toEqual(BASE);

    writeLyricPrefs({ ...BASE, scale: 115, glow: false, translation: false }, storage);
    expect(JSON.parse(storage.getItem(LYRIC_PREFS_STORAGE_KEY) as string)).toEqual({
      ...BASE,
      scale: 115,
      glow: false,
      translation: false,
    });
    expect(readLyricPrefs(storage)).toEqual({ ...BASE, scale: 115, glow: false, translation: false });
  });

  it("returns defaults without storage or with a throwing storage", () => {
    expect(readLyricPrefs(null)).toEqual(BASE);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readLyricPrefs(broken)).toEqual(BASE);
    expect(() => writeLyricPrefs({ ...BASE, scale: 110 }, broken)).not.toThrow();
  });
});
