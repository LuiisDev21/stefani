import { useState } from "react";
import { Download, Heart, LibraryBig, Search, Upload } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { useDownloadStore } from "../../stores/downloadStore";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { MobileSplitPane } from "../../components/mobile/MobileSplitPane";
import { MobileTrackList } from "./MobileTrackList";
import { MobileQueuePane } from "./MobileQueuePane";
import { useAdaptiveLayout } from "./useAdaptiveLayout";
import { DownloadsView } from "../downloads/DownloadsView";

type Segment = "saved" | "favorites" | "downloads";

export function MobileLibraryView({ openSearch }: { openSearch: () => void }) {
  const layout = useAdaptiveLayout();
  const library = useApp((state) => state.library);
  const favorites = useApp((state) => state.favorites);
  const importAudio = useApp((state) => state.importAudio);
  const downloadCount = useDownloadStore((state) => state.items.length);
  const [segment, setSegment] = useState<Segment>("saved");

  const tracks = segment === "saved" ? library : favorites;
  const empty = segment !== "downloads" && tracks.length === 0;

  const list = (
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
          <button
            type="button"
            aria-pressed={segment === "downloads"}
            className="m-segment"
            onClick={() => setSegment("downloads")}
          >
            <Download size={14} aria-hidden="true" />
            Descargas
            <span className="m-segment-count tnum">{downloadCount}</span>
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

      {segment === "downloads" ? (
        <section className="m-section" aria-label="Descargas">
          <DownloadsView mobile />
        </section>
      ) : empty ? (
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

  if (!layout.twoPane) return list;
  return (
    <MobileSplitPane
      primary={list}
      secondary={<MobileQueuePane />}
      secondaryLabel="Cola actual"
      className="m-library-split"
    />
  );
}
