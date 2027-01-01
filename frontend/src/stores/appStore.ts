import { useAudio } from "./audioStore";
import { Events } from "@wailsio/runtime";
import { create } from "zustand";
import { applyWindowEffect } from "../lib/theme";
import { api, errorMessage } from "../lib/api";
import type {
  AppUpdate,
  Account,
  Collection,
  AccountPlaylist,
  Bootstrap,
  Info,
  Lyrics,
  Playlist,
  ProviderState,
  SearchResult,
  Shelf,
  ShelfItem,
  Settings,
  StoredCounts,
  Track,
  TestOutcome,
} from "../lib/types";
import { usePlayer } from "./playerStore";
import { useThemeStore } from "./themeStore";
import { setAndroidPlatform, isAndroidPlatform } from "../lib/platform";
import { clearAndroidGoogleSession, startAndroidGoogleLogin } from "../lib/androidBridge";

export type View =
  | "home"
  | "collection"
  | "library"
  | "playlists"
  | "favorites"
  | "settings";

type Destination =
  | { view: Exclude<View, "collection" | "playlists"> }
  | { view: "playlists"; playlist?: Playlist }
  | { view: "collection"; key: string; source: "id" | "artist" };

function destinationKey(target: Destination): string {
  if (target.view === "collection") return "collection:" + target.source + ":" + target.key;
  if (target.view === "playlists") return "playlists:" + (target.playlist?.id ?? "");
  return target.view;
}

const HISTORY_LIMIT = 48;
let navigationRequest = 0;
const collectionPages = new Map<string, Collection>();

export type ToastKind = "ok" | "error" | "info";

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

interface AppState {
  ready: boolean;
  fatalError: string;

  info: Info | null;
  appUpdate: AppUpdate | null;
  appUpdateBusy: boolean;
  updateDetailsOpen: boolean;
  setUpdateDetailsOpen: (open: boolean) => void;
  recently: Track[];
  library: Track[];
  favorites: Track[];
  favoriteById: Record<string, boolean>;
  favoritePending: Record<string, boolean>;
  playlists: Playlist[];
  homeFeed: Shelf[];
  collection: Collection | null;
  collectionLoading: boolean;
  sidePanel: "lyrics" | "queue" | "about";
  panelOpen: boolean;
  providers: ProviderState[];
  settings: Settings | null;
  counts: StoredCounts | null;

  view: View;
  history: Destination[];
  historyIndex: number;
  activePlaylist: Playlist | null;
  playlistTracks: Track[];
  playlistLoading: boolean;

  lyrics: Lyrics | null;
  lyricsLoading: boolean;

  searchQuery: string;
  searching: boolean;
  searchResult: SearchResult | null;

  annotating: boolean;
  annotateProgress: { done: number; total: number } | null;

  toast: Toast | null;
  immersive: boolean;
  pickerTrack: Track | null;

  init: () => Promise<void>;
  go: (view: View, playlist?: Playlist) => void;
  back: () => void;
  forward: () => void;
  navigate: (target: Destination, index?: number) => Promise<void>;
  openTrack: (track: Track, queue?: Track[], queueIndex?: number, order?: "shuffle" | "linear") => Promise<void>;
  loadLyrics: (trackId: string, refresh?: boolean) => Promise<void>;
  annotate: () => Promise<void>;
  toggleLibrary: (track: Track) => Promise<void>;
  toggleFavorite: (track: Track) => Promise<void>;

  search: (query: string) => Promise<void>;
  /** Bumped by any "search" affordance so the top bar can take the focus. */
  searchFocus: number;
  focusSearch: () => void;
  clearSearch: () => void;

