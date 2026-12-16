import { useEffect, useMemo, useRef, useState } from "react";
import { clampPanelWidth, readPanelWidth, writePanelWidth } from "../../lib/panelWidth";
import { useLyricPrefs } from "../../lib/lyricPrefs";
import { useMachineTranslations } from "../../lib/useMachineTranslations";
import { useTrackOffset } from "../../lib/useTrackOffset";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { LyricsView } from "../lyrics/LyricsView";

const WIDTH_KEY = "stefani.lyrics.width";
const WIDTH_DEFAULT = 400;
const WIDTH_MIN = 320;
const WIDTH_MAX = 1100;
const WIDTH_STEP = 24;

/**
 * Right panel: the lyrics of the current track.
 *
 * Its width is the listener's: drag the left edge (or use the arrow keys on
 * the divider) and double-click it to reset. Pronunciation, translation and
 * the timing offset live in Settings; About has its own panel in the player
 * bar, so nothing else competes with the text here.
 */
export function StudyPanel() {
  const lyrics = useApp((state) => state.lyrics);
  const loading = useApp((state) => state.lyricsLoading);
  const loadLyrics = useApp((state) => state.loadLyrics);
  const current = usePlayer((state) => state.current);
  const seekMs = usePlayer((state) => state.seekMs);
  const prefs = useLyricPrefs();
  const lines = lyrics?.lines ?? [];
  const hasGeneratedAnnotations = useMemo(
    () => lines.some((line) => line.annotation?.source === "ai"),
    [lines],
  );

  // A track can start playing from anywhere (search, queue, immersive view):
  // the panel is the single owner of loading its lyric, once per track.
  const requested = useRef<string | null>(null);
  useEffect(() => {
    if (!current?.id) return;
    if (lyrics?.trackId === current.id) {
      requested.current = current.id;
      return;
    }
    if (requested.current === current.id) return;
    requested.current = current.id;
    void loadLyrics(current.id);
  }, [current?.id, lyrics?.trackId, loadLyrics]);

  const { offsetMs } = useTrackOffset(current?.id);
  const lyricsReady = Boolean(
    current?.id && lyrics?.trackId === current.id && lyrics.available && lines.length > 0,
  );
  const { translations, notice: machineNotice } = useMachineTranslations(
    current?.id,
    prefs.translation && lyricsReady,
    hasGeneratedAnnotations,
    prefs.target,
    prefs.providers,
  );

  const [width, setWidth] = useState(() =>
    readPanelWidth(WIDTH_KEY, WIDTH_DEFAULT, WIDTH_MIN, WIDTH_MAX),
  );
  const widthRef = useRef(width);
  widthRef.current = width;
  const drag = useRef<{ x: number; width: number } | null>(null);

  const commitWidth = (value: number) => {
    const next = clampPanelWidth(value, WIDTH_MIN, WIDTH_MAX, WIDTH_DEFAULT);
    widthRef.current = next;
    setWidth(next);
    writePanelWidth(WIDTH_KEY, next);
  };

  const syncLabel = lyrics?.available
    ? lyrics.hasWords
      ? "palabra por palabra"
      : lyrics.sync === "UNSYNCED"
        ? "sin sincronizar"
        : "por verso"
    : "";

  return (
    <aside
      className="relative flex h-full shrink-0 flex-col bg-bg"
      style={{ width: `${width}px`, maxWidth: "calc(100vw - 300px)" }}
      data-lyrics-state={lyrics ? (lyrics.available ? "ready" : "empty") : "none"}
      data-lyrics-lines={lines.length}
      data-lyrics-notice={lyrics?.notice ?? ""}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Cambiar el ancho del panel de letras"
        aria-valuemin={WIDTH_MIN}
        aria-valuemax={WIDTH_MAX}
        aria-valuenow={width}
        tabIndex={0}
        title="Arrastra para cambiar el ancho. Doble clic para restablecer."
        onDoubleClick={() => commitWidth(WIDTH_DEFAULT)}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            commitWidth(widthRef.current + WIDTH_STEP);
          } else if (event.key === "ArrowRight") {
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
            drag.current.width + (drag.current.x - event.clientX),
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
        className="absolute inset-y-0 left-0 z-10 w-2 -translate-x-1/2 cursor-col-resize touch-none outline-none hover:bg-line-strong focus-visible:bg-accent/60"
      />

      <div className="px-6 pt-5">
        <div className="mx-auto w-full max-w-[860px]">
          <div className="flex min-w-0 items-center gap-2">
            <p className="text-[17px] font-semibold tracking-[-0.02em] text-ink" title={syncLabel || undefined}>
              Letra
            </p>
            {!lyrics?.available && loading && current ? (
              <span className="truncate text-[11px] text-muted">Buscando…</span>
            ) : null}
          </div>
          {!hasGeneratedAnnotations && prefs.translation && Object.keys(translations).length > 0 ? (
            <p className="mt-2 text-[10.5px] text-faint">Traducción automática</p>
          ) : null}
          {!hasGeneratedAnnotations && prefs.translation && machineNotice ? (
            <p className="mt-2 text-[10.5px] text-faint">{machineNotice}</p>
          ) : null}
        </div>
      </div>

      <div className="mt-4 min-h-0 flex-1 px-6">
        <div className="mx-auto h-full w-full max-w-[860px]">
          <LyricsView
            lyrics={lyrics}
            loading={loading}
            offsetMs={offsetMs}
            showIPA={prefs.pronunciation}
            showTranslation={prefs.translation}
            translations={translations}
            onSeek={seekMs}
          />
        </div>
      </div>
      <div className="shrink-0 pb-3" />
    </aside>
  );
}
