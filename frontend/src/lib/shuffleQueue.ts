import type { Track } from "./types";

/** Keep playback history and the current item fixed; randomize just what is next. */
export function shuffleTail(queue: Track[], index: number, random = Math.random): Track[] {
  const start = index + 1;
  const shuffled = queue.slice();
  for (let i = shuffled.length - 1; i > start; i--) {
    const j = start + Math.floor(random() * (i - start + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  // For short queues a random identity result looks like an unresponsive button.
  if (shuffled.every((track, i) => track.id === queue[i].id)) {
    const different = shuffled.findIndex((track, i) => i > start && track.id !== shuffled[start]?.id);
    if (different > start) [shuffled[start], shuffled[different]] = [shuffled[different], shuffled[start]];
  }
  return shuffled;
}

/** Restore original order among unsounded items, retaining queue edits and duplicates. */
export function restoreTail(queue: Track[], index: number, original: string[]): Track[] {
  const rank = new Map<string, number[]>();
  original.forEach((id, position) => {
    const ranks = rank.get(id) ?? [];
    ranks.push(position);
    rank.set(id, ranks);
  });
  const counts = new Map<string, number>();
  const tail = queue.flatMap((track, i) => {
    const occurrence = counts.get(track.id) ?? 0;
    counts.set(track.id, occurrence + 1);
    return i > index ? [{ track, rank: rank.get(track.id)?.[occurrence] ?? original.length + i }] : [];
  });
  tail.sort((a, b) => a.rank - b.rank);
  return [...queue.slice(0, index + 1), ...tail.map(({ track }) => track)];
}

/** Pick a random first track as well as a random sequence for the rest. */
export function shuffleAll(queue: Track[], random = Math.random): Track[] {
  const shuffled = queue.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
