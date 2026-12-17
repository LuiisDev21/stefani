import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ShelfItem } from "../../lib/types";
import { ShelfRow } from "./ShelfRow";

const actions = vi.hoisted(() => ({ playShelfItem: vi.fn(), openCollection: vi.fn() }));
vi.mock("../../stores/appStore", () => ({
  useApp: (select: (state: typeof actions) => unknown) => select(actions),
}));

function item(title: string, fields: Partial<ShelfItem> = {}): ShelfItem {
  return { title, subtitle: "Ada", artist: "Ada", cover: "", videoId: "", listId: "", artistId: "", ...fields };
}

beforeEach(() => vi.clearAllMocks());

describe("home shelf layouts", () => {
  it("separates songs from collections without using the shelf title or losing their actions", () => {
    const track = item("Track one", { videoId: "song-1", artistId: "artist-1" });
    const album = item("Album one", { listId: "album-1", videoId: "not-the-primary-action" });
    const list = item("List one", { listId: "list-1" });
    const artist = item("Artist page", { artistId: "artist-2" });
    const { container } = render(<ShelfRow shelf={{ title: "Mixed shelf", items: [album, track, list, artist] }} />);
    const songs = within(container.querySelector('[data-shelf-layout="songs"]')! as HTMLElement);
    const collections = within(container.querySelector('[data-shelf-layout="collections"]')! as HTMLElement);

    expect(songs.getAllByRole("listitem")).toHaveLength(1);
    expect(collections.getAllByRole("listitem").map((row) => row.querySelector("button")?.getAttribute("aria-label")))
      .toEqual(["Abrir Album one", "Abrir List one", "Abrir Artist page"]);

    fireEvent.click(songs.getByRole("button", { name: "Reproducir Track one" }));
    fireEvent.click(songs.getByRole("button", { name: "Abrir artista Ada" }));
    fireEvent.click(collections.getByRole("button", { name: "Abrir Album one" }));
    fireEvent.click(collections.getByRole("button", { name: "Abrir Artist page" }));
    expect(actions.playShelfItem.mock.calls).toEqual([[track], [album]]);
    expect(actions.openCollection.mock.calls).toEqual([["artist-1"], ["artist-2"]]);
  });

  it("expands and folds long song shelves without starting playback", () => {
    const items = Array.from({ length: 11 }, (_, i) => item("Song " + (i + 1), { videoId: "id-" + i }));
    render(<ShelfRow shelf={{ title: "Picks", items }} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    const more = screen.getByRole("button", { name: "Ver todas" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(more);
    expect(screen.getAllByRole("listitem")).toHaveLength(11);
    const less = screen.getByRole("button", { name: "Ver menos" });
    expect(less).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(less);
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    expect(actions.playShelfItem).not.toHaveBeenCalled();
  });

  it("does not render a shelf with no actionable items", () => {
    render(<ShelfRow shelf={{ title: "Empty", items: [item("Unavailable card")] }} />);
    expect(screen.queryByRole("region", { name: "Empty" })).not.toBeInTheDocument();
  });
});
