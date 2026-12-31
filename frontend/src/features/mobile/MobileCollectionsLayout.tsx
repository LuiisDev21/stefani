import type { ReactNode } from "react";
import { useApp } from "../../stores/appStore";
import { MobileSplitPane } from "../../components/mobile/MobileSplitPane";
import { useAdaptiveLayout } from "./useAdaptiveLayout";

function CollectionAside({ kind }: { kind: "playlists" | "collection" }) {
  const activePlaylist = useApp((state) => state.activePlaylist);
  const playlistTracks = useApp((state) => state.playlistTracks);
  const collection = useApp((state) => state.collection);

  if (kind === "playlists") {
    return (
      <section className="m-collection-aside" aria-label="Detalle de la lista">
        <p className="m-collection-aside-kicker">Detalle de la lista</p>
        {activePlaylist ? (
          <>
            <h2>{activePlaylist.name}</h2>
            <p className="m-collection-aside-copy">
              {playlistTracks.length === 1 ? "1 canción" : `${playlistTracks.length} canciones`}
            </p>
            {activePlaylist.description ? <p className="m-collection-aside-copy">{activePlaylist.description}</p> : null}
          </>
        ) : (
          <p className="m-collection-aside-copy">Selecciona una lista para ver su detalle.</p>
        )}
      </section>
    );
  }

  return (
    <section className="m-collection-aside" aria-label="Detalle de la colección">
      <p className="m-collection-aside-kicker">Detalle de la colección</p>
      {collection ? (
        <>
          <h2>{collection.title}</h2>
          <p className="m-collection-aside-copy">
            {collection.tracks.length === 1 ? "1 canción" : `${collection.tracks.length} canciones`}
          </p>
          {collection.subtitle ? <p className="m-collection-aside-copy">{collection.subtitle}</p> : null}
        </>
      ) : (
        <p className="m-collection-aside-copy">Selecciona un álbum o una lista para ver su detalle.</p>
      )}
    </section>
  );
}

/**
 * Mobile-only two-pane wrapper for Listas/Colección. The shared desktop views
 * stay untouched; only this shell layout and its secondary detail change.
 */
export function MobileCollectionsLayout({
  kind,
  children,
}: {
  kind: "playlists" | "collection";
  children: ReactNode;
}) {
  const layout = useAdaptiveLayout();
  if (!layout.twoPane) return <>{children}</>;
  return (
    <MobileSplitPane
      className="m-collections-split"
      primary={<div className="m-collection-primary">{children}</div>}
      secondary={<CollectionAside kind={kind} />}
      secondaryLabel={kind === "playlists" ? "Detalle de la lista" : "Detalle de la colección"}
    />
  );
}
