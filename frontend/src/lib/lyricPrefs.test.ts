import { describe, expect, it } from "vitest";
import {
  clampLyricScale,
  clampLyricWeight,
  clampTranslationScale,
  defaultLyricPrefs,
  LYRIC_PREFS_STORAGE_KEY,
  normalizeTranslationProviders,
  normalizeTranslationTarget,
  parseLyricPrefs,
  readLyricPrefs,
  writeLyricPrefs,
  type LyricPrefs,
} from "./lyricPrefs";

const BASE: LyricPrefs = {
  scale: 100,
  glow: true,
  animate: true,
  pronunciation: true,
  translation: true,
  target: "es",
  weight: 500,
  translationScale: 100,
  providers: ["unison", "google", "chrome"],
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

describe("weight, translation scale, target and provider normalization", () => {
  it("clamps weight to the 400..700 ladder", () => {
    expect(clampLyricWeight(300)).toBe(400);
    expect(clampLyricWeight(560)).toBe(600);
    expect(clampLyricWeight(900)).toBe(700);
    expect(clampLyricWeight(Number.NaN)).toBe(500);
  });

  it("clamps the translation scale to 80..140 on a 5-point ladder", () => {
    expect(clampTranslationScale(20)).toBe(80);
    expect(clampTranslationScale(112)).toBe(110);
    expect(clampTranslationScale(999)).toBe(140);
    expect(clampTranslationScale(Number.NaN)).toBe(100);
  });

  it("accepts only the eight supported targets and defaults to Spanish", () => {
    expect(normalizeTranslationTarget("ja")).toBe("ja");
    expect(normalizeTranslationTarget("de")).toBe("de");
    expect(normalizeTranslationTarget("ru")).toBe("es");
    expect(normalizeTranslationTarget(42)).toBe("es");
  });

  it("orders providers without duplicates or unknowns and appends missing ones", () => {
    expect(normalizeTranslationProviders(["google", "google", "bad", "unison"])).toEqual([
      "google",
      "unison",
      "chrome",
    ]);
    expect(normalizeTranslationProviders(["chrome"])).toEqual(["chrome", "unison", "google"]);
    expect(normalizeTranslationProviders(null)).toEqual(["unison", "google", "chrome"]);
    expect(normalizeTranslationProviders(["unison", "google", "chrome", 7])).toEqual([
      "unison",
      "google",
      "chrome",
    ]);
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

  it("reads old localStorage documents with the new fields at their defaults", () => {
    const old = JSON.stringify({
      scale: 115,
      glow: false,
      animate: false,
      pronunciation: false,
      translation: false,
    });
    expect(parseLyricPrefs(old, false)).toEqual({
      scale: 115,
      glow: false,
      animate: false,
      pronunciation: false,
      translation: false,
      target: "es",
      weight: 500,
      translationScale: 100,
      providers: ["unison", "google", "chrome"],
    });
  });

  it("parses the stored target, weight, translation scale and provider order", () => {
    const parsed = parseLyricPrefs(
      JSON.stringify({
        target: "fr",
        weight: 700,
        translationScale: 120,
        providers: ["chrome", "chrome", "nope", "google"],
      }),
      false,
    );
    expect(parsed.target).toBe("fr");
    expect(parsed.weight).toBe(700);
    expect(parsed.translationScale).toBe(120);
    expect(parsed.providers).toEqual(["chrome", "google", "unison"]);
    expect(parseLyricPrefs(JSON.stringify({ target: "xx", weight: 10 }), false)).toMatchObject({
      target: "es",
      weight: 400,
    });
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
