import { restoreTail, shuffleAll, shuffleTail } from "../lib/shuffleQueue";
import { audioEngine } from "../audio/engine";
import { create } from "zustand";
import { api } from "../lib/api";
import {
  AUTOPLAY_LIMIT,
  appendAutoplayTracks,
  isAutoplaySeed,
  selectAutoplayTracks,
  trackIdentity,
} from "../lib/autoplay";
import { readQueuePrefs } from "../lib/queuePrefs";
import type { Track } from "../lib/types";
import { clock } from "../player/clock";
import { isAndroidPlatform } from "../lib/platform";
import { activity } from "../lib/activity";
import { frameScheduler } from "../lib/frameScheduler";

/**
 * Player store and engine.
 *
 * The HTML audio element lives at module scope: React never owns it, so remounts
 * and route changes cannot interrupt playback. Every side effect (loading,
 * playback state) is triggered from an action here, and the UI only
 * reads state.
 */

export type RepeatMode = "off" | "all" | "one";

interface PlayerState {
  queue: Track[];
  index: number;
  current: Track | null;
  playing: boolean;
  restored: boolean;
  /** True while the current track is being resolved and buffered. */
  loading: boolean;
  volume: number;
  muted: boolean;
  rate: number;
  repeat: RepeatMode;
  /** Original IDs for the active queue; null means shuffle is off. */
  shuffleOrder: string[] | null;
  error: string | null;

  loadQueue: (tracks: Track[], startIndex?: number, autoplay?: boolean, order?: "shuffle" | "linear") => void;
  playTrack: (track: Track, queue?: Track[]) => void;
  enqueue: (track: Track) => boolean;
  moveUpcoming: (from: number, to: number) => boolean;
  toggle: () => void;
  pause: () => void;
  next: () => void;
  previous: () => void;
  seekMs: (ms: number) => void;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  setRate: (value: number) => void;
  setRepeat: (mode: RepeatMode) => void;
  toggleShuffle: () => void;
  restoreSession: () => Promise<void>;
  clear: () => void;
}

const RATES = [0.75, 1, 1.25];

let audio: HTMLAudioElement | null = null;
let spare: HTMLAudioElement | null = null;
let fade: { next: HTMLAudioElement; track: Track; index: number; started: boolean; pending: boolean } | null = null;
let frameStop: (() => void) | null = null;
let loadSeq = 0;
let attemptSeq = 0;
let handledAttempt = -1;
let recoveredForLoad = -1;
let recovering = false;
let wantsPlayback = false;
let pendingMs: number | null = null;
let savedAt = 0;
let processingEnabled = false;
const SESSION_KEY = "stefani:playback-session:v1";

/** Android audio processing is enabled only after the loopback probe succeeds. */
export function setAudioProcessing(enabled: boolean): void {
  processingEnabled = enabled;
  if (enabled && audio && !audioEngine.attached) {
    audio.crossOrigin = "anonymous";
    audioEngine.attach(audio);
  }
}

export function isAudioProcessingEnabled(): boolean {
  return processingEnabled;
}

function saveSession(force = false) {
  const { current, index, queue, shuffleOrder } = usePlayer.getState();
  if (!current?.playable || index < 0 || audio?.ended || (!force && Date.now() - savedAt < 4000)) return;
  const ms = pendingMs ?? Math.round((audio?.currentTime ?? 0) * 1000);
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify({ ids: queue.map(t => t.id), index, ms, ...(shuffleOrder ? { shuffleOrder } : {}) }));
    savedAt = Date.now();
  } catch { /* Storage is optional. */ }
}

function ensureAudio(): HTMLAudioElement {
  if (audio) return audio;
  const el = createAudio();
  el.setAttribute("data-stefani-player", "true");
  audio = el;
  // On Android the Web Audio graph is attached only when the loopback probe
  // succeeded; a direct googlevideo URL without CORS would be silenced.
  if (!isAndroidPlatform() || processingEnabled) {
    if (isAndroidPlatform()) el.crossOrigin = "anonymous";
    audioEngine.attach(el);
  }
  window.addEventListener("pagehide", () => saveSession(true));
  return el;
}

