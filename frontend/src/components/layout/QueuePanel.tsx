import { PlaylistSongButton, playlistContext } from "../track/PlaylistSongButton";
import { ArrowDown, ArrowUp, ListMusic, Mic, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { formatTime } from "../../lib/format";
import { updateQueuePrefs, useQueuePrefs } from "../../lib/queuePrefs";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { Cover } from "../ui/Cover";
import { Switch } from "../ui/Switch";
import { SidePanel } from "./SidePanel";
import { SidePanelHeading } from "./SidePanelHeading";

/**
 * The right panel showing what plays next. Rows jump straight to a song, and
 * the mic returns to the lyrics of whatever is sounding.
 */
export function QueuePanel() {
  const queue = usePlayer((state) => state.queue);
  const index = usePlayer((state) => state.index);
  const current = usePlayer((state) => state.current);
  const openTrack = useApp((state) => state.openTrack);
  const openPicker = useApp((state) => state.openPicker);
  const setSidePanel = useApp((state) => state.setSidePanel);
  const closePanel = useApp((state) => state.closePanel);
  const prefs = useQueuePrefs();

  const moveUpcoming = usePlayer((state) => state.moveUpcoming);
  const list = useRef<HTMLUListElement>(null);
  const before = useRef<Map<string, number> | null>(null);
  const occurrences = new Map<string, number>();
  const upcoming = queue.slice(index + 1).map((track) => {
    const occurrence = occurrences.get(track.id) ?? 0;
    occurrences.set(track.id, occurrence + 1);
    return { track, key: JSON.stringify([track.id, occurrence]) };
  });

  useEffect(() => {
    const previous = before.current;
    before.current = null;
    if (!previous) return;
    for (const row of list.current?.querySelectorAll<HTMLElement>("[data-queue-key]") ?? []) {
      const top = previous.get(row.dataset.queueKey ?? "");
      if (top === undefined) continue;
      const dy = top - row.getBoundingClientRect().top;
      if (dy) row.animate?.([{ transform: `translateY(${dy}px)` }, { transform: "none" }],
        { duration: 180, easing: "cubic-bezier(.2,.7,.2,1)" });
    }
  }, [queue]);

  const move = (from: number, to: number) => {
    if (to <= index || to >= queue.length) return;
    if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      before.current = new Map(Array.from(list.current?.querySelectorAll<HTMLElement>("[data-queue-key]") ?? [], (row) =>
        [row.dataset.queueKey ?? "", row.getBoundingClientRect().top]));
    }
    if (!moveUpcoming(from, to)) before.current = null;
  };

  return (
    <SidePanel className="queue-panel" label="Cola" resizeLabel="Cambiar el ancho del panel de la cola">
      <SidePanelHeading title="Cola" icon={<ListMusic size={16} />} action={
        <button
          type="button"
          onClick={() => {
            setSidePanel("lyrics");
            if (window.matchMedia?.("(max-width: 1023px)").matches) closePanel();
          }}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink"
          aria-label="Volver a la letra"
          title="Volver a la letra"
        >
          <Mic size={15} strokeWidth={2} className="hidden lg:block" />
          <X size={15} strokeWidth={2} className="lg:hidden" />
        </button>
      } />

      <div className="stage-panel-inset border-b border-line-soft pb-2 pt-2">
        <div className="py-1">
          <Switch
            checked={prefs.autoplay}
            onChange={(autoplay) => updateQueuePrefs({ autoplay })}
            label="Reproducción automática"
            description="Añade canciones similares cuando la cola termina."
          />
        </div>
      </div>

      <div className="stage-panel-body scroll-area min-h-0 flex-1 pb-8">
        {current ? (
          <>
            <p className="mt-2 text-[11px] text-muted">Sonando ahora</p>
            <div className="stage-queue-current mt-2 flex items-center gap-3" {...playlistContext(() => openPicker(current))}>
              <Cover title={current.title} src={current.artworkUrl} size={40} rounded="rounded-[6px]" />
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold leading-snug text-ink">{current.title}</p>
                <p className="truncate text-[12px] text-muted">{current.artist || "Artista desconocido"}</p>
              </div>
              <PlaylistSongButton track={current} className="ml-auto shrink-0" />
            </div>

            <p className="mt-6 text-[11px] text-muted">A continuación</p>
            {upcoming.length === 0 ? (
              <p className="mt-2 text-[13px] text-muted">No hay más canciones en la cola.</p>
            ) : (
              <ul ref={list} className="mt-2 space-y-0.5" data-long-list={upcoming.length > 20 || undefined}>
                {upcoming.map(({ track, key }, offset) => (
                  <li key={key} {...playlistContext(() => openPicker(track))} data-queue-key={key} className="group flex items-center rounded-lg hover:bg-surface focus-within:bg-surface">
                    <button
                      type="button"
                      onClick={() => void openTrack(track, queue, index + offset + 1)}
                      disabled={track.unavailable}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-[8px] px-1.5 py-1.5 text-left disabled:opacity-45"
                      title={`Reproducir ${track.title}`}
                    >
                      <Cover title={track.title} src={track.artworkUrl} size={38} rounded="rounded-[5px]" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] leading-snug text-ink">{track.title}</p>
                        <p className="truncate text-[12px] text-muted">{track.artist || "Artista desconocido"}</p>
                      </div>
                      {track.durationMs > 0 ? (
                        <span className="text-[12px] text-muted tnum">{formatTime(track.durationMs)}</span>
                      ) : null}
                    </button>
                    <PlaylistSongButton track={track} className="shrink-0 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100" />
                    <div className="queue-order flex shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                      <button type="button" aria-label={`Subir ${track.title}`} aria-disabled={offset === 0}
                        onClick={() => move(index + offset + 1, index + offset)}
                        className="grid h-7 w-7 place-items-center rounded text-muted hover:text-ink aria-disabled:opacity-35">
                        <ArrowUp size={13} />
                      </button>
                      <button type="button" aria-label={`Bajar ${track.title}`} aria-disabled={offset === upcoming.length - 1}
                        onClick={() => move(index + offset + 1, index + offset + 2)}
                        className="grid h-7 w-7 place-items-center rounded text-muted hover:text-ink aria-disabled:opacity-35">
                        <ArrowDown size={13} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="mt-2 text-[13px] text-muted">Reproduce una canción para ver la cola.</p>
        )}
      </div>
    </SidePanel>
  );
}
