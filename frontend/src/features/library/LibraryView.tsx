import { useState } from "react";
import { MediaCard } from "../../components/home/MediaCard";
import { ArtworkRail } from "../../components/home/ArtworkRail";
import { Download, LibraryBig, Upload } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { TopBar } from "../../components/layout/TopBar";
import { TrackList } from "../../components/track/TrackList";
import { DownloadsView } from "../downloads/DownloadsView";

/** Saved tracks. */
export function LibraryView() {
  const library = useApp((state) => state.library);
  const counts = useApp((state) => state.counts);
  const importAudio = useApp((state) => state.importAudio);
  const openPicker = useApp((state) => state.openPicker);
  const openTrack = useApp((state) => state.openTrack);
  const [showDownloads, setShowDownloads] = useState(false);
  const distinctCovers = new Set<string>();
  const sleeves: typeof library = [];
  for (const track of library) {
    if (!track.artworkUrl || !track.playable || track.unavailable || distinctCovers.has(track.artworkUrl)) continue;
    distinctCovers.add(track.artworkUrl);
    sleeves.push(track);
    if (sleeves.length === 10) break;
  }
  const focusSearch = useApp((state) => state.focusSearch);

  return (
    <div className="min-h-0">
      <TopBar
        title="Biblioteca"
        subtitle={
          counts
            ? `${counts.libraryTracks} guardadas · ${counts.favorites} favoritas · ${counts.tracks} totales`
            : undefined
        }
        actions={
          <>
            <Button size="sm" variant={showDownloads ? "subtle" : "ghost"} icon={<Download className="h-3.5 w-3.5" />} onClick={() => setShowDownloads((open) => !open)}>
              {showDownloads ? "Biblioteca" : "Descargas"}
            </Button>
            <Button size="sm" variant="subtle" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => void importAudio()}>
              Importar audio
            </Button>
            <Button size="sm" variant="ghost" onClick={() => focusSearch()}>
              Buscar más música
            </Button>
          </>
        }
      />

      {showDownloads ? (
        <DownloadsView onBack={() => setShowDownloads(false)} />
      ) : (
      <div className="stage-content pb-10">
        {sleeves.length > 1 && (
          <section className="mb-7" aria-label="Portadas guardadas">
            <ArtworkRail title="Portadas guardadas">
              {sleeves.map((track) => <li key={track.id}>
                <MediaCard track={track} onPlay={() => void openTrack(track, library)} />
              </li>)}
            </ArtworkRail>
          </section>
        )}
        {library.length === 0 ? (
          <EmptyState
            icon={<LibraryBig className="h-5 w-5" />}
            title="Tu biblioteca está vacía"
            description="Importa audio o guarda una canción con el corazón. Tus archivos locales se mantienen en su ubicación original."
            actions={
              <>
                <Button size="sm" variant="primary" onClick={() => focusSearch()}>
                  Buscar canciones
                </Button>
                <Button size="sm" variant="subtle" onClick={() => void importAudio()}>
                  Importar audio
                </Button>
              </>
            }
          />
        ) : (
          <TrackList tracks={library} onAdd={openPicker} />
        )}
      </div>
      )}
    </div>
  );
}
