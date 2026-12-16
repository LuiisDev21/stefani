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
    expect(activeAtStart?.getAttribute("style")).toContain("linear-gradient");
    const inactiveAtStart = container.querySelector('li[data-line-id="l1"] [data-word="adios"]');
    expect(inactiveAtStart?.getAttribute("style") ?? "").not.toContain("linear-gradient");

    act(() => {
      clock.set({ timeMs: 2500 });
    });

    const oldLine = container.querySelector('li[data-line-id="l0"] [data-word="hola"]');
    const newLine = container.querySelector('li[data-line-id="l1"] [data-word="adios"]');
    expect(oldLine?.getAttribute("style") ?? "").not.toContain("linear-gradient");
    expect(newLine?.getAttribute("style")).toContain("linear-gradient");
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
});
