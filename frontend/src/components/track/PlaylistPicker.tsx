import { Check, LoaderCircle, Plus } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { Playlist, Track } from "../../lib/types";
import { api, errorMessage } from "../../lib/api";
import { useApp } from "../../stores/appStore";
import { Button } from "../ui/Button";
import { Cover } from "../ui/Cover";
import { Modal } from "../ui/Modal";

interface Props { track: Track; playlists: Playlist[]; onClose: () => void }
const normalized = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function updateMembership(ids: Set<string>, id: string, member: boolean) {
  const result = new Set(ids);
  if (member) result.add(id); else result.delete(id);
  return result;
}

export function PlaylistPicker({ track, playlists, onClose }: Props) {
  const create = useApp((s) => s.createPlaylist);
  const refresh = useApp((s) => s.refreshPlaylists);
  const open = useApp((s) => s.openPlaylist);
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState("");
  const writing = useRef(false);
  const [members, setMembers] = useState<Set<string>>();
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("");
  const field = useId();

  useEffect(() => {
    let active = true;
    setLoadError("");
    void api.trackPlaylistIDs(track.id).then((ids) => {
      if (active) setMembers(new Set(ids ?? []));
    }).catch((error) => { if (active) setLoadError(errorMessage(error)); });
    return () => { active = false; };
  }, [attempt, track.id]);

  const save = async (id: string, member: boolean) => {
    const before = members;
    if (!before) return;
    setMembers(updateMembership(before, id, member));
    try {
      await api.setTrackPlaylist(id, track.id, member);
    } catch (error) {
      setMembers(before);
      setStatus("No se guardó el cambio: " + errorMessage(error));
      return;
    }
    setStatus(member ? "Canción añadida." : "Canción retirada de esa lista.");
    const visible = useApp.getState().activePlaylist;
    if (visible?.id === id && useApp.getState().view === "playlists") await open(visible);
    await refresh();
  };

  const handleAdd = async (id: string) => {
    if (writing.current || !members) return;
    writing.current = true;
    setBusy(id);
    try { await save(id, !members.has(id)); }
    finally { writing.current = false; setBusy(""); }
  };

  const handleCreate = async () => {
    if (writing.current || !name.trim() || !members) return;
    writing.current = true;
    setBusy("new");
    try {
      const playlist = await create(name.trim());
      if (!playlist) { setStatus("No se pudo crear la lista."); return; }
      await save(playlist.id, true);
      setName("");
      setQuery("");
    } finally { writing.current = false; setBusy(""); }
  };

  const visible = playlists.filter((item) => normalized(item.name).includes(normalized(query)));
  return <Modal open onOpenChange={(open) => { if (!open) onClose(); }}
    title="Agregar a una lista" description={track.title}
    footer={<Button variant="ghost" size="sm" onClick={onClose}>Listo</Button>}>
    <div className="space-y-3">
      <input type="search" aria-label="Buscar listas" value={query} onChange={(e) => setQuery(e.target.value)}
        placeholder="Buscar listas" className="h-9 w-full rounded-[8px] border border-line bg-surface px-3 text-sm text-ink" />
      {loadError ? <p role="alert" className="text-sm text-danger">{loadError} <button type="button" onClick={() => setAttempt((n) => n + 1)}>Reintentar</button></p>
        : !members ? <p role="status" className="text-sm text-muted">Consultando tus listas…</p>
        : visible.length === 0 ? <p className="text-sm text-muted">{query ? "Sin coincidencias." : "Todavía no tienes listas."}</p>
        : <ul className="max-h-[min(32vh,260px)] space-y-1 overflow-y-auto px-1" aria-label="Listas disponibles">
          {visible.map((item) => <li key={item.id}>
            <button type="button" aria-pressed={members.has(item.id)} disabled={!!busy}
              onClick={() => void handleAdd(item.id)}
              className="flex w-full items-center gap-3 rounded-[8px] px-2 py-2 text-left hover:bg-surface aria-pressed:bg-surface disabled:opacity-75">
              <Cover size={34} title={item.name} src={item.artwork} mosaic={item.coverSources} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-ink">{item.name}</span>
                {members.has(item.id) && <span className="block text-xs text-muted">En esta lista</span>}
              </span>
              {busy === item.id ? <LoaderCircle size={16} className="animate-spin text-muted" /> : members.has(item.id)
                ? <Check size={16} className="text-accent" /> : <Plus size={16} className="text-muted" />}
            </button>
          </li>)}
        </ul>}
      <form className="border-t border-line pt-3" onSubmit={(e) => { e.preventDefault(); void handleCreate(); }}>
        <label className="mb-1 block text-xs text-muted" htmlFor={field}>Nueva lista</label>
        <div className="flex flex-wrap items-center gap-2">
          <input id={field} value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Nombre de la lista" className="h-9 min-w-[140px] flex-1 rounded-[8px] border border-line bg-surface px-3 text-sm text-ink" />
          <Button type="submit" size="sm" variant="primary" disabled={!!busy || !members || !name.trim()}>Crear y agregar</Button>
        </div>
      </form>
      <p role="status" className="min-h-4 text-xs text-muted">{status}</p>
    </div>
  </Modal>;
}
