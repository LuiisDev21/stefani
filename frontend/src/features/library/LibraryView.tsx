import { MediaCard } from "../../components/home/MediaCard";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { LibraryBig, Upload } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { TopBar } from "../../components/layout/TopBar";
import { TrackList } from "../../components/track/TrackList";

/** Saved tracks. */
export function LibraryView() {
  const library = useApp((state) => state.library);
  const counts = useApp((state) => state.counts);
  const importAudio = useApp((state) => state.importAudio);
  const openPicker = useApp((state) => state.openPicker);
  const openTrack = useApp((state) => state.openTrack);
  const distinctCovers = new Set<string>();
  const sleeves: typeof library = [];
  for (const track of library) {
    if (!track.artworkUrl || !track.playable || track.unavailable || distinctCovers.has(track.artworkUrl)) continue;
    distinctCovers.add(track.artworkUrl);
    sleeves.push(track);
    if (sleeves.length === 5) break;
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
            <Button size="sm" variant="subtle" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => void importAudio()}>
              Importar audio
            </Button>
            <Button size="sm" variant="ghost" onClick={() => focusSearch()}>
              Buscar mas música
            </Button>
          </>
        }
      />

      <div className="px-7 pb-10">
        {sleeves.length > 1 && (
          <section className="mb-7" aria-label="Portadas de tu biblioteca">
            <SectionTitle title="Portadas de tu biblioteca" />
            <ul className="flex snap-x gap-4 overflow-x-auto px-1 pt-1 pb-3">
              {sleeves.map((track) => <li key={track.id} className="w-[116px] shrink-0 snap-start sm:w-[138px]">
                <MediaCard track={track} onPlay={() => void openTrack(track, library)} />
              </li>)}
            </ul>
          </section>
        )}
        {library.length === 0 ? (
          <EmptyState
            icon={<LibraryBig className="h-5 w-5" />}
            title="Tu biblioteca esta vacia"
            description="Guarda una canción con el corazon, o importa archivos de audio desde tu equipo. Los archivos se referencian en su ubicacion original, no se copian."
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
    </div>
  );
}
