import { memo, useMemo } from "react";
import { api } from "../../lib/api";
import type { Track } from "../../lib/types";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { TrackRow } from "./TrackRow";

interface TrackListProps {
  tracks: Track[];
  onAdd?: (track: Track) => void;
  onExternal?: (track: Track) => void;
}

/** The list and offscreen rows stay still when the transport changes state. */
export function TrackList({ tracks, onAdd, onExternal }: TrackListProps) {
  const ids = useMemo(() => tracks.map((track) => track.id).join("|"), [tracks]);

  return (
    <ol className="record-tracks space-y-0.5" aria-label="Canciones" data-ids={ids}
      data-long-list={tracks.length > 20 || undefined}>
      {tracks.map((track, index) => (
        <WiredTrackRow key={`${track.id}-${index}`} track={track} index={index}
          tracks={tracks} onAdd={onAdd} onExternal={onExternal} />
      ))}
    </ol>
  );
}

const WiredTrackRow = memo(function WiredTrackRow({ track, index, tracks, onAdd, onExternal }:
  TrackListProps & { track: Track; index: number }) {
  const phase = usePlayer((state) => state.current?.id !== track.id ? "idle"
    : state.loading ? "loading" : state.playing ? "playing" : "paused");
  const toggle = usePlayer((state) => state.toggle);
  const toggleFavorite = useApp((state) => state.toggleFavorite);
  const openTrack = useApp((state) => state.openTrack);

  return (
    <TrackRow track={track} index={index} queueAction
      active={phase !== "idle"} playing={phase === "playing"} loading={phase === "loading"}
      onPlay={() => {
        if (track.unavailable || phase === "loading") return;
        if (phase !== "idle") toggle();
        else void openTrack(track, tracks, index);
      }}
      onFavorite={() => void toggleFavorite(track)}
      onAdd={onAdd ? () => onAdd(track) : undefined}
      onExternal={onExternal ? () => onExternal(track) : track.externalUrl
        ? () => void api.openExternal(track.externalUrl).catch(() => undefined) : undefined}
    />
  );
});
