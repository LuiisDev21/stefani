import { create } from "zustand";
import { Events } from "@wailsio/runtime";
import { activity } from "../lib/activity";
import { api, errorMessage } from "../lib/api";
import type { Download, DownloadBatch, DownloadSettings, DownloadsState } from "../lib/types";

interface DownloadStore {
  items: Download[];
  totalBytes: number;
  freeBytes: number;
  activeCount: number;
  completedCount: number;
  failedCount: number;
  lowSpace: boolean;
  folder: string;
  settings: DownloadSettings | null;
  lastBatch: DownloadBatch | null;
  loading: boolean;
  loaded: boolean;
  error: string;

  refresh: () => Promise<void>;
  loadSettings: () => Promise<void>;
  saveSettings: (folder: string) => Promise<boolean>;
  pickFolder: () => Promise<boolean>;
  downloadTrack: (trackId: string) => Promise<Download | null>;
  downloadTracks: (trackIds: string[], batchTitle: string) => Promise<DownloadBatch | null>;
  cancel: (trackId: string) => Promise<void>;
  retry: (trackId: string) => Promise<Download | null>;
  remove: (trackId: string) => Promise<void>;
  clearError: () => void;
}

const emptyState: DownloadsState = {
  items: [],
  totalBytes: 0,
  freeBytes: 0,
  activeCount: 0,
  completedCount: 0,
  failedCount: 0,
  lowSpace: false,
  folder: "",
};

let subscribed = false;
let refreshTimer: number | undefined;

function applyState(state: DownloadsState) {
  return {
    items: state.items ?? [],
    totalBytes: state.totalBytes ?? 0,
    freeBytes: state.freeBytes ?? 0,
    activeCount: state.activeCount ?? 0,
    completedCount: state.completedCount ?? 0,
    failedCount: state.failedCount ?? 0,
    lowSpace: Boolean(state.lowSpace),
    folder: state.folder ?? "",
    loaded: true,
    loading: false,
  };
}

export const useDownloadStore = create<DownloadStore>((set, get) => ({
  ...emptyState,
  settings: null,
  lastBatch: null,
  loading: false,
  loaded: false,
  error: "",

  refresh: async () => {
    set({ loading: true });
    try {
      const state = await api.downloads();
      set({ ...applyState(state), error: "" });
    } catch (error) {
      set({ loading: false, error: errorMessage(error) });
    }
  },

  loadSettings: async () => {
    try {
      const settings = await api.downloadSettings();
      set({ settings, folder: settings.folder });
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  saveSettings: async (folder) => {
    try {
      const settings = await api.saveDownloadSettings(folder);
      set({ settings, folder: settings.folder, error: "" });
      return true;
    } catch (error) {
      set({ error: errorMessage(error) });
      return false;
    }
  },

  pickFolder: async () => {
    try {
      const settings = await api.pickDownloadFolder();
      set({ settings, folder: settings.folder, error: "" });
      return true;
    } catch (error) {
      set({ error: errorMessage(error) });
      return false;
    }
  },

  downloadTrack: async (trackId) => {
    try {
      const item = await api.downloadTrack(trackId);
      set({ error: "", lastBatch: null });
      await get().refresh();
      return item;
    } catch (error) {
      set({ error: errorMessage(error) });
      return null;
    }
  },

  downloadTracks: async (trackIds, batchTitle) => {
    try {
      const result = await api.downloadTracks(trackIds, batchTitle);
      set({ error: "", lastBatch: result });
      await get().refresh();
      return result;
    } catch (error) {
      set({ error: errorMessage(error) });
      return null;
    }
  },

  cancel: async (trackId) => {
    try {
      await api.cancelDownload(trackId);
      set({ error: "" });
      await get().refresh();
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  retry: async (trackId) => {
    try {
      const item = await api.retryDownload(trackId);
      set({ error: "" });
      await get().refresh();
      return item;
    } catch (error) {
      set({ error: errorMessage(error) });
      return null;
    }
  },

  remove: async (trackId) => {
    try {
      await api.deleteDownload(trackId);
      set({ error: "" });
      await get().refresh();
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  clearError: () => set({ error: "" }),
}));

let refreshDirty = false;

function scheduleRefresh() {
  if (typeof window === "undefined") {
    void useDownloadStore.getState().refresh();
    return;
  }
  if (!activity.getSnapshot().foreground) {
    refreshDirty = true;
    return;
  }
  if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(() => {
    refreshTimer = undefined;
    void useDownloadStore.getState().refresh();
  }, 250);
}

activity.subscribe(() => {
  if (!activity.getSnapshot().foreground || !refreshDirty) return;
  refreshDirty = false;
  scheduleRefresh();
});

function applyForeground(foreground: boolean) {
  void api.setDownloadsForeground(foreground).catch(() => undefined);
  if (foreground) scheduleRefresh();
}

declare global {
  interface Window {
    __stefaniDownloadsForeground?: (foreground: boolean) => void;
  }
}

function foregroundFromEvent(event: unknown): boolean {
  const data = (event as { data?: unknown } | null)?.data;
  if (typeof data === "string") {
    try {
      return Boolean((JSON.parse(data) as { foreground?: boolean }).foreground);
    } catch {
      return true;
    }
  }
  if (data && typeof data === "object") {
    return Boolean((data as { foreground?: boolean }).foreground);
  }
  return true;
}

/** Loads downloads and subscribes to backend changes. Safe in a plain browser. */
export function initDownloads() {
  if (subscribed) return;
  subscribed = true;
  try {
    Events.On("downloads:changed", () => scheduleRefresh());
    // Android WebView does not reliably fire visibilitychange when the
    // activity is paused, so the native lifecycle emits this event instead.
    Events.On("android:ForegroundChanged", (event: unknown) => {
      applyForeground(foregroundFromEvent(event));
    });
  } catch {
    // Wails runtime unavailable in browser tests; the store still refreshes.
  }
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      applyForeground(!document.hidden);
    });
  }
  if (typeof window !== "undefined") {
    window.__stefaniDownloadsForeground = (foreground: boolean) => applyForeground(Boolean(foreground));
  }
  void api.setDownloadsForeground(true).catch(() => undefined);
  void useDownloadStore.getState().refresh();
  void useDownloadStore.getState().loadSettings();
}
