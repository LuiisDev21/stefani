import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Track } from "../../lib/types";

const openTrack = vi.hoisted(() => vi.fn());
const openPicker = vi.hoisted(() => vi.fn());
vi.mock("../../stores/appStore", () => ({
  useApp: (selector: (state: unknown) => unknown) => selector({ openTrack, openPicker }),
}));
vi.mock("../../stores/playerStore", () => ({
  usePlayer: (selector: (state: unknown) => unknown) =>
    selector({ current: null, loading: false, playing: false, toggle: vi.fn() }),
}));
vi.mock("../../lib/api", () => ({ api: { openExternal: vi.fn() } }));
vi.mock("./DownloadButton", () => ({ DownloadButton: () => null }));
vi.mock("./FavoriteButton", () => ({ FavoriteButton: () => null }));
vi.mock("./QueueAddButton", () => ({ QueueAddButton: () => null }));
vi.mock("./PlaylistSongButton", () => ({ PlaylistSongButton: () => null, playlistContext: () => ({}) }));

import { TrackList } from "./TrackList";

function makeTracks(count: number): Track[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `local:${index}`,
    provider: "local",
    providerId: String(index),
    title: `Song ${index}`,
    artist: "Artist",
    album: "Album",
    durationMs: 180000,
    artworkUrl: "",
    externalUrl: "",
    audioUrl: `/media/${index}`,
    playable: true,
    inLibrary: true,
    favorite: false,
    unavailable: false,
    note: "",
  }));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("TrackList", () => {
  it("bounds the DOM above the threshold, keeps ARIA indices, and lets the last row be played", async () => {
    const tracks = makeTracks(150);
    render(<TrackList tracks={tracks} />);
    const list = screen.getByRole("list", { name: "Canciones" });
    expect(list).toHaveAttribute("data-windowed", "true");
    expect(list.querySelectorAll("li.stage-track-row").length).toBeLessThanOrEqual(80);
    expect(list.querySelector("li.stage-track-row")).toHaveAttribute("aria-posinset", "1");

    const scrollTop = 149 * 58;
    Object.defineProperty(window, "scrollY", { configurable: true, value: scrollTop });
    Object.defineProperty(document.documentElement, "scrollTop", { configurable: true, value: scrollTop });
    const rect = () => ({ top: -scrollTop, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: -scrollTop, toJSON: () => ({}) }) as DOMRect;
    list.getBoundingClientRect = rect;
    fireEvent.scroll(window);
    await waitFor(() => expect(screen.getByRole("button", { name: "Reproducir Song 149" })).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Reproducir Song 149" }).closest("li")).toHaveAttribute("aria-posinset", "150");
    fireEvent.click(screen.getByRole("button", { name: "Reproducir Song 149" }));
    expect(openTrack).toHaveBeenCalledWith(tracks[149], tracks, 149);
    Reflect.deleteProperty(window, "scrollY");
    Reflect.deleteProperty(document.documentElement, "scrollTop");
  });
});
