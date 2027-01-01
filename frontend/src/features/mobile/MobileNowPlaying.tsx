import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ListMusic,
  Mic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Waves,
} from "lucide-react";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { api } from "../../lib/api";
import { selectAutoplayTracks } from "../../lib/autoplay";
import { useDuration, usePlaybackTime } from "../../player/clock";
import { formatTime } from "../../lib/format";
import { haptic } from "../../lib/haptics";
import { useSwipeGesture } from "./useSwipeGesture";
import { hiResArtwork } from "../../lib/artwork";
import { Cover } from "../../components/ui/Cover";
import { WavyProgress } from "../../components/ui/WavyProgress";
import { FavoriteButton } from "../../components/track/FavoriteButton";
import { PlaylistSongButton } from "../../components/track/PlaylistSongButton";

function NowProgress() {
  const current = usePlayer((state) => state.current);
  const playing = usePlayer((state) => state.playing);
  const seekMs = usePlayer((state) => state.seekMs);
  const timeMs = usePlaybackTime();
  const durationMs = useDuration();
  const total = durationMs || current?.durationMs || 0;
  const shown = Math.min(timeMs, total);
  return (
    <div className="m-now-progress">
      <WavyProgress
        valueMs={shown}
        totalMs={total}
        onSeek={(ms) => {
          haptic("selection");
          seekMs(ms);
        }}
        seed={current?.id}
        playing={playing}
        disabled={!current?.playable}
      />
      <div className="m-now-times tnum">
        <span>{formatTime(shown)}</span>
        <span>{formatTime(total)}</span>
      </div>
    </div>
  );
}

function canStartSwipe(target: EventTarget | null) {
  const element = target instanceof Element ? target : null;
  const body = element?.closest(".m-now-body") as HTMLElement | null;
  return !body || body.scrollTop <= 0;
}