function createAudio(): HTMLAudioElement {
  const el = new Audio();
  el.preload = "metadata";
  el.style.display = "none";
  document.body.appendChild(el);

  el.addEventListener("loadedmetadata", () => {
    if (el !== audio) return;
    const durationMs = Number.isFinite(el.duration) ? Math.round(el.duration * 1000) : 0;
    if (pendingMs !== null && durationMs > 0) {
      const ms = pendingMs < durationMs ? pendingMs : 0;
      el.currentTime = ms / 1000;
      pendingMs = null;
      clock.set({ timeMs: ms, durationMs });
    } else {
      clock.set({ durationMs });
    }
    const track = usePlayer.getState().current;
    if (track && track.durationMs === 0 && durationMs > 0) {
      void api.setTrackDuration(track.id, durationMs).catch(() => undefined);
    }
  });
  el.addEventListener("timeupdate", () => {
    if (el === audio && !el.paused) { saveSession(); maintainFade(el); }
  });
  el.addEventListener("ended", () => {
    if (el !== audio) return;
    try { window.localStorage.removeItem(SESSION_KEY); } catch { /* Storage is optional. */ }
    if (!promoteFade(el)) handleEnded();
  });
  el.addEventListener("error", () => {
    if (el !== audio) return;
    const track = usePlayer.getState().current;
    if (!track || !track.playable || !track.audioUrl || !el.error) return;
    handlePlaybackFailure(loadSeq, attemptSeq, track, el.error);
  });
  el.addEventListener("play", () => {
    if (el !== audio) return;
    if (el.paused) return;
    audioEngine.resume();
    saveSession(true);
    usePlayer.setState({ playing: true, restored: false, error: null });
    clock.set({ playing: true });
    startFrames();
  });
  // Upstream audio is resolved on demand, so the first seconds are silence:
  // the transport shows a spinner instead of looking dead.
  el.addEventListener("waiting", () => {
    if (el !== audio) return;
    cancelFade();
    if (!el.paused) usePlayer.setState({ loading: true });
  });
  el.addEventListener("canplay", () => {
    if (el !== audio) return;
    usePlayer.setState({ loading: false });
  });
  el.addEventListener("playing", () => {
    if (el !== audio) return;
    usePlayer.setState({ loading: false });
  });
  el.addEventListener("pause", () => {
    if (el !== audio) return;
    if (el.ended) return;
    cancelFade();
    usePlayer.setState({ playing: false });
    clock.set({ playing: false });
    stopFrames();
    if (!recovering && pendingMs === null && el.readyState >= 1) saveSession(true);
  });
  return el;
}

const FADE_SECONDS = 3;

function nextFadeTrack() {
  const state = usePlayer.getState();
  if (state.repeat === "one") return;
  const index = playableIndex(state.queue, state.index + 1, 1);
  const track = state.queue[index];
  if (!track?.playable || !track.audioUrl || !["local", "demo"].includes(track.provider) ||
      !["local", "demo"].includes(state.current?.provider ?? "") || track.id === state.current?.id) return;
  return { track, index };
}

function cancelFade() {
  const pending = fade;
  fade = null;
  if (!pending) return;
  if (audio) audioEngine.setDeck(audio, 1);
  audioEngine.setDeck(pending.next, 0);
  pending.next.pause();
  pending.next.removeAttribute("src");
  pending.next.load();
}

