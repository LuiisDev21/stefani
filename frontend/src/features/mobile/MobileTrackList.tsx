import { Pause, Play, Plus } from "lucide-react";
import type { Track } from "../../lib/types";
import { cn } from "../../lib/cn";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { Cover } from "../../components/ui/Cover";
import { hiResArtwork } from "../../lib/artwork";
import { DownloadButton } from "../../components/track/DownloadButton";
import { useWindowedList } from "../../lib/useWindowedList";

interface MobileTrackListProps {
  tracks: Track[];
  /** Optional override for the trailing add action; defaults to the playlist picker. */
  onAdd?: (track: Track) => void;
  className?: string;
}

const MOBILE_ROW_HEIGHT = 64;

/**
 * Thumb-first track list. The whole left block plays or pauses; the trailing
 * button adds the track to a playlist. Every target is at least 48px tall.
 */
export function MobileTrackList({ tracks, onAdd, className }: MobileTrackListProps) {
  const current = usePlayer((state) => state.current);
  const playing = usePlayer((state) => state.playing);
  const toggle = usePlayer((state) => state.toggle);
  const openTrack = useApp((state) => state.openTrack);
  const openPicker = useApp((state) => state.openPicker);
  const list = useWindowedList({ count: tracks.length, rowHeight: MOBILE_ROW_HEIGHT });

  return (
    <ul
      ref={(node) => {
        list.containerRef.current = node;
      }}
      className={cn("m-track-list", className)}
      aria-label="Canciones"
      data-windowed={list.windowed || undefined}
    >
      {list.topSpacer > 0 && (
        <li data-window-spacer aria-hidden="true" style={{ height: list.topSpacer }} />
      )}
      {tracks.slice(list.start, list.end).map((track, offset) => {
        const index = list.start + offset;
        const active = current?.id === track.id;
        const isPlaying = active && playing;
        const disabled = track.unavailable;
        return (
          <li
            key={`${track.id}:${index}`}
            className="m-track"
            data-active={active || undefined}
            aria-setsize={tracks.length}
            aria-posinset={index + 1}
            onFocus={() => list.pin(index)}
            onBlur={() => list.pin(null)}
          >
            <button
              type="button"
              className="m-track-main"
              disabled={disabled}
              onClick={() => {
                if (disabled) return;
                if (active) toggle();
                else void openTrack(track, tracks, index);
              }}
              aria-label={
                disabled
                  ? `${track.title} no está disponible`
                  : isPlaying
                    ? `Pausar ${track.title}`
                    : `Reproducir ${track.title}`
              }
            >
              <span className="m-track-art">
                <Cover title={track.title} artist={track.artist} src={hiResArtwork(track.artworkUrl, 160)} size={48} rounded="rounded-[8px]" />
                <span className="m-track-glyph" data-active={active || undefined} aria-hidden="true">
                  {isPlaying ? <Pause size={15} className="fill-current" /> : <Play size={15} className="fill-current" />}
                </span>
              </span>
              <span className="m-track-text">
                <span className="m-track-title">{track.title}</span>
                <span className="m-track-sub">
                  {track.artist || "Artista desconocido"}
                  {disabled ? " · no disponible" : ""}
                </span>
              </span>
            </button>
            <DownloadButton track={track} className="m-track-download" />
            <button
              type="button"
              className="m-icon-btn m-track-add"
              aria-label={`Añadir ${track.title} a una lista`}
              title="Añadir a una lista"
              onClick={() => (onAdd ?? openPicker)(track)}
              disabled={disabled}
            >
              <Plus size={19} aria-hidden="true" />
            </button>
          </li>
        );
      })}
      {list.bottomSpacer > 0 && (
        <li data-window-spacer aria-hidden="true" style={{ height: list.bottomSpacer }} />
      )}
    </ul>
  );
}
