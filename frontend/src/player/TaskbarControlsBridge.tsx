import { Events } from "@wailsio/runtime";
import { useEffect } from "react";
import { useQueuePrefs } from "../lib/queuePrefs";
import { useApp } from "../stores/appStore";
import { usePlayer } from "../stores/playerStore";

function runningInWindowsDesktop(desktop: boolean) {
  return desktop && /Windows/i.test(navigator.userAgent);
}

/** Keep Explorer thumbnail buttons separate from the system media session. */
export function TaskbarControlsBridge() {
  const desktop = useApp((state) => state.info?.desktop === true);
  const ready = usePlayer((state) => state.current?.playable === true && !state.current.unavailable);
  const playing = usePlayer((state) => state.playing);
  const loading = usePlayer((state) => state.loading);
  const hasNext = usePlayer((state) => state.queue.some((track, i) => i > state.index && track.playable && !track.unavailable)
    || state.repeat === "all");
  const prefs = useQueuePrefs();

  useEffect(() => {
    if (!runningInWindowsDesktop(desktop)) return;
    return Events.On("taskbar:command", ({ data }) => {
      const player = usePlayer.getState();
      if (!player.current?.playable || player.current.unavailable) return;
      if (data === "toggle" && !player.loading) player.toggle();
      else if (data === "previous") player.previous();
      else if (data === "next") player.next();
    });
  }, [desktop]);

  useEffect(() => {
    if (!runningInWindowsDesktop(desktop)) return;
    const state = (ready ? 1 : 0) | (playing ? 2 : 0) | (loading ? 4 : 0) | (hasNext || prefs.autoplay ? 8 : 0);
    void Events.Emit("taskbar:state", state).catch(() => undefined);
  }, [desktop, ready, playing, loading, hasNext, prefs.autoplay]);

  return null;
}
