import { Events } from "@wailsio/runtime";
import { useApp } from "../stores/appStore";
import { hiResArtwork } from "../lib/artwork";
import { useEffect, useRef, useState } from "react";
import { useDuration, usePlaybackSecond } from "../player/clock";
import { usePlayer } from "../stores/playerStore";
import { clearSession, mediaSessionAvailable, syncMetadata, syncPosition } from "../lib/mediaSession";
import { isAndroidPlatform } from "../lib/platform";
import { resolveAndroidArtwork, sendAndroidPlayback } from "../lib/androidBridge";

/**
 * Keeps the OS media session in sync with the player.
 *
 * It renders nothing: its only job is to publish the current track to Windows
 * (cover, title, artist, progress) and to route the hardware keys back into the
 * store. Metadata changes rarely, so it depends on the track identity; position
 * is updated on the clock tick.
 */
export function MediaSessionBridge() {
  const windowsDesktop = useApp((state) => state.info?.desktop === true) && /Windows/i.test(navigator.userAgent);
  const android = isAndroidPlatform();
  const [native, setNative] = useState(false);
  const current = usePlayer((state) => state.current);
  const playing = usePlayer((state) => state.playing);
  const timeSecond = usePlaybackSecond();
  const durationMs = useDuration();
  const totalMs = durationMs || current?.durationMs || 0;
  const lastSync = useRef({ id: "", playing: false, second: -100 });
  const serviceActive = useRef(false);
  const artworkCache = useRef(new Map<string, string>());
  const artworkPending = useRef(new Set<string>());

  useEffect(() => {
    if (!windowsDesktop) return;
    const ready = Events.On("media:native-ready", () => setNative(true));
    return () => { ready(); };
  }, [windowsDesktop]);

  // Native transport commands from the Windows media widget or the Android
  // notification, lock screen and headset buttons.
  useEffect(() => {
    if (!windowsDesktop && !android) return;
    const command = Events.On("media:native-command", ({data}) => {
      const action = typeof data === "string"
        ? data
        : (data as { command?: unknown } | null)?.command;
      const player = usePlayer.getState();
      if (action === "play" && !player.playing) void player.toggle();
      if (action === "pause") player.pause();
      if (action === "next") void player.next();
      if (action === "previous") void player.previous();
      if (action === "stop") player.pause();
    });
    const seek = Events.On("media:native-seek", ({data}) => {
      const raw = typeof data === "number"
        ? data
        : typeof data === "string"
          ? data
          : (data as { positionMs?: unknown } | null)?.positionMs;
      const ms = Number(raw);
      if (Number.isFinite(ms)) usePlayer.getState().seekMs(ms);
    });
    return () => { command(); seek(); };
  }, [windowsDesktop, android]);

  // Android: publish state to the media foreground service. Metadata and
  // play/pause changes go immediately; position refreshes every five seconds.
  useEffect(() => {
    if (!android) return;
    if (!current) {
      if (serviceActive.current) {
        serviceActive.current = false;
        sendAndroidPlayback({ state: "stopped" });
      }
      return;
    }
    if (playing) serviceActive.current = true;
    else if (!serviceActive.current) return;
    const last = lastSync.current;
    const force = last.id !== current.id || last.playing !== playing;
    if (!force && timeSecond - last.second < 5) return;
    lastSync.current = { id: current.id, playing, second: timeSecond };
    const artSrc = current.artworkUrl ? hiResArtwork(current.artworkUrl, 544) : "";
    const cachedArt = artSrc ? artworkCache.current.get(artSrc) : undefined;
    sendAndroidPlayback({
      state: playing ? "playing" : "paused",
      title: current.title,
      artist: current.artist,
      durationMs: totalMs,
      positionMs: Math.min(timeSecond * 1000, Math.max(totalMs, 0)),
      artworkUrl: cachedArt ?? undefined,
    });

    if (artSrc && cachedArt === undefined && !artworkPending.current.has(artSrc)) {
      const trackId = current.id;
      artworkPending.current.add(artSrc);
      void resolveAndroidArtwork(artSrc).then((art) => {
        artworkPending.current.delete(artSrc);
        if (artworkCache.current.size > 12) {
          const oldest = artworkCache.current.keys().next().value;
          if (oldest) artworkCache.current.delete(oldest);
        }
        artworkCache.current.set(artSrc, art);
        if (!art) return;
        const player = usePlayer.getState();
        if (player.current?.id !== trackId || player.current.artworkUrl !== current.artworkUrl) return;
        if (!player.playing && !serviceActive.current) return;
        sendAndroidPlayback({
          state: player.playing ? "playing" : "paused",
          title: player.current.title,
          artist: player.current.artist,
          durationMs: player.current.durationMs || totalMs,
          positionMs: Math.min(
            Math.max(lastSync.current.second, 0) * 1000,
            Math.max(player.current.durationMs || totalMs, 0),
          ),
          artworkUrl: art,
        });
      });
    }
  }, [android, current, playing, timeSecond, totalMs]);

  useEffect(() => {
    if (!android) return;
    return () => sendAndroidPlayback({ state: "stopped" });
  }, [android]);

  useEffect(() => {
    if (!windowsDesktop) return;
    void Events.Emit("media:metadata", current ? {
      id: current.id, title: current.title, artist: current.artist,
      art: current.artworkUrl ? hiResArtwork(current.artworkUrl) : "", playing,
    } : { id: "" }).catch(() => undefined);
  }, [windowsDesktop, current, playing]);

  useEffect(() => {
    if (android || !mediaSessionAvailable()) return;
    if (native) { clearSession(); return; }
    if (!current) {
      clearSession();
      document.title = "STEFANI";
      return;
    }
    syncMetadata(current, playing, {
      play: () => {
        if (!usePlayer.getState().playing) void usePlayer.getState().toggle();
      },
      pause: () => {
        if (usePlayer.getState().playing) void usePlayer.getState().toggle();
      },
      next: () => void usePlayer.getState().next(),
      previous: () => void usePlayer.getState().previous(),
      seek: (ms) => usePlayer.getState().seekMs(ms),
    });
    document.title = `${current.artist} · ${current.title}`;
  }, [current, playing, native, android]);

  useEffect(() => {
    if (native || android || !mediaSessionAvailable() || !current) return;
    // The OS only needs the position to the second; updating it every frame
    // was sixty calls a second into the platform media session.
    syncPosition(timeSecond * 1000, totalMs);
  }, [timeSecond, totalMs, current, native, android]);

  return null;
}
