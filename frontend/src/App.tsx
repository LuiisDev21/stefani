import "./styles/listening-room.css";
import "./styles/window-material.css";
import "./styles/apple-theme.css";
import { useEffect, useState } from "react";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { StartupScreen } from "./components/layout/StartupScreen";
import { TopNav } from "./components/layout/TopNav";
import { Sidebar } from "./components/layout/Sidebar";
import { PlayerBar } from "./components/layout/PlayerBar";
import { TaskbarControlsBridge } from "./player/TaskbarControlsBridge";
import { MediaSessionBridge } from "./player/MediaSessionBridge";
import { QueuePanel } from "./components/layout/QueuePanel";
import { StudyPanel } from "./components/layout/StudyPanel";
import { AboutPanel } from "./components/layout/AboutPanel";
import { AppUpdateNotice } from "./components/ui/AppUpdateNotice";
import { Toast } from "./components/ui/Toast";
import { LogoMark } from "./components/ui/Logo";
import { X } from "lucide-react";
import { PlaylistPicker } from "./components/track/PlaylistPicker";
import { CollectionView } from "./features/collection/CollectionView";
import { HomeView } from "./features/home/HomeView";
import { LibraryView } from "./features/library/LibraryView";
import { FavoritesView } from "./features/favorites/FavoritesView";
import { PlaylistsView } from "./features/playlists/PlaylistsView";
import { SettingsView } from "./features/settings/SettingsView";
import { ImmersiveView } from "./features/immersive/ImmersiveView";
import { MobileShell } from "./features/mobile/MobileShell";
import { isAndroidPlatform } from "./lib/platform";
import { useApp } from "./stores/appStore";
import { usePlayer } from "./stores/playerStore";
import { useThemeStore } from "./stores/themeStore";
import { initDownloads } from "./stores/downloadStore";
import { useKeyboardShortcuts } from "./lib/useKeyboardShortcuts";
import { api } from "./lib/api";
import "./features/mobile/mobile.css";

/** Application shell: global navigation, active view, study panel, transport. */
export default function App() {
  const ready = useApp((state) => state.ready);
  const fatalError = useApp((state) => state.fatalError);
  const view = useApp((state) => state.view);
  const pageId = useApp((state) => state.view === "collection" ? state.collection?.id : state.activePlaylist?.id);
  const immersive = useApp((state) => state.immersive);
  const pickerTrack = useApp((state) => state.pickerTrack);
  const playlists = useApp((state) => state.playlists);
  const closePicker = useApp((state) => state.closePicker);
  const sidePanel = useApp((state) => state.sidePanel);
  const panelOpen = useApp((state) => state.panelOpen);
  const closePanel = useApp((state) => state.closePanel);
  const init = useApp((state) => state.init);
  const trackLoaded = usePlayer((state) => state.current !== null);
  const currentArtwork = usePlayer((state) => state.current?.artworkUrl ?? "");
  const accentMode = useThemeStore((state) => state.accentMode);
  const refreshCoverAccent = useThemeStore((state) => state.refreshCoverAccent);
  const [navOpen, setNavOpen] = useState(false);
  const [introPlayed, setIntroPlayed] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const showSidePanel = trackLoaded || sidePanel !== "lyrics";

  // When the accent follows the cover, every track change asks for the new
  // artwork's colour; a track without artwork restores the theme's accent.
  useEffect(() => {
    if (accentMode !== "cover") return;
    void refreshCoverAccent(currentArtwork);
  }, [accentMode, currentArtwork, refreshCoverAccent]);

  // The host reloads the window when this stops arriving or reports an empty
  // tree, so a dead renderer cannot leave a black window behind.
  useEffect(() => {
    const send = () => {
      void api
        .heartbeat(
          JSON.stringify({
            root: document.querySelector("#root")?.childElementCount ?? -1,
            text: document.body.innerText.length,
            href: location.href,
            errors: window.__stefaniErrors ?? [],
          }),
        )
        .catch(() => undefined);
    };
    send();
    const id = window.setInterval(send, 3000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    void init();
    initDownloads();
  }, [init]);

  useEffect(() => {
    document.getElementById("main-content")?.scrollTo(0, 0);
  }, [view, pageId]);

  useEffect(() => {
    if (introPlayed) return;
    // A short minimum avoids a flash on fast starts. It runs alongside bootstrap.
    const timer = window.setTimeout(() => setIntroPlayed(true), 360);
    return () => window.clearTimeout(timer);
  }, [introPlayed]);

  useKeyboardShortcuts();

  if (!ready || (!fatalError && !introPlayed)) return <StartupScreen />;

  if (fatalError) {
    return (
      <div className="flex h-full items-center justify-center bg-bg px-8">
        <div className="max-w-[560px]">
          <LogoMark size={40} className="text-ink" />
          <p className="mt-6 text-[12px] font-semibold text-danger">Error al iniciar</p>
          <h1 className="mt-2 text-[34px] leading-[1.1] text-ink">STEFANI no pudo cargar sus datos</h1>
          <p className="mt-3 text-[15px] leading-[1.47] text-muted">{fatalError}</p>
          <p className="mt-3 text-[13px] leading-[1.5] text-faint">
            Revisa los registros en la carpeta de configuración de la app. Abrir la aplicación no modifica la base de
            datos, asi que puedes corregir el problema e intentarlo otra vez.
          </p>
        </div>
      </div>
    );
  }

  if (isAndroidPlatform()) return <MobileShell />;

  return (
    <TooltipProvider delayDuration={350}>
      <div className="app-shell flex h-full flex-col bg-bg">
        <div className="stage-workspace flex min-h-0 flex-1 flex-col">
          <TopNav onToggleNav={() => setNavOpen((open) => !open)} />
          <div className="relative flex min-h-0 flex-1 overflow-hidden">
            <Sidebar open={navOpen} onNavigate={() => setNavOpen(false)} />
            <main className="scroll-area min-w-0 flex-1" id="main-content" data-view={view}>
              {view === "home" && <HomeView />}
              {view === "collection" && <CollectionView />}
              {view === "library" && <LibraryView />}
              {view === "favorites" && <FavoritesView />}
              {view === "playlists" && <PlaylistsView />}
              {view === "settings" && <SettingsView />}
            </main>
            {showSidePanel ? (
              <div
                className={`app-side-panel ${panelOpen ? "panel-mobile-open flex" : "hidden lg:flex"}`}
                data-panel={sidePanel}
              >
                {panelOpen && sidePanel === "lyrics" ? (
                  <button
                    type="button"
                    aria-label="Cerrar panel"
                    onClick={closePanel}
                    className="panel-mobile-close lg:hidden"
                  >
                    <X size={18} />
                  </button>
                ) : null}
                {sidePanel === "queue" ? <QueuePanel /> : sidePanel === "about" ? <AboutPanel /> : <StudyPanel />}
              </div>
            ) : null}
          </div>
        </div>
        <PlayerBar />
        <MediaSessionBridge />
        <TaskbarControlsBridge />
        <Toast />
        <AppUpdateNotice />
        {pickerTrack && <PlaylistPicker key={pickerTrack.id} track={pickerTrack} playlists={playlists} onClose={closePicker} />}
        {immersive ? <ImmersiveView /> : null}
      </div>
    </TooltipProvider>
  );
}
