import { useEffect, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { useApp } from "../../stores/appStore";
import { Toast } from "../../components/ui/Toast";
import { PlaylistPicker } from "../../components/track/PlaylistPicker";
import { MediaSessionBridge } from "../../player/MediaSessionBridge";
import { FavoritesView } from "../favorites/FavoritesView";
import { CollectionView } from "../collection/CollectionView";
import { PlaylistsView } from "../playlists/PlaylistsView";
import { MobileSettingsView } from "./MobileSettingsView";
import { MobileHome } from "./MobileHome";
import { MobileSearchView } from "./MobileSearchView";
import { MobileLibraryView } from "./MobileLibraryView";
import { MobileMiniPlayer } from "./MobileMiniPlayer";
import { MobileTabBar, type MobileTab } from "./MobileTabBar";
import { MobileNavRail } from "./MobileNavRail";
import { MobileCollectionsLayout } from "./MobileCollectionsLayout";
import { useAdaptiveLayout } from "./useAdaptiveLayout";
import { MobileNowPlaying } from "./MobileNowPlaying";
import { MobileSheet } from "./MobileSheet";

const VIEW_TITLES: Record<string, string> = {
  home: "Inicio",
  library: "Biblioteca",
  favorites: "Favoritos",
  playlists: "Listas",
  settings: "Ajustes",
};

/**
 * Android shell: its own composition, not the desktop studio squeezed.
 * Header + scrollable content + mini player + bottom tab bar, with a
 * full-screen player and sheet overlays. System Back is routed through
 * window.__stefaniAndroidBack from MainActivity.
 */
export function MobileShell() {
  const layout = useAdaptiveLayout();
  const rail = layout.windowClass !== "compact";
  const [imeOpen, setImeOpen] = useState(false);

  useEffect(() => {
    let baseline = window.innerHeight;
    const update = () => {
      const active = document.activeElement;
      const editing =
        active instanceof HTMLElement &&
        (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable);
      const viewport = window.visualViewport;
      const shrunk =
        baseline - window.innerHeight > 120 || (viewport ? baseline - viewport.height > 120 : false);
      if (!editing) baseline = window.innerHeight;
      setImeOpen(editing && shrunk);
    };
    update();
    window.addEventListener("resize", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    return () => {
      window.removeEventListener("resize", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
    };
  }, []);
  const view = useApp((state) => state.view);
  const activePlaylist = useApp((state) => state.activePlaylist);
  const collection = useApp((state) => state.collection);
  const historyIndex = useApp((state) => state.historyIndex);
  const back = useApp((state) => state.back);
  const go = useApp((state) => state.go);
  const immersive = useApp((state) => state.immersive);
  const pickerTrack = useApp((state) => state.pickerTrack);
  const playlists = useApp((state) => state.playlists);
  const closePicker = useApp((state) => state.closePicker);
  const focusToken = useApp((state) => state.searchFocus);

  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef(searchOpen);
  searchRef.current = searchOpen;

  useEffect(() => {
    if (focusToken > 0) setSearchOpen(true);
  }, [focusToken]);

  useEffect(() => {
    const handler = (): boolean => {
      const app = useApp.getState();
      if (app.pickerTrack) {
        app.closePicker();
        return true;
      }
      if (app.panelOpen) {
        app.closePanel();
        return true;
      }
      if (app.immersive) {
        app.setImmersive(false);
        return true;
      }
      if (searchRef.current) {
        setSearchOpen(false);
        return true;
      }
      const subPage =
        app.view === "collection" ||
        app.view === "favorites" ||
        (app.view === "playlists" && app.activePlaylist !== null);
      if (subPage) {
        if (app.historyIndex > 0) app.back();
        else app.go("home");
        return true;
      }
      if (app.view !== "home") {
        app.go("home");
        return true;
      }
      return false;
    };
    (window as unknown as { __stefaniAndroidBack?: () => boolean }).__stefaniAndroidBack = handler;
    return () => {
      const target = window as unknown as { __stefaniAndroidBack?: () => boolean };
      if (target.__stefaniAndroidBack === handler) delete target.__stefaniAndroidBack;
    };
  }, []);

  const title = searchOpen
    ? "Buscar"
    : view === "collection"
      ? collection?.title || "Colección"
      : VIEW_TITLES[view] || "STEFANI";

  const subPage =
    view === "collection" ||
    view === "favorites" ||
    (view === "playlists" && activePlaylist !== null);
  const showBack = !searchOpen && subPage;

  const activeTab: MobileTab | null = searchOpen
    ? "search"
    : view === "home"
      ? "home"
      : view === "library" || view === "favorites"
        ? "library"
        : view === "playlists"
          ? "playlists"
          : view === "settings"
            ? "settings"
            : null;

  const onTab = (tab: MobileTab) => {
    if (tab === "search") {
      setSearchOpen(true);
      return;
    }
    setSearchOpen(false);
  };

  const onBack = () => {
    if (historyIndex > 0) back();
    else go("home");
  };

  return (
    <TooltipProvider delayDuration={350}>
      <div
        className="mobile-shell"
        data-layout={layout.windowClass}
        data-orientation={layout.orientation}
        data-ime={imeOpen ? "open" : undefined}
      >
        {rail ? <MobileNavRail active={activeTab} onSelect={onTab} /> : null}
        <div className="m-shell-main">
          {view === "settings" && !searchOpen ? (
            <MobileSettingsView />
          ) : (
            <>
              <header className="m-header">
                <div className="m-header-lead">
                  {showBack ? (
                    <button type="button" className="m-icon-btn m-header-back" onClick={onBack} aria-label="Retroceder">
                      <ChevronLeft size={24} aria-hidden="true" />
                    </button>
                  ) : null}
                  <h1 className="m-header-title">{title}</h1>
                </div>
              </header>

              <main className="m-scroll" id="mobile-main" aria-label="Contenido">
                {searchOpen ? (
                  <MobileSearchView />
                ) : view === "home" ? (
                  <MobileHome openSearch={() => setSearchOpen(true)} />
                ) : view === "library" ? (
                  <MobileLibraryView openSearch={() => setSearchOpen(true)} />
                ) : view === "favorites" ? (
                  <FavoritesView />
                ) : view === "collection" ? (
                  <MobileCollectionsLayout kind="collection">
                    <CollectionView />
                  </MobileCollectionsLayout>
                ) : view === "playlists" ? (
                  <MobileCollectionsLayout kind="playlists">
                    <PlaylistsView />
                  </MobileCollectionsLayout>
                ) : null}
              </main>
            </>
          )}

          <div className="m-dock">
            <MobileMiniPlayer />
            {rail ? null : <MobileTabBar active={activeTab} onSelect={onTab} />}
          </div>
        </div>

        <MobileSheet />
        {immersive ? <MobileNowPlaying /> : null}
        <MediaSessionBridge />
        <Toast />
        {pickerTrack ? (
          <PlaylistPicker key={pickerTrack.id} track={pickerTrack} playlists={playlists} onClose={closePicker} />
        ) : null}
      </div>
    </TooltipProvider>
  );
}
