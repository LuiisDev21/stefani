/**
 * Types mirroring the JSON payloads produced by the Go service (internal/app/dto.go).
 * They are the contract with the backend: when a DTO changes, this file and the
 * Go test that asserts JSON keys must change with it.
 */

export type SyncLevel = "UNSYNCED" | "LINE" | "WORD" | "SYLLABLE";

export interface OnlineStatus {
  enabled: boolean;
  available: boolean;
  playable: boolean;
  version: string;
  detail: string;
}

export interface AppUpdate {
  current: string;
  latest: string;
  available: boolean;
  ready: boolean;
  url: string;
  detail: string;
  storeManaged: boolean;
  notes?: string;
}

export interface AudioCapabilities {
  processed: boolean;
  probeUrl?: string;
  reason?: string;
}

export type LoginIssue =
  | "blocked"
  | "cancelled"
  | "closed"
  | "network"
  | "not_confirmed"
  | "not_opened"
  | "closed_with_error";

export interface Info {
  desktop: boolean;
  platform?: string;
  name: string;
  tagline: string;
  version: string;
  identifier: string;
  dbPath: string;
  schema: number;
  online: OnlineStatus;
}

export interface Track {
  playlistAddedAt?: number;
  id: string;
  provider: string;
  providerId: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  artworkUrl: string;
  externalUrl: string;
  audioUrl: string;
  playable: boolean;
  inLibrary: boolean;
  favorite: boolean;
  downloaded?: boolean;
  downloadStatus?: string;
  unavailable: boolean;
  note: string;
}

export type DownloadStatus = "queued" | "downloading" | "paused" | "failed" | "completed" | "missing";

export interface Download {
  trackId: string;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
  status: DownloadStatus;
  progressBytes: number;
  totalBytes: number;
  sizeBytes: number;
  error: string;
  batchId?: string;
  batchTitle?: string;
  downloaded: boolean;
  createdAt: number;
  updatedAt: number;
  completedAt: number;
}

export interface DownloadsState {
  items: Download[];
  totalBytes: number;
  freeBytes: number;
  activeCount: number;
  completedCount: number;
  failedCount: number;
  lowSpace: boolean;
  folder: string;
}

export interface DownloadBatch {
  batchId: string;
  title: string;
  queued: number;
  skipped: number;
  failed: number;
}

export interface DownloadSettings {
  folder: string;
  defaultFolder: string;
  canChoose: boolean;
}

export interface ShelfItem {
  title: string;
  subtitle: string;
  artist: string;
  cover: string;
  videoId: string;
  listId: string;
  artistId: string;
  artworkCard?: boolean;
  /** Provider of a client-side replay item; API shelf items omit it. */
  provider?: string;
  /** Local/offline track id when a replay item is not a YouTube Music card. */
  trackId?: string;
}

export interface Collection {
  id: string;
  title: string;
  subtitle: string;
  artist: string;
  artistId: string;
  cover: string;
  kind: "album" | "playlist" | "artist" | "mix";
  meta: string;
  tracks: Track[];
  shelves: Shelf[];
}

export interface Shelf {
  title: string;
  items: ShelfItem[];
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  artwork: string;
  coverSources?: string[];
  origin: string;
  externalId: string;
  trackCount: number;
  updatedAt: number;
}

export interface WordTiming {
  text: string;
  startMs: number;
  endMs: number;
}

export interface Note {
  type: string;
  text: string;
}

export interface Annotation {
  lineId: string;
  accent: string;
  ipa: string;
  spanishApprox: string;
  translation: string;
  notes: Note[];
  model: string;
  /** "ai" for a generated annotation, "local" for the bundled dictionary. */
  source: "ai" | "local";
}

export interface LineTranslation {
  trackId: string;
  target: string;
  lines: Record<string, string>;
  source: string;
  notice: string;
}

/** Machine translation of a track's lyric lines, keyed by line id. */
export interface TranslationDTO {
  trackId: string;
  target: string;
  lines: Record<string, string> | null;
  source: string;
  notice: string;
}

