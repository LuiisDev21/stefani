import { PlaylistSongButton, playlistContext } from "../track/PlaylistSongButton";
import { System } from "@wailsio/runtime";
import { ChevronLeft, ChevronRight, Download, LoaderCircle, Menu, Search, Settings } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";
import { formatTime } from "../../lib/format";
import type { Track } from "../../lib/types";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { Cover } from "../ui/Cover";
import { LogoMark } from "../ui/Logo";
import { WindowControls } from "./WindowControls";

interface TopNavProps {
  onToggleNav: () => void;
}

const MAX_RESULTS = 12;

/**
 * Integrated title bar: neutral app surface, brand mark, global search and the
 * settings gear next to the window controls. The only wine accent is the thin
 * frame around the shell; the bar itself follows the theme tokens.
 */
export function TopNav({ onToggleNav }: TopNavProps) {
  const view = useApp((state) => state.view);
  const desktop = useApp((state) => state.info?.desktop ?? true);
  const go = useApp((state) => state.go);
  const back = useApp((state) => state.back);
  const forward = useApp((state) => state.forward);
  const canGoBack = useApp((state) => state.historyIndex > 0);
  const canGoForward = useApp((state) => state.historyIndex + 1 < state.history.length);
  const appUpdate = useApp((state) => state.appUpdate);
  const setUpdateDetailsOpen = useApp((state) => state.setUpdateDetailsOpen);
  const query = useApp((state) => state.searchQuery);
  const searching = useApp((state) => state.searching);
  const result = useApp((state) => state.searchResult);
  const search = useApp((state) => state.search);
  const clearSearch = useApp((state) => state.clearSearch);
  const focusToken = useApp((state) => state.searchFocus);
  const openPicker = useApp((state) => state.openPicker);
  const playTrack = usePlayer((state) => state.playTrack);

  const [value, setValue] = useState(query);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);

  // Searching the catalogue returns the same song once per past lookup; a
  // dropdown needs one row per song.
  const items = useMemo(() => {
    const seen = new Set<string>();
    return (result?.items ?? [])
      .filter((track) => {
        const key = `${track.title.toLowerCase()}|${track.artist.toLowerCase()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, MAX_RESULTS);
  }, [result]);
  const panelOpen = open && value.trim().length > 0;
  const searchPending = searching || value.trim() !== query.trim();
  const selected = searchPending ? undefined : items[active] ?? items[0];

  // The query only changes from the panel itself; keep the field honest.
  useEffect(() => {
    setValue(query);
  }, [query]);

  // Any "search" affordance in the app bumps this token.
  useEffect(() => {
    if (focusToken === 0) return;
    inputRef.current?.focus();
    setOpen(true);
  }, [focusToken]);

  useEffect(() => {
    setActive(0);
  }, [result]);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  // A click anywhere else closes the list without erasing the text.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  // Ctrl/Cmd+K focuses the field from anywhere, the way a command palette does.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!useApp.getState().pickerTrack && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const choose = (track: Track) => {
    playTrack(track);
    clearSearch();
    setValue("");
    setOpen(false);
    inputRef.current?.blur();
  };

  const schedule = (next: string) => {
    setValue(next);
    setOpen(true);
    if (timer.current) window.clearTimeout(timer.current);
    if (!next.trim()) {
      clearSearch();
      return;
    }
    timer.current = window.setTimeout(() => void search(next), 350);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (panelOpen && selected && (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10"))) {
      event.preventDefault();
      openPicker(selected);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((index) => Math.min(index + 1, Math.max(items.length - 1, 0)));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const target = selected;
      if (target) choose(target);
    }
  };

  return (
    <header
      className="app-titlebar grid h-[42px] shrink-0 grid-cols-[1fr_minmax(0,520px)_1fr] items-center gap-3 border-b border-titlebar-line bg-titlebar px-3 text-titlebar-ink sm:px-4"
      style={{ ["--wails-draggable" as string]: "drag" }}
      onDoubleClick={(event) => {
        if (desktop && !System.IsMac() && event.target === event.currentTarget) {
          void api.windowToggleMaximise().catch(() => undefined);
        }
      }}
    >
      <div
        className="flex min-w-0 items-center gap-2 justify-self-start"
        style={{ ["--wails-draggable" as string]: "no-drag" }}
      >
        <button
          type="button"
          onClick={onToggleNav}
          aria-label="Abrir navegación"
          className="flex h-7 w-7 items-center justify-center rounded-[6px] text-titlebar-muted transition-colors hover:bg-titlebar-hover hover:text-titlebar-ink lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => go("home")}
          className="flex shrink-0 items-center gap-2 text-titlebar-ink transition-opacity hover:opacity-80"
          aria-label="STEFANI, ir al inicio"
        >
          <LogoMark size={19} />
          <span className="font-display text-[14px] font-semibold tracking-[-0.03em]">STEFANI</span>
        </button>
        <div className="stage-history" role="group" aria-label="Historial de navegación">
          <button type="button" onClick={back} disabled={!canGoBack} aria-label="Retroceder" title="Retroceder">
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <button type="button" onClick={forward} disabled={!canGoForward} aria-label="Avanzar" title="Avanzar">
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div ref={boxRef} className="relative min-w-0" style={{ ["--wails-draggable" as string]: "no-drag" }}>
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            const target = selected;
            if (target) choose(target);
          }}
          className="relative"
        >
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-titlebar-muted"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            value={value}
            role="combobox"
            aria-label="Buscar canciones"
            aria-expanded={panelOpen}
            aria-controls="global-search-results"
            aria-autocomplete="list"
            aria-activedescendant={
              panelOpen && !searchPending && items[active] ? `search-option-${items[active].id}` : undefined
            }
            onChange={(event) => schedule(event.target.value)}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder="Buscar canciones, artistas o álbumes"
            className="h-8 w-full rounded-[6px] border border-titlebar-line bg-titlebar-field pl-9 pr-3 text-[13px] sm:pr-16 text-titlebar-ink placeholder:text-titlebar-muted focus:border-titlebar-muted"
          />
          <span className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 items-center gap-1 sm:flex">
            {searchPending ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin text-titlebar-muted" aria-hidden="true" />
            ) : (
              <kbd className="rounded-[3px] border border-titlebar-line px-1 py-[1px] text-[10px] text-titlebar-muted">
                Ctrl K
              </kbd>
            )}
          </span>
        </form>

        {panelOpen ? (
          <div className="absolute left-0 right-0 top-[calc(100%+10px)] z-30 overflow-hidden rounded-[12px] border border-line bg-elevated">
          <div
            id="global-search-results"
            role="listbox"
            aria-label="Resultados de búsqueda"
            className="max-h-[min(55vh,420px)] overflow-y-auto p-1"
          >
            {searchPending ? (
              <div className="space-y-1 p-1" aria-busy="true" aria-label="Buscando canciones">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="h-10 animate-pulse rounded-[8px] bg-surface/60" />
                ))}
              </div>
            ) : items.length > 0 ? (
              items.map((track, index) => (
                <button
                  key={track.id}
                  {...playlistContext(() => openPicker(track))}
                  id={`search-option-${track.id}`}
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(track)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-left transition-colors",
                    index === active ? "bg-card" : "hover:bg-card/70",
                  )}
                >
                  <Cover title={track.title} artist={track.artist} src={track.artworkUrl} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-ink">{track.title}</span>
                    <span className="block truncate text-[12px] text-muted">
                      {track.artist || "Sin artista"}
                    </span>
                  </span>
                  {track.durationMs > 0 ? (
                    <span className="shrink-0 text-[12px] text-muted tnum">
                      {formatTime(track.durationMs)}
                    </span>
                  ) : null}
                </button>
              ))
            ) : (
              <p className="px-3 py-4 text-[13px] text-muted">No encontramos canciones. Prueba con otro título o artista.</p>
            )}
          </div>
          {selected && <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-1" aria-label="Acciones del resultado seleccionado">
            <span className="truncate text-xs text-muted">{selected.title}</span>
            <PlaylistSongButton track={selected} className="shrink-0" />
          </div>}
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-1 self-stretch justify-self-end" style={{ ["--wails-draggable" as string]: "no-drag" }}>
        {appUpdate?.available ? (
          <button
            type="button"
            onClick={() => setUpdateDetailsOpen(true)}
            className="flex h-8 items-center gap-2 rounded-[6px] border border-titlebar-line bg-titlebar-field px-2 text-[12px] text-titlebar-ink transition-colors hover:bg-titlebar-hover"
            title={`Nueva versión: ${appUpdate.latest}`}
            aria-label={`Nueva versión: ${appUpdate.latest}`}
          >
            <Download className="h-4 w-4" />
            <span className="hidden font-medium md:inline">Nueva versión: {appUpdate.latest}</span>
          </button>
        ) : null}
        <div className="flex items-center gap-0.5 self-stretch">
          <button
            type="button"
            data-testid="titlebar-settings"
            onClick={() => go("settings")}
            title="Ajustes"
            aria-label="Ajustes"
            aria-current={view === "settings" ? "page" : undefined}
            className={cn(
              "flex h-8 w-[42px] items-center justify-center rounded-[6px] transition-colors",
              view === "settings"
                ? "bg-titlebar-hover text-titlebar-ink"
                : "text-titlebar-muted hover:bg-titlebar-hover hover:text-titlebar-ink",
            )}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>
          <WindowControls />
        </div>
      </div>
    </header>
  );
}
