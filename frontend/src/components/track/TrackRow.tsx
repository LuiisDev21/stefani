import { PlaylistSongButton, playlistContext } from "./PlaylistSongButton";
import { ExternalLink, LoaderCircle, Pause, Play } from "lucide-react";
import { cn } from "../../lib/cn";
import { formatTime } from "../../lib/format";
import type { Track } from "../../lib/types";
import { FavoriteButton } from "./FavoriteButton";
import { DownloadButton } from "./DownloadButton";
import { QueueAddButton } from "./QueueAddButton";
import { Cover } from "../ui/Cover";
import { IconButton } from "../ui/IconButton";

interface TrackRowProps {
  track: Track;
  index: number;
  total?: number;
  active: boolean;
  playing: boolean;
  loading?: boolean;
  onPlay: () => void;
  onAdd?: () => void;
  queueAction?: boolean;
  onExternal?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
}

/**
 * One track row. Compact by design: the library is a list to scan, not a grid of
 * cards. The play affordance replaces the index on hover/focus so the row keeps a
 * single focal point.
 */
export function TrackRow({
  track,
  index,
  total,
  active,
  playing,
  loading,
  onPlay,
  onAdd,
  queueAction,
  onExternal,
  onFocus,
  onBlur,
}: TrackRowProps) {
  const unavailable = track.unavailable;
  return (
    <li {...(onAdd && track.id ? playlistContext(onAdd) : {})}
      aria-setsize={total}
      aria-posinset={total ? index + 1 : undefined}
      onFocus={onFocus}
      onBlur={onBlur}
      className={cn(
        "stage-track-row group grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 rounded-[7px] px-2 py-2",
        "transition-colors hover:bg-surface/50 focus-within:bg-surface/50",
        active && "bg-surface",
        unavailable && "hover:bg-transparent",
      )}
    >
      <button
        type="button"
        onClick={onPlay}
        disabled={unavailable || loading}
        aria-label={
          unavailable ? `${track.title} no esta disponible` : loading ? `Cargando ${track.title}` : active && playing ? `Pausar ${track.title}` : `Reproducir ${track.title}`
        }
        className="relative flex h-7 w-7 items-center justify-center rounded text-[11px] text-faint tnum"
      >
        <span className={cn(!unavailable && "group-hover:opacity-0 group-focus-within:opacity-0", !unavailable && active && "opacity-0")}>
          {index + 1}
        </span>
        <span
          className={cn(
            "absolute inset-0 flex items-center justify-center opacity-0",
            "group-hover:opacity-100 group-focus-within:opacity-100",
            active && "opacity-100",
            unavailable && "hidden",
          )}
        >
          {loading ? (
            <LoaderCircle className="h-3.5 w-3.5 animate-spin text-ink" />
          ) : active && playing ? (
            <Pause className="h-3.5 w-3.5 fill-current text-accent" />
          ) : (
            <Play className="h-3.5 w-3.5 fill-current text-ink" />
          )}
        </span>
      </button>

      <button
        type="button"
        onClick={onPlay}
        disabled={unavailable}
        className="grid min-w-0 grid-cols-[40px_minmax(0,1fr)] items-center gap-3 text-left"
      >
        <Cover title={track.title} src={track.artworkUrl} size={40} />
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className={cn("truncate text-[14px] leading-snug text-ink", active && "font-semibold")}>
              {track.title}
            </span>
            {unavailable ? (
              <span className="shrink-0 rounded-[3px] border border-line px-1.5 py-[1px] text-[11px] text-muted">
                no disponible
              </span>
            ) : !track.playable ? (
              <span className="shrink-0 rounded-[3px] border border-line px-1.5 py-[1px] text-[11px] text-muted">
                catálogo
              </span>
            ) : null}
          </span>
          <span className="mt-[1px] block truncate text-[12.5px] text-muted">
            {track.artist || "Artista desconocido"}
            {track.album && <span className="stage-row-artist-album"> · {track.album}</span>}
          </span>
        </span>
      </button>

      <span className="stage-row-album truncate text-[12.5px] text-muted" title={track.album}>{track.album}</span>
      <div className="flex items-center gap-0.5">
        <span className="mr-1 w-9 text-right text-[12px] text-muted tnum">
          {track.durationMs > 0 ? formatTime(track.durationMs) : "-"}
        </span>
        {queueAction ? <QueueAddButton track={track} /> : null}
        <DownloadButton track={track} />
        {onAdd && track.id && <PlaylistSongButton track={track} onOpen={onAdd} className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100" />}
        {onExternal && track.externalUrl ? (
          <IconButton label="Abrir en la app oficial" size="sm" onClick={onExternal} className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
            <ExternalLink className="h-3.5 w-3.5" />
          </IconButton>
        ) : null}
        <FavoriteButton track={track} />
      </div>
    </li>
  );
}
