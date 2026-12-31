import { fireEvent, render, screen } from "@testing-library/react";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Track } from "../../lib/types";
import { useApp } from "../../stores/appStore";
import { useDownloadStore } from "../../stores/downloadStore";
import { DownloadButton } from "./DownloadButton";

const track: Track = {
  id: "ytmusic:abcdefghijk",
  provider: "ytmusic",
  providerId: "abcdefghijk",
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

function renderButton() {
  return render(
    <TooltipProvider>
      <DownloadButton track={track} />
    </TooltipProvider>,
  );
}

beforeEach(() => {
  useDownloadStore.setState({ items: [], error: "", lowSpace: false });
  useApp.setState({ notify: vi.fn() });
});

describe("DownloadButton", () => {
  it("queues a track when clicked", () => {
    const downloadTrack = vi.fn().mockResolvedValue(null);
    useDownloadStore.setState({ downloadTrack });
    renderButton();
    fireEvent.click(screen.getByRole("button", { name: /Descargar Canción/ }));
    expect(downloadTrack).toHaveBeenCalledWith(track.id);
  });

  it("warns about low space before queueing a download", () => {
    const downloadTrack = vi.fn().mockResolvedValue(null);
    const notify = vi.fn();
    useDownloadStore.setState({ downloadTrack, lowSpace: true });
    useApp.setState({ notify });
    renderButton();
    fireEvent.click(screen.getByRole("button", { name: /Descargar Canción/ }));
    expect(notify).toHaveBeenCalledWith("info", expect.stringContaining("poco espacio"));
    expect(downloadTrack).toHaveBeenCalledWith(track.id);
  });

  it("shows the offline check for a completed download", () => {
    useDownloadStore.setState({
      items: [
        {
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          album: track.album,
          artworkUrl: "",
          status: "completed",
          progressBytes: 1,
          totalBytes: 1,
          sizeBytes: 1,
          error: "",
          downloaded: true,
          createdAt: 1,
          updatedAt: 2,
          completedAt: 2,
        },
      ],
    });
    renderButton();
    expect(screen.getByLabelText(/disponible sin conexión/)).toBeInTheDocument();
  });

  it("retries a failed download", () => {
    const retry = vi.fn().mockResolvedValue(null);
    useDownloadStore.setState({
      retry,
      items: [
        {
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          album: track.album,
          artworkUrl: "",
          status: "failed",
          progressBytes: 0,
          totalBytes: 0,
          sizeBytes: 0,
          error: "sin red",
          downloaded: false,
          createdAt: 1,
          updatedAt: 2,
          completedAt: 0,
        },
      ],
    });
    renderButton();
    fireEvent.click(screen.getByRole("button", { name: /Reintentar descarga/ }));
    expect(retry).toHaveBeenCalledWith(track.id);
  });

  it("does not render for local tracks", () => {
    const { container } = render(
      <TooltipProvider>
        <DownloadButton track={{ ...track, provider: "local" }} />
      </TooltipProvider>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
