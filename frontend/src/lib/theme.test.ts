import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contrastRatio } from "./lyricContrast";
import { installMemoryStorage } from "../test/memoryStorage";
import {
  ACCENT_STORAGE_KEY,
  APPLE_THEME_ID,
  DESKTOP_THEME_IDS,
  MOBILE_THEME_IDS,
  THEME_STORAGE_KEY,
  THEME_TOKENS,
  accentFromPixels,
  applyTheme,
  applyWindowEffect,
  dominantAccent,
  isAccentMode,
  isHexColor,
  isThemeId,
  isWindowEffect,
  loadStoredAccentMode,
  loadStoredTheme,
  nextThemeId,
  normalizeWindowEffect,
  persistAccentMode,
  persistThemeId,
  themeAppearance,
  themeVars,
} from "./theme";

const TOKEN_NAMES = [
  "--color-bg",
  "--color-elevated",
  "--color-surface",
  "--color-card",
  "--color-ink",
  "--color-body",
  "--color-muted",
  "--color-faint",
  "--color-ash",
  "--color-line",
  "--color-line-soft",
  "--color-line-strong",
  "--color-accent",
  "--color-accent-focus",
  "--color-on-accent",
  "--color-danger",
  "--color-amber",
  "--color-titlebar",
  "--color-titlebar-ink",
  "--color-titlebar-muted",
  "--color-titlebar-line",
  "--color-titlebar-field",
  "--color-titlebar-hover",
  "--color-titlebar-close",
  "--color-titlebar-on-close",
  "--color-window-shell",
  "--color-window-panel",
  "--color-window-titlebar",
  "--color-window-border",
  "--color-window-frame",
];

