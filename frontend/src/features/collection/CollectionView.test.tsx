import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { CollectionView } from "./CollectionView";
import { useApp } from "../../stores/appStore";
import { useDownloadStore } from "../../stores/downloadStore";
import type { DownloadBatch, Track } from "../../lib/types";

const originalDownloadTracks = useDownloadStore.getState().downloadTracks;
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

function renderCollection(notify: ReturnType<typeof vi.fn>) {
  useApp.setState({
    collection: {
      id: "list", title: "Mi lista", subtitle: "", artist: "", artistId: "", cover: "",
      kind: "playlist", meta: "", tracks: [track], shelves: [],
    },
    collectionLoading: false,
    back: vi.fn(),
    openTrack: vi.fn(),
    openCollection: vi.fn(),
    notify,
  } as never);
  render(<TooltipProvider><CollectionView /></TooltipProvider>);
}

afterEach(() => {
  cleanup();
  useDownloadStore.setState({ downloadTracks: originalDownloadTracks, lowSpace: false, error: "" });
});

describe("CollectionView public error state", () => {
  it("does not mention an account and offers a way back", () => {
    const back = vi.fn();
    useApp.setState({ collection: null, collectionLoading: false, back } as never);
    render(<CollectionView />);
    expect(screen.getByText("No se pudo abrir")).toBeInTheDocument();
    expect(screen.getByText(/No encontramos esta colección o no está disponible/)).toBeInTheDocument();
    expect(screen.queryByText(/cuenta/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(back).toHaveBeenCalledTimes(1);
  });

  it("shows the public empty state for a collection without songs", () => {
    useApp.setState({
      collection: {
        id: "empty", title: "Vacía", subtitle: "", artist: "", artistId: "", cover: "",
        kind: "playlist", meta: "", tracks: [], shelves: [],
      },
      collectionLoading: false,
      back: vi.fn(),
      openTrack: vi.fn(),
      openCollection: vi.fn(),
      notify: vi.fn(),
    } as never);
    render(<CollectionView />);
    expect(screen.getByText("Sin canciones")).toBeInTheDocument();
    expect(screen.getByText("Esta colección no tiene canciones disponibles en este momento.")).toBeInTheDocument();
  });
});

describe("CollectionView batch download feedback", () => {
  it("shows a busy button while queueing and a success toast afterwards", async () => {
    const pending = deferred<DownloadBatch | null>();
    const downloadTracks = vi.fn(() => pending.promise);
    const notify = vi.fn();
    useDownloadStore.setState({ downloadTracks, lowSpace: false });
    renderCollection(notify);

    const button = screen.getByRole("button", { name: "Descargar" });
    fireEvent.click(button);

    const busy = await screen.findByRole("button", { name: "Descargando…" });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute("aria-busy", "true");
    expect(busy.querySelector("svg")).toBeTruthy();

    pending.resolve({ batchId: "b1", title: "Mi lista", queued: 1, skipped: 0, failed: 0 });
    await waitFor(() => expect(notify).toHaveBeenCalledWith("ok", expect.stringContaining('Lote "Mi lista": 1 en cola')));
    expect(await screen.findByRole("button", { name: "Descargar" })).toBeEnabled();
  });

  it("surfaces the backend error instead of returning silently", async () => {
    const notify = vi.fn();
    useDownloadStore.setState({
      lowSpace: false,
      error: "",
      downloadTracks: async () => {
        useDownloadStore.setState({ error: "list downloads: SQL logic error: no such table: downloads (1)" });
        return null;
      },
    });
    renderCollection(notify);

    fireEvent.click(screen.getByRole("button", { name: "Descargar" }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith("error", "list downloads: SQL logic error: no such table: downloads (1)"));
    expect(await screen.findByRole("button", { name: "Descargar" })).toBeEnabled();
  });
});
