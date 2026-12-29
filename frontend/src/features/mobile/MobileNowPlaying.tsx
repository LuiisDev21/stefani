import { useEffect, useRef } from "react";
import {
  ChevronDown,
  Info,
  ListMusic,
  Mic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { useDuration, usePlaybackTime } from "../../player/clock";
import { formatTime } from "../../lib/format";
import { Cover } from "../../components/ui/Cover";
import { WavyProgress } from "../../components/ui/WavyProgress";
import { Slider } from "../../components/ui/Slider";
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
        onSeek={seekMs}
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

export function MobileNowPlaying() {
  const current = usePlayer((state) => state.current);
  const playing = usePlayer((state) => state.playing);
  const loading = usePlayer((state) => state.loading);
  const shuffle = usePlayer((state) => state.shuffleOrder !== null);
  const repeat = usePlayer((state) => state.repeat);
  const volume = usePlayer((state) => state.volume);
  const muted = usePlayer((state) => state.muted);
  const toggle = usePlayer((state) => state.toggle);
  const next = usePlayer((state) => state.next);
  const previous = usePlayer((state) => state.previous);
  const toggleShuffle = usePlayer((state) => state.toggleShuffle);
  const setRepeat = usePlayer((state) => state.setRepeat);
  const setVolume = usePlayer((state) => state.setVolume);
  const toggleMute = usePlayer((state) => state.toggleMute);

  const setImmersive = useApp((state) => state.setImmersive);
  const openArtist = useApp((state) => state.openArtist);
  const sidePanel = useApp((state) => state.sidePanel);
  const panelOpen = useApp((state) => state.panelOpen);
  const setSidePanel = useApp((state) => state.setSidePanel);
  const openPanel = useApp((state) => state.openPanel);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButton.current?.focus();
  }, []);

  if (!current) return null;

  const cycleRepeat = () => setRepeat(repeat === "off" ? "all" : repeat === "all" ? "one" : "off");
  const openSheet = (panel: "lyrics" | "queue" | "about") => {
    setSidePanel(panel);
    openPanel(panel);
  };

  return (
    <div className="m-now" role="dialog" aria-modal="true" aria-label="Reproductor">
      <div className="m-now-bg" aria-hidden="true">
        {current.artworkUrl ? <img src={current.artworkUrl} alt="" draggable={false} /> : null}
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
            src={current.artworkUrl}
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
            <FavoriteButton key={current.id} track={current} />
            <PlaylistSongButton track={current} />
          </div>
        </div>

        <NowProgress />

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
          <button type="button" className="m-now-ctl m-now-skip" aria-label="Anterior" onClick={previous}>
            <SkipBack size={26} className="fill-current" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="m-now-play"
            data-loading={loading || undefined}
            disabled={loading || !current.playable}
            aria-label={loading ? "Cargando" : playing ? `Pausar ${current.title}` : `Reproducir ${current.title}`}
            onClick={toggle}
          >
            {playing ? (
              <Pause size={26} className="fill-current" aria-hidden="true" />
            ) : (
              <Play size={26} className="fill-current ml-0.5" aria-hidden="true" />
            )}
          </button>
          <button type="button" className="m-now-ctl m-now-skip" aria-label="Siguiente" onClick={next}>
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
            className="m-now-option"
            aria-pressed={panelOpen && sidePanel === "lyrics"}
            onClick={() => openSheet("lyrics")}
          >
            <Mic size={18} aria-hidden="true" />
            <span>Letra</span>
          </button>
          <button
            type="button"
            className="m-now-option"
            aria-pressed={panelOpen && sidePanel === "queue"}
            onClick={() => openSheet("queue")}
          >
            <ListMusic size={18} aria-hidden="true" />
            <span>Cola</span>
          </button>
          <button
            type="button"
            className="m-now-option"
            aria-pressed={panelOpen && sidePanel === "about"}
            onClick={() => openSheet("about")}
          >
            <Info size={18} aria-hidden="true" />
            <span>Acerca de</span>
          </button>
        </div>

        <div className="m-now-volume">
          <button
            type="button"
            className="m-icon-btn"
            aria-label={muted ? "Activar sonido" : "Silenciar"}
            aria-pressed={muted}
            onClick={toggleMute}
          >
            {muted || volume === 0 ? <VolumeX size={19} aria-hidden="true" /> : <Volume2 size={19} aria-hidden="true" />}
          </button>
          <Slider
            label="Volumen"
            value={muted ? 0 : Math.round(volume * 100)}
            max={100}
            onChange={(value) => setVolume(value / 100)}
            format={(value) => `${value}%`}
            className="m-now-volume-slider"
          />
        </div>
      </div>
    </div>
  );
}
