import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { LoaderCircle, Minimize2, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { formatTime } from "../../lib/format";
import { useDuration, usePlaybackTime } from "../../player/clock";
import type { Track } from "../../lib/types";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { api } from "../../lib/api";
import { AmbientBackdrop } from "./AmbientBackdrop";
import { WavyProgress } from "../../components/ui/WavyProgress";
import { IconButton } from "../../components/ui/IconButton";
import { LyricsView } from "../../components/lyrics/LyricsView";
import { useLyricPrefs } from "../../lib/lyricPrefs";
import { useMachineTranslations } from "../../lib/useMachineTranslations";
import { hiResArtwork } from "../../lib/artwork";
import { useTrackOffset } from "../../lib/useTrackOffset";
import type { CoverArt } from "../../lib/coverArt";
import { buildImmersiveContrast, lyricPaletteStyle } from "../../lib/lyricContrast";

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
  const { offsetMs } = useTrackOffset(current?.id);

  const desktop = useApp((state) => state.info?.desktop ?? true);
  const prefs = useLyricPrefs();
  const [coverArt, setCoverArt] = useState<CoverArt | null>(null);
  const artworkUrl = current?.artworkUrl ? hiResArtwork(current.artworkUrl) : undefined;
  const contrast = useMemo(() => buildImmersiveContrast(coverArt), [coverArt]);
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
    prefs.translation && lyricsReady,
    hasGeneratedAnnotations,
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

  return (
    <div
      className="immersive-enter fixed inset-0 z-30 flex flex-col overflow-hidden bg-[#0b0b0c] text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Modo inmersivo"
      style={palette as CSSProperties}
      onKeyDown={(event) => {
        if (event.key === "Escape") setImmersive(false);
      }}
    >
      <AmbientBackdrop
        url={artworkUrl}
        active={playing && Boolean(current)}
        onArtwork={setCoverArt}
      />

      <header
        className="relative z-10 h-10 shrink-0"
        style={{ ["--wails-draggable" as string]: "drag" }}
      />

      <main className="relative z-10 flex min-h-0 flex-1 items-center gap-[clamp(28px,4.5vw,88px)] px-[clamp(20px,5vw,96px)] py-6">
        <section className="hidden w-[clamp(240px,31vw,560px)] shrink-0 self-center sm:block">
          <div className="aspect-square w-full overflow-hidden rounded-[12px] bg-white/[0.06] shadow-[var(--shadow-product)]">
            {current?.artworkUrl ? (
              <img src={hiResArtwork(current.artworkUrl)} alt="" className="h-full w-full object-cover" draggable={false} />
            ) : (
              <div className="flex h-full items-center justify-center text-[clamp(48px,6vw,96px)] font-semibold text-white/20">
                {current ? initials(current.title) : ""}
              </div>
            )}
          </div>
          <div className="mt-5 min-w-0">
            <h2 className="truncate text-[clamp(18px,1.7vw,23px)] font-semibold tracking-[-0.4px] text-white">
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
          className="relative min-h-0 min-w-0 flex-1 self-stretch pl-[clamp(0px,2.5vw,56px)]"
          aria-label="Letra"
        >
          <LyricsView
            lyrics={lyrics}
            loading={loading}
            offsetMs={offsetMs}
            showIPA={prefs.pronunciation}
            showTranslation={prefs.translation}
            translations={translations}
            palette={palette}
            immersive
            onSeek={seekMs}
          />
        </section>
      </main>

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
            className="mx-1 flex h-12 w-12 items-center justify-center rounded-full bg-white text-black transition-transform active:scale-[0.96] disabled:opacity-40"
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
