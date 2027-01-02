import { PlaylistSongButton } from "../../components/track/PlaylistSongButton";
import { SleeveEntrance } from "./SleeveEntrance";
import { useEffect, useMemo, useState, useRef, type RefObject, type CSSProperties } from "react";
import { LoaderCircle, Minimize2, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { formatTime } from "../../lib/format";
import { cn } from "../../lib/cn";
import { useDuration, usePlaybackTime } from "../../player/clock";
import type { Track } from "../../lib/types";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { useThemeStore } from "../../stores/themeStore";
import { useCoverPulse } from "./useCoverPulse";
import { api } from "../../lib/api";
import { AmbientBackdrop } from "./AmbientBackdrop";
import { coverCache } from "../../lib/coverCache";
import { WavyProgress } from "../../components/ui/WavyProgress";
import { IconButton } from "../../components/ui/IconButton";
import { LyricsView } from "../../components/lyrics/LyricsView";
import { useLyricPrefs } from "../../lib/lyricPrefs";
import { useMachineTranslations } from "../../lib/useMachineTranslations";
import { hiResArtwork } from "../../lib/artwork";
import { useTrackOffset } from "../../lib/useTrackOffset";
import type { CoverArt } from "../../lib/coverArt";
import { buildImmersiveContrast, lyricPaletteStyle } from "../../lib/lyricContrast";

const SCENE_KEY = "stefani:immersive-scene:v1";
type Scene = "cover" | "classic";

function initialScene(): Scene {
  try { return window.localStorage.getItem(SCENE_KEY) === "classic" ? "classic" : "cover"; }
  catch { return "cover"; }
}

/** Keep the last decoded sleeve until the new image can actually be painted. */
function CoverScene({ url, enteredWithSleeve, pulseRef }: { url?: string; enteredWithSleeve: boolean; pulseRef: RefObject<HTMLDivElement | null> }) {
  const initialUrl = useState(url)[0];
  const [art, setArt] = useState<{ current?: string; previous?: string }>({});
  useEffect(() => {
    if (!url) { setArt({}); return; }
    let cancelled = false;
    const image = new Image();
    const show = () => {
      if (!cancelled) setArt((last) => last.current === url ? last : { current: url, previous: last.current });
    };
    image.onload = () => {
      if (typeof image.decode === "function") void image.decode().then(show, show);
      else show();
    };
    image.onerror = () => { if (!cancelled) setArt({}); };
    image.src = url;
    return () => { cancelled = true; image.onload = null; image.onerror = null; };
  }, [url]);

  return (
    <div className="immersive-cover-scene" aria-hidden="true">
      <div className="immersive-cover-pulse-layer" ref={pulseRef} data-cover-pulse>
        {art.previous && <img src={art.previous} alt="" draggable={false} data-cover-previous />}
        {art.current && (
          <img
            key={art.current}
            src={art.current}
            alt=""
            draggable={false}
            data-cover-current
            data-sleeve-initial={enteredWithSleeve && art.current === initialUrl && !art.previous || undefined}
            onAnimationEnd={() => setArt((last) => last.current === art.current ? { current: art.current } : last)}
          />
        )}
      </div>
    </div>
  );
}

/** Two initials for the artwork placeholder. */
function initials(title: string): string {
  return title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Immersive study mode.
 *
 * Layout follows the reference player: the artwork and the song credits take
 * the left column, the lyric owns the right one, and the cover paints a
 * warped, pre-blurred backdrop behind both. Emphasis is bright white with a
 * soft white glow; unsung words and inactive lines stay grey, with a contrast
 * palette and scrim adapted to the cover's luminance.
 */
export function ImmersiveView() {
  const setImmersive = useApp((state) => state.setImmersive);
  const lyrics = useApp((state) => state.lyrics);
  const loading = useApp((state) => state.lyricsLoading);

  const current = usePlayer((state) => state.current);
  const playing = usePlayer((state) => state.playing);
  const trackLoading = usePlayer((state) => state.loading);
  const toggle = usePlayer((state) => state.toggle);
  const next = usePlayer((state) => state.next);
  const previous = usePlayer((state) => state.previous);
  const seekMs = usePlayer((state) => state.seekMs);
  const volume = usePlayer((state) => state.volume);
  const muted = usePlayer((state) => state.muted);
  const setVolume = usePlayer((state) => state.setVolume);
  const toggleMute = usePlayer((state) => state.toggleMute);
  const { offsetMs } = useTrackOffset(current?.id);

  const desktop = useApp((state) => state.info?.desktop ?? true);
  const prefs = useLyricPrefs();
  const spanishLyrics = lyrics?.language === "es";
  const showTranslation = prefs.translation && (!spanishLyrics || prefs.target !== "es");
  const [scene, setScene] = useState<Scene>(initialScene);
  const [sceneChanged, setSceneChanged] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const pulseEnabled = useThemeStore((state) => state.immersiveCoverPulse);
  const isApple = useThemeStore((state) => state.themeId === "apple");
  const pulseRef = useCoverPulse(pulseEnabled && playing && !trackLoading && !!current?.artworkUrl, scene, current?.id);
  const [coverArt, setCoverArt] = useState<CoverArt | null>(null);
  const classic = scene === "classic" || isApple;
  const [sleeveOrigin] = useState(() => {
    if (typeof document === "undefined") return null;
    const image = document.querySelector<HTMLImageElement>("[data-player-cover-image]");
    if (!image?.complete || !image.naturalWidth || image.getAttribute("src") !== current?.artworkUrl) return null;
    const rect = image.getBoundingClientRect();
    return rect.width ? { url: image.src, x: rect.x, y: rect.y, size: rect.width } : null;
  });
  function selectScene(next: Scene) {
    if (next === scene) return;
    setSceneChanged(true);
    setScene(next);
    try { window.localStorage.setItem(SCENE_KEY, next); } catch { /* Optional preference. */ }
  }
  const artworkUrl = current?.artworkUrl ? hiResArtwork(current.artworkUrl) : undefined;
  const contrast = useMemo(() => buildImmersiveContrast(classic ? coverArt : null), [classic, coverArt]);
  const palette = useMemo(() => lyricPaletteStyle(contrast), [contrast]);
  const lines = lyrics?.lines ?? [];
  const hasGeneratedAnnotations = useMemo(
    () => lines.some((line) => line.annotation?.source === "ai"),
    [lines],
  );
  const lyricsReady = Boolean(
    current?.id && lyrics?.trackId === current.id && lyrics.available && lines.length > 0,
  );
  const { translations } = useMachineTranslations(
    current?.id,
    showTranslation && lyricsReady,
    hasGeneratedAnnotations && !spanishLyrics,
    prefs.target,
    prefs.providers,
  );

  useEffect(() => {
    if (!desktop) return;
    void api.windowSetFullscreen(true).catch(() => undefined);
    return () => {
      void api.windowSetFullscreen(false).catch(() => undefined);
    };
  }, [desktop]);

  useEffect(() => { dialog.current?.focus({ preventScroll: true }); }, []);

  useEffect(() => () => coverCache.clear(), []);

  return (
    <div
      ref={dialog}
      tabIndex={-1}
      className={cn(
        "immersive-enter outline-none fixed inset-0 z-30 flex flex-col overflow-hidden bg-[#0b0b0c] text-white",
        isApple && "immersive-apple",
      )}
      role="dialog"
      aria-modal="true"
      aria-label="Modo inmersivo"
      data-immersive-scene={scene}
      data-apple-theme={isApple || undefined}
      data-scene-changed={sceneChanged || undefined}
      data-sleeve-entry={Boolean(sleeveOrigin) || undefined}
      style={isApple ? undefined : (palette as CSSProperties)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setImmersive(false);
      }}
    >
      {!isApple ? (
        <>
          {classic ? (
            <AmbientBackdrop url={artworkUrl} active={playing && Boolean(current)} onArtwork={setCoverArt} />
          ) : (
            <CoverScene url={artworkUrl} enteredWithSleeve={Boolean(sleeveOrigin)} pulseRef={pulseRef} />
          )}
          <SleeveEntrance source={sleeveOrigin} />
        </>
      ) : null}
      <header className="relative z-10 flex h-12 shrink-0 justify-end px-[clamp(16px,5vw,96px)] pt-3">
        {isApple ? (
          <>
            <div className="immersive-apple-capsule" role="group" aria-label="Controles de la vista inmersiva">
              <button
                type="button"
                onClick={() => setImmersive(false)}
                aria-label="Salir del modo inmersivo"
                title="Salir del modo inmersivo"
              >
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="immersive-apple-volume" role="group" aria-label="Volumen">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? "Activar sonido" : "Silenciar"}
                title={muted ? "Activar sonido" : "Silenciar"}
              >
                {muted || volume === 0 ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
              </button>
              <input
                type="range"
                aria-label="Nivel de volumen"
                min="0"
                max="1"
                step="0.01"
                value={muted ? 0 : volume}
                onChange={(event) => setVolume(Number(event.target.value))}
              />
            </div>
          </>
        ) : (
          <div role="group" aria-label="Estilo inmersivo" className="immersive-style-switch" data-scene={scene}>
            <span aria-hidden="true" className="immersive-style-thumb" />
            <button
              type="button"
              aria-pressed={!classic}
              className="immersive-style-option"
              onClick={() => selectScene("cover")}
            >Portada</button>
            <button
              type="button"
              aria-pressed={classic}
              className="immersive-style-option"
              onClick={() => selectScene("classic")}
            >Clásico</button>
          </div>
        )}
      </header>

      <main className={cn("immersive-scene-content relative z-10 flex min-h-0 flex-1 gap-[clamp(24px,4vw,72px)] px-[clamp(20px,5vw,96px)] py-6", classic ? "items-center" : "items-end")}>
        <section className={cn("hidden shrink-0 sm:block", classic ? "w-[clamp(240px,31vw,560px)] self-center" : "w-[clamp(200px,34vw,570px)] pb-6")}>
          {classic ? <div data-sleeve-target className="aspect-square w-full overflow-hidden rounded-[12px] bg-white/[0.06] shadow-[var(--shadow-product)]">
            {current?.artworkUrl ? (
              <div className="h-full w-full" ref={pulseRef} data-cover-pulse>
                <img src={hiResArtwork(current.artworkUrl)} alt="" className="h-full w-full object-cover" draggable={false} />
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-[clamp(48px,6vw,96px)] font-semibold text-white/20">
                {current ? initials(current.title) : ""}
              </div>
            )}
          </div> : null}
          <div className={cn("min-w-0", classic && "mt-5")}>
            <h2 className={cn("truncate font-semibold tracking-[-0.035em] text-white", classic ? "text-[clamp(18px,1.7vw,23px)]" : "text-[clamp(22px,3vw,48px)] leading-tight")}>
              {current?.title ?? "Sin canción"}
            </h2>
            <p
              className="mt-0.5 truncate text-[clamp(13px,1.1vw,15px)]"
              style={{ color: "var(--lyric-dim, rgba(255,255,255,0.55))" }}
            >
              {current?.artist ?? "Elige una canción"}
            </p>
          </div>
        </section>

        <section
          className={cn("relative min-h-0 min-w-0 flex-1 self-stretch", classic ? "pl-[clamp(0px,2.5vw,56px)]" : "pr-0")}
          aria-label="Letra"
        >
          <LyricsView
            lyrics={lyrics}
            loading={loading}
            offsetMs={offsetMs}
            showIPA={prefs.pronunciation && !spanishLyrics}
            showTranslation={showTranslation}
            translations={translations}
            palette={isApple ? undefined : palette}
            immersive
            onSeek={seekMs}
          />
        </section>
      </main>

      {isApple ? (
        <>
          <footer className="relative z-10 immersive-apple-footer">
            <div className="immersive-apple-progress">
              <ImmersiveProgress current={current} playing={playing} onSeek={seekMs} />
            </div>
            <div className="immersive-apple-controls">
              <IconButton label="Anterior" onClick={previous} disabled={!current}>
                <SkipBack className="h-5 w-5" />
              </IconButton>
              <button
                type="button"
                onClick={toggle}
                disabled={!current || trackLoading}
                aria-label={trackLoading ? "Cargando" : playing ? "Pausar" : "Reproducir"}
                className="transport-play flex h-12 w-12 items-center justify-center rounded-full bg-white text-black transition-transform active:scale-[0.96] disabled:opacity-40"
              >
                {trackLoading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : playing ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>
              <IconButton label="Siguiente" onClick={next} disabled={!current}>
                <SkipForward className="h-5 w-5" />
              </IconButton>
            </div>
          </footer>
          {current ? (
            <div className="immersive-apple-dock">
              <PlaylistSongButton track={current} className="text-white hover:bg-white/10" />
            </div>
          ) : null}
        </>
      ) : (
        <footer className="relative z-10 flex items-center gap-3 px-[clamp(20px,6vw,110px)] pb-5">
          <div className="flex items-center gap-1">
            <IconButton label="Anterior" onClick={previous} disabled={!current}>
              <SkipBack className="h-4 w-4" />
            </IconButton>
            <button
              type="button"
              onClick={toggle}
              disabled={!current || trackLoading}
              aria-label={trackLoading ? "Cargando" : playing ? "Pausar" : "Reproducir"}
              className="transport-play mx-1 flex h-12 w-12 items-center justify-center rounded-full bg-white text-black transition-transform active:scale-[0.96] disabled:opacity-40"
            >
              {trackLoading ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : playing ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
            </button>
            <IconButton label="Siguiente" onClick={next} disabled={!current}>
              <SkipForward className="h-4 w-4" />
            </IconButton>
          </div>

          <ImmersiveProgress current={current} playing={playing} onSeek={seekMs} />
          {current && <PlaylistSongButton track={current} className="shrink-0 text-white hover:bg-white/10" />}
          <button
            type="button"
            onClick={() => setImmersive(false)}
            aria-label="Salir del modo inmersivo"
            title="Salir del modo inmersivo"
            className="ml-1 flex h-9 w-9 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Minimize2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </footer>
      )}
    </div>
  );
}

/**
 * Live position for the immersive footer. Only this little tree subscribes to
 * the clock, so the artwork, the backdrop and the whole lyric list are not
 * re-rendered sixty times a second.
 */
function ImmersiveProgress({
  current,
  playing,
  onSeek,
}: {
  current: Track | null;
  playing: boolean;
  onSeek: (ms: number) => void;
}) {
  const timeMs = usePlaybackTime();
  const durationMs = useDuration();
  const totalMs = durationMs || current?.durationMs || 0;
  return (
    <>
      <span
        className="w-10 text-right text-[11px] tnum"
        style={{ color: "var(--lyric-faint, rgba(255,255,255,0.4))" }}
      >
        {formatTime(timeMs)}
      </span>
      <WavyProgress
        valueMs={Math.min(timeMs, totalMs)}
        totalMs={totalMs}
        onSeek={onSeek}
        seed={current?.id}
        playing={playing}
        tone="dark"
        className="min-w-0 flex-1"
        disabled={!current?.playable}
      />
      <span
        className="w-10 text-[11px] tnum"
        style={{ color: "var(--lyric-faint, rgba(255,255,255,0.4))" }}
      >
        {formatTime(totalMs)}
      </span>
    </>
  );
}
