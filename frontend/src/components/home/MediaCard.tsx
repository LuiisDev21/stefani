import { PlaylistSongButton, playlistContext } from "../track/PlaylistSongButton";
import { useApp } from "../../stores/appStore";
import { Play } from "lucide-react";
import type { Track } from "../../lib/types";
import { hiResArtwork } from "../../lib/artwork";
import { cn } from "../../lib/cn";

interface MediaCardProps {
  track: Track;
  onPlay: () => void;
  className?: string;
}

/**
 * Cover-first card for a shelf of songs. The artwork is the content, so the
 * play control only appears on hover or focus; the labels stay below it in the
 * same two-line rhythm as a record sleeve.
 */
export function MediaCard({ track, onPlay, className }: MediaCardProps) {
  const openPicker = useApp((state) => state.openPicker);
  const initials = track.title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="group relative" {...playlistContext(() => openPicker(track))}>
    <button type="button" onClick={onPlay} className={cn("w-full text-left", className)}>
      <div className="stage-media-cover relative aspect-square w-full overflow-hidden rounded-[10px] bg-card">
        {track.artworkUrl ? (
          <img src={hiResArtwork(track.artworkUrl, 320)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" draggable={false} />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <span className="text-[28px] font-semibold tracking-[-0.02em] text-ash">{initials}</span>
          </div>
        )}
        <span
          aria-hidden="true"
          className="media-play-veil absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
        >
          <span className="media-play-disc flex h-10 w-10 items-center justify-center rounded-full bg-accent text-on-accent">
            <Play className="ml-0.5 h-4 w-4 fill-current" />
          </span>
        </span>
      </div>
      <p className="mt-3 truncate text-[14px] font-medium leading-[1.4] text-ink">{track.title}</p>
      <p className="truncate text-[12.5px] leading-[1.4] text-muted">{track.artist || "Artista desconocido"}</p>
    </button>
    <PlaylistSongButton track={track} className="media-playlist-action absolute right-1 top-1 bg-card/90 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100" />
    </div>
  );
}
