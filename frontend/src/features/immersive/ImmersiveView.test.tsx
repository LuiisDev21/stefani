import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clock } from "../../player/clock";
import { defaultLyricPrefs, resetLyricPrefsForTests, updateLyricPrefs, writeLyricPrefs } from "../../lib/lyricPrefs";
import { resetMachineTranslationsForTests } from "../../lib/useMachineTranslations";
import type { Lyrics, Track } from "../../lib/types";
import { installMemoryStorage } from "../../test/memoryStorage";

const useApp = vi.hoisted(() => vi.fn());
const usePlayer = vi.hoisted(() => vi.fn());
const translateLyrics = vi.hoisted(() => vi.fn());
const windowSetFullscreen = vi.hoisted(() => vi.fn());
const trackOffset = vi.hoisted(() => vi.fn().mockResolvedValue(0));
const saveTrackOffset = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock("../../stores/appStore", () => ({ useApp }));
vi.mock("../../stores/playerStore", () => ({ usePlayer }));
vi.mock("../../lib/api", () => ({
  api: {
    translateLyrics,
    windowSetFullscreen,
    trackOffset,
    saveTrackOffset,
  },
}));

import { ImmersiveView } from "./ImmersiveView";

const track: Track = {
  id: "t1",
  provider: "ytmusic",
  providerId: "abc",
  title: "Midnight Signals",
  artist: "Neon",
  album: "",
  durationMs: 200000,
  artworkUrl: "",
  externalUrl: "",
  audioUrl: "https://example.test/a.mp3",
  playable: true,
  inLibrary: false,
  favorite: false,
  unavailable: false,
  note: "",
};

const lyrics: Lyrics = {
  trackId: "t1",
  available: true,
  provider: "lrclib",
  sync: "LINE",
  source: "lrclib",
  license: "",
  hasWords: false,
  notice: "",
  lines: [
    {
      id: "l1",
      index: 0,
      text: "hola mundo",
      startMs: 0,
      endMs: 4000,
      words: [],
      annotation: {
        lineId: "l1",
        accent: "es-ES",
        ipa: "",
        spanishApprox: "óla múndo",
        translation: "",
        notes: [],
        model: "local",
        source: "local",
      },
    },
  ],
};

function renderImmersive(lyricDocument = lyrics) {
  const appState = {
    setImmersive: vi.fn(),
    lyrics: lyricDocument,
    lyricsLoading: false,
    info: { desktop: false },
  };
  const playerState = {
    current: track,
    playing: true,
    loading: false,
    toggle: vi.fn(),
    next: vi.fn(),
    previous: vi.fn(),
    seekMs: vi.fn(),
  };
  useApp.mockImplementation((selector: (value: typeof appState) => unknown) => selector(appState));
  usePlayer.mockImplementation((selector: (value: typeof playerState) => unknown) =>
    selector(playerState),
  );
  return render(
    <TooltipProvider>
      <ImmersiveView />
    </TooltipProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  installMemoryStorage();
  resetLyricPrefsForTests();
  resetMachineTranslationsForTests();
  clock.reset(200000);
  clock.set({ timeMs: 1000 });
  class ResizeObserverMock {
    observe() {}
    disconnect() {}
  }
  vi.stubGlobal("ResizeObserver", ResizeObserverMock);
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value: vi.fn(),
  });
  translateLyrics.mockResolvedValue({
    trackId: "t1",
    target: "es",
    lines: { l1: "Hello world" },
    source: "machine",
    notice: "",
  });
});

