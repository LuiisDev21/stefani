import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clock } from "../../player/clock";
import { resetLyricPrefsForTests } from "../../lib/lyricPrefs";
import type { Lyrics } from "../../lib/types";
import { LyricsView } from "./LyricsView";

const lyrics: Lyrics = {
  trackId: "t1",
  available: true,
  provider: "test",
  sync: "LINE",
  source: "test",
  license: "test",
  hasWords: false,
  notice: "",
  lines: [
    { id: "l0", index: 0, text: "hola mundo", startMs: 0, endMs: 2000, words: [], annotation: null },
    {
      id: "l1",
      index: 1,
      text: "adios mundo",
      startMs: 2000,
      endMs: 4000,
      words: [],
      annotation: {
        lineId: "l1",
        accent: "es-ES",
        ipa: "",
        spanishApprox: "adíos múndo",
        translation: "",
        notes: [],
        model: "test",
        source: "local",
      },
    },
  ],
};

beforeEach(() => {
  clock.reset();
  resetLyricPrefsForTests();
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  clock.reset();
});

describe("LyricsView karaoke", () => {
  it("shows a video fallback as readable lyrics without karaoke or seek", () => {
    clock.set({ timeMs: 2500 });
    const { container } = render(
      <LyricsView
        lyrics={{ ...lyrics, sync: "UNSYNCED", notice: "Se reproduce el videoclip." }}
        loading={false}
        offsetMs={0}
        showIPA={false}
        showTranslation={false}
        onSeek={vi.fn()}
      />,
    );
    expect(screen.getByText("Se reproduce el videoclip.")).toBeTruthy();
    expect(screen.getByText("adios mundo")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ir a: adios mundo" })).toBeNull();
    expect(container.querySelector('[data-active="true"]')).toBeNull();
  });

  it("moves the sweep to the new active line when the clock crosses a line boundary", () => {
    clock.set({ timeMs: 500 });
    const { container } = render(
      <LyricsView
        lyrics={lyrics}
        loading={false}
        offsetMs={0}
        showIPA={false}
        showTranslation={false}
        onSeek={() => {}}
      />,
    );

    const activeAtStart = container.querySelector('li[data-line-id="l0"] [data-word="hola"]');
    expect(activeAtStart?.getAttribute("data-sweep")).toBe("on");
    const inactiveAtStart = container.querySelector('li[data-line-id="l1"] [data-word="adios"]');
    expect(inactiveAtStart?.getAttribute("data-sweep")).toBe("off");

    act(() => {
      clock.set({ timeMs: 2500 });
    });

    const oldLine = container.querySelector('li[data-line-id="l0"] [data-word="hola"]');
    const newLine = container.querySelector('li[data-line-id="l1"] [data-word="adios"]');
    expect(oldLine?.getAttribute("data-sweep")).toBe("off");
    expect(newLine?.getAttribute("data-sweep")).toBe("on");
  });

  it("exposes the adaptive palette as CSS variables for the lyric column", () => {
    clock.set({ timeMs: 500 });
    const palette = {
      "--lyric-emphasis": "#ffffff",
      "--lyric-dim": "rgb(140, 140, 140)",
      "--lyric-faint": "rgb(120, 120, 120)",
      "--lyric-glow-rgb": "255, 255, 255",
    };
    const { container } = render(
      <LyricsView
        lyrics={lyrics}
        loading={false}
        offsetMs={0}
        showIPA={false}
        showTranslation={false}
        immersive
        palette={palette}
        onSeek={() => {}}
      />,
    );
    const root = container.querySelector('[data-lyric-palette="adaptive"]') as HTMLElement | null;
    expect(root).not.toBeNull();
    expect(root?.style.getPropertyValue("--lyric-emphasis")).toBe("#ffffff");
    expect(root?.style.getPropertyValue("--lyric-dim")).toBe("rgb(140, 140, 140)");
  });

  it("paints pronunciation and translation in immersive mode according to prefs", async () => {
    clock.set({ timeMs: 2500 });
    render(
      <LyricsView
        lyrics={lyrics}
        loading={false}
        offsetMs={0}
        showIPA
        showTranslation
        translations={{ l1: "Adiós mundo" }}
        immersive
        onSeek={() => {}}
      />,
    );

    expect(screen.getByText("adíos múndo")).toBeInTheDocument();
    expect(screen.getByText("Adiós mundo")).toBeInTheDocument();
  });

  it("hides the translation when translation is off", () => {
    clock.set({ timeMs: 2500 });
    render(
      <LyricsView
        lyrics={lyrics}
        loading={false}
        offsetMs={0}
        showIPA={false}
        showTranslation={false}
        translations={{ l1: "Adiós mundo" }}
        immersive
        onSeek={() => {}}
      />,
    );

    expect(screen.queryByText("Adiós mundo")).not.toBeInTheDocument();
  });

  it("suspends autoscroll animation while hidden, resumes on visibility, and cleans up", () => {
    const proto = HTMLElement.prototype;
    const original = {
      clientHeight: Object.getOwnPropertyDescriptor(proto, "clientHeight"),
      scrollHeight: Object.getOwnPropertyDescriptor(proto, "scrollHeight"),
      offsetTop: Object.getOwnPropertyDescriptor(proto, "offsetTop"),
    };
    Object.defineProperty(proto, "clientHeight", { configurable: true, get: () => 200 });
    Object.defineProperty(proto, "scrollHeight", { configurable: true, get: () => 2000 });
    Object.defineProperty(proto, "offsetTop", { configurable: true, get: () => 600 });
    let hidden = true;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event("visibilitychange"));
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    try {
      clock.set({ timeMs: 500 });
      const { unmount } = render(
        <LyricsView
          lyrics={lyrics}
          loading={false}
          offsetMs={0}
          showIPA={false}
          showTranslation={false}
          onSeek={() => {}}
        />,
      );
      act(() => {
        clock.set({ timeMs: 2500 });
      });
      expect(raf).not.toHaveBeenCalled();
      hidden = false;
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(raf).toHaveBeenCalled();
      unmount();
      const afterUnmount = raf.mock.calls.length;
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(raf.mock.calls.length).toBe(afterUnmount);
    } finally {
      hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
      Reflect.deleteProperty(document, "hidden");
      raf.mockRestore();
      for (const [key, descriptor] of Object.entries(original)) {
        if (descriptor) Object.defineProperty(proto, key, descriptor);
        else Reflect.deleteProperty(proto, key);
      }
    }
  });
});
