import type { Track } from "../../lib/types";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { Cover } from "../../components/ui/Cover";
import { hiResArtwork } from "../../lib/artwork";
import { Pause, Play } from "lucide-react";

/** Horizontal artwork shelf. Cards are 136px sleeves with title and artist below. */
export function MobileMediaRail({ tracks }: { tracks: Track[] }) {
  const current = usePlayer((state) => state.current);
  const playing = usePlayer((state) => state.playing);
  const openTrack = useApp((state) => state.openTrack);

  return (
    <ul className="m-rail" aria-label="Portadas">
      {tracks.map((track, index) => {
        const active = current?.id === track.id;
        const isPlaying = active && playing;
        return (
          <li key={`${track.id}:${index}`} className="m-rail-item">
            <button
              type="button"
              className="m-rail-card"
              onClick={() => void openTrack(track, tracks, index)}
              aria-label={isPlaying ? `Pausar ${track.title}` : `Reproducir ${track.title}`}
            >
              <span className="m-rail-art">
                <Cover title={track.title} artist={track.artist} src={hiResArtwork(track.artworkUrl, 320)} size={136} rounded="rounded-[12px]" />
                <span className="m-rail-glyph" data-active={active || undefined} aria-hidden="true">
                  {isPlaying ? <Pause size={16} className="fill-current" /> : <Play size={16} className="fill-current" />}
                </span>
              </span>
              <span className="m-rail-title">{track.title}</span>
              <span className="m-rail-sub">{track.artist || "Artista desconocido"}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