describe("theme presets", () => {
  it("defines every preset with the same colour tokens", () => {
    for (const tokens of Object.values(THEME_TOKENS)) {
      expect(Object.keys(tokens).sort()).toEqual([...TOKEN_NAMES].sort());
    }
  });

  it("keeps the current dark values in stefani and a light warm palette in papel", () => {
    expect(THEME_TOKENS.stefani["--color-bg"]).toBe("#07080a");
    expect(THEME_TOKENS.stefani["--color-ink"]).toBe("#f4f4f6");
    expect(THEME_TOKENS.stefani["--color-accent"]).toBe("#ffffff");
    expect(THEME_TOKENS.papel["--color-bg"]).toBe("#f5f1e8");
    expect(THEME_TOKENS.papel["--color-ink"]).toBe("#1d1b17");
    expect(THEME_TOKENS.papel["--color-accent"]).toBe("#1d1b17");
  });


  it("keeps text and common controls readable in the colour palettes", () => {
    const parse = (hex: string): [number, number, number] =>
      [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16)) as [number, number, number];
    for (const id of ["medianoche", "vino", "bosque", "niebla", "paradise", "apple"] as const) {
      const t = THEME_TOKENS[id];
      const contrast = (a: string, b: string) => contrastRatio(parse(t[a]), parse(t[b]));
      for (const fg of ["ink", "body", "muted", "faint", "ash", "accent"]) {
        expect(contrast(`--color-${fg}`, "--color-card"), `${id} ${fg} on card`).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast("--color-on-accent", "--color-accent"), id).toBeGreaterThanOrEqual(4.5);
      expect(contrast("--color-on-accent", "--color-accent-focus"), id).toBeGreaterThanOrEqual(4.5);
      expect(contrast("--color-titlebar-muted", "--color-titlebar"), id).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("themeVars returns a copy and unknown ids fall back to stefani", () => {
    const vars = themeVars("papel");
    vars["--color-bg"] = "#000000";
    expect(THEME_TOKENS.papel["--color-bg"]).toBe("#f5f1e8");
    expect(themeVars("nope")["--color-bg"]).toBe("#07080a");
    expect(themeVars("stefani")["--color-ink"]).toBe("#f4f4f6");
  });

  it("derives the system-bar appearance from the existing canvas token", () => {
    expect(themeAppearance("stefani")).toBe("dark");
    expect(themeAppearance("medianoche")).toBe("dark");
    expect(themeAppearance("vino")).toBe("dark");
    expect(themeAppearance("bosque")).toBe("dark");
    expect(themeAppearance("artpop")).toBe("dark");
    expect(themeAppearance("joanne")).toBe("light");
    expect(themeAppearance("paradise")).toBe("dark");
    expect(themeAppearance("apple")).toBe("dark");
    expect(themeAppearance("papel")).toBe("light");
    expect(themeAppearance("niebla")).toBe("light");
    expect(themeAppearance("unknown")).toBe("dark");
  });

  it("nextThemeId cycles through the base and colour presets", () => {
    expect(nextThemeId("stefani")).toBe("papel");
    expect(nextThemeId("papel")).toBe("medianoche");
    expect(nextThemeId("medianoche")).toBe("vino");
    expect(nextThemeId("vino")).toBe("bosque");
    expect(nextThemeId("bosque")).toBe("niebla");
    expect(nextThemeId("niebla")).toBe("apple");
    expect(nextThemeId("apple")).toBe("artpop");
    expect(nextThemeId("artpop")).toBe("joanne");
    expect(nextThemeId("joanne")).toBe("paradise");
    expect(nextThemeId("paradise")).toBe("stefani");
    expect(nextThemeId("unknown")).toBe("papel");
  });

  it("keeps Apple desktop-only and the nine mobile themes unchanged", () => {
    expect(DESKTOP_THEME_IDS).toHaveLength(10);
    expect(MOBILE_THEME_IDS).toHaveLength(9);
    expect(APPLE_THEME_ID).toBe("apple");
    expect(MOBILE_THEME_IDS).not.toContain("apple");
    expect(THEME_TOKENS.apple["--color-bg"]).toBe("#0f0f10");
    expect(THEME_TOKENS.apple["--color-ink"]).toBe("#f5f5f5");
    expect(THEME_TOKENS.apple["--color-accent"]).toBe("#ffffff");
  });

  it("validates theme ids, accent modes and hex colours", () => {
    expect(isThemeId("papel")).toBe(true);
    expect(isThemeId("bosque")).toBe(true);
    expect(isThemeId("paradise")).toBe(true);
    expect(isThemeId("apple")).toBe(true);
    expect(isThemeId("claro")).toBe(false);
    expect(isAccentMode("cover")).toBe(true);
    expect(isAccentMode("portada")).toBe(false);
    expect(isHexColor("#a1B2c3")).toBe(true);
    expect(isHexColor("#abc")).toBe(false);
    expect(isHexColor("red")).toBe(false);
  });

  it("validates window effects and writes the document attribute", () => {
    expect(isWindowEffect("mica")).toBe(true);
    expect(isWindowEffect("acrylic")).toBe(true);
    expect(isWindowEffect("glass")).toBe(false);
    expect(normalizeWindowEffect(undefined)).toBe("solid");
    expect(normalizeWindowEffect("nope")).toBe("solid");

    expect(applyWindowEffect("acrylic")).toBe("acrylic");
    expect(document.documentElement.getAttribute("data-window-effect")).toBe("acrylic");
    expect(applyWindowEffect("desconocido")).toBe("solid");
    expect(document.documentElement.getAttribute("data-window-effect")).toBe("solid");
  });
});

describe("applyTheme", () => {
  it("writes every token of the chosen preset on the root", () => {
    const root = document.createElement("div");

    applyTheme(root, "papel");

    expect(root.style.getPropertyValue("--color-bg")).toBe("#f5f1e8");
    expect(root.style.getPropertyValue("--color-ink")).toBe("#1d1b17");
    expect(root.style.getPropertyValue("--color-line-soft")).toBe("rgba(29, 27, 23, 0.08)");
    expect(root.style.getPropertyValue("--color-accent")).toBe("#1d1b17");
  });

  it("overrides the accent with a valid cover colour and picks readable text on it", () => {
    const root = document.createElement("div");

    applyTheme(root, "stefani", "#ee2f2f");

    expect(root.style.getPropertyValue("--color-accent")).toBe("#ee2f2f");
    expect(root.style.getPropertyValue("--color-on-accent")).toBe("#0b0b0c");
    expect(root.dataset.stefaniAccent).toBe("cover");
    applyTheme(root, "stefani");
    expect(root.dataset.stefaniAccent).toBe("theme");
  });

  it("ignores an invalid accent and keeps the theme's own", () => {
    const root = document.createElement("div");

    applyTheme(root, "stefani", "tomate");
    applyTheme(root, "stefani", "#fff");
    expect(root.style.getPropertyValue("--color-accent")).toBe("#ffffff");
    expect(root.style.getPropertyValue("--color-on-accent")).toBe("#000000");
    expect(root.dataset.stefaniAccent).toBe("theme");

    applyTheme(root, "papel");
    expect(root.style.getPropertyValue("--color-accent")).toBe("#1d1b17");
    expect(root.style.getPropertyValue("--color-on-accent")).toBe("#fbf8f1");
  });
});

describe("stored preferences", () => {
  let store: Storage;

  beforeEach(() => {
    store = installMemoryStorage();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("defaults to stefani and the theme accent when nothing is stored", () => {
    expect(loadStoredTheme()).toBe("stefani");
    expect(loadStoredAccentMode()).toBe("theme");
  });

  it("persists and reloads valid choices", () => {
    persistThemeId("papel");
    persistAccentMode("cover");

    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("papel");
    expect(window.localStorage.getItem(ACCENT_STORAGE_KEY)).toBe("cover");
    expect(loadStoredTheme()).toBe("papel");
    expect(loadStoredAccentMode()).toBe("cover");
  });

  it("persists Paradise and accepts a cover-specific accent", () => {
    persistThemeId("paradise");
    expect(loadStoredTheme()).toBe("paradise");
    const root = document.createElement("div");
    applyTheme(root, "paradise", "#abcdef");
    expect(root.dataset.stefaniTheme).toBe("paradise");
    expect(root.style.getPropertyValue("--color-bg")).toBe("#211a10");
    expect(root.style.getPropertyValue("--color-accent")).toBe("#abcdef");
    applyTheme(root, "paradise");
    expect(root.style.getPropertyValue("--color-accent")).toBe("#e7c47e");
  });

  it("persists Apple and keeps its neutral accent when there is no cover", () => {
    persistThemeId("apple");
    expect(loadStoredTheme()).toBe("apple");
    const root = document.createElement("div");
    applyTheme(root, "apple");
    expect(root.dataset.stefaniTheme).toBe("apple");
    expect(root.dataset.stefaniAccent).toBe("theme");
    expect(root.style.getPropertyValue("--color-bg")).toBe("#0f0f10");
    expect(root.style.getPropertyValue("--color-accent")).toBe("#ffffff");
    applyTheme(root, "apple", "#ee2f2f");
    expect(root.dataset.stefaniAccent).toBe("cover");
    expect(root.style.getPropertyValue("--color-accent")).toBe("#ee2f2f");
    expect(root.style.getPropertyValue("--color-on-accent")).toBe("#0b0b0c");
  });

  it("reads a JSON-encoded string and ignores garbage values", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify("papel"));
    window.localStorage.setItem(ACCENT_STORAGE_KEY, "{broken");
    expect(loadStoredTheme()).toBe("papel");
    expect(loadStoredAccentMode()).toBe("theme");

    window.localStorage.setItem(THEME_STORAGE_KEY, "claro");
    window.localStorage.setItem(ACCENT_STORAGE_KEY, "portada");
    expect(loadStoredTheme()).toBe("stefani");
    expect(loadStoredAccentMode()).toBe("theme");
  });

  it("falls back silently when localStorage throws", () => {
    vi.spyOn(store, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(store, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    expect(loadStoredTheme()).toBe("stefani");
    expect(loadStoredAccentMode()).toBe("theme");
    expect(() => persistThemeId("papel")).not.toThrow();
    expect(() => persistAccentMode("cover")).not.toThrow();

    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("no storage");
      },
    });
    expect(loadStoredTheme()).toBe("stefani");
    expect(() => persistThemeId("papel")).not.toThrow();
  });
});

describe("accentFromPixels", () => {
  it("averages the usable pixels and lifts saturation", () => {
    expect(accentFromPixels([200, 30, 30, 255])).toBe("#ee2f2f");
    expect(accentFromPixels([40, 80, 220, 255])).toBe("#325bec");
  });

  it("skips transparent, near black and near white pixels", () => {
    const pixels = [
      ...Uint8ClampedArray.from([200, 30, 30, 255]),
      ...Uint8ClampedArray.from([30, 30, 200, 255]),
      ...Uint8ClampedArray.from([0, 0, 0, 255]),
      ...Uint8ClampedArray.from([255, 255, 255, 255]),
      ...Uint8ClampedArray.from([100, 100, 100, 0]),
    ];
    expect(accentFromPixels(pixels)).toBe("#da43da");
  });

  it("returns null when every pixel is unusable", () => {
    expect(accentFromPixels([0, 0, 0, 255, 255, 255, 255, 255, 12, 34, 56, 0])).toBeNull();
    expect(accentFromPixels([])).toBeNull();
  });
});

type PixelConfig = { pixels: Uint8ClampedArray; error?: boolean };

let imageConfig: PixelConfig = { pixels: new Uint8ClampedArray([200, 30, 30, 255]) };
let constructedImages = 0;
let lastCrossOrigin = "";
let lastSource = "";

class MockImage {
  crossOrigin = "";
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(value: string) {
    lastSource = value;
    lastCrossOrigin = this.crossOrigin;
    constructedImages += 1;
    queueMicrotask(() => {
      if (imageConfig.error) this.onerror?.();
      else this.onload?.();
    });
  }
}

describe("dominantAccent", () => {
  let getContextImpl: () => unknown;
  let getContextCalls: number;

  beforeEach(() => {
    constructedImages = 0;
    lastCrossOrigin = "";
    lastSource = "";
    getContextCalls = 0;
    imageConfig = { pixels: new Uint8ClampedArray([200, 30, 30, 255]) };
    getContextImpl = () => ({
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({ data: imageConfig.pixels })),
    });
    vi.stubGlobal("Image", MockImage);
    vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockImplementation((() => {
        getContextCalls += 1;
        return getContextImpl();
      }) as unknown as HTMLCanvasElement["getContext"]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("loads the image with CORS and returns the adjusted colour", async () => {
    await expect(dominantAccent("https://example.test/cover.jpg")).resolves.toBe("#ee2f2f");
    expect(constructedImages).toBe(1);
    expect(lastSource).toBe("https://example.test/cover.jpg");
    expect(lastCrossOrigin).toBe("anonymous");
  });

  it("returns null on a load error", async () => {
    imageConfig = { pixels: new Uint8ClampedArray(), error: true };
    await expect(dominantAccent("https://example.test/missing.jpg")).resolves.toBeNull();
  });

  it("returns null without touching the canvas for an empty URL", async () => {
    await expect(dominantAccent("")).resolves.toBeNull();
    expect(constructedImages).toBe(0);
    expect(getContextCalls).toBe(0);
  });

  it("returns null when the canvas is tainted or unavailable", async () => {
    getContextImpl = () => ({
      drawImage: vi.fn(),
      getImageData: vi.fn(() => {
        throw new Error("tainted");
      }),
    });
    await expect(dominantAccent("https://example.test/cover.jpg")).resolves.toBeNull();

    getContextImpl = () => null;
    await expect(dominantAccent("https://example.test/cover.jpg")).resolves.toBeNull();
  });
});
