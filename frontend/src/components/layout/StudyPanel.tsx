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
  const spanishLyrics = lyrics?.language === "es";
  const showTranslation = prefs.translation && (!spanishLyrics || prefs.target !== "es");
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
    showTranslation && lyricsReady,
    hasGeneratedAnnotations && !spanishLyrics,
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
        "aria-description": syncLabel || undefined,
        "data-lyrics-state": lyrics ? (lyrics.available ? "ready" : "empty") : "none",
        "data-lyrics-lines": lines.length,
        "data-lyrics-language": lyrics?.language || undefined,
        "data-lyrics-notice": lyrics?.notice ?? "",
      }}
    >
      {!hasGeneratedAnnotations && prefs.translation && machineNotice ? (
        <p className="stage-panel-body pt-3 text-[11.5px] text-muted">{machineNotice}</p>
      ) : null}
      <div className="stage-panel-body mt-2 min-h-0 flex-1">
        <div className="mx-auto h-full w-full max-w-[860px]">
          <LyricsView
            lyrics={lyrics}
            loading={loading}
            offsetMs={offsetMs}
            showIPA={prefs.pronunciation && !spanishLyrics}
            showTranslation={showTranslation}
            translations={translations}
            onSeek={seekMs}
          />
        </div>
      </div>
      <div className="shrink-0 pb-3" />
    </SidePanel>
  );
}
