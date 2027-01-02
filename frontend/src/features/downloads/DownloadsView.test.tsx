import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Download } from "../../lib/types";

const useApp = vi.hoisted(() => vi.fn());
const usePlayer = vi.hoisted(() => vi.fn());
vi.mock("../../stores/appStore", () => ({ useApp }));
vi.mock("../../stores/playerStore", () => ({ usePlayer }));

import { useDownloadStore } from "../../stores/downloadStore";
import { DownloadsView } from "./DownloadsView";

const base: Download = {
  trackId: "ytmusic:abc",
  title: "Canción",
  artist: "Artista",
  album: "Álbum",
  artworkUrl: "",
  status: "completed",
  progressBytes: 100,
  totalBytes: 100,
  sizeBytes: 100,
  error: "",
  downloaded: true,
  createdAt: 1,
  updatedAt: 2,
  completedAt: 2,
};

beforeEach(() => {
  vi.clearAllMocks();
  useApp.mockImplementation((selector: (state: { openTrack: () => void; library: unknown[] }) => unknown) =>
    selector({ openTrack: vi.fn(), library: [] }),
  );
  usePlayer.mockImplementation((selector: (state: { current: null }) => unknown) => selector({ current: null }));
  useDownloadStore.setState({
    items: [],
    totalBytes: 0,
    freeBytes: 0,
    activeCount: 0,
    completedCount: 0,
    failedCount: 0,
    lowSpace: false,
    folder: "C:/Music/STEFANI",
    lastBatch: null,
    error: "",
    cancel: vi.fn(),
    retry: vi.fn(),
    remove: vi.fn(),
    clearError: vi.fn(),
  });
});

describe("DownloadsView", () => {
  it("shows an empty state and the storage folder", () => {
    render(<DownloadsView />);
    expect(screen.getByText("Todavía no descargaste canciones")).toBeInTheDocument();
    expect(screen.getByText("C:/Music/STEFANI")).toBeInTheDocument();
  });

  it("shows completed downloads and confirms deletion", () => {
    const remove = vi.fn();
    useDownloadStore.setState({
      items: [base],
      totalBytes: 100,
      freeBytes: 500,
      completedCount: 1,
      remove,
    });
    render(<DownloadsView />);
    expect(screen.getByText("Canción")).toBeInTheDocument();
    expect(screen.getByText(/Disponible sin conexión/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Eliminar/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(remove).toHaveBeenCalledWith(base.trackId);
  });

  it("deletes a failed download after confirmation", () => {
    const remove = vi.fn();
    useDownloadStore.setState({      items: [{ ...base, status: "failed", downloaded: false, error: "sin red" }],
      failedCount: 1,
      remove,
    });
    render(<DownloadsView />);
    fireEvent.click(screen.getByRole("button", { name: /Eliminar/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(remove).toHaveBeenCalledWith(base.trackId);
  });

  it("cancels an active download and shows low space", () => {
    const cancel = vi.fn();
    useDownloadStore.setState({
      items: [{ ...base, status: "downloading", downloaded: false, progressBytes: 50 }],
      activeCount: 1,
      lowSpace: true,
      cancel,
    });
    render(<DownloadsView />);
    expect(screen.getByText(/Queda poco espacio/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Cancelar/ }));
    expect(cancel).toHaveBeenCalledWith(base.trackId);
  });

  it("shows the aggregate progress and counts of the last batch", () => {
    useDownloadStore.setState({
      items: [
        { ...base, batchId: "b1", batchTitle: "Mi lista" },
        {
          ...base,
          trackId: "ytmusic:def",
          title: "Otra canción",
          batchId: "b1",
          batchTitle: "Mi lista",
          status: "downloading",
          downloaded: false,
          progressBytes: 50,
          totalBytes: 100,
          sizeBytes: 0,
        },
      ],
      lastBatch: { batchId: "b1", title: "Mi lista", queued: 2, skipped: 1, failed: 1 },
    });
    render(<DownloadsView />);
    const summary = screen.getByRole("status", { name: "Resumen del lote Mi lista" });
    expect(summary).toHaveTextContent(/Lote .*Mi lista.*1 completada.*1 omitida.*1 fallida.*2 en cola/);
    expect(screen.getByRole("progressbar", { name: "Progreso total del lote Mi lista" })).toHaveAttribute(
      "aria-valuenow",
      "75",
    );
    expect(screen.getByText("75 %")).toBeInTheDocument();
  });

  it("marks long download lists for containment and keeps the last row removable", () => {
    const remove = vi.fn();
    const items = Array.from({ length: 50 }, (_, index) => ({
      ...base,
      trackId: `ytmusic:${index}`,
      title: `Canción ${index}`,
    }));
    useDownloadStore.setState({ items, completedCount: items.length, remove });
    render(<DownloadsView />);
    const list = document.querySelector("ul[data-long-list='true']");
    expect(list).not.toBeNull();
    expect(screen.getByText("Canción 49")).toBeInTheDocument();
    const buttons = screen.getAllByRole("button", { name: /Eliminar/ });
    fireEvent.click(buttons[buttons.length - 1]);
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(remove).toHaveBeenCalledWith("ytmusic:49");
  });
});