export function MobileNowPlaying() {
  const current = usePlayer((state) => state.current);
  const playing = usePlayer((state) => state.playing);
  const loading = usePlayer((state) => state.loading);
  const error = usePlayer((state) => state.error);
  const shuffle = usePlayer((state) => state.shuffleOrder !== null);
  const repeat = usePlayer((state) => state.repeat);
  const toggle = usePlayer((state) => state.toggle);
  const next = usePlayer((state) => state.next);
  const previous = usePlayer((state) => state.previous);
  const toggleShuffle = usePlayer((state) => state.toggleShuffle);
  const setRepeat = usePlayer((state) => state.setRepeat);

  const setImmersive = useApp((state) => state.setImmersive);
  const openArtist = useApp((state) => state.openArtist);
  const sidePanel = useApp((state) => state.sidePanel);
  const panelOpen = useApp((state) => state.panelOpen);
  const setSidePanel = useApp((state) => state.setSidePanel);
  const openPanel = useApp((state) => state.openPanel);
  const notify = useApp((state) => state.notify);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [mixBusy, setMixBusy] = useState(false);

  const startMix = async () => {
    if (!current || mixBusy) return;
    setMixBusy(true);
    try {
      const candidates = await api.autoplayTracks(current.id, 15);
      const state = usePlayer.getState();
      const additions = selectAutoplayTracks(candidates, state.queue, current, 15);
      if (!additions.length) {
        notify("info", "No hay un mix disponible para esta canción");
        return;
      }
      for (const track of additions) state.enqueue(track);
      state.next();
    } catch {
      notify("info", "No hay un mix disponible para esta canción");
    } finally {
      setMixBusy(false);
    }
  };

  useEffect(() => {
    closeButton.current?.focus();
  }, []);

  if (!current) return null;

  const artwork = hiResArtwork(current.artworkUrl, 544);
  const cycleRepeat = () => setRepeat(repeat === "off" ? "all" : repeat === "all" ? "one" : "off");
  const openSheet = (panel: "lyrics" | "queue" | "about") => {
    haptic("impact-light");
    setSidePanel(panel);
    openPanel(panel);
  };
  const swipe = useSwipeGesture({
    allowStart: canStartSwipe,
    onSwipe: (direction) => {
      if (direction === "down") {
        haptic("selection");
        setImmersive(false);
      }
    },
  });

  return (
    <div
      className="m-now"
      role="dialog"
      aria-modal="true"
      aria-label="Reproductor"
      {...swipe.handlers}
      style={swipe.offset > 0 ? { transform: `translateY(${swipe.offset}px)` } : undefined}
    >
      <div className="m-now-bg" aria-hidden="true">
        {artwork ? <img src={artwork} alt="" draggable={false} /> : null}
        <span className="m-now-scrim" />
      </div>

      <header className="m-now-head">
        <button
          ref={closeButton}
          type="button"
          className="m-icon-btn"
          onClick={() => setImmersive(false)}
          aria-label="Cerrar reproductor"
        >
          <ChevronDown size={24} aria-hidden="true" />
        </button>
        <span className="m-now-kicker">Reproduciendo</span>
        <span className="m-now-head-spacer" aria-hidden="true" />
      </header>

      <div className="m-now-body">
        <div className="m-now-art">
          <Cover
            title={current.title}
            artist={current.artist}
            src={artwork}
            size={320}
            rounded="rounded-[16px]"
            className="m-now-cover"
          />
        </div>

        <div className="m-now-meta">
          <div className="m-now-meta-text">
            <h2 className="m-now-title">{current.title}</h2>
            {current.artist ? (
              <button type="button" className="m-now-artist" onClick={() => void openArtist(current.artist)}>
                {current.artist}
              </button>
            ) : (
              <span className="m-now-artist">Artista desconocido</span>
            )}
          </div>
          <div className="m-now-meta-actions">
            <button
              type="button"
              className="m-now-meta-action"
              aria-label="Mix de esta canción"
              title="Reproducir un mix desde esta canción"
              disabled={mixBusy || !current.playable}
              onClick={() => void startMix()}
            >
              <Waves size={18} aria-hidden="true" />
            </button>
            <FavoriteButton key={current.id} track={current} />
            <PlaylistSongButton track={current} />
          </div>
        </div>

        <NowProgress />
        {error ? (
          <p className="m-now-error" role="status">
            {error}
          </p>
        ) : null}

        <div className="m-now-controls">
          <button
            type="button"
            className="m-now-ctl"
            aria-label={shuffle ? "Desactivar reproducción aleatoria" : "Activar reproducción aleatoria"}
            aria-pressed={shuffle}
            onClick={toggleShuffle}
          >
            <Shuffle size={19} className={shuffle ? "m-ctl-on" : undefined} aria-hidden="true" />
          </button>
          <button type="button" className="m-now-ctl m-now-skip" aria-label="Anterior" onClick={() => { haptic("selection"); previous(); }}>
            <SkipBack size={26} className="fill-current" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="m-now-play"
            data-loading={loading || undefined}
            disabled={loading || !current.playable}
            aria-label={loading ? "Cargando" : playing ? `Pausar ${current.title}` : `Reproducir ${current.title}`}
            onClick={() => {
              haptic("impact-medium");
              toggle();
            }}
          >
            {playing ? (
              <Pause size={26} className="fill-current" aria-hidden="true" />
            ) : (
              <Play size={26} className="fill-current ml-0.5" aria-hidden="true" />
            )}
          </button>
          <button type="button" className="m-now-ctl m-now-skip" aria-label="Siguiente" onClick={() => { haptic("selection"); next(); }}>
            <SkipForward size={26} className="fill-current" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="m-now-ctl"
            aria-label={repeat === "one" ? "Repetir una: activo" : repeat === "all" ? "Repetir todo: activo" : "Repetir: desactivado"}
            aria-pressed={repeat !== "off"}
            onClick={cycleRepeat}
          >
            {repeat === "one" ? (
              <Repeat1 size={19} className="m-ctl-on" aria-hidden="true" />
            ) : (
              <Repeat size={19} className={repeat === "all" ? "m-ctl-on" : undefined} aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="m-now-secondary" role="group" aria-label="Más opciones">
          <button
            type="button"
            className="m-now-ctl"
            aria-label="Letra"
            aria-pressed={panelOpen && sidePanel === "lyrics"}
            onClick={() => openSheet("lyrics")}
          >
            <Mic size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="m-now-ctl"
            aria-label="Acerca de esta canción"
            aria-pressed={panelOpen && sidePanel === "about"}
            onClick={() => openSheet("about")}
          >
            <Sparkles size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="m-now-ctl"
            aria-label="Cola"
            aria-pressed={panelOpen && sidePanel === "queue"}
            onClick={() => openSheet("queue")}
          >
            <ListMusic size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
