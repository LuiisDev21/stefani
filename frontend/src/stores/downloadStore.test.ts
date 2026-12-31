import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Download, DownloadsState } from "../lib/types";

const downloadsMock = vi.hoisted(() => vi.fn());
const downloadTrackMock = vi.hoisted(() => vi.fn());
const downloadTracksMock = vi.hoisted(() => vi.fn());
const cancelMock = vi.hoisted(() => vi.fn());
const deleteMock = vi.hoisted(() => vi.fn());
const settingsMock = vi.hoisted(() => vi.fn());
const saveSettingsMock = vi.hoisted(() => vi.fn());
const pickFolderMock = vi.hoisted(() => vi.fn());
const onMock = vi.hoisted(() => vi.fn());

vi.mock("../lib/api", () => ({
  api: {
    downloads: downloadsMock,
    downloadTrack: downloadTrackMock,
    downloadTracks: downloadTracksMock,
    cancelDownload: cancelMock,
    retryDownload: vi.fn(),
    deleteDownload: deleteMock,
    downloadSettings: settingsMock,
    saveDownloadSettings: saveSettingsMock,
    pickDownloadFolder: pickFolderMock,
    setDownloadsForeground: vi.fn(async () => undefined),
  },
  errorMessage: (error: unknown) => (error instanceof Error ? error.message : String(error)),
}));
vi.mock("@wailsio/runtime", () => ({ Events: { On: onMock } }));

import { initDownloads, useDownloadStore } from "./downloadStore";

const item: Download = {
  trackId: "ytmusic:abc",
  title: "Song",
  artist: "Artist",
  album: "Album",
  artworkUrl: "",
  status: "downloading",
  progressBytes: 50,
  totalBytes: 100,
  sizeBytes: 0,
  error: "",
  downloaded: false,
  createdAt: 1,
  updatedAt: 2,
  completedAt: 0,
};

const state: DownloadsState = {
  items: [item],
  totalBytes: 100,
  freeBytes: 1000,
  activeCount: 1,
  completedCount: 0,
  failedCount: 0,
  lowSpace: false,
  folder: "C:/Music/STEFANI",
};

beforeEach(() => {
  vi.clearAllMocks();
  useDownloadStore.setState({
    items: [],
    totalBytes: 0,
    freeBytes: 0,
    activeCount: 0,
    completedCount: 0,
    failedCount: 0,
    lowSpace: false,
    folder: "",
    settings: null,
    lastBatch: null,
    loading: false,
    loaded: false,
    error: "",
  });
});

describe("downloadStore", () => {
  it("loads downloads and summary from the API", async () => {
    downloadsMock.mockResolvedValue(state);
    await useDownloadStore.getState().refresh();
    expect(useDownloadStore.getState().items).toHaveLength(1);
    expect(useDownloadStore.getState().folder).toBe("C:/Music/STEFANI");
    expect(useDownloadStore.getState().activeCount).toBe(1);
    expect(useDownloadStore.getState().loaded).toBe(true);
  });

  it("queues a track and refreshes the list", async () => {
    downloadTrackMock.mockResolvedValue(item);
    downloadsMock.mockResolvedValue(state);
    const result = await useDownloadStore.getState().downloadTrack(item.trackId);
    expect(downloadTrackMock).toHaveBeenCalledWith(item.trackId);
    expect(result?.trackId).toBe(item.trackId);
    expect(useDownloadStore.getState().items).toHaveLength(1);
  });

  it("stores the last batch result after queueing a collection", async () => {
    const batch = { batchId: "b1", title: "Mi lista", queued: 2, skipped: 1, failed: 0 };
    downloadTracksMock.mockResolvedValue(batch);
    downloadsMock.mockResolvedValue(state);
    const result = await useDownloadStore.getState().downloadTracks(["a", "b"], "Mi lista");
    expect(downloadTracksMock).toHaveBeenCalledWith(["a", "b"], "Mi lista");
    expect(result).toEqual(batch);
    expect(useDownloadStore.getState().lastBatch).toEqual(batch);
  });

  it("surfaces a backend error and clears it", async () => {
    downloadsMock.mockRejectedValue(new Error("sin red"));
    await useDownloadStore.getState().refresh();
    expect(useDownloadStore.getState().error).toBe("sin red");
    useDownloadStore.getState().clearError();
    expect(useDownloadStore.getState().error).toBe("");
  });

  it("cancels and deletes through the API", async () => {
    downloadsMock.mockResolvedValue({ ...state, items: [], activeCount: 0 });
    await useDownloadStore.getState().cancel(item.trackId);
    expect(cancelMock).toHaveBeenCalledWith(item.trackId);
    await useDownloadStore.getState().remove(item.trackId);
    expect(deleteMock).toHaveBeenCalledWith(item.trackId);
  });

  it("loads and saves the desktop folder setting", async () => {
    settingsMock.mockResolvedValue({ folder: "C:/A", defaultFolder: "C:/B", canChoose: true });
    saveSettingsMock.mockResolvedValue({ folder: "C:/C", defaultFolder: "C:/B", canChoose: true });
    await useDownloadStore.getState().loadSettings();
    expect(useDownloadStore.getState().settings?.folder).toBe("C:/A");
    expect(await useDownloadStore.getState().saveSettings("C:/C")).toBe(true);
    expect(useDownloadStore.getState().folder).toBe("C:/C");
  });

  it("refreshes when downloads:changed arrives", async () => {
    downloadsMock.mockResolvedValue(state);
    settingsMock.mockResolvedValue({ folder: "C:/A", defaultFolder: "C:/B", canChoose: true });
    initDownloads();
    await vi.waitFor(() => expect(downloadsMock).toHaveBeenCalled());
    downloadsMock.mockClear();
    const call = onMock.mock.calls.find(([name]) => name === "downloads:changed");
    expect(typeof call?.[1]).toBe("function");
    (call?.[1] as () => void)();
    await vi.waitFor(() => expect(downloadsMock).toHaveBeenCalled());
  });
});
