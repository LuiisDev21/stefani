import { describe, expect, it } from "vitest";
import type { Line, Lyrics } from "./types";
import {
  activeLineIndex,
  activeWordIndex,
  applyOffset,
  displayWords,
  lyricClockMs,
  scrollDurationMs,
  scrollEase,
  supportsKaraoke,
  wordGlow,
  wordProgress,
  wordSweep,
} from "./timeline";

function line(index: number, start: number, end: number, words = false): Line {
  return {
    id: `l${index}`,
    index,
    text: `line ${index}`,
    startMs: start,
    endMs: end,
    words: words
      ? [
          { text: "one", startMs: start, endMs: start + (end - start) / 2 },
          { text: "two", startMs: start + (end - start) / 2, endMs: end },
        ]
      : [],
    annotation: null,
  };
}

const lines = [line(0, 5000, 8000), line(1, 8000, 11000), line(2, 11000, 14000)];

describe("activeLineIndex", () => {
  it("returns -1 for an empty document", () => {
    expect(activeLineIndex([], 1000)).toBe(-1);
  });

  it("highlights the first line before it starts, so the intro is not blank", () => {
    expect(activeLineIndex(lines, 0)).toBe(0);
    expect(activeLineIndex(lines, 4999)).toBe(0);
  });

  it("follows the clock across lines and gaps", () => {
    expect(activeLineIndex(lines, 5000)).toBe(0);
    expect(activeLineIndex(lines, 7999)).toBe(0);
    expect(activeLineIndex(lines, 8000)).toBe(1);
    expect(activeLineIndex(lines, 12000)).toBe(2);
  });

  it("keeps the last line active after the song ends", () => {
    expect(activeLineIndex(lines, 999999)).toBe(2);
  });
});

describe("wordProgress", () => {
  const word = { text: "slowly", startMs: 1000, endMs: 2000 };

  it("is 0 before the word, 1 after it and proportional inside", () => {
    expect(wordProgress(word, 0)).toBe(0);
    expect(wordProgress(word, 1500)).toBeCloseTo(0.5);
    expect(wordProgress(word, 5000)).toBe(1);
  });

  it("never divides by zero for a zero-length word", () => {
    expect(wordProgress({ text: "x", startMs: 100, endMs: 100 }, 100)).toBe(1);
    expect(wordProgress({ text: "x", startMs: 100, endMs: 100 }, 50)).toBe(0);
  });
});

describe("activeWordIndex", () => {
  const words = [
    { text: "a", startMs: 0, endMs: 500 },
    { text: "b", startMs: 500, endMs: 1000 },
    { text: "c", startMs: 1000, endMs: 1500 },
  ];

  it("returns -1 without words", () => {
    expect(activeWordIndex([], 100)).toBe(-1);
  });

  it("points at the word being sung", () => {
    expect(activeWordIndex(words, 0)).toBe(0);
    expect(activeWordIndex(words, 750)).toBe(1);
    expect(activeWordIndex(words, 1450)).toBe(2);
  });

  it("holds the last word after the line ends", () => {
    expect(activeWordIndex(words, 99999)).toBe(2);
  });
});


describe("displayWords", () => {
  it("keeps real enhanced-LRC word timings when present", () => {
    const timed = line(0, 1000, 3000, true);
    expect(displayWords(timed)).toEqual(timed.words);
  });

  it("splits a line without word timings and shares the span by characters", () => {
    const plain: Line = {
      id: "l0",
      index: 0,
      text: "hola mundo",
      startMs: 1000,
      endMs: 3000,
      words: [],
      annotation: null,
    };
    const words = displayWords(plain);
    expect(words.map((word) => word.text)).toEqual(["hola", "mundo"]);
    expect(words[0].startMs).toBe(1000);
    expect(words[0].endMs).toBeCloseTo(1888.89, 1);
    expect(words[1].startMs).toBeCloseTo(1888.89, 1);
    expect(words[1].endMs).toBe(3000);
    expect(wordProgress(words[0], 1000)).toBe(0);
    expect(wordProgress(words[0], 1500)).toBeCloseTo(0.5625, 3);
    expect(wordProgress(words[0], 2000)).toBe(1);
  });

  it("prefers the next line start or the passed end over the stored line end", () => {
    const plain: Line = {
      id: "l0",
      index: 0,
      text: "one two",
      startMs: 1000,
      endMs: 2000,
      words: [],
      annotation: null,
    };
    const words = displayWords(plain, 5000);
    expect(words[1].endMs).toBe(5000);
    expect(words[0].endMs).toBeCloseTo(3000);
  });

  it("returns no words for empty text and falls back to 4 seconds without a span", () => {
    const empty: Line = {
      id: "l0",
      index: 0,
      text: "   ",
      startMs: 1000,
      endMs: 1000,
      words: [],
      annotation: null,
    };
    expect(displayWords(empty)).toEqual([]);
    const degenerate: Line = { ...empty, text: "x" };
    expect(displayWords(degenerate)[0].endMs).toBe(5000);
  });

  it("caps synthetic word timings across a long instrumental gap", () => {
    const gapped: Line = {
      id: "l0",
      index: 0,
      text: "hola mundo",
      startMs: 1000,
      endMs: 10000,
      words: [],
      annotation: null,
    };
    const words = displayWords(gapped, 10000);
    expect(words[1].endMs).toBeLessThan(4000);
  });
});

