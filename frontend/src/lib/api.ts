/**
 * Typed facade over the generated Wails bindings.
 *
 * Everything the UI knows about the backend goes through this module: it is the
 * only place that imports the generated code, so a binding change breaks one
 * file instead of the whole app. Results are cast to the interfaces in
 * ./types.ts, which mirror internal/app/dto.go.
 */
import { Window as NativeWindow } from "@wailsio/runtime";
import * as App from "../../bindings/github.com/LuiisDev21/stefani/internal/app/app.js";
import {
  DEFAULT_TRANSLATION_PROVIDERS,
  DEFAULT_TRANSLATION_TARGET,
  type TranslationProvider,
  type TranslationTarget,
} from "./lyricPrefs";
import { enabledLyricSources } from "./lyricSourcePrefs";
import type {
  Account,
  AppUpdate,
  AccountPlaylist,
  AnnotateOutcome,
  AudioCapabilities,
  Bootstrap,
  Download,
  DownloadBatch,
  DownloadSettings,
  DownloadsState,
  HistoryEntry,
  ImportResult,
  Info,
  Lyrics,
  OnlineStatus,
  Playlist,
  SearchResult,
  Collection,
  Shelf,
  Settings,
  SettingsInput,
  TestOutcome,
  Track,
  TrackAbout,
  TranslationDTO,
} from "./types";

const as = <T,>(value: unknown): Promise<T> => value as Promise<T>;

