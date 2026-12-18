import { Events } from "@wailsio/runtime";
import { useApp } from "../stores/appStore";
import { hiResArtwork } from "../lib/artwork";
import { useEffect, useState } from "react";
import { useDuration, usePlaybackSecond } from "../player/clock";
import { usePlayer } from "../stores/playerStore";
import { clearSession, mediaSessionAvailable, syncMetadata, syncPosition } from "../lib/mediaSession";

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
  const [native, setNative] = useState(false);
  const current = usePlayer((state) => state.current);
  const playing = usePlayer((state) => state.playing);
  const timeSecond = usePlaybackSecond();
  const durationMs = useDuration();
  const totalMs = durationMs || current?.durationMs || 0;

  useEffect(() => {
    if (!windowsDesktop) return;
    const ready = Events.On("media:native-ready", () => setNative(true));
    const command = Events.On("media:native-command", ({data}) => {
      const player = usePlayer.getState();
      if (data === "play" && !player.playing) player.toggle();
      if (data === "pause") player.pause();
      if (data === "next") player.next();
      if (data === "previous") player.previous();
    });
    return () => { ready(); command(); };
  }, [windowsDesktop]);

  useEffect(() => {
    if (!windowsDesktop) return;
    void Events.Emit("media:metadata", current ? {
      id: current.id, title: current.title, artist: current.artist,
      art: current.artworkUrl ? hiResArtwork(current.artworkUrl) : "", playing,
    } : { id: "" }).catch(() => undefined);
  }, [windowsDesktop, current, playing]);

  useEffect(() => {
    if (!mediaSessionAvailable()) return;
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
  }, [current, playing, native]);

  useEffect(() => {
    if (native || !mediaSessionAvailable() || !current) return;
    // The OS only needs the position to the second; updating it every frame
    // was sixty calls a second into the platform media session.
    syncPosition(timeSecond * 1000, totalMs);
  }, [timeSecond, totalMs, current, native]);

  return null;
}
