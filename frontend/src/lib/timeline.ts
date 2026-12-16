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

/**
 * Lyrics lead: the rendered lyric clock runs ahead of the audio by 150 ms for
 * word-timed lyrics and 115 ms for line-timed ones. A positive manual offset
 * means "adelantar la letra".
 */
export const WORD_SYNC_LEAD_MS = 150;
export const LINE_SYNC_LEAD_MS = 115;
export const SCROLL_LEAD_MS = 500;
export const SWEEP_LEAD = 0.1;
export const SWEEP_RATIO = 1.6;
export const SWEEP_START = -20;
export const SWEEP_END = 140;
export const SCROLL_MIN_MS = 420;
export const SCROLL_MAX_MS = 1100;

/**
 * Eased progress for the lyric column scroll: cubic in-out, so each verse
 * settles softly instead of snapping when the active index changes.
 */
export function scrollEase(progress: number): number {
  const t = Math.min(1, Math.max(0, progress));
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/** Longer scrolls take a little longer, capped so seeking still feels quick. */
export function scrollDurationMs(distancePx: number): number {
  const distance = Math.min(4000, Math.abs(distancePx));
  return Math.round(Math.min(SCROLL_MAX_MS, Math.max(SCROLL_MIN_MS, 380 + Math.sqrt(distance) * 14)));
}

/** Playback position seen by the lyrics, after lead and manual offset. */
export function lyricClockMs(rawTimeMs: number, hasWords: boolean, offsetMs: number): number {
  const lead = hasWords ? WORD_SYNC_LEAD_MS : LINE_SYNC_LEAD_MS;
  return Math.max(0, rawTimeMs + lead + offsetMs);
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
  // Time is shared by characters, not by word count, the way the providers
  // pro-rate their parts: longer words hold the sweep longer.
  const weights = tokens.map((text) => Math.max(1, text.length));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let cursor = 0;
  return tokens.map((text, index) => {
    const from = cursor;
    cursor += weights[index];
    const wordStart = start + (span * from) / total;
    const wordEnd = start + (span * cursor) / total;
    return { text, startMs: wordStart, endMs: Math.max(wordStart + 1, wordEnd) };
  });
}

/**
 * Where the karaoke sweep's lit edge is inside a word at `timeMs`, as a
 * percentage of the word's width. The sweep runs 1.6x the word's duration
 * starting 10 % ahead, moving from -20 % to 140 %; the view paints the dim
 * colour 10 points after the edge (soft border).
 */
export function wordSweep(word: WordTiming, timeMs: number): number {
  const span = word.endMs - word.startMs;
  if (span <= 0) return timeMs >= word.startMs ? SWEEP_END : SWEEP_START;
  const elapsed = timeMs - word.startMs;
  if (elapsed < 0) return SWEEP_START;
  const p = Math.min(1, Math.max(0, (elapsed + span * SWEEP_LEAD) / (span * SWEEP_RATIO)));
  return SWEEP_START + (SWEEP_END - SWEEP_START) * p;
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