function maintainFade(current: HTMLAudioElement) {
  if (current.ended) return;
  if (!audioEngine.crossfadeEnabled() || current.paused || current.seeking || current.error ||
      !Number.isFinite(current.duration) || current.duration < FADE_SECONDS * 2 || current.readyState < 2) {
    if (fade) cancelFade();
    return;
  }
  const remaining = (current.duration - current.currentTime) / current.playbackRate;
  if (remaining > 8) { if (fade) cancelFade(); return; }
  const next = nextFadeTrack();
  if (!next) { if (fade) cancelFade(); return; }
  if (fade && (fade.track.id !== next.track.id || fade.index !== next.index)) cancelFade();
  if (!fade) {
    if (remaining < .85) return;
    if (!spare) {
      const el = createAudio();
      if (!audioEngine.addDeck(el)) { el.remove(); return; }
      spare = el;
    }
    audioEngine.setDeck(spare, 0);
    spare.preload = "auto";
    spare.src = next.track.audioUrl;
    spare.playbackRate = current.playbackRate;
    spare.volume = current.volume;
    fade = { next: spare, ...next, started: false, pending: false };
  }
  const blend = fade;
  if (remaining > FADE_SECONDS || remaining < .18 || blend.started || blend.pending || blend.next.readyState < 3) return;
  blend.pending = true;
  void blend.next.play().then(() => {
    if (fade !== blend || current.paused || current.seeking) return;
    const time = (current.duration - current.currentTime) / current.playbackRate;
    if (time < .12) { cancelFade(); return; }
    blend.started = true;
    audioEngine.setDeck(current, 0, time);
    audioEngine.setDeck(blend.next, 1, time);
  }).catch(() => { if (fade === blend) cancelFade(); });
}

function promoteFade(old: HTMLAudioElement): boolean {
  const blend = fade;
  const next = nextFadeTrack();
  if (!blend?.started || blend.next.paused || blend.next.error ||
      next?.track.id !== blend.track.id || next.index !== blend.index || !audioEngine.crossfadeEnabled()) {
    cancelFade();
    return false;
  }
  fade = null;
  old.removeAttribute("data-stefani-player");
  audio = blend.next;
  audio.setAttribute("data-stefani-player", "true");
  spare = old;
  old.removeAttribute("src");
  old.load();
  audioEngine.setDeck(old, 0);
  audioEngine.setDeck(audio, 1);
  audioEngine.resetLoudness();
  loadSeq++;
  attemptSeq++;
  pendingMs = null;
  savedAt = 0;
  usePlayer.setState({ index: blend.index, current: blend.track, playing: true, loading: false, restored: false, error: null });
  clock.reset(Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : blend.track.durationMs);
  clock.set({ timeMs: Math.round(audio.currentTime * 1000), playing: true });
  saveSession(true);
  startFrames();
  return true;
}

function startFrames() {
  if (frameStop) return;
  const el = audio;
  if (!el) return;
  frameStop = frameScheduler.subscribe(() => {
    const current = audio;
    if (!current) return;
    // Publish once per animation frame while the UI is visible: karaoke and
    // the immersive footer stay at display rate. The shared scheduler pauses
    // the loop when the app is hidden, minimised or locked.
    clock.set({ timeMs: Math.round(current.currentTime * 1000) });
    maintainFade(current);
  });
}

function stopFrames() {
  if (frameStop) {
    frameStop();
    frameStop = null;
  }
}

function syncClockFromAudio() {
  const el = audio;
  if (!el || el.paused) return;
  clock.set({ timeMs: Math.round(el.currentTime * 1000) });
  startFrames();
}

activity.subscribe(() => {
  const s = activity.getSnapshot();
  if (s.foreground && s.screenOn) syncClockFromAudio();
});


let autoplayInFlight = false;
let autoplayExhaustedSeed: string | null = null;

function stopPlayback() {
  usePlayer.setState({ playing: false });
  clock.set({ playing: false });
  stopFrames();
}

/**
 * Queue ran out with repeat off: when autoplay is enabled and the last track is
 * a YouTube Music online song, ask the backend for its radio, append the new
 * songs and start the first one. An in-flight guard and an exhausted seed stop
 * it from asking twice or looping on an empty/error answer.
 */
