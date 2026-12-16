import { describe, expect, it } from "vitest";
import {
  appendAutoplayTracks,
  AUTOPLAY_LIMIT,
  isAutoplaySeed,
  selectAutoplayTracks,
  trackIdentity,
} from "./autoplay";
import type { Track } from "./types";

function track(provider: string, providerId: string, overrides: Partial<Track> = {}): Track {
  return {
    id: `${provider}:${providerId}`,
    provider,
    providerId,
    title: `Song ${providerId}`,
    artist: "Artist",
    album: "",
    durationMs: 200000,
    artworkUrl: "",
    externalUrl: "",
    audioUrl: `https://example.test/${providerId}.mp3`,
    playable: true,
    inLibrary: false,
    favorite: false,
    unavailable: false,
    note: "",
    ...overrides,
  };
}

describe("isAutoplaySeed", () => {
  it("accepts online YouTube Music tracks and rejects local or na: tracks", () => {
    expect(isAutoplaySeed(track("ytmusic", "abc123"))).toBe(true);
    expect(isAutoplaySeed(track("ytmusic", "na:0123"))).toBe(false);
    expect(isAutoplaySeed(track("local", "abc123"))).toBe(false);
    expect(isAutoplaySeed(null)).toBe(false);
  });
});

describe("selectAutoplayTracks", () => {
  it("drops duplicates against the queue, the seed and itself, and caps the batch", () => {
    const seed = track("ytmusic", "seed");
    const inQueue = track("ytmusic", "inQueue");
    const queue = [seed, inQueue];
    const fresh = track("ytmusic", "fresh");
    const candidates = [
      seed,
      track("ytmusic", "seed", { id: "different-id-same-provider-id" }),
      inQueue,
      fresh,
      fresh,
      ...Array.from({ length: 30 }, (_, index) => track("ytmusic", `extra-${index}`)),
    ];

    const picked = selectAutoplayTracks(candidates, queue, seed);
    expect(picked).toHaveLength(AUTOPLAY_LIMIT);
    expect(picked[0]).toBe(fresh);
    expect(new Set(picked.map(trackIdentity)).size).toBe(AUTOPLAY_LIMIT);
    expect(picked.some((item) => item.providerId === "seed")).toBe(false);
    expect(picked.some((item) => item.providerId === "inQueue")).toBe(false);
  });

  it("respects a smaller limit and leaves the queue untouched", () => {
    const queue = [track("ytmusic", "seed")];
    const candidates = [track("ytmusic", "a"), track("ytmusic", "b"), track("ytmusic", "c")];
    expect(selectAutoplayTracks(candidates, queue, queue[0], 2)).toHaveLength(2);
    expect(queue).toHaveLength(1);
  });
});

describe("appendAutoplayTracks", () => {
  it("appends to a copy of the queue", () => {
    const queue = [track("ytmusic", "seed")];
    const additions = [track("ytmusic", "a"), track("ytmusic", "b")];
    const next = appendAutoplayTracks(queue, additions);
    expect(next).toEqual([...queue, ...additions]);
    expect(queue).toHaveLength(1);
    expect(next).not.toBe(queue);
  });
});
