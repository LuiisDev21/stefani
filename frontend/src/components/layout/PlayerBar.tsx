import { PlaylistSongButton } from "../track/PlaylistSongButton";
import {
  Maximize2,
  LoaderCircle,
  Pause,
  Play,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Shuffle,
  Volume1,
  Volume2,
  VolumeX,
  ListMusic,
  Mic,
  Info,
} from "lucide-react";
import { formatTime } from "../../lib/format";
import { cn } from "../../lib/cn";
import type { Track } from "../../lib/types";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { useThemeStore } from "../../stores/themeStore";
import { useDuration, usePlaybackTime } from "../../player/clock";
import { FavoriteButton } from "../track/FavoriteButton";
import { TransportCover } from "./TransportCover";
import { IconButton } from "../ui/IconButton";
import { Slider } from "../ui/Slider";
import { WavyProgress } from "../ui/WavyProgress";

/**
 * Persistent transport: a solid surface closed by one hairline on top. Depth
 * comes from the surface ladder, never from a shadow.
 */
export function PlayerBar() {
  const current = usePlayer((state) => state.current);
  const playing = usePlayer((state) => state.playing);
  const loading = usePlayer((state) => state.loading);
  const volume = usePlayer((state) => state.volume);
  const muted = usePlayer((state) => state.muted);
  const repeat = usePlayer((state) => state.repeat);
  const shuffle = usePlayer((state) => state.shuffleOrder !== null);
  const toggleShuffle = usePlayer((state) => state.toggleShuffle);
  const error = usePlayer((state) => state.error);
  const toggle = usePlayer((state) => state.toggle);
  const next = usePlayer((state) => state.next);
  const previous = usePlayer((state) => state.previous);
  const seekMs = usePlayer((state) => state.seekMs);
  const setVolume = usePlayer((state) => state.setVolume);
  const toggleMute = usePlayer((state) => state.toggleMute);
  const setRepeat = usePlayer((state) => state.setRepeat);

  const openArtist = useApp((state) => state.openArtist);
  const sidePanel = useApp((state) => state.sidePanel);
  const setSidePanel = useApp((state) => state.setSidePanel);
  const openPanel = useApp((state) => state.openPanel);
  const setImmersive = useApp((state) => state.setImmersive);
  const immersive = useApp((state) => state.immersive);
  const appleTheme = useThemeStore((state) => state.themeId === "apple");

  const cycleRepeat = () => {
    setRepeat(repeat === "off" ? "all" : repeat === "all" ? "one" : "off");
  };

  return (
    <footer className="app-playerbar shrink-0 border-t border-line bg-elevated px-6 py-3">
      <div className="transport-layout">
        {/* Now playing */}
        <div className="flex min-w-0 items-center gap-3">
          {current ? (
            <>
              <TransportCover title={current.title} src={current.artworkUrl} />
              {/* One stable title slot; only the cover transitions between tracks. */}
              <div className="transport-credits min-w-0">
                <p className="truncate text-[13.5px] font-semibold tracking-[-0.2px] text-ink">{current.title}</p>
                <p className="min-w-0 truncate text-[12px] text-muted">
                  {current.artist ? (
                    <button
                      type="button"
                      onClick={() => void openArtist(current.artist)}
                      className="max-w-full truncate align-bottom transition-colors hover:text-ink hover:underline"
                      title={`Abrir ${current.artist}`}
                    >
                      {current.artist}
                    </button>
                  ) : (
                    "Artista desconocido"
                  )}
                  {!current.playable ? " · sin reproducción" : ""}
                </p>
                {appleTheme && current.album ? (
                  <p className="transport-album min-w-0 truncate">{current.album}</p>
                ) : null}
              </div>
              <FavoriteButton key={current.id} track={current} className="ml-1" />
              <PlaylistSongButton track={current} />
            </>
          ) : (
            <p className="text-[13px] text-faint">Elige una canción para empezar</p>
          )}
        </div>

        {/* Transport */}
        <div className="transport-main flex min-w-0 flex-col items-center gap-1">
          <div className="flex items-center gap-1">
            <IconButton label={shuffle ? "Desactivar reproducción aleatoria" : "Activar reproducción aleatoria"}
              active={shuffle} size="sm" disabled={!current} onClick={toggleShuffle}
              className={shuffle ? "bg-surface ring-1 ring-inset ring-line-strong" : "disabled:opacity-40"}>
              <Shuffle className="h-3.5 w-3.5" />
            </IconButton>
            <IconButton label="Anterior" onClick={previous} disabled={!current}>
              <SkipBack className="h-4 w-4" />
            </IconButton>
            <button
              type="button"
              onClick={toggle}
              disabled={!current || loading}
              aria-label={loading ? "Cargando" : playing ? "Pausar" : "Reproducir"}
              className={cn(
                "transport-play mx-1 flex h-10 w-10 items-center justify-center rounded-full transition-[background-color,transform]",
                "bg-accent text-on-accent hover:bg-accent-focus active:scale-[0.95] disabled:opacity-40",
              )}
            >
              {loading ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : playing ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
            </button>
            <IconButton label="Siguiente" onClick={next} disabled={!current}>
              <SkipForward className="h-4 w-4" />
            </IconButton>
            <IconButton
              label={
                repeat === "one"
                  ? "Repetir una: activo"
                  : repeat === "all"
                    ? "Repetir todo: activo"
                    : "Repetir: desactivado"
              }
              active={repeat !== "off"}
              onClick={cycleRepeat}
              size="sm"
            >
              {repeat === "one" ? <Repeat1 className="h-3.5 w-3.5" /> : <Repeat className="h-3.5 w-3.5" />}
            </IconButton>
          </div>

          <PlayerProgress current={current} playing={playing && !immersive} onSeek={seekMs} />
          {error ? (
            <p className="max-w-[52ch] truncate text-[11px] text-danger" role="status">
              {error}
            </p>
          ) : null}
        </div>

        {/* Output controls */}
        <div className="transport-output flex items-center justify-end gap-1">
          <IconButton
            label="Cola de reproducción"
            size="sm"
            active={sidePanel === "queue"}
            onClick={() => {
              const next = sidePanel === "queue" ? "lyrics" : "queue";
              setSidePanel(next);
              openPanel(next);
            }}
          >
            <ListMusic className="h-4 w-4" />
          </IconButton>
          <IconButton
            label="Letra de la canción"
            size="sm"
            active={sidePanel === "lyrics"}
            onClick={() => {
              setSidePanel("lyrics");
              openPanel("lyrics");
            }}
          >
            <Mic className="h-4 w-4" />
          </IconButton>
          <IconButton
            label="Acerca de esta canción"
            size="sm"
            active={sidePanel === "about"}
            onClick={() => {
              const next = sidePanel === "about" ? "lyrics" : "about";
              setSidePanel(next);
              openPanel(next);
            }}
          >
            <Info className="h-4 w-4" />
          </IconButton>
          <IconButton label={muted ? "Activar sonido" : "Silenciar"} size="sm" onClick={toggleMute}>
            {muted || volume === 0 ? (
              <VolumeX className="h-4 w-4" />
            ) : volume < 0.5 ? (
              <Volume1 className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </IconButton>
          <Slider
            label="Volumen"
            value={muted ? 0 : Math.round(volume * 100)}
            max={100}
            onChange={(value) => setVolume(value / 100)}
            format={(value) => `${value}%`}
            className="transport-volume w-[68px]"
          />
          <IconButton label="Abrir modo inmersivo" tooltip={!immersive} onClick={() => setImmersive(true)} disabled={!current}>
            <Maximize2 className="h-4 w-4" />
          </IconButton>
        </div>
      </div>
    </footer>
  );
}

/**
 * Position readout for the transport. It is the only part of the bar that
 * follows the clock, so the transport buttons, cover and volume slider stay
 * untouched sixty times a second.
 */
function PlayerProgress({
  current,
  playing,
  onSeek,
}: {
  current: Track | null;
  playing: boolean;
  onSeek: (ms: number) => void;
}) {
  const timeMs = usePlaybackTime();
  const durationMs = useDuration();
  const totalMs = durationMs || current?.durationMs || 0;
  return (
    <div className="flex w-full items-center gap-2">
      <span className="w-9 text-right text-[11px] text-faint tnum">{formatTime(timeMs)}</span>
      <WavyProgress
        valueMs={Math.min(timeMs, totalMs)}
        totalMs={totalMs}
        onSeek={onSeek}
        seed={current?.id}
        playing={playing}
        className="min-w-0 flex-1"
        disabled={!current?.playable}
      />
      <span className="w-9 text-[11px] text-faint tnum">{formatTime(totalMs)}</span>
    </div>
  );
}