async function continueWithSimilar(): Promise<void> {
  const state = usePlayer.getState();
  const seed = state.current;
  if (autoplayInFlight) return;
  if (!readQueuePrefs().autoplay) {
    stopPlayback();
    return;
  }
  if (state.repeat !== "off") {
    stopPlayback();
    return;
  }
  if (!isAutoplaySeed(seed)) {
    stopPlayback();
    return;
  }
  const seedIdentity = trackIdentity(seed);
  if (autoplayExhaustedSeed === seedIdentity) {
    stopPlayback();
    return;
  }
  autoplayInFlight = true;
  try {
    const similar = await api.autoplayTracks(seed.id, AUTOPLAY_LIMIT);
    const latest = usePlayer.getState();
    if (latest.current?.id !== seed.id) return;
    const additions = selectAutoplayTracks(similar ?? [], latest.queue, seed, AUTOPLAY_LIMIT);
    if (additions.length === 0) {
      autoplayExhaustedSeed = seedIdentity;
      stopPlayback();
      return;
    }
    const queue = appendAutoplayTracks(latest.queue, additions);
    const startIndex = playableIndex(queue, latest.queue.length, 1);
    if (startIndex === -1) {
      autoplayExhaustedSeed = seedIdentity;
      stopPlayback();
      return;
    }
    usePlayer.setState({ queue, index: startIndex, current: queue[startIndex], error: null });
    loadAndPlay(queue[startIndex], true);
  } catch {
    autoplayExhaustedSeed = seedIdentity;
    stopPlayback();
  } finally {
    autoplayInFlight = false;
  }
}

function handleEnded() {
  const state = usePlayer.getState();
  if (state.repeat === "one" && state.current) {
    ensureAudio().currentTime = 0;
    void ensureAudio().play();
    return;
  }
  const hasNext = playableIndex(state.queue, state.index + 1, 1) !== -1;
  if (hasNext || state.repeat === "all") {
    state.next();
    return;
  }
  void continueWithSimilar();
}

function describePlayError(error: unknown): string {
  const name = (error as { name?: string } | null)?.name;
  if (name === "NotAllowedError") {
    return "Pulsa reproducir para iniciar el audio.";
  }
  if (name === "NotSupportedError" || audio?.error?.code === 4) {
    return "No se pudo cargar el audio. Vuelve a intentarlo.";
  }
  if (name === "AbortError") {
    return "La reproducción se interrumpió.";
  }
  if (error instanceof Error && error.message) return error.message;
  return "No pude reproducir el audio.";
}

function needsResolvedStream(track: Track): boolean {
  if (!isAndroidPlatform()) return false;
  if (processingEnabled) return Boolean(track.audioUrl);
  return track.provider === "ytmusic" && Boolean(track.audioUrl);
}

/**
 * A failed media load (usually a stale googlevideo URL or a Home card YouTube
 * will not serve) gets one fresh resolve via yt-dlp before reporting an error.
 * A stale load's rejection is ignored once another track has started.
 */
function handlePlaybackFailure(seq: number, attempt: number, track: Track, error: unknown) {
  if (seq !== loadSeq || attempt !== attemptSeq || usePlayer.getState().current?.id !== track.id) return;
  if (handledAttempt === attempt) return;
  handledAttempt = attempt;
  const online = track.provider === "ytmusic" && Boolean(track.audioUrl);
  const resolved = needsResolvedStream(track);
  if ((online || resolved) && recoveredForLoad !== seq) {
    recoveredForLoad = seq;
    recovering = true;
    const position = Math.round((audio?.currentTime ?? 0) * 1000);
    pendingMs ??= position > 0 ? position : clock.getSnapshot().timeMs;
    stopFrames();
    clock.set({ timeMs: pendingMs });
    saveSession(true);
    usePlayer.setState({ playing: false, loading: true, error: null });
    clock.set({ playing: false });
    const freshURL = resolved
      ? api.playbackUrl(track.id, true, processingEnabled)
      : api.recoverTrackStream(track.id).then(
          () => `${track.audioUrl}${track.audioUrl.includes("?") ? "&" : "?"}retry=${seq}-${Date.now()}`,
        );
    void freshURL
      .then((fresh) => {
        if (seq !== loadSeq || usePlayer.getState().current?.id !== track.id) return;
        recovering = false;
        const retryAttempt = ++attemptSeq;
        const el = ensureAudio();
        if (isAndroidPlatform() && processingEnabled) el.crossOrigin = "anonymous";
        el.src = fresh;
        el.playbackRate = usePlayer.getState().rate;
        el.volume = usePlayer.getState().muted ? 0 : usePlayer.getState().volume;
        if (wantsPlayback) void el.play().catch((retryError) => handlePlaybackFailure(seq, retryAttempt, track, retryError));
      })
      .catch((recoverError) => {
        if (seq !== loadSeq) return;
        recovering = false;
        audio?.pause();
        usePlayer.setState({ playing: false, loading: false, error: describePlayError(recoverError) });
        clock.set({ playing: false });
      });
    return;
  }
  audio?.pause();
  usePlayer.setState({ playing: false, loading: false, error: describePlayError(error) });
  clock.set({ playing: false });
}