  importAudio: () => Promise<void>;
  importLyrics: () => Promise<void>;
  importPlaylist: (url: string) => Promise<void>;
  account: Account | null;
  accountPlaylists: AccountPlaylist[];
  loadAccount: () => Promise<void>;
  connectAccount: () => Promise<void>;
  signOutAccount: () => Promise<void>;
  refreshAccount: () => Promise<void>;
  updateYtDlp: () => Promise<void>;
  loadAppUpdate: () => Promise<void>;
  loadHomeFeed: () => Promise<void>;
  playShelfItem: (item: ShelfItem) => Promise<void>;
  openCollection: (id: string) => Promise<void>;
  openArtist: (name: string) => Promise<void>;
  setSidePanel: (panel: "lyrics" | "queue" | "about") => void;
  openPanel: (panel?: "lyrics" | "queue" | "about") => void;
  closePanel: () => void;
  installAppUpdate: () => Promise<void>;
  importAccountPlaylist: (id: string, name: string) => Promise<void>;
  openPlaylist: (playlist: Playlist) => Promise<void>;
  createPlaylist: (name: string) => Promise<Playlist | null>;
  deletePlaylist: (id: string) => Promise<void>;
  addToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  removeFromPlaylist: (playlistId: string, position: number) => Promise<void>;
  movePlaylistItem: (playlistId: string, from: number, to: number) => Promise<void>;

  saveSettings: (input: Parameters<typeof api.saveSettings>[0]) => Promise<boolean>;
  testLLM: () => Promise<TestOutcome | null>;
  clearKey: () => Promise<void>;

  refreshLibrary: () => Promise<void>;
  refreshPlaylists: () => Promise<void>;

  notify: (kind: ToastKind, message: string) => void;
  dismissToast: () => void;
  setImmersive: (value: boolean) => void;
  openPicker: (track: Track) => void;
  closePicker: () => void;
}

let pickerReturnFocus: HTMLElement | null = null;
let toastId = 0;
let toastTimer: number | null = null;
let searchRequest = 0;
let accountRead = 0;
let libraryRequest = 0;
let updateRequest: Promise<void> | null = null;