export const api = {
  info: () => as<Info>(App.Info()),
  updateYtDlp: () => as<OnlineStatus>(App.UpdateYtDlp()),
  checkAppUpdate: () => as<AppUpdate>(App.CheckAppUpdate()),
  heartbeat: (report: string) => as<void>(App.ClientHeartbeat(report)),
  windowIsMaximised: () => NativeWindow.IsMaximised(),
  trackPlaylistIDs: (id: string) => as<string[]>(App.TrackPlaylistIDs(id)),
  setTrackPlaylist: (list: string, track: string, member: boolean) => as<void>(App.SetTrackPlaylist(list, track, member)),
  windowMinimise: () => as<void>(App.WindowMinimise()),
  windowToggleMaximise: () => as<void>(App.WindowToggleMaximise()),
  windowSetFullscreen: (on: boolean) => as<void>(App.WindowSetFullscreen(on)),
  windowClose: () => as<void>(App.WindowClose()),
  installAppUpdate: () => as<AppUpdate>(App.InstallAppUpdate()),

  accountStatus: () => as<Account>(App.AccountStatus()),
  homeFeed: () => as<Shelf[]>(App.HomeFeed()),
  playShelfItem: (videoId: string, title: string, artist: string, cover: string) =>
    as<Track>(App.PlayShelfItem(videoId, title, artist, cover)),
  playCollection: (id: string) => as<Track[]>(App.PlayCollection(id)),
  openCollection: (id: string) => as<Collection>(App.OpenCollection(id)),
  openArtist: (name: string) => as<Collection>(App.OpenArtist(name)),
  warmTracks: (ids: string[]) => as<void>(App.WarmTracks(ids)),
  audioOutput: () => App.AudioOutput(),
  audioCapabilities: () => as<AudioCapabilities>(App.AudioCapabilities()),
  audioSettings: () => as<{ json: string }>(App.AudioSettings()),
  saveAudioSettings: (json: string) => as<{ json: string }>(App.SaveAudioSettings({ json })),
  connectAccount: () => as<void>(App.ConnectAccount()),
  signOutAccount: () => as<void>(App.SignOutAccount()),
  refreshAccount: () => as<Account>(App.RefreshAccount()),
  recoverTrackStream: (trackId: string) => as<Track>(App.RecoverTrackStream(trackId)),
  playbackUrl: (trackId: string, refresh = false, processed = false) =>
    as<string>(App.ResolvePlaybackURL(trackId, refresh, processed)),
  accountPlaylists: () => as<AccountPlaylist[]>(App.AccountPlaylists()),
  importAccountPlaylist: (id: string, name: string) =>
    as<ImportResult>(App.ImportAccountPlaylist(id, name)),
  bootstrap: () => as<Bootstrap>(App.Bootstrap()),

  downloads: () => as<DownloadsState>(App.Downloads()),
  downloadTrack: (trackId: string) => as<Download>(App.DownloadTrack(trackId)),
  downloadTracks: (trackIds: string[], batchTitle: string) =>
    as<DownloadBatch>(App.DownloadTracks(trackIds, batchTitle)),
  cancelDownload: (trackId: string) => as<void>(App.CancelDownload(trackId)),
  retryDownload: (trackId: string) => as<Download>(App.RetryDownload(trackId)),
  deleteDownload: (trackId: string) => as<void>(App.DeleteDownload(trackId)),
  downloadSettings: () => as<DownloadSettings>(App.DownloadSettings()),
  saveDownloadSettings: (folder: string) => as<DownloadSettings>(App.SaveDownloadSettings(folder)),
  pickDownloadFolder: () => as<DownloadSettings>(App.PickDownloadFolder()),
  setDownloadsForeground: (foreground: boolean) =>
    as<void>(App.SetDownloadsForeground(foreground)),

  search: (query: string, limit = 25) => as<SearchResult>(App.Search(query, limit)),
  track: (id: string) => as<Track>(App.Track(id)),

  importLocalTracks: () => as<ImportResult>(App.ImportLocalTracks()),
  importDroppedFiles: (paths: string[]) => as<ImportResult>(App.ImportDroppedFiles(paths)),
  importPlaylist: (rawUrl: string) => as<ImportResult>(App.ImportPlaylist(rawUrl)),

  library: () => as<Track[]>(App.Library()),
  favorites: () => as<Track[]>(App.Favorites()),
  setInLibrary: (id: string, save: boolean) => as<Track>(App.SetInLibrary(id, save)),
  setFavorite: (id: string, favorite: boolean) => as<Track>(App.SetFavorite(id, favorite)),

  playlists: () => as<Playlist[]>(App.Playlists()),
  playlist: (id: string) => as<Playlist>(App.Playlist(id)),
  playlistTracks: (id: string) => as<Track[]>(App.PlaylistTracks(id)),
  createPlaylist: (name: string) => as<Playlist>(App.CreatePlaylist(name)),
  updatePlaylist: (id: string, name: string, description: string, artwork: string | null) =>
    as<Playlist>(App.UpdatePlaylist(id, name, description, artwork ?? "", artwork !== null)),
  deletePlaylist: (id: string) => as<void>(App.DeletePlaylist(id)),
  addToPlaylist: (playlistId: string, trackId: string) =>
    as<void>(App.AddToPlaylist(playlistId, trackId)),
  removeFromPlaylist: (playlistId: string, position: number) =>
    as<void>(App.RemoveFromPlaylist(playlistId, position)),
  movePlaylistItem: (playlistId: string, from: number, to: number) =>
    as<void>(App.MovePlaylistItem(playlistId, from, to)),

  lyrics: (trackId: string, refresh = false, sources: string[] = enabledLyricSources()) =>
    as<Lyrics>(
      App.LyricsWithSources(
        trackId,
        refresh,
        sources.length > 0 ? sources : ["__none__"],
      ),
    ),
  importLyricsFile: (trackId: string) => as<Lyrics>(App.ImportLyricsFile(trackId)),
  annotateTrack: (trackId: string) => as<AnnotateOutcome>(App.AnnotateTrack(trackId)),
  translateLyrics: (
    trackId: string,
    target: TranslationTarget = DEFAULT_TRANSLATION_TARGET,
    providers: TranslationProvider[] = DEFAULT_TRANSLATION_PROVIDERS,
  ) => as<TranslationDTO>(App.TranslateLyrics(trackId, target, providers)),
  autoplayTracks: (trackId: string, limit = 15): Promise<Track[]> =>
    Promise.resolve(App.AutoplayTracks(trackId, limit)).then((tracks) => (tracks ?? []) as Track[]),

  history: (limit = 30) => as<HistoryEntry[]>(App.History(limit)),

  settings: () => as<Settings>(App.Settings()),
  saveSettings: (input: SettingsInput) =>
    as<Settings>(App.SaveSettings(input as unknown as Parameters<typeof App.SaveSettings>[0])),
  exportSettings: () => as<string>(App.ExportSettings()),
  importSettings: (raw: string) => as<Settings>(App.ImportSettings(raw)),
  testLLM: () => as<TestOutcome>(App.TestLLM()),
  clearLLMKey: () => as<Settings>(App.ClearLLMKey()),

  setTrackDuration: (trackId: string, durationMs: number) =>
    as<void>(App.SetTrackDuration(trackId, durationMs)),
  trackOffset: (trackId: string) => as<number>(App.TrackOffset(trackId)),
  saveTrackOffset: (trackId: string, offsetMs: number) =>
    as<void>(App.SaveTrackOffset(trackId, offsetMs)),
  aboutSource: (trackId: string, refresh = false) => as<TrackAbout>(App.AboutSource(trackId, refresh)),
  aboutTrack: (trackId: string, refresh = false) => as<TrackAbout>(App.AboutTrack(trackId, refresh)),
  reportPlayback: (trackId: string, listenedMs: number) =>
    as<void>(App.ReportPlayback(trackId, listenedMs)),
  openExternal: (url: string) => as<void>(App.OpenExternal(url)),
};

/** Extracts a readable message from a rejected binding call. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "Ocurrio un error inesperado";
}