describe("ImmersiveView", () => {
  it("starts in the still cover scene and saves the classic style without touching playback", () => {
    const { unmount } = renderImmersive();
    const dialog = screen.getByRole("dialog", { name: "Modo inmersivo" });
    const cover = screen.getByRole("button", { name: "Portada" });
    const classic = screen.getByRole("button", { name: "Cl\u00e1sico" });
    expect(cover).toHaveAttribute("aria-pressed", "true");
    expect(dialog.querySelector("canvas")).toBeNull();
    expect(screen.getByRole("button", { name: "Pausar" })).toBeEnabled();

    fireEvent.click(classic);
    expect(dialog).toHaveAttribute("data-immersive-scene", "classic");
    expect(classic).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Pausar" })).toBeEnabled();
    expect(window.localStorage.getItem("stefani:immersive-scene:v1")).toBe("classic");

    unmount();
    renderImmersive();
    expect(screen.getByRole("button", { name: "Cl\u00e1sico" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Portada" }));
    expect(screen.getByRole("dialog")).toHaveAttribute("data-immersive-scene", "cover");
    expect(screen.getByRole("dialog").querySelector("canvas")).toBeNull();
  });

  it("keeps the original Spanish lyrics without pronunciation or a redundant translation", async () => {
    const spanish = { ...lyrics, language: "es" };
    const { unmount } = renderImmersive(spanish);
    expect(screen.getByRole("button", { name: /hola mundo/i })).toBeVisible();
    expect(screen.queryByText(lyrics.lines[0].annotation!.spanishApprox)).not.toBeInTheDocument();
    expect(translateLyrics).not.toHaveBeenCalled();
    unmount();

    updateLyricPrefs({ target: "en" });
    renderImmersive(spanish);
    await waitFor(() => expect(screen.getByText("Hello world")).toBeVisible());
    expect(translateLyrics).toHaveBeenCalledWith("t1", "en", ["unison", "google", "chrome"]);
    expect(screen.queryByText(lyrics.lines[0].annotation!.spanishApprox)).not.toBeInTheDocument();
  });

  it("paints the machine translation and pronunciation according to prefs", async () => {
    writeLyricPrefs(
      { ...defaultLyricPrefs(false), weight: 700, scale: 110, translationScale: 120 },
      window.localStorage,
    );
    const { container } = renderImmersive();

    await waitFor(() => expect(screen.getByText("Hello world")).toBeInTheDocument());
    expect(screen.getByText("óla múndo")).toBeInTheDocument();
    expect(translateLyrics).toHaveBeenCalledWith("t1", "es", ["unison", "google", "chrome"]);

    const text = container.querySelector("[data-line-scale]") as HTMLElement;
    expect(text.style.fontWeight).toBe("700");
    const translation = screen.getByText("Hello world") as HTMLElement;
    // Immersive base 15px * 1.1 * 1.2 = 19.8px
    expect(translation.style.fontSize).toBe("19.8px");
  });

  it("hides both glosses when the switches are off and does not fetch translation", async () => {
    updateLyricPrefs({ pronunciation: false, translation: false });
    renderImmersive();

    await waitFor(() => expect(screen.queryByText("Hello world")).not.toBeInTheDocument());
    expect(screen.queryByText("óla múndo")).not.toBeInTheDocument();
    expect(translateLyrics).not.toHaveBeenCalled();
  });

  it("asks the backend with the stored target language", async () => {
    translateLyrics.mockResolvedValue({
      trackId: "t1",
      target: "en",
      lines: { l1: "Hello world" },
      source: "machine",
      notice: "",
    });
    writeLyricPrefs({ ...defaultLyricPrefs(false), target: "en" }, window.localStorage);
    resetLyricPrefsForTests();
    renderImmersive();

    await waitFor(() => expect(screen.getByText("Hello world")).toBeInTheDocument());
    expect(translateLyrics).toHaveBeenCalledWith("t1", "en", ["unison", "google", "chrome"]);
  });

  it("uses a white emphasis and grey adaptive palette instead of amber", async () => {
    const { container } = renderImmersive();
    await waitFor(() => expect(screen.getByText("Hello world")).toBeInTheDocument());

    const root = container.querySelector('[role="dialog"]') as HTMLElement;
    expect(root.style.getPropertyValue("--lyric-emphasis")).toBe("#ffffff");
    expect(root.style.getPropertyValue("--lyric-dim")).toMatch(/^rgb\(/);
    expect(root.style.getPropertyValue("--lyric-glow-rgb")).toBe("255, 255, 255");
    expect(container.querySelector('[data-lyric-palette="adaptive"]')).not.toBeNull();
    const activeWord = container.querySelector('[data-word="hola"]');
    expect(activeWord?.getAttribute("style") ?? "").not.toContain("amber");
  });
});