function applyBootstrap(data: Bootstrap) {
  return {
    ready: true,
    info: data.app,
    recently: data.recentlyPlayed ?? [],
    library: data.library ?? [],
    favorites: data.favorites ?? [],
    playlists: data.playlists ?? [],
    providers: data.providers ?? [],
    settings: data.settings,
    counts: data.counts,
  };
}

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  fatalError: "",

  info: null,
  appUpdate: null,
  appUpdateBusy: false,
  updateDetailsOpen: false,
  setUpdateDetailsOpen: (open) => set({ updateDetailsOpen: open }),
  recently: [],
  library: [],
  favorites: [],
  favoriteById: {},
  favoritePending: {},
  playlists: [],
  homeFeed: [],
  collection: null,
  collectionLoading: false,
  sidePanel: "lyrics",
  panelOpen: false,
  account: null,
  accountPlaylists: [],
  providers: [],
  settings: null,
  counts: null,

  view: "home",
  history: [{ view: "home" }],
  historyIndex: 0,
  activePlaylist: null,
  playlistTracks: [],
  playlistLoading: false,

  lyrics: null,
  lyricsLoading: false,

  searchQuery: "",
  searching: false,
  searchResult: null,
  searchFocus: 0,

  annotating: false,
  annotateProgress: null,

  toast: null,
  immersive: false,
  pickerTrack: null,

  init: async () => {
    try {
      const data = await api.bootstrap();
      const mobilePreview = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("mobile");
      setAndroidPlatform(data.app.platform === "android" || mobilePreview);
      // main.tsx applies the stored theme before bootstrap knows the platform;
      // Android/mobile must fall back to its own catalogue instead of Apple.
      if (isAndroidPlatform()) useThemeStore.getState().initTheme();
      set(applyBootstrap(data));
      applyWindowEffect(data.settings?.windowEffect, data.settings?.windowTransparency);
      listenForProgress();
      void get().loadAccount();
      // The top bar announces a new build; a failed check stays silent.
      // Android installs outside the desktop updater (store/APK channel).
      if (data.app.desktop) void get().loadAppUpdate();
      // Build the audio graph (or confirm Android's loopback) before restoring
      // a session so a restored track never creates an unprocessed element.
      await useAudio.getState().load().catch(() => undefined);
      void usePlayer.getState().restoreSession();
    } catch (error) {
      set({ ready: true, fatalError: errorMessage(error) });
    }
  },

  go: (view, playlist) => {
    if (view === "collection") return;
    void get().navigate(view === "playlists" ? { view, playlist } : { view });
  },

  back: () => {
    const { history, historyIndex } = get();
    if (historyIndex > 0) void get().navigate(history[historyIndex - 1], historyIndex - 1);
  },

  forward: () => {
    const { history, historyIndex } = get();
    if (historyIndex + 1 < history.length) void get().navigate(history[historyIndex + 1], historyIndex + 1);
  },

  navigate: async (target, index) => {
    const key = destinationKey(target);
    const { history, historyIndex } = get();
    const same = key === destinationKey(history[historyIndex]);
    const request = ++navigationRequest;
    const active = () => request === navigationRequest;
    const nextHistory = index !== undefined ? history : same
      ? history.map((item, i) => i === historyIndex ? target : item)
      : [...history.slice(0, historyIndex + 1), target].slice(-HISTORY_LIMIT);
    const nextIndex = index ?? (same ? historyIndex : nextHistory.length - 1);

    const cached = target.view === "collection" ? collectionPages.get(key) ?? null : null;
    const freshPlaylist = target.view === "playlists" && target.playlist
      ? get().playlists.find((item) => item.id === target.playlist?.id) ?? target.playlist
      : null;
    set({
      history: nextHistory, historyIndex: nextIndex, view: target.view, immersive: false,
      activePlaylist: freshPlaylist, playlistTracks: [], playlistLoading: Boolean(freshPlaylist),
      collection: cached, collectionLoading: target.view === "collection" && !cached,
    });

    if (target.view === "favorites") {
      void get().refreshLibrary();
    } else if (freshPlaylist) {
      try {
        const tracks = await api.playlistTracks(freshPlaylist.id);
        if (active()) set({ playlistTracks: tracks ?? [], playlistLoading: false });
      } catch (error) {
        if (!active()) return;
        set({ playlistLoading: false });
        get().notify("error", errorMessage(error));
      }
    } else if (target.view === "collection" && !cached) {
      try {
        const collection = await (target.source === "artist" ? api.openArtist(target.key) : api.openCollection(target.key));
        if (!active()) return;
        if (collectionPages.size >= HISTORY_LIMIT) {
          const oldest = collectionPages.keys().next().value;
          if (oldest !== undefined) collectionPages.delete(oldest);
        }
        collectionPages.set(key, collection);
        set({ collection, collectionLoading: false });
        const first = collection.tracks[0]?.providerId;
        if (first) void api.warmTracks([first]);
      } catch (error) {
        if (!active()) return;
        set({ collectionLoading: false });
        get().notify("error", errorMessage(error));
      }
    }
  },

  openTrack: async (track, queue, queueIndex, order) => {
    if (order === "shuffle" && queue?.some((item) => item.playable && !item.unavailable)) {
      usePlayer.getState().loadQueue(queue, 0, true, order);
    } else if (queue && queueIndex !== undefined && queue[queueIndex] === track) {
      usePlayer.getState().loadQueue(queue, queueIndex, true, order);
    } else {
      usePlayer.getState().playTrack(track, queue);
    }
    // Ask for the next songs while this one plays: yt-dlp takes seconds, and
    // spending them here is what keeps the next press instant.
    const player = usePlayer.getState();
    const upcoming = player.queue
      .slice(player.index + 1, player.index + 3)
      .map((item) => item.providerId)
      .filter(Boolean);
    if (upcoming.length > 0) void api.warmTracks(upcoming);
    set({ lyrics: null, lyricsLoading: true });
    if (player.current) await get().loadLyrics(player.current.id);
  },

  loadLyrics: async (trackId, refresh = false) => {
    set({ lyricsLoading: true });
    try {
      const lyrics = await api.lyrics(trackId, refresh);
      // Ignore a response that arrived after the user changed track.
      if (usePlayer.getState().current?.id !== trackId) return;
      set({ lyrics, lyricsLoading: false });
    } catch (error) {
      set({ lyricsLoading: false });
      get().notify("error", errorMessage(error));
    }
  },

  annotate: async () => {
    const track = usePlayer.getState().current;
    if (!track) return;
    set({ annotating: true, annotateProgress: { done: 0, total: 0 } });
    try {
      const outcome = await api.annotateTrack(track.id);
      set({ annotating: false, annotateProgress: null });
      if (outcome.needsSetup) {
        get().notify("info", outcome.message || "Configura la IA en Ajustes");
        get().go("settings");
        return;
      }
      if (outcome.message) {
        get().notify((outcome.failed ?? []).length > 0 ? "error" : "info", outcome.message);
      } else if (outcome.generated > 0) {
        get().notify("ok", `${outcome.generated} verso(s) anotados`);
      } else {
        get().notify("info", "La letra ya tenía todas las anotaciones");
      }
      await get().loadLyrics(track.id);
    } catch (error) {
      set({ annotating: false, annotateProgress: null });
      get().notify("error", errorMessage(error));
    }
  },

  toggleLibrary: async (track) => {
    try {
      const updated = await api.setInLibrary(track.id, !track.inLibrary);
      set((state) => ({ favoriteById: { ...state.favoriteById, [track.id]: updated.favorite } }));
      get().notify("ok", updated.inLibrary ? "Guardada en tu biblioteca" : "Quitada de la biblioteca");
      await get().refreshLibrary();
    } catch (error) {
      get().notify("error", errorMessage(error));
    }
  },

  toggleFavorite: async (track) => {
    const id = track.id;
    if (get().favoritePending[id]) return;
    const previous = get().favoriteById[id] ?? track.favorite;
    const wanted = !previous;
    libraryRequest++;
    set((state) => ({
      favoriteById: { ...state.favoriteById, [id]: wanted },
      favoritePending: { ...state.favoritePending, [id]: true },
    }));
    try {
      const updated = await api.setFavorite(id, wanted);
      set((state) => ({
        favoriteById: { ...state.favoriteById, [id]: updated.favorite },
        favoritePending: { ...state.favoritePending, [id]: false },
      }));
      await get().refreshLibrary();
    } catch (error) {
      set((state) => ({
        favoriteById: { ...state.favoriteById, [id]: previous },
        favoritePending: { ...state.favoritePending, [id]: false },
      }));
      get().notify("error", errorMessage(error));
    }
  },

  search: async (query) => {
    const trimmed = query.trim();
    if (!trimmed) {
      searchRequest += 1;
      set({ searchQuery: "", searchResult: null, searching: false });
      return;
    }
    const request = ++searchRequest;
    set({ searchQuery: query, searching: true });
    try {
      const result = await api.search(trimmed, 30);
      if (request !== searchRequest) return;
      set({ searchResult: result, searching: false });
    } catch (error) {
      if (request !== searchRequest) return;
      set({ searching: false });
      get().notify("error", errorMessage(error));
    }
  },

  clearSearch: () => {
    searchRequest += 1;
    set({ searchQuery: "", searchResult: null, searching: false });
  },
  focusSearch: () => set((state) => ({ searchFocus: state.searchFocus + 1 })),

  importAudio: async () => {
    try {
      const result = await api.importLocalTracks();
      if (result.notice) get().notify((result.imported ?? []).length > 0 ? "ok" : "info", result.notice);
      await get().refreshLibrary();
    } catch (error) {
      get().notify("error", errorMessage(error));
    }
  },

  importLyrics: async () => {
    const track = usePlayer.getState().current;
    if (!track) {
      get().notify("info", "Elige una canción primero");
      return;
    }
    try {
      const lyrics = await api.importLyricsFile(track.id);
      set({ lyrics });
      get().notify(lyrics.available ? "ok" : "info", lyrics.available ? "Letra importada" : lyrics.notice);
    } catch (error) {
      get().notify("error", errorMessage(error));
    }
  },

  loadAccount: async () => {
    const read = ++accountRead;
    try {
      const account = await api.accountStatus();
      if (read !== accountRead) return;
      set({ account });
      const accountPlaylists = account.connected ? await api.accountPlaylists() : [];
      if (read === accountRead) set({ accountPlaylists });
    } catch {
      if (read === accountRead) set({ account: null, accountPlaylists: [] });
    }
  },

  connectAccount: async () => {
    const previous = get().account;
    if (previous?.locked) return;
    const opening: Account = { connected: false, name: "", email: "", avatar: "", playlists: 0, locked: false, connecting: true, expired: false };
    accountRead++;
    set({ account: opening });
    if (isAndroidPlatform()) {
      if (!startAndroidGoogleLogin()) {
        set({ account: previous });
        get().notify("error", "No se pudo abrir el inicio de sesión de Google en este dispositivo.");
      }
      return;
    }
    try {
      await api.connectAccount();
      // Never write an optimistic state after a fast account:closed event.
      if (get().account === opening) await get().loadAccount();
    } catch (error) {
      if (get().account === opening) set({ account: previous });
      get().notify("error", errorMessage(error));
    }
  },

  signOutAccount: async () => {
    const previous = get().account;
    if (previous?.locked) return;
    const opening: Account = { connected: false, name: "", email: "", avatar: "", playlists: 0, locked: false, connecting: false, expired: false };
    accountRead++;
    set({ account: opening, accountPlaylists: [], homeFeed: [] });
    if (isAndroidPlatform()) {
      try {
        await api.signOutAccount();
        clearAndroidGoogleSession();
        await get().loadAccount();
      } catch (error) {
        if (get().account === opening) set({ account: previous });
        get().notify("error", errorMessage(error));
      }
      return;
    }
    try {
      await api.signOutAccount();
      if (get().account === opening) await get().loadAccount();
    } catch (error) {
      if (get().account === opening) set({ account: previous });
      get().notify("error", errorMessage(error));
    }
  },

  updateYtDlp: async () => {
    try {
      const online = await api.updateYtDlp();
      const info = get().info;
      if (info) set({ info: { ...info, online } });
      get().notify("ok", online.available ? `yt-dlp ${online.version}` : "yt-dlp actualizado");
    } catch (error) {
      get().notify("error", errorMessage(error));
    }
  },

  loadHomeFeed: async () => {
    try {
      set({ homeFeed: (await api.homeFeed()) ?? [] });
    } catch {
      // Without a signed-in account the feed is simply empty.
    }
  },

  playShelfItem: async (item) => {
    // A card with an album or a list opens its page; a loose song plays here.
    if (item.listId) {
      await get().openCollection(item.listId);
      return;
    }
    try {
      if (item.videoId) {
        const artist = item.artist || item.subtitle;
        const track = await api.playShelfItem(item.videoId, item.title, artist, item.cover);
        await get().openTrack(track, [track]);
      }
    } catch (error) {
      get().notify("error", errorMessage(error));
    }
  },

  openCollection: async (id) => {
    if (id) await get().navigate({ view: "collection", key: id, source: "id" });
  },

  setSidePanel: (panel) => set({ sidePanel: panel }),
  openPanel: (panel) => set((state) => ({ sidePanel: panel ?? state.sidePanel, panelOpen: true })),
  closePanel: () => set({ panelOpen: false }),

  openArtist: async (name) => {
    if (name) await get().navigate({ view: "collection", key: name, source: "artist" });
  },

  loadAppUpdate: () => {
    if (updateRequest) return updateRequest;
    updateRequest = api.checkAppUpdate().then((appUpdate) => { set({ appUpdate }); })
      .catch(() => { /* An offline check must not interrupt the app. */ })
      .finally(() => { updateRequest = null; });
    return updateRequest;
  },

  installAppUpdate: async () => {
    if (get().appUpdateBusy) return;
    set({ appUpdateBusy: true });
    try {
      const update = await api.installAppUpdate();
      const old = get().appUpdate;
      set({ appUpdate: { ...update, notes: update.notes ?? (old?.latest === update.latest ? old?.notes : undefined) } });
      get().notify("ok", update.detail || "Actualización iniciada");
    } catch (error) {
      get().notify("error", errorMessage(error));
    } finally {
      set({ appUpdateBusy: false });
    }
  },

  refreshAccount: async () => {
    const read = ++accountRead;
    try {
      const account = await api.refreshAccount();
      if (read !== accountRead) return;
      set({ account });
      const accountPlaylists = account.connected ? await api.accountPlaylists() : [];
      if (read === accountRead) set({ accountPlaylists });
    } catch {
      if (read === accountRead) set({ account: null, accountPlaylists: [] });
    }
  },

  importAccountPlaylist: async (id, name) => {
    try {
      const result = await api.importAccountPlaylist(id, name);
      await get().refreshPlaylists();
      get().notify("ok", result.notice || "Lista importada");
      if (result.playlist) await get().openPlaylist(result.playlist);
    } catch (error) {
      get().notify("error", errorMessage(error));
    }
  },

  importPlaylist: async (url) => {
    try {
      const result = await api.importPlaylist(url);
      if (result.notice) get().notify((result.imported ?? []).length > 0 ? "ok" : "info", result.notice);
      await get().refreshPlaylists();
      if (result.playlist) {
        await get().openPlaylist(result.playlist);
      }
    } catch (error) {
      get().notify("error", errorMessage(error));
    }
  },

  openPlaylist: (playlist) => get().navigate({ view: "playlists", playlist }),

  createPlaylist: async (name) => {
    try {
      const playlist = await api.createPlaylist(name);
      await get().refreshPlaylists();
      get().notify("ok", `Lista "${playlist.name}" creada`);
      return playlist;
    } catch (error) {
      get().notify("error", errorMessage(error));
      return null;
    }
  },

  deletePlaylist: async (id) => {
    try {
      await api.deletePlaylist(id);
      const { history, historyIndex } = get();
      const keep = (item: Destination) => item.view !== "playlists" || item.playlist?.id !== id;
      const cursor = history.slice(0, historyIndex + 1).filter(keep).length - 1;
      const entries = history.filter(keep);
      set({ history: entries, historyIndex: Math.max(0, cursor) });
      if (!keep(history[historyIndex])) get().go("playlists");
      await get().refreshPlaylists();
      get().notify("ok", "Lista eliminada");
    } catch (error) {
      get().notify("error", errorMessage(error));
    }
  },

  addToPlaylist: async (playlistId, track) => {
    try {
      await api.addToPlaylist(playlistId, track.id);
      if (get().activePlaylist?.id === playlistId) {
        await get().openPlaylist(get().activePlaylist as Playlist);
      }
      await get().refreshPlaylists();
      get().notify("ok", `"${track.title}" agregada a la lista`);
    } catch (error) {
      get().notify("error", errorMessage(error));
    }
  },

  removeFromPlaylist: async (playlistId, position) => {
    try {
      await api.removeFromPlaylist(playlistId, position);
      const playlist = get().activePlaylist;
      if (playlist?.id === playlistId) await get().openPlaylist(playlist);
      await get().refreshPlaylists();
    } catch (error) {
      get().notify("error", errorMessage(error));
    }
  },

  movePlaylistItem: async (playlistId, from, to) => {
    try {
      await api.movePlaylistItem(playlistId, from, to);
      const playlist = get().activePlaylist;
      if (playlist?.id === playlistId) await get().openPlaylist(playlist);
    } catch (error) {
      get().notify("error", errorMessage(error));
    }
  },

  saveSettings: async (input) => {
    try {
      const settings = await api.saveSettings(input);
      set({ settings });
      applyWindowEffect(settings.windowEffect, settings.windowTransparency);
      if (!settings.keyStoreAvailable || settings.keyStoreError) {
        get().notify("error", settings.keyStoreError || "El almacen de credenciales no esta disponible");
        return false;
      }
      get().notify("ok", "Ajustes guardados");
      return true;
    } catch (error) {
      get().notify("error", errorMessage(error));
      return false;
    }
  },

  testLLM: async () => {
    try {
      const outcome = await api.testLLM();
      get().notify(outcome.ok ? "ok" : "error", `${outcome.message} (${outcome.latencyMs} ms)`);
      return outcome;
    } catch (error) {
      get().notify("error", errorMessage(error));
      return null;
    }
  },

  clearKey: async () => {
    try {
      const settings = await api.clearLLMKey();
      set({ settings });
      get().notify("ok", "Clave eliminada del almacen del sistema");
    } catch (error) {
      get().notify("error", errorMessage(error));
    }
  },

  refreshLibrary: async () => {
    try {
      const request = ++libraryRequest;
      const [saved, loved] = await Promise.all([api.library(), api.favorites()]);
      if (request !== libraryRequest) return;
      const library = saved ?? [];
      const favorites = loved ?? [];
      set((state) => ({
        library,
        favorites,
        counts: state.counts ? { ...state.counts, libraryTracks: library.length, favorites: favorites.length } : null,
      }));
    } catch (error) {
      get().notify("error", errorMessage(error));
    }
  },

  refreshPlaylists: async () => {
    try {
      const playlists = await api.playlists();
      set({ playlists });
    } catch (error) {
      get().notify("error", errorMessage(error));
    }
  },

  notify: (kind, message) => {
    toastId += 1;
    const id = toastId;
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    set({ toast: { id, kind, message } });
    toastTimer = window.setTimeout(() => {
      toastTimer = null;
      if (get().toast?.id === id) set({ toast: null });
    }, 5200);
  },

  dismissToast: () => {
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }
    set({ toast: null });
  },

  setImmersive: (value) => set({ immersive: value }),

  openPicker: (track) => {
    if (!get().pickerTrack && typeof document !== "undefined") {
      pickerReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    set({ pickerTrack: track });
  },
  closePicker: () => {
    const previous = pickerReturnFocus;
    pickerReturnFocus = null;
    set({ pickerTrack: null });
    if (previous) window.requestAnimationFrame(() => { if (previous.isConnected) previous.focus({ preventScroll: true }); });
  },
}));

