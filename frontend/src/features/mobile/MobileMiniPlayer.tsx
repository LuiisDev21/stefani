import { Pause, Play, SkipForward } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { useDuration, usePlaybackTime } from "../../player/clock";
import { Cover } from "../../components/ui/Cover";
import { hiResArtwork } from "../../lib/artwork";
import { haptic } from "../../lib/haptics";
import { useSwipeGesture } from "./useSwipeGesture";

/** Isolate the 60fps clock so the mini player chrome stays still. */
function MiniProgress() {
  const current = usePlayer((state) => state.current);
  const timeMs = usePlaybackTime();
  const durationMs = useDuration();
  const total = durationMs || current?.durationMs || 0;
  const percent = total > 0 ? Math.min(100, Math.max(0, (timeMs / total) * 100)) : 0;
  return (
    <div className="m-mini-progress" aria-hidden="true">
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

export function MobileMiniPlayer() {
  const current = usePlayer((state) => state.current);
  const playing = usePlayer((state) => state.playing);
  const loading = usePlayer((state) => state.loading);
  const toggle = usePlayer((state) => state.toggle);
  const next = usePlayer((state) => state.next);
  const setImmersive = useApp((state) => state.setImmersive);
  const swipe = useSwipeGesture({
    onSwipe: (direction) => {
      if (direction === "up") {
        haptic("impact-light");
        setImmersive(true);
      }
    },
  });

  if (!current) return null;

  return (
    <div
      className="m-mini"
      role="group"
      aria-label="Reproductor"
      {...swipe.handlers}
      style={swipe.offset < 0 ? { transform: `translateY(${swipe.offset}px)` } : undefined}
    >
      <MiniProgress />
      <span className="sr-only" role="status" aria-live="polite">
        {loading ? "Cargando" : playing ? `Reproduciendo ${current.title}` : `En pausa ${current.title}`}
      </span>
      <button
        type="button"
        className="m-mini-main"
        onClick={() => {
          haptic("selection");
          setImmersive(true);
        }}
        aria-label={`Abrir reproductor: ${current.title} de ${current.artist || "artista desconocido"}`}
      >
        <Cover
          title={current.title}
          artist={current.artist}
          src={hiResArtwork(current.artworkUrl, 128)}
          size={42}
          rounded="rounded-[8px]"
          bordered={false}
        />
        <span className="m-mini-text">
          <span className="m-mini-title">{current.title}</span>
          <span className="m-mini-sub">{current.artist || "Artista desconocido"}</span>
        </span>
      </button>
      <button
        type="button"
        className="m-icon-btn m-mini-btn"
        aria-label={loading ? "Cargando" : playing ? `Pausar ${current.title}` : `Reproducir ${current.title}`}
        aria-pressed={playing}
        disabled={loading}
        onClick={() => {
          haptic("impact-medium");
          toggle();
        }}
      >
        {playing ? <Pause size={20} className="fill-current" /> : <Play size={20} className="fill-current" />}
      </button>
      <button
        type="button"
        className="m-icon-btn m-mini-btn"
        aria-label="Siguiente"
        onClick={() => {
          haptic("selection");
          next();
        }}
      >
        <SkipForward size={20} className="fill-current" />
      </button>
    </div>
  );
}
