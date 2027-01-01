import { useEffect } from "react";
import { Headphones, Pause, Play, Search, Upload } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { formatTime } from "../../lib/format";
import { hiResArtwork } from "../../lib/artwork";
import { Button } from "../../components/ui/Button";
import { Cover } from "../../components/ui/Cover";
import { EmptyState } from "../../components/ui/EmptyState";
import { ShelfRow } from "../../components/home/ShelfRow";
import { MobileSurface } from "../../components/mobile/MobileSurface";
import { MobileTrackList } from "./MobileTrackList";
import { MobileMediaRail } from "./MobileMediaRail";
import { isReplayShelf, localTracksMissingFromReplay } from "./replay";
import type { Shelf } from "../../lib/types";

function actionableShelf(shelf: Shelf): Shelf | null {
  const items = shelf.items.filter((item) => Boolean(item.videoId || item.listId || item.artistId));
  return items.length > 0 ? { ...shelf, items } : null;
}

export function MobileHome({ openSearch }: { openSearch: () => void }) {
  const library = useApp((state) => state.library);
  const recently = useApp((state) => state.recently);
  const homeFeed = useApp((state) => state.homeFeed);
  const loadHomeFeed = useApp((state) => state.loadHomeFeed);
  const go = useApp((state) => state.go);
  const importAudio = useApp((state) => state.importAudio);
  const current = usePlayer((state) => state.current);
  const playing = usePlayer((state) => state.playing);
  const restored = usePlayer((state) => state.restored);
  const toggle = usePlayer((state) => state.toggle);
  const openTrack = useApp((state) => state.openTrack);

  useEffect(() => {
    void loadHomeFeed();
  }, [loadHomeFeed]);

  const feed = homeFeed
    .map(actionableShelf)
    .filter((shelf): shelf is Shelf => shelf !== null);
  const accountReplay = feed.find(isReplayShelf);
  const replayShelf = accountReplay ? actionableShelf(accountReplay) : null;
  const localReplay = localTracksMissingFromReplay(accountReplay, recently);
  const otherFeed = accountReplay ? feed.filter((shelf) => shelf !== accountReplay) : feed;
  const isEmpty = !current && library.length === 0 && recently.length === 0 && feed.length === 0;
  const heroTrack = current ?? recently[0] ?? library[0] ?? null;
  const heroSource = current ? [] : recently.length > 0 ? recently : library;
  const heroLabel = current
    ? playing
      ? "Sonando ahora"
      : "En pausa"
    : recently.length > 0
      ? "Escuchado hace poco"
      : "De tu biblioteca";
  const heroTitle = current ? current.title : heroTrack?.title ?? "";
  const heroArtist = heroTrack?.artist || "Artista desconocido";
  const heroDuration = heroTrack?.durationMs ? formatTime(heroTrack.durationMs) : "";

  if (isEmpty) {
    return (
      <div className="m-empty-wrap">
        <EmptyState
          icon={<Headphones size={22} />}
          title="Todavía no guardaste nada"
          description="Importa tus archivos de audio o busca en el catálogo."
          actions={
            <>
              <Button size="md" icon={<Upload size={15} />} onClick={() => void importAudio()}>
                Importar audio
              </Button>
              <Button size="md" variant="subtle" icon={<Search size={15} />} onClick={openSearch}>
                Buscar música
              </Button>
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="m-home">
      {heroTrack ? (
        <MobileSurface
          variant="card"
          className="m-hero"
          role="region"
          aria-label={current ? "Seguir escuchando" : heroLabel}
        >
          <div className="m-hero-top">
            <Cover
              title={heroTrack.title}
              artist={heroTrack.artist}
              src={hiResArtwork(heroTrack.artworkUrl, 320)}
              size={112}
              rounded="rounded-[12px]"
              className="m-hero-cover"
            />
            <div className="m-hero-text">
              <p className="m-hero-state">{heroLabel}</p>
              <h2 className="m-hero-title">{heroTitle}</h2>
              <p className="m-hero-sub">
                {heroArtist}
                {heroDuration ? ` · ${heroDuration}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="m-hero-play"
            onClick={() => {
              if (current) toggle();
              else void openTrack(heroTrack, heroSource, 0);
            }}
            aria-label={
              current
                ? playing
                  ? `Pausar ${heroTitle}`
                  : `Reproducir ${heroTitle}`
                : `Reproducir ${heroTitle}`
            }
          >
            {current && playing ? (
              <Pause size={17} className="fill-current" />
            ) : (
              <Play size={17} className="fill-current" />
            )}
            <span>
              {current ? (playing ? "Pausar" : restored ? "Continuar escuchando" : "Reproducir") : "Reproducir"}
            </span>
          </button>
        </MobileSurface>
      ) : null}

      {current && library.length === 0 && recently.length === 0 && feed.length === 0 ? (
        <section className="m-section" aria-label="Tu biblioteca">
          <div className="m-section-head">
            <h2>Tu biblioteca</h2>
          </div>
          <MobileSurface variant="card" className="m-home-cta">
            <p>Aún no guardaste canciones.</p>
            <div className="m-home-cta-actions">
              <Button size="md" icon={<Upload size={15} />} onClick={() => void importAudio()}>
                Importar audio
              </Button>
              <Button size="md" variant="subtle" icon={<Search size={15} />} onClick={openSearch}>
                Buscar música
              </Button>
            </div>
          </MobileSurface>
        </section>
      ) : null}

      {replayShelf ? (
        <section className="m-section m-shelf">
          <ShelfRow shelf={replayShelf} />
        </section>
      ) : null}
      {localReplay.length > 0 ? (
        <section className="m-section" aria-label="Escuchado hace poco">
          <div className="m-section-head">
            <h2>Escuchado hace poco</h2>
          </div>
          <MobileMediaRail tracks={localReplay.slice(0, 12)} />
        </section>
      ) : null}

      {library.length > 0 ? (
        <section className="m-section" aria-label="Tu biblioteca">
          <div className="m-section-head">
            <h2>Tu biblioteca</h2>
            <button type="button" className="m-section-link" onClick={() => go("library")}>
              Ver todo
            </button>
          </div>
          <MobileTrackList tracks={library.slice(0, 6)} />
        </section>
      ) : null}

      {otherFeed.slice(0, 2).map((shelf) => (
        <section key={shelf.title} className="m-section m-shelf">
          <ShelfRow shelf={shelf} />
        </section>
      ))}
    </div>
  );
}