/** Applies the Android/desktop account window result to the store. */
export function handleAccountClosedEvent(event: unknown): void {
  const data = (event as { data?: { issue?: string } | string } | null)?.data;
  const issue = typeof data === "string" ? data : data?.issue ?? "";
  if (issue) {
    const previous = useApp.getState().account;
    useApp.setState({
      account: {
        connected: false,
        name: "",
        email: "",
        avatar: "",
        playlists: 0,
        locked: false,
        connecting: false,
        expired: false,
        loginIssue: issue,
      },
      accountPlaylists: [],
      homeFeed: [],
    });
    if (issue === "blocked") {
      useApp.getState().notify("info", "Google no permite iniciar sesión dentro de la app en este dispositivo. Puedes seguir usando la búsqueda, tus listas y el audio local sin cuenta.");
    } else if (previous?.connecting) {
      useApp.getState().notify("info", "No se completó el inicio de sesión. Puedes intentarlo de nuevo.");
    }
    return;
  }
  void useApp.getState().refreshAccount();
}

/** Subscribes to backend progress events. Safe outside Wails: errors are ignored. */
function listenForProgress() {
  try {
    Events.On("annotate:progress", (event: unknown) => {
      const payload = (event as { data?: { done?: number; total?: number } } | null)?.data ?? {};
      const done = Number(payload.done ?? 0);
      const total = Number(payload.total ?? 0);
      if (!Number.isFinite(done) || !Number.isFinite(total)) return;
      useApp.setState({ annotateProgress: { done, total } });
    });
    Events.On("account:closed", handleAccountClosedEvent);
  } catch {
    // The runtime is unavailable in a plain browser; progress simply stays idle.
  }
}
