import { PlaylistSongButton, playlistContext } from "../../components/track/PlaylistSongButton";
import { SelectMenu } from "../../components/ui/SelectMenu";
import { QueueAddButton } from "../../components/track/QueueAddButton";
import { CollectionHeader } from "../../components/layout/CollectionHeader";
import { LoaderCircle, ArrowDown, ArrowUp, Download, ListMusic, Pause, Play, Plus, Search, Shuffle, Trash2, UploadCloud } from "lucide-react";
import { useRef, useState } from "react";
import { PlaylistActions } from "./PlaylistActions";
import { preparePlaylistArtwork } from "./playlistArtwork";
import { isPlaylistOrder, PLAYLIST_ORDERS, readPlaylistOrder, sortPlaylist, writePlaylistOrder, type PlaylistOrder } from "./playlistOrder";
import { api } from "../../lib/api";
import { formatRelativeDate, formatTime, plural } from "../../lib/format";
import type { Playlist, Track } from "../../lib/types";
import { useApp } from "../../stores/appStore";
import { useDownloadStore } from "../../stores/downloadStore";
import { usePlayer } from "../../stores/playerStore";
import { useThemeStore } from "../../stores/themeStore";
import { Button } from "../../components/ui/Button";
import { Cover } from "../../components/ui/Cover";
import { EmptyState } from "../../components/ui/EmptyState";
import { IconButton } from "../../components/ui/IconButton";
import { Modal } from "../../components/ui/Modal";
import { TopBar } from "../../components/layout/TopBar";

/**
 * Playlists: list and detail in one column, with an explicit back action.
 * Reordering uses buttons rather than drag-only, so it also works with a
 * keyboard and a screen reader.
 */
