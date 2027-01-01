import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const dominantAccentMock = vi.fn();

vi.mock("../lib/theme", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/theme")>();
  return { ...actual, dominantAccent: (...args: [string]) => dominantAccentMock(...args) };
});

import { THEME_STORAGE_KEY, ACCENT_STORAGE_KEY, THEME_TOKENS } from "../lib/theme";
import { setAndroidPlatform } from "../lib/platform";
import { installMemoryStorage } from "../test/memoryStorage";
import { useThemeStore } from "./themeStore";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const root = () => document.documentElement;

describe("themeStore", () => {
  beforeEach(() => {
    installMemoryStorage();
    setAndroidPlatform(false);
    root().removeAttribute("style");
    dominantAccentMock.mockReset();
    useThemeStore.setState({ themeId: "stefani", accentMode: "theme", coverAccent: null });
  });

  afterEach(() => {
    setAndroidPlatform(false);
    vi.clearAllMocks();
  });

  it("initTheme applies the stored preference and falls back to stefani", () => {
    useThemeStore.getState().initTheme();
    expect(useThemeStore.getState().themeId).toBe("stefani");
    expect(root().style.getPropertyValue("--color-bg")).toBe(THEME_TOKENS.stefani["--color-bg"]);

    window.localStorage.setItem(THEME_STORAGE_KEY, "papel");
    window.localStorage.setItem(ACCENT_STORAGE_KEY, "cover");
    useThemeStore.getState().initTheme();
    expect(useThemeStore.getState().themeId).toBe("papel");
    expect(useThemeStore.getState().accentMode).toBe("cover");
    expect(root().style.getPropertyValue("--color-bg")).toBe(THEME_TOKENS.papel["--color-bg"]);
    expect(root().style.getPropertyValue("--color-accent")).toBe(THEME_TOKENS.papel["--color-accent"]);
  });

  it("setTheme persists, repaints and ignores unknown ids", () => {
    useThemeStore.getState().setTheme("papel");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("papel");
    expect(root().style.getPropertyValue("--color-bg")).toBe("#f5f1e8");

    useThemeStore.getState().setTheme("claro");
    expect(useThemeStore.getState().themeId).toBe("papel");
  });

  it("applies the cover accent when the mode is cover and resets otherwise", async () => {
    dominantAccentMock.mockResolvedValue("#ee2f2f");
    useThemeStore.getState().setAccentMode("cover");
    expect(window.localStorage.getItem(ACCENT_STORAGE_KEY)).toBe("cover");
    expect(root().style.getPropertyValue("--color-accent")).toBe("#ffffff");

    await useThemeStore.getState().refreshCoverAccent("https://example.test/a.jpg");
    expect(useThemeStore.getState().coverAccent).toBe("#ee2f2f");
    expect(root().style.getPropertyValue("--color-accent")).toBe("#ee2f2f");
    expect(root().dataset.stefaniAccent).toBe("cover");

    useThemeStore.getState().setAccentMode("theme");
    expect(root().style.getPropertyValue("--color-accent")).toBe("#ffffff");
    expect(root().dataset.stefaniAccent).toBe("theme");
  });

  it("falls back to the theme accent when the track has no artwork", async () => {
    useThemeStore.getState().setAccentMode("cover");
    useThemeStore.setState({ coverAccent: "#ee2f2f" });
    await useThemeStore.getState().refreshCoverAccent("");
    expect(useThemeStore.getState().coverAccent).toBeNull();
    expect(root().style.getPropertyValue("--color-accent")).toBe("#ffffff");
    expect(dominantAccentMock).not.toHaveBeenCalled();
  });

  it("ignores a stale cover response after a newer track", async () => {
    const first = deferred<string | null>();
    const second = deferred<string | null>();
    dominantAccentMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    useThemeStore.getState().setAccentMode("cover");

    const p1 = useThemeStore.getState().refreshCoverAccent("https://example.test/one.jpg");
    const p2 = useThemeStore.getState().refreshCoverAccent("https://example.test/two.jpg");

    second.resolve("#325bec");
    await flush();
    await p2;
    expect(useThemeStore.getState().coverAccent).toBe("#325bec");

    first.resolve("#ee2f2f");
    await p1;
    expect(useThemeStore.getState().coverAccent).toBe("#325bec");
  });

  it("persists Apple on desktop and falls back to stefani on Android", () => {
    useThemeStore.getState().setTheme("apple");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("apple");
    expect(root().style.getPropertyValue("--color-bg")).toBe(THEME_TOKENS.apple["--color-bg"]);

    window.localStorage.setItem(THEME_STORAGE_KEY, "apple");
    setAndroidPlatform(true);
    useThemeStore.setState({ themeId: "stefani" });
    useThemeStore.getState().initTheme();
    expect(useThemeStore.getState().themeId).toBe("stefani");

    useThemeStore.getState().setTheme("apple");
    expect(useThemeStore.getState().themeId).toBe("stefani");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("apple");
  });

  it("synchronizes Android system-bar appearance on theme changes", () => {
    const stefaniSystemBars = vi.fn();
    (window as unknown as { wails?: { stefaniSystemBars: typeof stefaniSystemBars } }).wails = { stefaniSystemBars };
    useThemeStore.getState().setTheme("papel");
    expect(stefaniSystemBars).toHaveBeenCalledWith("light");
    useThemeStore.getState().setTheme("stefani");
    expect(stefaniSystemBars).toHaveBeenCalledWith("dark");
    delete (window as unknown as { wails?: unknown }).wails;
  });
});