describe("supportsKaraoke", () => {
  const base: Lyrics = {
    trackId: "t",
    available: true,
    provider: "demo",
    sync: "WORD",
    source: "s",
    license: "l",
    hasWords: true,
    lines: [],
    notice: "",
  };

  it("requires an available document with word timings", () => {
    expect(supportsKaraoke(base)).toBe(true);
    expect(supportsKaraoke({ ...base, hasWords: false })).toBe(false);
    expect(supportsKaraoke({ ...base, available: false })).toBe(false);
    expect(supportsKaraoke(null)).toBe(false);
  });
});

describe("applyOffset", () => {
  it("clamps at zero and applies the shift", () => {
    expect(applyOffset(1000, 200)).toBe(1200);
    expect(applyOffset(100, -300)).toBe(0);
  });
});

describe("wordSweep", () => {
  const word = { text: "calma", startMs: 1000, endMs: 2000 };
  it("follows the karaoke sweep curve: 1.6x duration, 10% ahead, -20%..140%", () => {
    expect(wordSweep(word, 900)).toBe(-20); // before the word starts
    expect(wordSweep(word, 1000)).toBe(-10); // 0.1 duration ahead of a 1.6x sweep
    expect(wordSweep(word, 1500)).toBe(40);
    expect(wordSweep(word, 2000)).toBe(90);
    expect(wordSweep(word, 2500)).toBe(140); // 1.5x duration
    expect(wordSweep(word, 9000)).toBe(140); // clamped
  });
  it("treats a zero-length word as lit or unlit, never NaN", () => {
    const empty = { ...word, startMs: 1000, endMs: 1000 };
    expect(wordSweep(empty, 999)).toBe(-20);
    expect(wordSweep(empty, 1000)).toBe(140);
  });
});

describe("lyricClockMs", () => {
  it("leads word-synced lyrics by 150 ms and line-synced lyrics by 115 ms", () => {
    expect(lyricClockMs(10_000, true, 0)).toBe(10_150);
    expect(lyricClockMs(10_000, false, 0)).toBe(10_115);
  });
  it("adds a positive manual offset as an advance and clamps at zero", () => {
    expect(lyricClockMs(10_000, false, 100)).toBe(10_215);
    expect(lyricClockMs(50, false, 0)).toBe(165);
    expect(lyricClockMs(0, false, -300)).toBe(0);
  });
});

describe("wordGlow", () => {
  const word = { text: "calma", startMs: 1000, endMs: 2000 };
  it("is full while the word is sung and decays over max(1.2x, 1.2s)", () => {
    expect(wordGlow(word, 900)).toBe(0);
    expect(wordGlow(word, 1500)).toBe(1);
    expect(wordGlow(word, 2000)).toBe(1);
    expect(wordGlow(word, 2600)).toBeCloseTo(0.25, 3); // half of 1200 ms → (1-0.5)^2
    expect(wordGlow(word, 3200)).toBe(0);
    expect(wordGlow(word, 9000)).toBe(0);
  });
});

describe("scroll animation", () => {
  it("eases cubic in-out from 0 to 1 without overshooting", () => {
    expect(scrollEase(0)).toBe(0);
    expect(scrollEase(0.25)).toBeCloseTo(0.0625, 4);
    expect(scrollEase(0.5)).toBe(0.5);
    expect(scrollEase(0.75)).toBeCloseTo(0.9375, 4);
    expect(scrollEase(1)).toBe(1);
    expect(scrollEase(-1)).toBe(0);
    expect(scrollEase(2)).toBe(1);
    let previous = -1;
    for (let i = 0; i <= 20; i += 1) {
      const value = scrollEase(i / 20);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });

  it("keeps durations bounded between 420 ms and 1100 ms", () => {
    expect(scrollDurationMs(0)).toBe(420);
    expect(scrollDurationMs(80)).toBeGreaterThan(420);
    expect(scrollDurationMs(80)).toBeLessThan(600);
    expect(scrollDurationMs(4000)).toBe(1100);
    expect(scrollDurationMs(1_000_000)).toBe(1100);
    expect(scrollDurationMs(-100)).toBe(scrollDurationMs(100));
  });
});
