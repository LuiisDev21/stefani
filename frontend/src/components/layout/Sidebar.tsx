import {
  Heart,
  House,
  Library,
  ListMusic,
  PanelLeftClose,
  PanelLeftOpen,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/cn";
import { clampPanelWidth, readPanelWidth, writePanelWidth } from "../../lib/panelWidth";
import { useApp, type View } from "../../stores/appStore";
import { plural } from "../../lib/format";
import { Cover } from "../ui/Cover";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";

const items: Array<{ view: View; label: string; icon: typeof House }> = [
  { view: "home", label: "Inicio", icon: House },
  { view: "library", label: "Biblioteca", icon: Library },
  { view: "playlists", label: "Listas", icon: ListMusic },
  { view: "favorites", label: "Favoritos", icon: Heart },
];

const WIDTH_KEY = "stefani.sidebar.width";
const COLLAPSED_KEY = "stefani.sidebar.collapsed";
const WIDTH_DEFAULT = 232;
const WIDTH_MIN = 180;
const WIDTH_MAX = 320;
const WIDTH_STEP = 16;
const COLLAPSED_WIDTH = 64;

function readCollapsed(): boolean {
  try {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeCollapsed(value: boolean): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(COLLAPSED_KEY, value ? "1" : "0");
    }
  } catch {
    // Private mode or a locked profile: the state lives for this session.
  }
}

interface SidebarProps {
  /** Mobile drawer state; on desktop the sidebar is always visible. */
  open: boolean;
  onNavigate: () => void;
}

/**
 * Persistent destination list. It can fold down to its icons and its width
 * can be dragged between 180 and 320 pixels; both choices survive a restart.
 * The import action stays in the footer, below a hairline.
 */
