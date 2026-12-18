import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Track } from "../lib/types";
import { installMemoryStorage } from "../test/memoryStorage";

const autoplayTracks = vi.hoisted(() => vi.fn());
const recoverTrackStream = vi.hoisted(() => vi.fn());
const lookupTrack = vi.hoisted(() => vi.fn());
vi.mock("../lib/api", () => ({
  api: {
    autoplayTracks,
    recoverTrackStream,
    track: lookupTrack,
    setTrackDuration: vi.fn().mockResolvedValue(undefined),
  },
  errorMessage: (error: unknown) => String(error),
}));

import { QUEUE_PREFS_STORAGE_KEY, resetQueuePrefsForTests } from "../lib/queuePrefs";
import { ensureAudioElement, usePlayer } from "./playerStore";
import { clock } from "../player/clock";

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

it("starts playlist shuffle from a randomized playable track without rewriting the supplied order", () => {
  const first = track("local", "first");
  const second = track("local", "second");
  const unavailable = track("local", "unavailable", { unavailable: true });
  const input = [first, unavailable, second];
  const random = vi.spyOn(Math, "random").mockReturnValue(0);
  try {
    usePlayer.getState().loadQueue(input, 0, false, "shuffle");
    expect(usePlayer.getState()).toMatchObject({ current: second, index: 0, queue: [second, first] });
    expect(input).toEqual([first, unavailable, second]);
    expect(usePlayer.getState().shuffleOrder).toEqual(input.map(({ id }) => id));
    usePlayer.getState().loadQueue(input, 0, false, "linear");
    expect(usePlayer.getState()).toMatchObject({ current: first, index: 0, queue: input, shuffleOrder: null });
  } finally {
    random.mockRestore();
  }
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
    await vi.waitFor(() => expect(usePlayer.getState().error).toBe("No se pudo cargar el audio. Vuelve a intentarlo."));
    expect(usePlayer.getState().error).not.toContain("The element has no supported sources");
    play.mockRestore();
  });
});

describe("playback continuity", () => {
  const key = "stefani:playback-session:v1";

  function loadMetadata(el: HTMLAudioElement) {
    const duration = vi.spyOn(el, "duration", "get").mockReturnValue(180);
    try { el.dispatchEvent(new Event("loadedmetadata")); }
    finally { duration.mockRestore(); }
  }

  it("seeks the replacement stream and lyrics clock back to the interruption point", async () => {
    const el = ensureAudioElement();
    const play = vi.spyOn(el, "play").mockResolvedValue(undefined);
    try {
      usePlayer.getState().playTrack(track("ytmusic", "seed"));
      el.currentTime = 52.3;
      Object.defineProperty(el, "error", { configurable: true, value: { code: 2 } });
      el.dispatchEvent(new Event("error"));
      await vi.waitFor(() => expect(play).toHaveBeenCalledTimes(2));
      expect(el.src).toContain("retry=");
      el.currentTime = 0;
      loadMetadata(el);
      expect(el.currentTime).toBe(52.3);
      expect(clock.getSnapshot().timeMs).toBe(52300);
    } finally {
      Reflect.deleteProperty(el, "error");
      play.mockRestore();
    }
  });

  it("restores the saved queue with fresh URLs and waits for Play", async () => {
    const el = ensureAudioElement();
    const play = vi.spyOn(el, "play").mockResolvedValue(undefined);
    const first = track("local", "first");
    const next = track("ytmusic", "next");
    lookupTrack.mockImplementation(async (id: string) => id === first.id ? first : next);
    try {
      window.localStorage.setItem(key, JSON.stringify({ ids: [first.id, next.id], index: 1, ms: 12345 }));
      await usePlayer.getState().restoreSession();
      expect(usePlayer.getState()).toMatchObject({ queue: [first, next], current: next, index: 1, playing: false, restored: true });
      expect(clock.getSnapshot().timeMs).toBe(12345);
      expect(el.getAttribute("src")).toBeNull();
      expect(play).not.toHaveBeenCalled();
      usePlayer.getState().toggle();
      expect(el.src).toBe(next.audioUrl);
      loadMetadata(el);
      expect(el.currentTime).toBe(12.345);
      expect(play).toHaveBeenCalledTimes(1);
    } finally {
      play.mockRestore();
    }
  });

  it("saves only IDs and time on close, not temporary media URLs", () => {
    const first = track("local", "first");
    const next = track("local", "next");
    usePlayer.getState().loadQueue([first, next], 1);
    ensureAudioElement().currentTime = 7.25;
    window.dispatchEvent(new Event("pagehide"));
    expect(JSON.parse(window.localStorage.getItem(key)!)).toEqual({ ids: [first.id, next.id], index: 1, ms: 7250 });
  });

  it("does not overwrite a song the user starts during restoration", async () => {
    const old = track("local", "old");
    const fresh = track("local", "fresh");
    let done!: (track: Track) => void;
    lookupTrack.mockImplementationOnce(() => new Promise<Track>(resolve => { done = resolve; }));
    window.localStorage.setItem(key, JSON.stringify({ ids: [old.id], index: 0, ms: 12345 }));
    const restoring = usePlayer.getState().restoreSession();
    usePlayer.getState().loadQueue([fresh]);
    done(old);
    await restoring;
    expect(usePlayer.getState().current?.id).toBe(fresh.id);
  });
});

describe("editable playback queue", () => {
  it("inserts at the end, moves only upcoming items and preserves the current track", () => {
    const first = track("local", "first");
    const next = track("local", "next");
    const last = track("local", "last");
    usePlayer.setState({ current: null, index: -1, queue: [] });
    expect(usePlayer.getState().enqueue(last)).toBe(false);
    usePlayer.setState({ current: first, index: 0, queue: [first, next], playing: true });
    expect(usePlayer.getState().enqueue({ ...last, unavailable: true })).toBe(false);
    expect(usePlayer.getState().enqueue(last)).toBe(true);
    expect(usePlayer.getState().moveUpcoming(2, 0)).toBe(false);
    expect(usePlayer.getState().moveUpcoming(2, 1)).toBe(true);
    expect(usePlayer.getState()).toMatchObject({ queue: [first, last, next], index: 0, current: first, playing: true });
  });
});

describe("shuffled playback order", () => {
  it("keeps the current track and history, then restores the remaining order", () => {
    const queue = ["past", "current", "first", "second"].map((id) => track("local", id));
    usePlayer.setState({ current: queue[1], queue, index: 1, playing: true });
    usePlayer.getState().toggleShuffle();
    expect(usePlayer.getState()).toMatchObject({ current: queue[1], index: 1, playing: true, queue: [queue[0], queue[1], queue[3], queue[2]] });
    usePlayer.getState().enqueue(track("local", "added"));
    usePlayer.getState().toggleShuffle();
    expect(usePlayer.getState().queue.map(({ providerId }) => providerId)).toEqual(["past", "current", "first", "second", "added"]);
    expect(usePlayer.getState().shuffleOrder).toBeNull();
  });
});
