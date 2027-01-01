import { describe, expect, it } from "vitest";
import { isReplayShelf, localTracksMissingFromReplay, mergeReplayShelf } from "./replay";
import type { Shelf, Track } from "../../lib/types";

const track = (id: string, providerId: string, title: string, provider = "ytmusic"): Track => ({
  id,
  provider,
  providerId,
  title,
  artist: "Artist",
  album: "",
  durationMs: 1000,
  artworkUrl: "",
  externalUrl: "",
  audioUrl: provider === "local" ? `/media/${id}` : "",
  playable: true,
  inLibrary: false,
  favorite: false,
  unavailable: false,
  note: "",
});

describe("replay shelf merge", () => {
  it("detects the account replay shelf", () => {
    expect(isReplayShelf({ title: "Escuchar de nuevo", items: [] })).toBe(true);
    expect(isReplayShelf({ title: "Mixes para ti", items: [] })).toBe(false);
  });

  it("keeps account order and appends local tracks without duplicates", () => {
    const shelf: Shelf = {
      title: "Escuchar de nuevo",
      items: [{ title: "Account Song", subtitle: "Artist", artist: "Artist", cover: "", videoId: "a1", listId: "", artistId: "" }],
    };
    const merged = mergeReplayShelf(shelf, [track("ytmusic:a1", "a1", "Account Song"), track("ytmusic:b2", "b2", "Local Song")]);
    expect(merged?.items.map((item) => item.videoId)).toEqual(["a1", "b2"]);
  });

  it("returns null when there is no account replay shelf", () => {
    expect(mergeReplayShelf(undefined, [track("ytmusic:b2", "b2", "Local Song")])).toBeNull();
  });

  it("keeps provider and trackId for local replay items without duplicating account videos", () => {
    const shelf: Shelf = {
      title: "Escuchar de nuevo",
      items: [{ title: "Account Song", subtitle: "Artist", artist: "Artist", cover: "", videoId: "a1", listId: "", artistId: "" }],
    };
    const local = track("local:1", "1", "Imported Song", "local");
    const duplicate = track("ytmusic:a1", "a1", "Account Song");
    const merged = mergeReplayShelf(shelf, [duplicate, local]);
    expect(merged?.items.map((item) => ({ videoId: item.videoId, provider: item.provider, trackId: item.trackId }))).toEqual([
      { videoId: "a1", provider: undefined, trackId: undefined },
      { videoId: "", provider: "local", trackId: "local:1" },
    ]);
    expect(localTracksMissingFromReplay(shelf, [duplicate, local])).toEqual([local]);
  });
});