function loadAndPlay(track: Track, autoplay: boolean, startMs = 0) {
  cancelFade();
  recovering = false;
  wantsPlayback = autoplay;
  pendingMs = startMs > 0 ? startMs : null;
  stopFrames();
  savedAt = 0;
  usePlayer.setState({ restored: false });
  const seq = ++loadSeq;
  const attempt = ++attemptSeq;
  const el = ensureAudio();
  if (!track.playable || !track.audioUrl) {
    el.pause();
    usePlayer.setState({
      current: track,
      playing: false,
      loading: false,
      error: track.note || "Esta pista no se puede reproducir dentro de la app.",
    });
    clock.reset(track.durationMs || 0);
    return;
  }
  usePlayer.setState({ loading: true, error: null });
  audioEngine.resetLoudness();
  clock.reset(track.durationMs || 0);
  if (pendingMs !== null) clock.set({ timeMs: pendingMs });
  if (needsResolvedStream(track)) {
    // Android resolves the URL on demand: the loopback URL when processing is
    // available, or a direct googlevideo URL in the fallback path. Stop the
    // previous audio while that lookup is in flight so a failed skip cannot
    // leave the old song sounding under the paused new track.
    el.pause();
    try { el.currentTime = 0; } catch { /* No source loaded yet. */ }
    if (!autoplay) return;
    void api
      .playbackUrl(track.id, false, processingEnabled)
      .then((url) => {
        if (seq !== loadSeq || usePlayer.getState().current?.id !== track.id) return;
        if (isAndroidPlatform() && processingEnabled) el.crossOrigin = "anonymous";
        el.src = url;
        el.playbackRate = usePlayer.getState().rate;
        el.volume = usePlayer.getState().muted ? 0 : usePlayer.getState().volume;
        void el.play().catch((error) => handlePlaybackFailure(seq, attempt, track, error));
      })
      .catch((error) => handlePlaybackFailure(seq, attempt, track, error));
    return;
  }
  if (isAndroidPlatform() && processingEnabled) el.crossOrigin = "anonymous";
  el.src = track.audioUrl;
  el.playbackRate = usePlayer.getState().rate;
  el.volume = usePlayer.getState().muted ? 0 : usePlayer.getState().volume;
  if (autoplay) {
    void el.play().catch((error) => handlePlaybackFailure(seq, attempt, track, error));
  }
}

/** Skips rows YouTube will not serve: they show in the list but cannot play. */
function playableIndex(queue: Track[], from: number, direction: 1 | -1): number {
  for (let i = from; i >= 0 && i < queue.length; i += direction) {
    if (!queue[i]?.unavailable) return i;
  }
  return -1;
}

