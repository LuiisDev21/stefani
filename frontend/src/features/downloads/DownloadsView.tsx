import { useState } from "react";
import { ArrowLeft, Check, Download, RefreshCw, Trash2, X } from "lucide-react";
import { api } from "../../lib/api";
import { haptic } from "../../lib/haptics";
import { useDownloadStore } from "../../stores/downloadStore";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { Button } from "../../components/ui/Button";
import { Cover } from "../../components/ui/Cover";
import { EmptyState } from "../../components/ui/EmptyState";
import type { Download as DownloadItem } from "../../lib/types";

const statusLabel: Record<string, string> = {
  queued: "En cola",
  downloading: "Descargando",
  paused: "Pausada",
  failed: "Fallida",
  completed: "Disponible sin conexión",
  missing: "Archivo no disponible",
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  if (bytes >= 1 << 30) return `${(bytes / (1 << 30)).toFixed(1)} GB`;
  if (bytes >= 1 << 20) return `${(bytes / (1 << 20)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

interface DownloadsViewProps {
  mobile?: boolean;
  onBack?: () => void;
}

export function DownloadsView({ mobile = false, onBack }: DownloadsViewProps) {
  const items = useDownloadStore((state) => state.items);
  const totalBytes = useDownloadStore((state) => state.totalBytes);
  const freeBytes = useDownloadStore((state) => state.freeBytes);
  const lowSpace = useDownloadStore((state) => state.lowSpace);
  const folder = useDownloadStore((state) => state.folder);
  const lastBatch = useDownloadStore((state) => state.lastBatch);
  const error = useDownloadStore((state) => state.error);
  const cancel = useDownloadStore((state) => state.cancel);
  const retry = useDownloadStore((state) => state.retry);
  const remove = useDownloadStore((state) => state.remove);
  const clearError = useDownloadStore((state) => state.clearError);
  const openTrack = useApp((state) => state.openTrack);
  const library = useApp((state) => state.library);
  const current = usePlayer((state) => state.current);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const batchItems = lastBatch ? items.filter((item) => item.batchId === lastBatch.batchId) : [];
  const batchCompleted = batchItems.filter((item) => item.status === "completed").length;
  const batchTotalBytes = batchItems.reduce(
    (sum, item) => sum + (item.totalBytes > 0 ? item.totalBytes : item.sizeBytes),
    0,
  );
  const batchDoneBytes = batchItems.reduce(
    (sum, item) => sum + (item.status === "completed" ? item.sizeBytes || item.totalBytes : item.progressBytes),
    0,
  );
  const batchPercent = lastBatch
    ? batchTotalBytes > 0
      ? Math.min(100, Math.round((batchDoneBytes / batchTotalBytes) * 100))
      : lastBatch.queued > 0
        ? Math.min(100, Math.round((batchCompleted / lastBatch.queued) * 100))
        : 100
    : 0;

  const play = async (item: DownloadItem) => {
    let track = library.find((row) => row.id === item.trackId);
    if (!track) {
      try {
        track = await api.track(item.trackId);
      } catch {
        return;
      }
    }
    if (track) void openTrack(track, [track]);
  };

  return (
    <section aria-label="Descargas" aria-live="polite" className={`downloads-view ${mobile ? "m-downloads" : "stage-content pb-20"}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {onBack ? (
            <Button size="sm" variant="ghost" icon={<ArrowLeft size={15} />} onClick={onBack}>
              Volver
            </Button>
          ) : null}
          <div>
            <h2 className="text-[20px] font-semibold text-ink">Descargas</h2>
            <p className="text-[12.5px] text-muted">
              {items.length} {items.length === 1 ? "descarga" : "descargas"} · {formatBytes(totalBytes)} ocupados
              {freeBytes > 0 ? ` · ${formatBytes(freeBytes)} libres` : ""}
            </p>
          </div>
        </div>
        {folder ? <p className="max-w-full truncate text-[11.5px] text-faint" title={folder}>{folder}</p> : null}
      </div>

      {lastBatch ? (
        <div
          className="mb-4 rounded-[8px] border border-line bg-surface px-3 py-2.5"
          role="status"
          aria-label={`Resumen del lote ${lastBatch.title}`}
        >
          <p className="text-[12.5px] text-body">
            Lote &ldquo;{lastBatch.title}&rdquo;: {batchCompleted}{" "}
            {batchCompleted === 1 ? "completada" : "completadas"} · {lastBatch.skipped}{" "}
            {lastBatch.skipped === 1 ? "omitida" : "omitidas"} · {lastBatch.failed}{" "}
            {lastBatch.failed === 1 ? "fallida" : "fallidas"} · {lastBatch.queued} en cola
          </p>
          <div className="mt-2 flex items-center gap-2">
            <div
              className="h-1 flex-1 overflow-hidden rounded-full bg-card"
              role="progressbar"
              aria-label={`Progreso total del lote ${lastBatch.title}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={batchPercent}
            >
              <div className="h-full bg-accent transition-[width]" style={{ width: `${batchPercent}%` }} />
            </div>
            <span className="text-[11px] text-faint">{batchPercent} %</span>
          </div>
        </div>
      ) : null}
      {lowSpace ? (
        <p className="mb-4 rounded-[8px] border border-line bg-surface px-3 py-2 text-[12.5px] text-body" role="status">
          Queda poco espacio en la carpeta de descargas. Libera espacio antes de descargar más canciones.
        </p>
      ) : null}
      {error ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-[8px] border border-danger/40 px-3 py-2 text-[12.5px] text-danger" role="alert">
          <span>{error}</span>
          <button type="button" className="underline" onClick={clearError}>Cerrar</button>
        </div>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          icon={<Download size={22} />}
          title="Todavía no descargaste canciones"
          description="Busca una canción disponible en línea y pulsa el botón de descarga para escucharla sin conexión."
        />
      ) : (
        <ul className="space-y-1" data-long-list={items.length > 20 || undefined}>
          {items.map((item) => {
            const percent = item.totalBytes > 0 ? Math.min(100, Math.round((item.progressBytes / item.totalBytes) * 100)) : 0;
            const active = item.status === "queued" || item.status === "downloading" || item.status === "paused";
            return (
              <li key={item.trackId} className="flex items-center gap-3 rounded-[8px] border border-line bg-card px-3 py-2.5">
                <Cover title={item.title} artist={item.artist} src={item.artworkUrl} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium text-ink">{item.title}</p>
                  <p className="truncate text-[12px] text-muted">{item.artist || "Artista desconocido"}</p>
                  <p className="mt-0.5 text-[11.5px] text-faint">
                    {statusLabel[item.status] ?? item.status}
                    {item.status === "downloading" && item.totalBytes > 0 ? ` · ${percent} %` : ""}
                    {item.status === "completed" ? ` · ${formatBytes(item.sizeBytes)}` : ""}
                    {item.error ? ` · ${item.error}` : ""}
                  </p>
                  {item.status === "downloading" && item.totalBytes > 0 ? (
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface" aria-hidden="true">
                      <div className="h-full bg-accent transition-[width]" style={{ width: `${percent}%` }} />
                    </div>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {item.status === "completed" ? (
                    <Button size="sm" variant="subtle" icon={<Check size={14} />} onClick={() => play(item)}>
                      Reproducir
                    </Button>
                  ) : null}
                  {active ? (
                    <Button size="sm" variant="ghost" icon={<X size={14} />} onClick={() => void cancel(item.trackId)}>
                      Cancelar
                    </Button>
                  ) : null}
                  {item.status === "failed" || item.status === "missing" ? (
                    <Button size="sm" variant="subtle" icon={<RefreshCw size={14} />} onClick={() => void retry(item.trackId)}>
                      Reintentar
                    </Button>
                  ) : null}
                  {item.status === "completed" || item.status === "missing" || item.status === "failed" ? (
                    confirmId === item.trackId ? (
                      <span className="flex items-center gap-1">
                        <Button size="sm" variant="danger" onClick={() => { haptic("warning"); setConfirmId(null); void remove(item.trackId); }}>
                          Confirmar
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                          No
                        </Button>
                      </span>
                    ) : (
                      <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => setConfirmId(item.trackId)}>
                        Eliminar
                      </Button>
                    )
                  ) : null}
                </div>
                {current?.id === item.trackId ? <span className="sr-only">Sonando ahora</span> : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
