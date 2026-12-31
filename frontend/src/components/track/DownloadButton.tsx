import { Check, Download, LoaderCircle, RefreshCw } from "lucide-react";
import type { Track } from "../../lib/types";
import { useApp } from "../../stores/appStore";
import { useDownloadStore } from "../../stores/downloadStore";
import { IconButton } from "../ui/IconButton";

interface DownloadButtonProps {
  track: Track;
  className?: string;
}

/** One compact download control used by desktop rows and the mobile list. */
export function DownloadButton({ track, className }: DownloadButtonProps) {
  const item = useDownloadStore((state) => state.items.find((row) => row.trackId === track.id));
  const downloadTrack = useDownloadStore((state) => state.downloadTrack);
  const retry = useDownloadStore((state) => state.retry);
  const lowSpace = useDownloadStore((state) => state.lowSpace);
  const notify = useApp((state) => state.notify);
  const warnLowSpace = () => {
    if (lowSpace) {
      notify("info", "Queda poco espacio en la carpeta de descargas. La descarga puede fallar si no hay espacio suficiente.");
    }
  };

  if (track.provider !== "ytmusic") return null;
  const status = item?.status ?? track.downloadStatus ?? "";
  const downloaded = item?.downloaded ?? track.downloaded ?? false;

  if (downloaded || status === "completed") {
    return (
      <span
        className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-accent ${className ?? ""}`}
        aria-label={`${track.title} disponible sin conexión`}
        title="Disponible sin conexión"
      >
        <Check size={16} aria-hidden="true" />
      </span>
    );
  }
  if (status === "queued" || status === "downloading" || status === "paused") {
    return (
      <span
        className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-muted ${className ?? ""}`}
        aria-label={
          status === "queued"
            ? `Descarga de ${track.title} en cola`
            : status === "paused"
              ? `Descarga de ${track.title} pausada`
              : `Descargando ${track.title}`
        }
        title={status === "queued" ? "En cola" : status === "paused" ? "Pausada" : "Descargando"}
      >
        <LoaderCircle size={16} className={status === "downloading" ? "animate-spin" : undefined} aria-hidden="true" />
      </span>
    );
  }
  if (status === "failed" || status === "missing") {
    return (
      <IconButton
        label={`Reintentar descarga de ${track.title}`}
        size="sm"
        className={className}
        onClick={() => {
          warnLowSpace();
          void retry(track.id);
        }}
      >
        <RefreshCw size={15} aria-hidden="true" />
      </IconButton>
    );
  }
  return (
    <IconButton
      label={`Descargar ${track.title} para escuchar sin conexión`}
      size="sm"
      className={className}
      disabled={!track.playable || track.unavailable}
      onClick={() => {
        warnLowSpace();
        void downloadTrack(track.id);
      }}
    >
      <Download size={15} aria-hidden="true" />
    </IconButton>
  );
}
