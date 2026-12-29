import { useState } from "react";
import { Heart, LibraryBig, Search, Upload } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { MobileTrackList } from "./MobileTrackList";

type Segment = "saved" | "favorites";

export function MobileLibraryView({ openSearch }: { openSearch: () => void }) {
  const library = useApp((state) => state.library);
  const favorites = useApp((state) => state.favorites);
  const importAudio = useApp((state) => state.importAudio);
  const [segment, setSegment] = useState<Segment>("saved");

  const tracks = segment === "saved" ? library : favorites;
  const empty = tracks.length === 0;

  return (
    <div className="m-library">
      <div className="m-library-bar">
        <div className="m-segments" role="group" aria-label="Filtrar biblioteca">
          <button
            type="button"
            aria-pressed={segment === "saved"}
            className="m-segment"
            onClick={() => setSegment("saved")}
          >
            Guardadas
            <span className="m-segment-count tnum">{library.length}</span>
          </button>
          <button
            type="button"
            aria-pressed={segment === "favorites"}
            className="m-segment"
            onClick={() => setSegment("favorites")}
          >
            Favoritas
            <span className="m-segment-count tnum">{favorites.length}</span>
          </button>
        </div>
        <button
          type="button"
          className="m-icon-btn"
          aria-label="Importar audio"
          title="Importar audio"
          onClick={() => void importAudio()}
        >
          <Upload size={19} aria-hidden="true" />
        </button>
      </div>

      {empty ? (
        <div className="m-empty-wrap">
          {segment === "saved" ? (
            <EmptyState
              icon={<LibraryBig size={22} />}
              title="Tu biblioteca está vacía"
              description="Importa audio o guarda una canción con el corazón."
              actions={
                <>
                  <Button size="md" icon={<Search size={15} />} onClick={openSearch}>
                    Buscar canciones
                  </Button>
                  <Button size="md" variant="subtle" icon={<Upload size={15} />} onClick={() => void importAudio()}>
                    Importar audio
                  </Button>
                </>
              }
            />
          ) : (
            <EmptyState
              icon={<Heart size={22} />}
              title="Todavía no marcaste favoritos"
              description="Marca el corazón de una canción para encontrarla aquí."
              actions={
                <Button size="md" variant="subtle" onClick={() => setSegment("saved")}>
                  Ver mis guardadas
                </Button>
              }
            />
          )}
        </div>
      ) : (
        <section className="m-section" aria-label={segment === "saved" ? "Guardadas" : "Favoritas"}>
          <MobileTrackList tracks={tracks} />
        </section>
      )}
    </div>
  );
}
