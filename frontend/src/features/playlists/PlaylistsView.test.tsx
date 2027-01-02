import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { PlaylistsView } from "./PlaylistsView";
import { useApp } from "../../stores/appStore";
import { useDownloadStore } from "../../stores/downloadStore";
import type { DownloadBatch, Playlist, Track } from "../../lib/types";

const originalDownloadTracks = useDownloadStore.getState().downloadTracks;
const playlist: Playlist = {
  id: "list-1",
  name: "Luis",
  description: "",
  artwork: "",
  origin: "local",
  externalId: "",
  trackCount: 1,
  updatedAt: 1,
};
const track: Track = {
  id: "ytmusic:abc",
  provider: "ytmusic",
  providerId: "abc",
  title: "Canción",
  artist: "Artista",
  album: "Álbum",
  durationMs: 1000,
  artworkUrl: "",
  externalUrl: "",
  audioUrl: "",
  playable: true,
  inLibrary: false,
  favorite: false,
  unavailable: false,
  note: "",
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function renderPlaylist(notify: ReturnType<typeof vi.fn>) {
  useApp.setState({
    playlists: [playlist],
    activePlaylist: playlist,
    playlistTracks: [track],
    playlistLoading: false,
    notify,
  } as never);
  render(<TooltipProvider><PlaylistsView /></TooltipProvider>);
}

afterEach(() => {
  cleanup();
  useDownloadStore.setState({ downloadTracks: originalDownloadTracks, lowSpace: false, error: "" });
});

describe("PlaylistsView batch download feedback", () => {
  it("animates the button while queueing a playlist and reports the batch", async () => {
    const pending = deferred<DownloadBatch | null>();
    const downloadTracks = vi.fn(() => pending.promise);
    const notify = vi.fn();
    useDownloadStore.setState({ downloadTracks, lowSpace: false });
    renderPlaylist(notify);

    fireEvent.click(screen.getByRole("button", { name: "Descargar" }));
    const busy = await screen.findByRole("button", { name: "Descargando…" });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute("aria-busy", "true");
    expect(busy.querySelector("svg")).toBeTruthy();
    expect(downloadTracks).toHaveBeenCalledWith(["ytmusic:abc"], "Luis");

    pending.resolve({ batchId: "b1", title: "Luis", queued: 1, skipped: 0, failed: 0 });
    await waitFor(() => expect(notify).toHaveBeenCalledWith("ok", expect.stringContaining('Lote "Luis": 1 en cola')));
    expect(await screen.findByRole("button", { name: "Descargar" })).toBeEnabled();
  });

  it("notifies the download error when the backend rejects the playlist", async () => {
    const notify = vi.fn();
    useDownloadStore.setState({
      lowSpace: false,
      error: "",
      downloadTracks: async () => {
        useDownloadStore.setState({ error: "list downloads: SQL logic error: no such table: downloads (1)" });
        return null;
      },
    });
    renderPlaylist(notify);

    fireEvent.click(screen.getByRole("button", { name: "Descargar" }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith("error", "list downloads: SQL logic error: no such table: downloads (1)"));
    expect(await screen.findByRole("button", { name: "Descargar" })).toBeEnabled();
  });
});