export const usePlayer = create<PlayerState>((set, get) => ({
  queue: [],
  index: -1,
  current: null,
  playing: false,
  restored: false,
  loading: false,
  volume: 0.8,
  muted: false,
  rate: 1,
  repeat: "off",
  shuffleOrder: null,
  error: null,

  loadQueue: (tracks, startIndex = 0, autoplay = false, order) => {
    if (tracks.length === 0) return;
    autoplayExhaustedSeed = null;
    if (order === "shuffle") {
      const queue = shuffleAll(tracks.filter((track) => track.playable && !track.unavailable));
      if (!queue.length) return;
      set({ queue, shuffleOrder: tracks.map((track) => track.id), index: 0, current: queue[0], error: null });
      loadAndPlay(queue[0], autoplay);
      return;
    }
    const index = Math.min(Math.max(0, startIndex), tracks.length - 1);
    const track = tracks[index];
    const state = get();
    const newShuffleOrder = order !== "linear" && state.shuffleOrder && tracks !== state.queue ? tracks.map((item) => item.id) : null;
    set({
      queue: newShuffleOrder ? shuffleTail(tracks, index) : tracks,
      shuffleOrder: order === "linear" ? null : newShuffleOrder ?? state.shuffleOrder,
      index, current: track, error: null,
    });
    loadAndPlay(track, autoplay);
  },

  playTrack: (track, queue) => {
    const existingIndex = queue?.findIndex((item) => item.id === track.id) ?? -1;
    if (!queue || existingIndex < 0) {
      get().loadQueue([track], 0, true);
      return;
    }
    const tracks = queue[existingIndex] === track ? queue : queue.map((item, i) => i === existingIndex ? track : item);
    get().loadQueue(tracks, existingIndex, true);
  },

  enqueue: (track) => {
    const { current, index, queue } = get();
    if (!current || index < 0 || !track.playable || track.unavailable) return false;
    set({ queue: [...queue, track] });
    saveSession(true);
    return true;
  },

  moveUpcoming: (from, to) => {
    const { index, queue } = get();
    if (!Number.isInteger(from) || !Number.isInteger(to) || from <= index || to <= index ||
        from >= queue.length || to >= queue.length || from === to) return false;
    const next = [...queue];
    const [track] = next.splice(from, 1);
    next.splice(to, 0, track);
    set({ queue: next });
    saveSession(true);
    return true;
  },

  toggle: () => {
    const el = ensureAudio();
    const state = get();
    if (!state.current) return;
    if (recovering) { wantsPlayback = !wantsPlayback; return; }
    if (el.paused) {
      wantsPlayback = true;
      if (!el.src || el.error || state.error) {
        loadAndPlay(state.current, true, pendingMs ?? 0);
        return;
      }
      const seq = loadSeq;
      const attempt = attemptSeq;
      const track = state.current;
      void el.play().catch((error) => handlePlaybackFailure(seq, attempt, track, error));
    } else {
      wantsPlayback = false;
      el.pause();
    }
  },

  pause: () => {
    wantsPlayback = false;
    ensureAudio().pause();
  },

  next: () => {
    const { queue, index, repeat } = get();
    if (queue.length === 0) return;
    const nextIndex = playableIndex(queue, index + 1, 1);
    if (nextIndex === -1) {
      if (repeat === "all") {
        const first = playableIndex(queue, 0, 1);
        if (first === -1) return;
        set({ index: first, current: queue[first] });
        loadAndPlay(queue[first], true);
      } else if (repeat === "off") {
        void continueWithSimilar();
      }
      return;
    }
    autoplayExhaustedSeed = null;
    set({ index: nextIndex, current: queue[nextIndex] });
    loadAndPlay(queue[nextIndex], true);
  },

  previous: () => {
    const { queue, index } = get();
    if (queue.length === 0) return;
    // Restart the current track first: that is what listeners expect.
    if (ensureAudio().currentTime > 3) {
      ensureAudio().currentTime = 0;
      clock.set({ timeMs: 0 });
      return;
    }
    const prevIndex = Math.max(0, playableIndex(queue, index - 1, -1));
    set({ index: prevIndex, current: queue[prevIndex] });
    loadAndPlay(queue[prevIndex], true);
  },

  seekMs: (ms) => {
    cancelFade();
    const el = ensureAudio();
    const state = get();
    const clamped = Math.max(0, Math.min(ms, Number.isFinite(el.duration) ? el.duration * 1000 : ms));
    if (Number.isFinite(el.duration) && !recovering && el.readyState >= 1) {
      el.currentTime = clamped / 1000;
      pendingMs = null;
    } else if (state.current?.playable && Number.isFinite(clamped)) {
      pendingMs = clamped;
    }
    clock.set({ timeMs: clamped, durationMs: clock.getSnapshot().durationMs || state.current?.durationMs || 0 });
    saveSession(true);
  },

  setVolume: (value) => {
    const volume = Math.min(1, Math.max(0, value));
    ensureAudio().volume = volume;
    if (spare) spare.volume = volume;
    set({ volume, muted: false });
  },

  toggleMute: () => {
    const muted = !get().muted;
    ensureAudio().volume = muted ? 0 : get().volume;
    if (spare) spare.volume = muted ? 0 : get().volume;
    set({ muted });
  },

  setRate: (value) => {
    const rate = RATES.includes(value) ? value : 1;
    cancelFade();
    ensureAudio().playbackRate = rate;
    set({ rate });
  },

  setRepeat: (mode) => {
    autoplayExhaustedSeed = null;
    set({ repeat: mode });
  },

  toggleShuffle: () => {
    const { queue, index, shuffleOrder } = get();
    if (index < 0 || !queue.length) return;
    set(shuffleOrder
      ? { queue: restoreTail(queue, index, shuffleOrder), shuffleOrder: null }
      : { queue: shuffleTail(queue, index), shuffleOrder: queue.map((track) => track.id) });
    saveSession(true);
  },

  restoreSession: async () => {
    if (get().current) return;
    const seq = loadSeq;
    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      if (!raw) return;
      const { ids, index, ms, shuffleOrder } = JSON.parse(raw);
      if (!Array.isArray(ids) || !Number.isInteger(index) || index < 0 || index >= ids.length
        || typeof ms !== "number" || !Number.isFinite(ms) || ms < 0
        || !ids.every(id => typeof id === "string" && id.length > 0)) return;
      const byId = new Map<string, Track>();
      const unique = [...new Set<string>(ids)];
      for (let offset = 0; offset < unique.length; offset += 24) {
        const batch = unique.slice(offset, offset + 24);
        const results = await Promise.allSettled(batch.map(id => api.track(id)));
        if (seq !== loadSeq || get().current) return;
        results.forEach((result, i) => {
          if (result.status === "fulfilled" && result.value?.id === batch[i]) byId.set(batch[i], result.value);
        });
      }
      const queue: Track[] = [];
      let restoredIndex = -1;
      ids.forEach((id: string, i: number) => {
        const track = byId.get(id);
        if (!track || track.unavailable || !track.playable || !track.audioUrl) return;
        if (i === index) restoredIndex = queue.length;
        queue.push(track);
      });
      if (restoredIndex < 0 || seq !== loadSeq || get().current) return;
      const current = queue[restoredIndex];
      loadSeq++;
      pendingMs = current.durationMs > 0 && ms >= current.durationMs ? 0 : ms;
      const original = Array.isArray(shuffleOrder) && shuffleOrder.every((id) => typeof id === "string")
        ? shuffleOrder as string[]
        : null;
      set({ queue, current, index: restoredIndex, shuffleOrder: original, playing: false, restored: true, loading: false, error: null });
      clock.set({ timeMs: pendingMs, durationMs: current.durationMs, playing: false });
    } catch { /* A bad local session cannot block startup. */ }
  },

  clear: () => {
    cancelFade();
    recovering = false;
    wantsPlayback = false;
    pendingMs = null;
    loadSeq += 1;
    attemptSeq += 1;
    handledAttempt = -1;
    recoveredForLoad = -1;
    ensureAudio().pause();
    stopFrames();
    clock.reset();
    autoplayInFlight = false;
    autoplayExhaustedSeed = null;
    set({ queue: [], index: -1, current: null, shuffleOrder: null, playing: false, restored: false, loading: false, error: null });
    ensureAudio().removeAttribute("src");
  },
}));

/** Exported for tests: the rate ladder shown in the player. */
export const PLAYBACK_RATES = RATES;

/** The single audio element, created lazily. */
/** Builds the player element on demand so the graph exists before a play. */
export function ensureAudioElement(): HTMLAudioElement {
  return ensureAudio();
}

export function getAudioElement(): HTMLAudioElement | null {
  return audio;
}
