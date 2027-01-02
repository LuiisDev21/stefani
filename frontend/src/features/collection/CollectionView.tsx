import { Download, LoaderCircle, Shuffle } from "lucide-react";
import { useState } from "react";
import { useApp } from "../../stores/appStore";
import { useDownloadStore } from "../../stores/downloadStore";
import { CollectionHeader } from "../../components/layout/CollectionHeader";
import { EmptyState } from "../../components/ui/EmptyState";
import { Button } from "../../components/ui/Button";
import { ShelfRow } from "../../components/home/ShelfRow";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { TrackList } from "../../components/track/TrackList";
import { isLadyGagaProfile } from "./artistSpotlight";

/**
 * One page of the catalogue: an album, a playlist or an artist. Albums and
 * lists show their songs; an artist shows its popular songs and the rows of
 * records and playlists that lead further in.
 */
export function CollectionView() {
  const collection = useApp((state) => state.collection);
  const loading = useApp((state) => state.collectionLoading);
  const openTrack = useApp((state) => state.openTrack);
  const openCollection = useApp((state) => state.openCollection);
  const back = useApp((state) => state.back);
  const notify = useApp((state) => state.notify);
  const downloadTracks = useDownloadStore((state) => state.downloadTracks);
  const lowSpace = useDownloadStore((state) => state.lowSpace);
  const [downloading, setDownloading] = useState(false);

  if (loading) {
    return (
      <div className="stage-content pt-6 pb-20" aria-busy="true">
        <div className="flex items-end gap-5 motion-safe:animate-pulse" role="status" aria-label="Cargando colección">
          <div className="aspect-square w-[min(29%,168px)] shrink-0 rounded-[10px] bg-surface" />
          <div className="min-w-0 flex-1 space-y-3 pb-2">
            <div className="h-3 w-16 rounded bg-surface" />
            <div className="h-7 w-full max-w-64 rounded bg-surface" />
            <div className="h-3 w-3/5 max-w-44 rounded bg-surface" />
          </div>
        </div>
      </div>
    );
  }

  if (!collection) {
    return (
      <div className="stage-content pt-6 pb-20">
        <EmptyState
          title="No se pudo abrir"
          description="No encontramos esta colección o no está disponible en tu región. Puedes volver e intentar con otra."
          actions={
            <Button size="sm" variant="subtle" onClick={back}>
              Volver
            </Button>
          }
        />
      </div>
    );
  }

  const playAll = (shuffle: boolean) => {
    if (collection.tracks.length === 0) return;
    const queue = shuffle
      ? [...collection.tracks].sort(() => Math.random() - 0.5)
      : collection.tracks;
    void openTrack(queue[0], queue);
  };

  const downloadCollection = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      if (lowSpace) {
        notify("info", "Queda poco espacio en la carpeta de descargas. El lote puede fallar si no hay espacio suficiente.");
      }
      const result = await downloadTracks(collection.tracks.map((track) => track.id), collection.title);
      if (!result) {
        notify("error", useDownloadStore.getState().error || "No se pudo descargar la colección.");
        return;
      }
      const summary = `Lote "${result.title}": ${result.queued} en cola, ${result.skipped} omitidas, ${result.failed} fallidas`;
      notify(result.queued > 0 ? "ok" : "info", summary);
    } catch (error) {
      notify("error", error instanceof Error ? error.message : String(error));
    } finally {
      setDownloading(false);
    }
  };

  const kindLabel =
    collection.kind === "artist" ? "Artista" : collection.kind === "album" ? "Álbum" : collection.kind === "mix" ? "Mix" : "Lista";
  // The subtitle repeats the kind ("Álbum • 2026"), which the label already says.
  const detail = collection.subtitle.replace(/^(Álbum|EP|Sencillo|Single|Lista|Playlist)\s*•\s*/i, "");

  const seen = new Set([kindLabel.toLocaleLowerCase(), collection.title.toLocaleLowerCase()]);
  const metadata = [collection.artist, detail, collection.meta].flatMap((part) => part.split(" • "))
    .map((part) => part.trim()).filter((part) => {
      const key = part.toLocaleLowerCase();
      if (!part || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).join(" · ");

  return (
    <>
      <CollectionHeader
        key={collection.id}
        title={collection.title}
        kind={kindLabel}
        art={collection.cover}
        detail={metadata}
        portrait={collection.kind === "artist"}
        variant={isLadyGagaProfile(collection) ? "lady-gaga" : undefined}
        onPlay={collection.tracks.length ? () => playAll(false) : undefined}
        extra={
          <>
            <button type="button" onClick={() => playAll(true)} disabled={!collection.tracks.length}
              className="inline-flex h-9 items-center gap-2 rounded-full bg-card px-4 text-[12.5px] text-body transition-colors hover:text-ink disabled:opacity-40">
              <Shuffle size={15} strokeWidth={2} />
              Aleatorio
            </button>
            <button
              type="button"
              onClick={() => void downloadCollection()}
              disabled={!collection.tracks.length || downloading}
              aria-busy={downloading}
              className="inline-flex h-9 items-center gap-2 rounded-full bg-card px-4 text-[12.5px] text-body transition-colors hover:text-ink disabled:opacity-40"
            >
              {downloading ? (
                <LoaderCircle size={15} strokeWidth={2} className="motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <Download size={15} strokeWidth={2} />
              )}
              {downloading ? "Descargando…" : "Descargar"}
            </button>
          </>
        }
      />
      <div className="stage-content pb-24">
        {collection.tracks.length > 0 && (
          <section className="mt-5" aria-label="Canciones">
            <SectionTitle title={collection.kind === "artist" ? "Canciones destacadas" : "Canciones"} />
            <TrackList tracks={collection.tracks} />
          </section>
        )}

        {collection.tracks.length === 0 && collection.shelves.length === 0 && (
          <div className="mt-10">
            <EmptyState
              title="Sin canciones"
              description="Esta colección no tiene canciones disponibles en este momento."
            />
          </div>
        )}

        {collection.shelves.map((shelf) => (
          <ShelfRow key={shelf.title} shelf={shelf} />
        ))}

        {collection.kind !== "artist" && collection.artistId !== "" && (
          <button
            type="button"
            onClick={() => void openCollection(collection.artistId)}
            className="mt-10 inline-flex items-center gap-2 text-[12.5px] text-muted transition-colors hover:text-ink"
          >
            Ver más de {collection.artist}
          </button>
        )}
      </div>
    </>
  );
}
