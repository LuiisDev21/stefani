import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const state = vi.hoisted(() => ({
  library: [] as unknown[],
  recently: [] as unknown[],
  counts: { tracks: 0, libraryTracks: 0, favorites: 0, playlists: 0 },
  homeFeed: [] as Array<{ title: string; items: unknown[] }>,
  loadHomeFeed: vi.fn(),
  openTrack: vi.fn(),
  go: vi.fn(),
  importAudio: vi.fn(),
  openPicker: vi.fn(),
  focusSearch: vi.fn(),
}));
const player = vi.hoisted(() => ({
  current: null,
  playing: false,
  restored: false,
  toggle: vi.fn(),
}));
vi.mock("../../stores/appStore", () => ({
  useApp: (selector: (value: typeof state) => unknown) => selector(state),
}));
vi.mock("../../stores/playerStore", () => ({
  usePlayer: (selector: (value: typeof player) => unknown) => selector(player),
}));
vi.mock("../../components/home/ShelfRow", () => ({
  ShelfRow: ({ shelf }: { shelf: { title: string } }) => <div data-testid="home-shelf">{shelf.title}</div>,
}));

import { HomeView } from "./HomeView";

afterEach(() => cleanup());

describe("HomeView desktop feed order", () => {
  it("keeps the server shelf order and only filters out empty shelves", () => {
    state.homeFeed = [
      { title: "Primera fila", items: [{ videoId: "v1", listId: "", artistId: "" }] },
      { title: "Fila vacía", items: [{ videoId: "", listId: "", artistId: "" }] },
      { title: "Segunda fila", items: [{ videoId: "", listId: "list-2", artistId: "" }] },
    ];
    render(<HomeView />);
    expect(screen.getAllByTestId("home-shelf").map((node) => node.textContent)).toEqual([
      "Primera fila",
      "Segunda fila",
    ]);
    expect(state.loadHomeFeed).toHaveBeenCalled();
  });
});
