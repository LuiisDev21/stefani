import { useEffect } from "react";
import { Headphones, Heart, Library, ListMusic, Pause, Play, Search, Upload } from "lucide-react";
import { formatTime, plural } from "../../lib/format";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { useThemeStore } from "../../stores/themeStore";
import { Button } from "../../components/ui/Button";
import { Cover } from "../../components/ui/Cover";
import { EmptyState } from "../../components/ui/EmptyState";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { TrackList } from "../../components/track/TrackList";
import { TopBar } from "../../components/layout/TopBar";
import { MediaCard } from "../../components/home/MediaCard";
import { QuickCard } from "../../components/home/QuickCard";
import { ShelfRow } from "../../components/home/ShelfRow";
import { ArtworkRail } from "../../components/home/ArtworkRail";

export function HomeView() {
  const library = useApp((state) => state.library);
  const recently = useApp((state) => state.recently);
  const counts = useApp((state) => state.counts);
  const openTrack = useApp((state) => state.openTrack);
  const go = useApp((state) => state.go);
  const importAudio = useApp((state) => state.importAudio);
  const openPicker = useApp((state) => state.openPicker);
  const focusSearch = useApp((state) => state.focusSearch);
  const homeFeed = useApp((state) => state.homeFeed);
  const loadHomeFeed = useApp((state) => state.loadHomeFeed);
  const current = usePlayer((state) => state.current);
  const playing = usePlayer((state) => state.playing);
  const restored = usePlayer((state) => state.restored);
  const toggle = usePlayer((state) => state.toggle);
  const appleTheme = useThemeStore((state) => state.themeId === "apple");

  useEffect(() => { void loadHomeFeed(); }, [loadHomeFeed]);

  const feed = homeFeed.filter((shelf) => shelf.items.some((item) => item.videoId || item.listId || item.artistId));
  const librarySection = library.length > 0 && (
    <section className="stage-home-library mt-7">
      <SectionTitle title="Tu biblioteca" action={
        <Button size="sm" variant="ghost" onClick={() => go("library")}>Ver todo</Button>
      } />
      <TrackList tracks={library.slice(0, 8)} onAdd={openPicker} />
    </section>
  );

  return (
    <div className="min-h-0">
      <TopBar title="Inicio" />
      <div className="stage-content pb-16">
        {!appleTheme && (
          <section className="mb-5" aria-label="Accesos rápidos">
            <span className="sr-only">Accesos rápidos</span>
            <div className="stage-filter-row">
              <QuickCard icon={<Library size={15} />} label="Biblioteca"
                detail={plural(counts?.libraryTracks ?? 0, "pista", "pistas")} onClick={() => go("library")} />
              <QuickCard icon={<Heart size={15} />} label="Favoritos"
                detail={plural(counts?.favorites ?? 0, "canción", "canciones")} onClick={() => go("favorites")} />
              <QuickCard icon={<ListMusic size={15} />} label="Listas"
                detail={plural(counts?.playlists ?? 0, "lista", "listas")} onClick={() => go("playlists")} />
              <QuickCard icon={<Search size={15} />} label="Buscar"
                detail="Biblioteca y catálogo" onClick={() => focusSearch()} />
            </div>
          </section>
        )}

        {appleTheme && (current || feed.length > 0) && (
          <h2 className="apple-home-section-title">Escuchar ahora</h2>
        )}

        {current && (
          <section aria-label="Para seguir escuchando"
            className="home-now-playing flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] p-3">
            <Cover title={current.title} artist={current.artist} src={current.artworkUrl} size={48} rounded="rounded-[7px]" />
            <div className="min-w-0 flex-1 basis-36">
              <p className="text-[11px] text-muted">{playing ? "Sonando ahora" : "En pausa"}</p>
              <h2 className="truncate text-[17px] font-semibold leading-tight text-ink">{current.title}</h2>
              <p className="mt-0.5 truncate text-[12px] text-muted">
                {current.artist || "Artista desconocido"}
                {current.durationMs ? " · " + formatTime(current.durationMs) : ""}
              </p>
            </div>
            <Button size="sm" variant="primary" onClick={toggle}
              icon={playing ? <Pause size={14} className="fill-current" /> : <Play size={14} className="fill-current" />}>
              {playing ? "Pausar" : restored ? "Continuar escuchando" : "Reanudar"}
            </Button>
          </section>
        )}

        {feed.length > 0 ? <ShelfRow key={feed[0].title} shelf={feed[0]} /> : librarySection}

        {recently.length > 0 && (
          <section className="mt-9" aria-label="Escuchado hace poco">
            <ArtworkRail title="Escuchado hace poco">
              {recently.slice(0, 12).map((track) => (
                <li key={track.id}><MediaCard track={track} onPlay={() => void openTrack(track, recently)} /></li>
              ))}
            </ArtworkRail>
          </section>
        )}

        {feed.slice(1).map((shelf) => <ShelfRow key={shelf.title} shelf={shelf} />)}
        {feed.length > 0 && librarySection}

        {!library.length && !feed.length && !recently.length && !current && (
          <EmptyState icon={<Headphones size={20} />} title="Todavía no guardaste nada"
            description="Importa tus archivos de audio o busca en el catálogo."
            actions={<Button size="sm" icon={<Upload size={14} />} onClick={() => void importAudio()}>Importar audio</Button>}
          />
        )}
      </div>
    </div>
  );
}