export interface Line {
  id: string;
  index: number;
  text: string;
  startMs: number;
  endMs: number;
  words: WordTiming[];
  annotation: Annotation | null;
}

export interface Lyrics {
  language?: string;
  trackId: string;
  available: boolean;
  provider: string;
  sync: SyncLevel;
  source: string;
  license: string;
  hasWords: boolean;
  lines: Line[];
  notice: string;
}

export interface HistoryEntry {
  id: number;
  trackId: string;
  title: string;
  artist: string;
  playedAt: number;
  listenedMs: number;
}

export interface LLMSettings {
  provider: string;
  baseUrl: string;
  model: string;
  temperature: number;
  timeoutSeconds: number;
  maxRetries: number;
  jsonMode: boolean;
}

export interface Features {
  youtubeMusic: boolean;
}

/** How the native window paints behind the webview; chosen in Settings > Apariencia. */
export type WindowEffect = "solid" | "mica" | "acrylic" | "transparent";

export interface Settings {
  llm: LLMSettings;
  features: Features;
  accent: string;
  windowEffect: WindowEffect;
  windowTransparency: number;
  hasKey: boolean;
  keyStoreAvailable: boolean;
  configPath: string;
  keyStoreError: string;
}

export interface ProviderState {
  name: string;
  state: string;
  detail: string;
}

export interface StoredCounts {
  tracks: number;
  libraryTracks: number;
  favorites: number;
  playlists: number;
}

export interface Bootstrap {
  app: Info;
  recentlyPlayed: Track[];
  library: Track[];
  favorites: Track[];
  playlists: Playlist[];
  settings: Settings;
  providers: ProviderState[];
  counts: StoredCounts;
}

export interface SearchResult {
  query: string;
  items: Track[];
  providers: ProviderState[];
  notice: string;
}

export interface ImportResult {
  imported: Track[];
  skipped: string[];
  notice: string;
  playlist: Playlist | null;
}

export interface AnnotateOutcome {
  generated: number;
  cached: number;
  failed: string[];
  needsSetup: boolean;
  message: string;
}

export interface TestOutcome {
  ok: boolean;
  message: string;
  latencyMs: number;
  models?: string[];
  modelsNotice?: string;
}

export interface SettingsInput {
  llm: LLMSettings;
  features: Features;
  accent: string;
  windowEffect: WindowEffect;
  windowTransparency?: number;
  apiKey: string;
}

export interface Account {
  connected: boolean;
  name: string;
  email: string;
  avatar: string;
  playlists: number;
  locked: boolean;
  connecting: boolean;
  expired: boolean;
  loginIssue?: string;
}

export interface AccountPlaylist {
  id: string;
  title: string;
  subtitle: string;
  cover: string;
}

export interface AboutSource {
  id: string;
  title: string;
  url: string;
  license: string;
}

export interface AboutSection {
  kind: string;
  title: string;
  text: string;
  sources: string[];
}

export interface AboutFact {
  label: string;
  value: string;
}

export interface AboutArtist {
  name: string;
  extract: string;
  image: string;
  url: string;
}

/** One freely licensed photo in the About gallery. */
export interface AboutPhoto {
  url: string;
  page: string;
  title: string;
  license: string;
  author: string;
}

/** "Acerca de esta canción": what the sources say plus the summary written from them. */
export interface TrackAbout {
  trackId: string;
  /** What the sources describe: the song, or the album/artist when there is no song article. */
  subject: string;
  available: boolean;
  summary: string;
  sections: AboutSection[];
  facts: AboutFact[];
  sources: AboutSource[];
  excerpt: string;
  excerptUrl: string;
  generated: boolean;
  detailsPending?: boolean;
  stale?: boolean;
  needsSetup: boolean;
  notice: string;
  updatedAt: number;
  searchUrl: string;
  artist?: AboutArtist | null;
  photos: AboutPhoto[];
}
