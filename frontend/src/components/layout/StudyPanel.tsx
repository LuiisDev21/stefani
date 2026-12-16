import { useEffect, useMemo, useRef } from "react";
import { useLyricPrefs } from "../../lib/lyricPrefs";
import { useMachineTranslations } from "../../lib/useMachineTranslations";
import { useTrackOffset } from "../../lib/useTrackOffset";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { LyricsView } from "../lyrics/LyricsView";
import { SidePanel } from "./SidePanel";

/**
 * Right panel: the lyrics of the current track.
 *
 * It shares the resizable shell and persisted width with the About and queue
 * tabs, so dragging the divider resizes all three. Pronunciation, translation
 * and the timing offset live in Settings, not in this panel.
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

  const syncLabel = lyrics?.available
    ? lyrics.hasWords
      ? "palabra por palabra"
      : lyrics.sync === "UNSYNCED"
        ? "sin sincronizar"
        : "por verso"
    : "";

  return (
    <SidePanel
      label="Letra"
      resizeLabel="Cambiar el ancho del panel de letras"
      dataAttributes={{
        "data-lyrics-state": lyrics ? (lyrics.available ? "ready" : "empty") : "none",
        "data-lyrics-lines": lines.length,
        "data-lyrics-notice": lyrics?.notice ?? "",
      }}
    >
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
    </SidePanel>
  );
}
