import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Track } from "../lib/types";
import { installMemoryStorage } from "../test/memoryStorage";

const autoplayTracks = vi.hoisted(() => vi.fn());
const recoverTrackStream = vi.hoisted(() => vi.fn());
vi.mock("../lib/api", () => ({
  api: {
    autoplayTracks,
    recoverTrackStream,
    setTrackDuration: vi.fn().mockResolvedValue(undefined),
  },
  errorMessage: (error: unknown) => String(error),
}));

import { QUEUE_PREFS_STORAGE_KEY, resetQueuePrefsForTests } from "../lib/queuePrefs";
import { ensureAudioElement, usePlayer } from "./playerStore";

function track(provider: string, providerId: string, overrides: Partial<Track> = {}): Track {
  return {
    id: `${provider}:${providerId}`,
    provider,
    providerId,
    title: `Song ${providerId}`,
    artist: "Artist",
    album: "",
    durationMs: 180000,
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

function endTrack() {
  ensureAudioElement().dispatchEvent(new Event("ended"));
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
}

beforeEach(() => {
  vi.clearAllMocks();
  recoverTrackStream.mockResolvedValue(track("ytmusic", "seed"));
  installMemoryStorage();
  resetQueuePrefsForTests();
  usePlayer.getState().clear();
  usePlayer.getState().setRepeat("off");
});

describe("playerStore autoplay at the end of the queue", () => {
  it("asks for similar songs, filters duplicates and starts the first added track", async () => {
    const seed = track("ytmusic", "seed");
    const similarOne = track("ytmusic", "one");
    const similarTwo = track("ytmusic", "two");
    autoplayTracks.mockResolvedValue([
      seed,
      track("ytmusic", "seed"),
      similarOne,
      similarOne,
      similarTwo,
    ]);

    usePlayer.getState().playTrack(seed);
    endTrack();

    await vi.waitFor(() => expect(usePlayer.getState().queue).toHaveLength(3));
    expect(autoplayTracks).toHaveBeenCalledWith("ytmusic:seed", 15);
    const state = usePlayer.getState();
    expect(state.queue.map((item) => item.id)).toEqual([
      "ytmusic:seed",
      "ytmusic:one",
      "ytmusic:two",
    ]);
    expect(state.index).toBe(1);
    expect(state.current?.id).toBe("ytmusic:one");
  });

  it("does not ask again while a request is already in flight", async () => {
    let resolve!: (tracks: Track[]) => void;
    autoplayTracks.mockReturnValue(
      new Promise<Track[]>((done) => {
        resolve = done;
      }),
    );
    usePlayer.getState().playTrack(track("ytmusic", "seed"));
    endTrack();
    endTrack();

    await flush();
    expect(autoplayTracks).toHaveBeenCalledTimes(1);
    resolve([track("ytmusic", "next")]);
    await vi.waitFor(() => expect(usePlayer.getState().queue).toHaveLength(2));
    expect(usePlayer.getState().current?.id).toBe("ytmusic:next");
  });

  it("stops when the radio returns nothing and does not loop on a second end", async () => {
    autoplayTracks.mockResolvedValue([]);
    usePlayer.getState().playTrack(track("ytmusic", "seed"));

    endTrack();
    await vi.waitFor(() => expect(autoplayTracks).toHaveBeenCalledTimes(1));
    await flush();
    expect(usePlayer.getState().playing).toBe(false);

    endTrack();
    await flush();
    expect(autoplayTracks).toHaveBeenCalledTimes(1);
    expect(usePlayer.getState().queue).toHaveLength(1);
  });

  it("stops on error without retrying the same seed", async () => {
    autoplayTracks.mockRejectedValue(new Error("radio down"));
    usePlayer.getState().playTrack(track("ytmusic", "seed"));

    endTrack();
    await vi.waitFor(() => expect(autoplayTracks).toHaveBeenCalledTimes(1));
    await flush();
    endTrack();
    await flush();
    expect(autoplayTracks).toHaveBeenCalledTimes(1);
    expect(usePlayer.getState().queue).toHaveLength(1);
    expect(usePlayer.getState().playing).toBe(false);
  });

  it("respects the autoplay preference", async () => {
    window.localStorage.setItem(QUEUE_PREFS_STORAGE_KEY, JSON.stringify({ autoplay: false }));
    autoplayTracks.mockResolvedValue([track("ytmusic", "next")]);
    usePlayer.getState().playTrack(track("ytmusic", "seed"));

    endTrack();
    await flush();
    expect(autoplayTracks).not.toHaveBeenCalled();
    expect(usePlayer.getState().playing).toBe(false);
  });

  it("does not ask for local tracks or when repeat is on", async () => {
    autoplayTracks.mockResolvedValue([track("ytmusic", "next")]);
    usePlayer.getState().playTrack(track("local", "file1"));
    endTrack();
    await flush();
    expect(autoplayTracks).not.toHaveBeenCalled();

    usePlayer.getState().clear();
    usePlayer.getState().setRepeat("all");
    usePlayer.getState().playTrack(track("ytmusic", "seed"));
    endTrack();
    await flush();
    expect(autoplayTracks).not.toHaveBeenCalled();
  });

  it("skips unavailable additions and picks the first playable one", async () => {
    const seed = track("ytmusic", "seed");
    autoplayTracks.mockResolvedValue([
      track("ytmusic", "blocked", { unavailable: true }),
      track("ytmusic", "playable"),
    ]);
    usePlayer.getState().playTrack(seed);
    endTrack();

    await vi.waitFor(() => expect(usePlayer.getState().queue).toHaveLength(3));
    expect(usePlayer.getState().index).toBe(2);
    expect(usePlayer.getState().current?.id).toBe("ytmusic:playable");
  });
});

describe("playerStore online recovery", () => {
  it("reloads a rejected stream once through RecoverTrackStream before reporting an error", async () => {
    const play = vi.spyOn(window.HTMLMediaElement.prototype, "play");
    const unsupported = Object.assign(new Error("Failed to load because no supported source was found."), {
      name: "NotSupportedError",
    });
    play.mockImplementationOnce(() => Promise.reject(unsupported)).mockImplementation(() => Promise.resolve());
    usePlayer.getState().playTrack(track("ytmusic", "broken"));

    await vi.waitFor(() => expect(recoverTrackStream).toHaveBeenCalledWith("ytmusic:broken"));
    await vi.waitFor(() => expect(play).toHaveBeenCalledTimes(2));
    expect(usePlayer.getState().error).toBeNull();
    expect(usePlayer.getState().current?.id).toBe("ytmusic:broken");
    play.mockRestore();
  });

  it("shows a friendly Spanish message when the retry also fails", async () => {
    const play = vi.spyOn(window.HTMLMediaElement.prototype, "play");
    const unsupported = Object.assign(new Error("The element has no supported sources."), {
      name: "NotSupportedError",
    });
    play.mockImplementation(() => Promise.reject(unsupported));
    usePlayer.getState().playTrack(track("ytmusic", "broken"));

    await vi.waitFor(() => expect(recoverTrackStream).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(usePlayer.getState().error).toContain("No se pudo cargar esta canción"));
    expect(usePlayer.getState().error).not.toContain("The element has no supported sources");
    play.mockRestore();
  });
});
