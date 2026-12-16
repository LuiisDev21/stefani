import type { Line, Lyrics, WordTiming } from "./types";

/**
 * Pure timeline helpers.
 *
 * One rule governs this file: the player clock is the only source of truth. The
 * lyric view derives everything (active line, active word, fill progress) from
 * a timestamp; it never keeps its own timer.
 */

/**
 * Returns the index of the line that should be highlighted at `timeMs`.
 * A line is active from its start until the next line starts, so gaps between
 * verses do not flicker back to the previous line. Before the first line the
 * first one is highlighted: the panel should show its pronunciation while the
 * intro plays instead of looking empty.
 */
export function activeLineIndex(lines: Line[], timeMs: number): number {
  if (lines.length === 0) return -1;
  if (timeMs < lines[0].startMs) return 0;
  let low = 0;
  let high = lines.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const line = lines[mid];
    if (line.startMs <= timeMs) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}

/** Progress inside a word, clamped to 0..1. */
export function wordProgress(word: WordTiming, timeMs: number): number {
  const span = word.endMs - word.startMs;
  if (span <= 0) return timeMs >= word.startMs ? 1 : 0;
  return Math.min(1, Math.max(0, (timeMs - word.startMs) / span));
}

/** Index of the word being sung, or the last finished word during a gap. */
export function activeWordIndex(words: WordTiming[], timeMs: number): number {
  if (words.length === 0) return -1;
  for (let i = 0; i < words.length; i += 1) {
    if (timeMs < words[i].endMs) {
      return timeMs >= words[i].startMs ? i : Math.max(0, i - 1);
    }
  }
  return words.length - 1;
}


/**
 * Offset (in ms) between the audio clock and the lyric document. Positive values
 * mean the lyrics should be shown earlier; the seek bar always uses raw audio
 * time.
 */
export function applyOffset(timeMs: number, offsetMs: number): number {
  return Math.max(0, timeMs + offsetMs);
}

/** Reports whether a lyric document can drive word-level highlighting. */
export function supportsKaraoke(lyrics: Lyrics | null): boolean {
  return Boolean(lyrics && lyrics.available && lyrics.hasWords);
}

/**
 * Words used to paint one line.
 *
 * Enhanced LRC documents carry real word timings and those always win. Most
 * providers only return line timestamps, so the line text is split into words
 * and the line's span is handed out in equal shares.
 * Without this fallback karaoke never started for regular synchronized lyrics.
 */
export function displayWords(line: Line, lineEndMs?: number): WordTiming[] {
  if (line.words && line.words.length > 0) return line.words;
  const tokens = line.text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const start = line.startMs;
  const candidate = lineEndMs !== undefined && Number.isFinite(lineEndMs) && lineEndMs > start
    ? lineEndMs
    : line.endMs;
  const end = Number.isFinite(candidate) && candidate > start ? candidate : start + 4000;
  // A line with a long instrumental gap after it would otherwise stretch its
  // synthetic word timings across the silence and feel late; cap only clearly
  // paused lines so normal verses keep their natural pace.
  const sung = Math.max(1200, tokens.join("").length * 95);
  const effectiveEnd = end - start > sung * 2 + 2500 ? start + sung + 1000 : end;
  const span = effectiveEnd - start;
  const total = tokens.length;
  return tokens.map((text, index) => {
    const wordStart = start + (span * index) / total;
    const wordEnd = start + (span * (index + 1)) / total;
    return { text, startMs: wordStart, endMs: Math.max(wordStart + 1, wordEnd) };
  });
}

/**
 * Where the karaoke sweep's lit edge is inside a word at `timeMs`, as a
 * percentage of the word's width. The edge sits on the playhead: 0 when the
 * word starts and 100 when it ends, pushed slightly past either edge so the
 * soft border never stalls. The view paints the dim colour 10 points after
 * this edge.
 */
export function wordSweep(word: WordTiming, timeMs: number): number {
  const span = word.endMs - word.startMs;
  if (span <= 0) return timeMs >= word.startMs ? 100 : 0;
  const edge = ((timeMs - word.startMs) / span) * 100;
  return Math.max(-20, Math.min(140, edge));
}

/**
 * Glow left on a word: full while it is being sung, then eased down to zero
 * over max(1.2x its duration, 1200 ms).
 */
export function wordGlow(word: WordTiming, timeMs: number): number {
  if (timeMs < word.startMs) return 0;
  if (timeMs <= word.endMs) return 1;
  const span = Math.max(1200, (word.endMs - word.startMs) * 1.2);
  const x = Math.min(1, (timeMs - word.endMs) / span);
  return (1 - x) ** 2;
}