export function PlaylistsView() {
  const playlists = useApp((state) => state.playlists);
  const active = useApp((state) => state.activePlaylist);
  const tracks = useApp((state) => state.playlistTracks);
  const listLoading = useApp((state) => state.playlistLoading);
  const openPlaylist = useApp((state) => state.openPlaylist);
  const createPlaylist = useApp((state) => state.createPlaylist);
  const deletePlaylist = useApp((state) => state.deletePlaylist);
  const rename = useApp((state) => state.refreshPlaylists);
  const importPlaylist = useApp((state) => state.importPlaylist);
  const account = useApp((state) => state.account);
  const accountPlaylists = useApp((state) => state.accountPlaylists);
  const importAccountPlaylist = useApp((state) => state.importAccountPlaylist);
  const loadAccount = useApp((state) => state.loadAccount);
  const removeFromPlaylist = useApp((state) => state.removeFromPlaylist);
  const movePlaylistItem = useApp((state) => state.movePlaylistItem);
  const openTrack = useApp((state) => state.openTrack);
  const notify = useApp((state) => state.notify);
  const appleTheme = useThemeStore((state) => state.themeId === "apple");
  const downloadTracks = useDownloadStore((state) => state.downloadTracks);
  const lowSpace = useDownloadStore((state) => state.lowSpace);

  const current = usePlayer((state) => state.current);
  const playing = usePlayer((state) => state.playing);
  const loading = usePlayer((state) => state.loading);
  const toggle = usePlayer((state) => state.toggle);

  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editArtwork, setEditArtwork] = useState<string | null>(null);
  const [editingImage, setEditingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const artworkRequest = useRef(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [orders, setOrders] = useState<Record<string, PlaylistOrder>>({});
  const [filter, setFilter] = useState({ id: "", text: "" });
  const [downloading, setDownloading] = useState(false);

  const openRename = (playlist: Playlist) => {
    setEditName(playlist.name);
    setEditDescription(playlist.description);
    setEditArtwork(null);
    setEditingImage(false);
    setEditing(true);
  };

  const closeEdit = () => {
    artworkRequest.current++;
    setEditing(false);
  };

  const pickArtwork = async (file: File) => {
    const request = ++artworkRequest.current;
    setEditingImage(true);
    try {
      const image = await preparePlaylistArtwork(file);
      if (request === artworkRequest.current) setEditArtwork(image);
    } catch (error) {
      if (request === artworkRequest.current) notify("error", error instanceof Error ? error.message : String(error));
    } finally {
      if (request === artworkRequest.current) setEditingImage(false);
    }
  };

  const saveRename = async () => {
    if (!active || saving || editingImage) return;
    setSaving(true);
    try {
      const updated = await api.updatePlaylist(active.id, editName, editDescription, editArtwork);
      await rename();
      if (useApp.getState().activePlaylist?.id === updated.id) await openPlaylist(updated);
      closeEdit();
      notify("ok", "Lista actualizada");
    } catch (error) {
      notify("error", error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  if (active) {
    const query = filter.id === active.id ? filter.text : "";
    const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const terms = fold(query.trim()).split(/\s+/).filter(Boolean);
    const order = orders[active.id] ?? readPlaylistOrder(active.id);
    const sorted = sortPlaylist(tracks, order);
    const queue = sorted.map(row => row.track);
    const visibleTracks = sorted.map((row, queueIndex) => ({ ...row, queueIndex })).filter(({ track }) =>
      !terms.length || terms.every((term) => fold([track.title, track.artist, track.album].join(" ")).includes(term)));
    const coverSources = listLoading ? active.coverSources : [...new Set(tracks.map((track) => track.artworkUrl).filter(Boolean))].slice(0, 4);
    const canShuffle = queue.some((track) => track.playable && !track.unavailable);
    const totalMs = tracks.reduce((sum, track) => sum + track.durationMs, 0);
      const downloadPlaylist = async () => {
        if (downloading) return;
        setDownloading(true);
        try {
          if (lowSpace) {
            notify("info", "Queda poco espacio en la carpeta de descargas. El lote puede fallar si no hay espacio suficiente.");
          }
          const result = await downloadTracks(queue.map((track) => track.id), active.name);
          if (!result) {
            notify("error", useDownloadStore.getState().error || "No se pudo descargar la lista.");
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
      return (
      <div className="min-h-0">
        <CollectionHeader
          key={active.id}
          title={active.name}
          kind={active.origin === "ytmusic" ? "Lista de YouTube Music" : "Lista local"}
          art={active.artwork || coverSources?.[0]}
          mosaic={!active.artwork ? coverSources : undefined}
          detail={listLoading ? undefined : `${plural(tracks.length, "canción", "canciones")} · ${formatTime(totalMs)}`}
          description={active.description}
          extra={<>
            <Button variant="subtle" onClick={() => void openTrack(queue[0], queue, 0, "shuffle")} disabled={listLoading || !canShuffle}>
              <Shuffle size={15} aria-hidden="true" /> Aleatorio
            </Button>
            <Button
              variant="subtle"
              icon={downloading ? <LoaderCircle size={15} className="motion-safe:animate-spin" aria-hidden="true" /> : <Download size={15} aria-hidden="true" />}
              onClick={() => void downloadPlaylist()}
              disabled={listLoading || queue.length === 0 || downloading}
              aria-busy={downloading}
            >
              {downloading ? "Descargando…" : "Descargar"}
            </Button>
          </>}
          corner={<PlaylistActions onEdit={() => openRename(active)} onDelete={() => setConfirmDelete(true)} />}
          onPlay={canShuffle && !listLoading ? () => {
            const first = queue.findIndex((track) => track.playable && !track.unavailable);
            void openTrack(queue[first], queue, first, "linear");
          } : undefined}
        />

        <div className="stage-content pt-5 pb-10">
          {!listLoading && tracks.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <p className="shrink-0 text-[13px] font-medium text-muted">
                {query.trim() ? plural(visibleTracks.length, "coincidencia", "coincidencias") : "Canciones"}
              </p>
              <div className="stage-playlist-toolbar">
                <SelectMenu label="Orden de la lista" prefix="Orden:" value={order}
                  onValueChange={(value) => {
                    if (!isPlaylistOrder(value)) return;
                    writePlaylistOrder(active.id, value);
                    setOrders((previous) => ({ ...previous, [active.id]: value }));
                  }}
                  options={PLAYLIST_ORDERS.map(([value, label]) => ({ value, label }))} className="rounded-[8px]" />
              <label className="stage-playlist-filter">
                <Search size={15} aria-hidden="true" />
                <input type="search" aria-label="Buscar en esta lista" placeholder="Buscar en esta lista" value={query}
                  onChange={(event) => setFilter({ id: active.id, text: event.target.value })} />
              </label>
              </div>
            </div>
          )}
          {listLoading ? (
            <div role="status" aria-label="Cargando canciones" className="space-y-3 p-2">
              {[0, 1, 2].map((row) => <div key={row} className="h-8 rounded-md bg-surface motion-safe:animate-pulse" />)}
            </div>
          ) : tracks.length === 0 ? (
            <EmptyState
              icon={<ListMusic className="h-5 w-5" />}
              title="Esta lista está vacía"
              description="Añade canciones desde la biblioteca, los resultados de búsqueda o Inicio con el botón de lista."
            />
          ) : visibleTracks.length === 0 ? (
            <EmptyState title="Sin coincidencias" description="Prueba con otro título, artista o álbum." />
          ) : (
            <>
              {appleTheme && (
                <div className="stage-playlist-tablehead" aria-hidden="true">
                  <span>#</span>
                  <span>Título</span>
                  <span>Álbum</span>
                  <span>Duración</span>
                  <span />
                </div>
              )}
              <ol className="space-y-0.5" aria-label="Canciones de la lista">
                {visibleTracks.map(({ track, index, queueIndex }) => (
                  <PlaylistRow
                    key={`${track.id}-${index}`}
                    track={track}
                    index={queueIndex}
                    total={tracks.length}
                    manual={order === "manual"}
                    active={current?.id === track.id}
                    playing={playing}
                    loading={loading && current?.id === track.id}
                    onPlay={() => (current?.id === track.id ? toggle() : void openTrack(track, queue, queueIndex))}
                    onUp={() => void movePlaylistItem(active.id, index, index - 1)}
                    onDown={() => void movePlaylistItem(active.id, index, index + 1)}
                    onRemove={() => void removeFromPlaylist(active.id, index)}
                  />
                ))}
              </ol>
            </>
          )}
        </div>

        <Modal
          open={editing}
          onOpenChange={(open) => { if (!open && !saving) closeEdit(); }}
          title="Editar lista"
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={closeEdit} disabled={saving}>
                Cancelar
              </Button>
              <Button variant="primary" size="sm" onClick={() => void saveRename()} disabled={!editName.trim() || saving || editingImage}>
                {saving ? "Guardando..." : "Guardar"}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <div className="flex items-center gap-3 border-b border-line pb-3">
              <Cover title={editName} src={editArtwork ?? active.artwork}
                mosaic={!(editArtwork ?? active.artwork) ? coverSources : undefined} size={66} bordered={false} />
              <div className="min-w-0 space-y-1">
                <p className="text-[13px] font-medium text-ink">Portada</p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer rounded-md border border-line px-2.5 py-1.5 text-xs text-ink hover:bg-surface focus-within:ring-2 focus-within:ring-accent">
                    {editingImage ? "Preparando..." : "Elegir imagen"}
                    <input type="file" className="sr-only" aria-label="Elegir imagen de portada" accept="image/jpeg,image/png,image/webp"
                      disabled={saving || editingImage} onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (file) void pickArtwork(file);
                      }} />
                  </label>
                  {(editArtwork ?? active.artwork) && <Button size="sm" variant="ghost" disabled={saving || editingImage}
                    onClick={() => setEditArtwork("")}>Usar portada automática</Button>}
                </div>
                <p className="text-[11px] text-muted">JPG, PNG o WebP. Sin imagen propia, se usan las carátulas de las canciones.</p>
              </div>
            </div>
            <label className="block">
              <span className="mb-1 block text-[11px] text-faint">Nombre</span>
              <input
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
                className="h-9 w-full rounded-[7px] border border-line bg-surface px-3 text-[13px] text-ink focus:border-line-strong"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-faint">Descripción</span>
              <textarea
                value={editDescription}
                onChange={(event) => setEditDescription(event.target.value)}
                rows={3}
                className="w-full rounded-[7px] border border-line bg-surface px-3 py-2 text-[13px] text-ink focus:border-line-strong"
              />
            </label>
          </div>
        </Modal>

        <Modal
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title="Eliminar lista"
          description={`Se eliminara "${active.name}" con sus canciones guardadas en ella. Los archivos de audio no se tocan.`}
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setConfirmDelete(false);
                  setEditing(false);
                  void deletePlaylist(active.id);
                }}
              >
                Eliminar definitivamente
              </Button>
            </>
          }
        >
          <p className="text-[12.5px] text-muted">Esta acción no se puede deshacer.</p>
        </Modal>
      </div>
    );
  }

  return (
    <div className="min-h-0">
      <TopBar
        title="Listas"
        subtitle={playlists.length > 0 ? plural(playlists.length, "lista", "listas") : undefined}
        actions={
          <>
            <Button size="sm" variant="subtle" icon={<UploadCloud className="h-3.5 w-3.5" />} onClick={() => setImporting(true)}>
              Importar URL
            </Button>
            <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setCreating(true)}>
              Nueva lista
            </Button>
          </>
        }
      />

      <div className="stage-content pb-10">
        {account?.connected && accountPlaylists.length > 0 ? (
          <section className="mb-8">
            <div className="flex items-center justify-between">
              <h2 className="px-2 text-[12px] font-semibold text-ash">De tu cuenta</h2>
              <button
                type="button"
                onClick={() => void loadAccount()}
                className="px-2 text-[11.5px] text-muted transition-colors hover:text-ink"
              >
                Actualizar
              </button>
            </div>
            <ul className="mt-2 space-y-1">
              {accountPlaylists.map((item) => (
                <li key={item.id}>
                  <div className="flex items-center gap-3 rounded-[9px] px-2 py-2">
                    <Cover title={item.title} src={item.cover} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] text-ink">{item.title}</span>
                      <span className="block truncate text-[11.5px] text-muted">{item.subtitle}</span>
                    </span>
                    <Button
                      size="sm"
                      variant="subtle"
                      onClick={() => void importAccountPlaylist(item.id, item.title)}
                    >
                      Importar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {playlists.length === 0 ? (
          <EmptyState
            icon={<ListMusic className="h-5 w-5" />}
            title="Aún no tienes listas"
            description="Crea una lista para guardar tus canciones o importa una lista pública de YouTube Music."
            actions={
              <>
                <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
                  Crear lista
                </Button>
                <Button size="sm" variant="subtle" onClick={() => setImporting(true)}>
                  Importar de YouTube Music
                </Button>
              </>
            }
          />
        ) : (
          <ul className="stage-playlist-cards">
            {playlists.map((playlist) => (
              <li key={playlist.id}>
                <button
                  type="button"
                  onClick={() => void openPlaylist(playlist)}
                  className="flex w-full items-center gap-3 rounded-[9px] px-2 py-2 text-left transition-colors hover:bg-surface/50"
                >
                  <Cover title={playlist.name} src={playlist.artwork} mosaic={playlist.coverSources} size={52} bordered={false} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] text-ink">{playlist.name}</span>
                    <span className="block truncate text-[11.5px] text-faint tnum">
                      {plural(playlist.trackCount, "canción", "canciones")} · {formatRelativeDate(playlist.updatedAt)}
                    </span>
                  </span>
                  <span className="text-[11px] text-faint">
                    {playlist.origin === "ytmusic" ? "YouTube" : "Local"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal
        open={creating}
        onOpenChange={setCreating}
        title="Nueva lista"
        description="Ponle un nombre; después agrega canciones desde cualquier lista de pistas."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setCreating(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!name.trim()}
              onClick={() => {
                void createPlaylist(name).then((playlist) => {
                  setName("");
                  setCreating(false);
                  if (playlist) void openPlaylist(playlist);
                });
              }}
            >
              Crear
            </Button>
          </>
        }
      >
        <input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nombre de la lista"
          aria-label="Nombre de la lista"
          className="h-9 w-full rounded-[7px] border border-line bg-surface px-3 text-[13px] text-ink placeholder:text-faint focus:border-line-strong"
        />
      </Modal>

      <Modal
        open={importing}
        onOpenChange={setImporting}
        title="Importar playlist"
        description="Pega la URL de una playlist pública de YouTube Music. Se importan los metadatos; la reproducción se hace en la pagina oficial."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setImporting(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!url.trim()}
              onClick={() => {
                void importPlaylist(url).then(() => {
                  setUrl("");
                  setImporting(false);
                });
              }}
            >
              Importar
            </Button>
          </>
        }
      >
        <input
          autoFocus
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://music.youtube.com/playlist?list=..."
          aria-label="URL de la playlist"
          className="h-9 w-full rounded-[7px] border border-line bg-surface px-3 text-[12.5px] text-ink placeholder:text-faint focus:border-line-strong"
        />
      </Modal>
    </div>
  );
}

interface PlaylistRowProps {
  track: Track;
  index: number;
  total: number;
  manual: boolean;
  active: boolean;
  playing: boolean;
  loading?: boolean;
  onPlay: () => void;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
}

function PlaylistRow({ track, index, total, manual, active, playing, loading, onPlay, onUp, onDown, onRemove }: PlaylistRowProps) {
  const unavailable = track.unavailable;
  const openPicker = useApp((state) => state.openPicker);
  return (
    <li {...playlistContext(() => openPicker(track))}
      className={`stage-playlist-row group flex items-center gap-3 rounded-[8px] px-2 py-2 transition-colors hover:bg-surface focus-within:bg-surface ${active ? "bg-surface" : ""} ${unavailable ? "hover:bg-transparent" : ""}`}
    >
      <button
        type="button"
        onClick={onPlay}
        disabled={unavailable}
        aria-label={unavailable ? `${track.title} no esta disponible` : `Reproducir ${track.title}`}
        className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded text-[11px] text-muted tnum hover:text-ink"
      >
        {loading ? (
          <LoaderCircle className="h-3 w-3 animate-spin" />
        ) : active && playing ? (
          <Pause className="h-3.5 w-3.5 fill-current text-ink" />
        ) : (
          <>
            <span className={unavailable ? undefined : "group-hover:opacity-0 group-focus-within:opacity-0"}>{index + 1}</span>
            {!unavailable && <Play className="absolute h-3.5 w-3.5 fill-current opacity-0 group-hover:opacity-100 group-focus-within:opacity-100" />}
          </>
        )}
      </button>
      <button
        type="button"
        onClick={onPlay}
        disabled={unavailable}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <Cover title={track.title} src={track.artworkUrl} size={40} />
        <span className="min-w-0">
          <span className={`flex items-center gap-2 text-ink ${active ? "font-semibold" : ""}`}>
            <span className="truncate text-[14px] leading-snug">{track.title}</span>
            {unavailable ? (
              <span className="shrink-0 rounded-[3px] border border-line px-1.5 py-[1px] text-[11px] text-muted">
                no disponible
              </span>
            ) : null}
          </span>
          <span className="block truncate text-[12.5px] text-muted">{track.artist || "Artista desconocido"}</span>
        </span>
      </button>
      <span className="stage-row-album truncate text-[12px] text-muted" title={track.album}>{track.album}</span>
      <span className="w-9 shrink-0 text-right text-[12px] text-muted tnum">
        {track.durationMs > 0 ? formatTime(track.durationMs) : "-"}
      </span>
      <div className="stage-playlist-actions flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
        <QueueAddButton track={track} />
        <PlaylistSongButton track={track} />
        {manual && <><IconButton label="Subir" size="sm" onClick={onUp} disabled={index === 0}>
          <ArrowUp className="h-3.5 w-3.5" />
        </IconButton>
        <IconButton label="Bajar" size="sm" onClick={onDown} disabled={index === total - 1}>
          <ArrowDown className="h-3.5 w-3.5" />
        </IconButton>
        </>}
        <IconButton label="Quitar de la lista" size="sm" onClick={onRemove}>
          <Trash2 className="h-3.5 w-3.5" />
        </IconButton>
      </div>
    </li>
  );
}