export function Sidebar({ open, onNavigate }: SidebarProps) {
  const view = useApp((state) => state.view);
  const playlists = useApp((state) => state.playlists);
  const activePlaylistId = useApp((state) => state.activePlaylist?.id);
  const go = useApp((state) => state.go);
  const importAudio = useApp((state) => state.importAudio);

  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [width, setWidth] = useState(() =>
    readPanelWidth(WIDTH_KEY, WIDTH_DEFAULT, WIDTH_MIN, WIDTH_MAX),
  );
  const widthRef = useRef(width);
  widthRef.current = width;
  const drag = useRef<{ x: number; width: number } | null>(null);

  // The floating transport in the desktop theme needs to know where the
  // navigation column ends, including after collapsing or dragging it.
  useEffect(() => {
    const shell = document.querySelector<HTMLElement>(".app-shell");
    if (!shell) return;
    shell.style.setProperty("--stage-sidebar-width", `${collapsed ? COLLAPSED_WIDTH : width}px`);
    return () => {
      shell.style.removeProperty("--stage-sidebar-width");
    };
  }, [collapsed, width]);

  const navigate = (target: View) => {
    go(target);
    onNavigate();
  };

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      const next = !value;
      writeCollapsed(next);
      return next;
    });
  };

  const commitWidth = (value: number) => {
    const next = clampPanelWidth(value, WIDTH_MIN, WIDTH_MAX, WIDTH_DEFAULT);
    widthRef.current = next;
    setWidth(next);
    writePanelWidth(WIDTH_KEY, next);
  };

  return (
    <>
      {open ? (
        <button
          type="button"
          aria-label="Cerrar navegación"
          onClick={onNavigate}
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
        />
      ) : null}
      <aside
        aria-label="Navegación principal"
        className={cn(
          "app-sidebar fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col border-r border-line bg-bg py-4",
          "transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0",
          collapsed ? "px-2" : "px-3",
          open ? "translate-x-0" : "-translate-x-full",
        )}
        style={{ width: collapsed ? `${COLLAPSED_WIDTH}px` : `${width}px` }}
      >
        <nav className="shrink-0" aria-label="Secciones">
          <ul className="space-y-0.5">
            {items.map(({ view: target, label, icon: Icon }) => {
              const active = view === target;
              return (
                <li key={target}>
                  <button
                    type="button"
                    onClick={() => navigate(target)}
                    aria-current={active ? "page" : undefined}
                    aria-label={collapsed ? label : undefined}
                    title={collapsed ? label : undefined}
                    className={cn(
                      "flex h-10 w-full items-center rounded-[9px] text-[13px] transition-colors",
                      collapsed ? "justify-center px-0" : "gap-2.5 px-2.5",
                      active ? "bg-card text-ink" : "text-muted hover:bg-surface hover:text-ink",
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {collapsed ? null : <span className="truncate">{label}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {playlists.length > 0 && (
          <section className="stage-playlists scroll-area min-h-0 overflow-y-auto" aria-label="Tus listas de reproducción">
            {!collapsed && <p className="px-2 pb-2 text-[12px] font-semibold text-muted">Tus listas</p>}
            <ul className="space-y-0.5">
              {playlists.map((playlist) => (
                <li key={playlist.id}>
                  <button
                    type="button"
                    onClick={() => { go("playlists", playlist); onNavigate(); }}
                    aria-current={view === "playlists" && activePlaylistId === playlist.id ? "location" : undefined}
                    aria-label={"Abrir lista " + playlist.name}
                    title={playlist.name}
                    className={cn(
                      "flex w-full items-center rounded-lg text-left transition-colors hover:bg-surface",
                      collapsed ? "justify-center" : "gap-2.5 px-2",
                      view === "playlists" && activePlaylistId === playlist.id && "bg-card",
                    )}
                  >
                    <Cover title={playlist.name} src={playlist.artwork} mosaic={playlist.coverSources} size={30} rounded="rounded-[5px]" bordered={false} />
                    {!collapsed && <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-ink">{playlist.name}</span>
                      <span className="block truncate text-[11.5px] text-muted">{plural(playlist.trackCount, "canción", "canciones")}</span>
                    </span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-auto shrink-0 space-y-2 border-t border-line pt-3">
          {collapsed ? (
            <div className="flex justify-center">
              <IconButton label="Importar audio" size="sm" onClick={() => { void importAudio(); onNavigate(); }}>
                <Upload className="h-3.5 w-3.5" />
              </IconButton>
            </div>
          ) : (
            <Button
              variant="subtle"
              size="sm"
              icon={<Upload className="h-3.5 w-3.5" />}
              onClick={() => { void importAudio(); onNavigate(); }}
              className="w-full"
            >
              Importar
            </Button>
          )}
          <div className={cn("flex", collapsed ? "justify-center" : "justify-end")}>
            <IconButton
              label={collapsed ? "Expandir panel lateral" : "Minimizar panel lateral"}
              size="sm"
              onClick={toggleCollapsed}
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </IconButton>
          </div>
        </div>

        {!collapsed ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Cambiar el ancho del panel lateral"
            aria-valuemin={WIDTH_MIN}
            aria-valuemax={WIDTH_MAX}
            aria-valuenow={width}
            tabIndex={0}
            title="Arrastra para cambiar el ancho. Doble clic para restablecer."
            onDoubleClick={() => commitWidth(WIDTH_DEFAULT)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") {
                event.preventDefault();
                commitWidth(widthRef.current + WIDTH_STEP);
              } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                commitWidth(widthRef.current - WIDTH_STEP);
              } else if (event.key === "Home") {
                event.preventDefault();
                commitWidth(WIDTH_DEFAULT);
              }
            }}
            onPointerDown={(event) => {
              event.preventDefault();
              drag.current = { x: event.clientX, width: widthRef.current };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              if (!drag.current) return;
              const next = clampPanelWidth(
                drag.current.width + (event.clientX - drag.current.x),
                WIDTH_MIN,
                WIDTH_MAX,
                WIDTH_DEFAULT,
              );
              widthRef.current = next;
              setWidth(next);
            }}
            onPointerUp={(event) => {
              if (!drag.current) return;
              drag.current = null;
              if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId);
              }
              writePanelWidth(WIDTH_KEY, widthRef.current);
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
            className="absolute inset-y-0 right-0 z-10 hidden w-2 translate-x-1/2 cursor-col-resize touch-none outline-none hover:bg-line-strong focus-visible:bg-accent/60 lg:block"
          />
        ) : null}
      </aside>
    </>
  );
}
