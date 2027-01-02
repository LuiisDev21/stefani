import { memo, useMemo, useState } from "react";
import { api } from "../../lib/api";
import type { Track } from "../../lib/types";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { useWindowedList } from "../../lib/useWindowedList";
import { TrackRow } from "./TrackRow";

interface TrackListProps {
  tracks: Track[];
  onAdd?: (track: Track) => void;
  onExternal?: (track: Track) => void;
}

const ROW_HEIGHT = 58;

/** The list and offscreen rows stay still when the transport changes state. */
export function TrackList({ tracks, onAdd, onExternal }: TrackListProps) {
  const ids = useMemo(() => tracks.map((track) => track.id).join("|"), [tracks]);
  const [focused, setFocused] = useState<number | null>(null);
  const list = useWindowedList({ count: tracks.length, rowHeight: ROW_HEIGHT });

  return (
    <ol
      ref={(node) => {
        list.containerRef.current = node;
      }}
      className="record-tracks space-y-0.5"
      aria-label="Canciones"
      data-ids={ids}
      data-long-list={tracks.length > 20 || undefined}
      data-windowed={list.windowed || undefined}
    >
      {list.topSpacer > 0 && (
        <li data-window-spacer aria-hidden="true" style={{ height: list.topSpacer }} />
      )}
      {tracks.slice(list.start, list.end).map((track, offset) => {
        const index = list.start + offset;
        return (
          <WiredTrackRow
            key={`${track.id}-${index}`}
            track={track}
            index={index}
            total={tracks.length}
            tracks={tracks}
            onAdd={onAdd}
            onExternal={onExternal}
            onFocus={() => {
              setFocused(index);
              list.pin(index);
            }}
            onBlur={() => {
              setFocused(null);
              list.pin(null);
            }}
            focused={focused === index}
          />
        );
      })}
      {list.bottomSpacer > 0 && (
        <li data-window-spacer aria-hidden="true" style={{ height: list.bottomSpacer }} />
      )}
    </ol>
  );
}

const WiredTrackRow = memo(function WiredTrackRow({
  track,
  index,
  total,
  tracks,
  onAdd,
  onExternal,
  onFocus,
  onBlur,
}: TrackListProps & {
  track: Track;
  index: number;
  total: number;
  focused: boolean;
  onFocus: () => void;
  onBlur: () => void;
}) {
  const phase = usePlayer((state) => state.current?.id !== track.id ? "idle"
    : state.loading ? "loading" : state.playing ? "playing" : "paused");
  const toggle = usePlayer((state) => state.toggle);
  const openPicker = useApp((state) => state.openPicker);
  const openTrack = useApp((state) => state.openTrack);

  return (
    <TrackRow track={track} index={index} total={total} queueAction
      onFocus={onFocus} onBlur={onBlur}
      active={phase !== "idle"} playing={phase === "playing"} loading={phase === "loading"}
      onPlay={() => {
        if (track.unavailable || phase === "loading") return;
        if (phase !== "idle") toggle();
        else void openTrack(track, tracks, index);
      }}
      onAdd={() => (onAdd ?? openPicker)(track)}
      onExternal={onExternal ? () => onExternal(track) : track.externalUrl
        ? () => void api.openExternal(track.externalUrl).catch(() => undefined) : undefined}
    />
  );
});
