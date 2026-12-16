import type { Track } from "./types";

/** How many similar songs are appended when the queue runs out. */
export const AUTOPLAY_LIMIT = 15;

/** Only online YouTube Music tracks have a radio to ask for similar songs. */
export function isAutoplaySeed(track: Track | null | undefined): track is Track {
  return Boolean(
    track &&
      track.provider === "ytmusic" &&
      track.providerId.length > 0 &&
      !track.providerId.startsWith("na:"),
  );
}

/** Identity used to drop duplicates: provider plus provider id. */
export function trackIdentity(track: Track): string {
  return `${track.provider}:${track.providerId}`;
}

/**
 * Picks the candidates worth appending: no duplicates of the queue, the seed
 * or each other, capped at `limit`.
 */
export function selectAutoplayTracks(
  candidates: Track[],
  queue: Track[],
  seed?: Track | null,
  limit = AUTOPLAY_LIMIT,
): Track[] {
  const seen = new Set<string>();
  for (const track of queue) seen.add(trackIdentity(track));
  if (seed) seen.add(trackIdentity(seed));
  const picked: Track[] = [];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const identity = trackIdentity(candidate);
    if (seen.has(identity)) continue;
    seen.add(identity);
    picked.push(candidate);
    if (picked.length >= limit) break;
  }
  return picked;
}

/** Appends the picked songs after the current queue without mutating it. */
export function appendAutoplayTracks(queue: Track[], additions: Track[]): Track[] {
  return [...queue, ...additions];
}
