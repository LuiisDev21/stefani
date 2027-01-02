import { ListMusic, Mic } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { Cover } from "../../components/ui/Cover";
import { hiResArtwork } from "../../lib/artwork";
import { formatTime } from "../../lib/format";
import { MobileListRow } from "../../components/mobile/MobileListRow";

/** Compact queue used by the two-pane library layout on medium/expanded windows. */
export function MobileQueuePane() {
  const queue = usePlayer((state) => state.queue);
  const index = usePlayer((state) => state.index);
  const current = usePlayer((state) => state.current);
  const openTrack = useApp((state) => state.openTrack);
  const setSidePanel = useApp((state) => state.setSidePanel);
  const openPanel = useApp((state) => state.openPanel);
  const upcoming = queue.slice(index + 1);

  return (
    <section className="m-queue-pane" aria-label="Cola actual">
      <header className="m-queue-pane-head">
        <span>
          <ListMusic size={16} aria-hidden="true" />
          <h2>Cola</h2>
        </span>
        <button
          type="button"
          className="m-icon-btn"
          aria-label="Abrir letra"
          onClick={() => {
            setSidePanel("lyrics");
            openPanel("lyrics");
          }}
        >
          <Mic size={17} aria-hidden="true" />
        </button>
      </header>
      {current ? (
        <div className="m-queue-pane-now">
          <span className="m-queue-pane-label">Sonando ahora</span>
          <div className="m-queue-pane-current">
            <Cover title={current.title} src={hiResArtwork(current.artworkUrl, 128)} size={44} rounded="rounded-[8px]" bordered={false} />
            <span className="m-queue-pane-text">
              <strong>{current.title}</strong>
              <small>{current.artist || "Artista desconocido"}</small>
            </span>
          </div>
        </div>
      ) : null}
      {upcoming.length === 0 ? (
        <p className="m-queue-pane-empty">
          {current ? "No hay más canciones en la cola." : "Reproduce una canción para ver la cola."}
        </p>
      ) : (
        <div className="m-queue-pane-list" data-long-list={upcoming.length > 20 || undefined}>
          <span className="m-queue-pane-label">A continuación</span>
          {upcoming.map((track, offset) => (
            <MobileListRow
              key={`${track.id}:${offset}`}
              title={track.title}
              subtitle={track.artist || "Artista desconocido"}
              leading={<Cover title={track.title} src={hiResArtwork(track.artworkUrl, 128)} size={40} rounded="rounded-[7px]" bordered={false} />}
              trailing={track.durationMs > 0 ? <span className="m-row-duration">{formatTime(track.durationMs)}</span> : undefined}
              onClick={() => void openTrack(track, queue, index + offset + 1)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
