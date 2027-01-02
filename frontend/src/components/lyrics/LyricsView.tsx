import { ArrowDown, LoaderCircle, Music4 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { clock, useDuration } from "../../player/clock";
import { frameScheduler } from "../../lib/frameScheduler";
import { activeLineIndex, lyricClockMs, SCROLL_LEAD_MS, scrollDurationMs, scrollEase } from "../../lib/timeline";
import { useLyricPrefs } from "../../lib/lyricPrefs";
import type { Line, Lyrics } from "../../lib/types";
import { EmptyState } from "../ui/EmptyState";
import { Button } from "../ui/Button";
import { LyricLine } from "./LyricLine";

interface LyricsViewProps {
  lyrics: Lyrics | null;
  loading: boolean;
  offsetMs: number;
  showIPA: boolean;
  showTranslation: boolean;
  /** Machine translations keyed by line id; shown when the AI annotation has none. */
  translations?: Record<string, string>;
  immersive?: boolean;
  /** CSS custom properties that adapt lyric colours to the backdrop. */
  palette?: Record<string, string>;
  onSeek: (ms: number) => void;
}

const NO_TIMED_LINES: Line[] = [];

const DEFAULT_PALETTE: Record<string, string> = {
  "--lyric-emphasis": "var(--color-ink)",
  "--lyric-dim": "var(--color-muted)",
  "--lyric-faint": "var(--color-faint)",
  "--lyric-glow-rgb": "255, 255, 255",
};

/**
 * The active line index, without subscribing the whole column to the clock.
 * The clock publishes at animation-frame rate; here only a change of index
 * re-renders the list, and the active line subscribes on its own.
 */
function useActiveLineIndex(lines: Line[], offsetMs: number, hasWords: boolean): number {
  return useSyncExternalStore(
    clock.subscribe,
    () =>
      lines.length === 0
        ? -1
        : activeLineIndex(lines, lyricClockMs(clock.getSnapshot().timeMs, hasWords, offsetMs)),
    () => -1,
  );
}

/** The lyric line the view scrolls to: half a second ahead of the sung one. */
function useScrollLineIndex(lines: Line[], offsetMs: number, hasWords: boolean): number {
  return useSyncExternalStore(
    clock.subscribe,
    () =>
      lines.length === 0
        ? -1
        : activeLineIndex(
            lines,
            lyricClockMs(clock.getSnapshot().timeMs, hasWords, offsetMs) + SCROLL_LEAD_MS,
          ),
    () => -1,
  );
}

/**
 * One line in the list. Every line uses this same component so React keeps
 * the DOM node when a line enters or leaves the active state and the CSS
 * transitions (opacity, blur, scale) can animate instead of snapping.
 * Only the active line subscribes to the clock at animation-frame rate.
 */
function LiveLyricLine(
  props: Omit<React.ComponentProps<typeof LyricLine>, "timeMs"> & {
    offsetMs: number;
    hasWords: boolean;
  },
) {
  const { active, offsetMs, hasWords, ...rest } = props;
  const timeMs = useSyncExternalStore(
    clock.subscribe,
    () => (active ? lyricClockMs(clock.getSnapshot().timeMs, hasWords, offsetMs) : 0),
    () => 0,
  );
  return <LyricLine {...rest} active={active} timeMs={timeMs} />;
}

/**
 * Scrollable lyric column.
 *
 * Autoscroll follows the active line with an eased animation; a wheel, touch,
 * keyboard or scrollbar movement pauses it and offers a "follow again" control.
 */
export function LyricsView({
  lyrics,
  loading,
  offsetMs,
  showIPA,
  showTranslation,
  translations,
  immersive,
  palette,
  onSeek,
}: LyricsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef(new Map<string, HTMLLIElement>());
  const [manual, setManual] = useState(false);
  const manualTimer = useRef<number | null>(null);
  const scrollTimer = useRef<number | null>(null);
  const scrollAnim = useRef<{
    stop: () => void;
    startTop: number;
    target: number;
    startedAt: number;
    duration: number;
  } | null>(null);
  const programmatic = useRef(false);

  const lines = lyrics?.lines ?? [];
  const hasWords = Boolean(lyrics?.hasWords);
  const staticVideoLyrics = lyrics?.sync === "UNSYNCED" && Boolean(lyrics.notice);
  const timedLines = staticVideoLyrics ? NO_TIMED_LINES : lines;
  const activeIndex = useActiveLineIndex(timedLines, offsetMs, hasWords);
  const scrollIndex = useScrollLineIndex(timedLines, offsetMs, hasWords);
  const durationMs = useDuration();
  const prefs = useLyricPrefs();

  const lineEndFor = (index: number, line: Line): number | undefined => {
    const next = lines[index + 1];
    if (next && next.startMs > line.startMs) return next.startMs;
    if (index === lines.length - 1 && durationMs > line.startMs) return durationMs;
    return undefined;
  };

  const stopScrollAnimation = useCallback(() => {
    if (scrollAnim.current) {
      scrollAnim.current.stop();
      scrollAnim.current = null;
    }
    if (scrollTimer.current) {
      window.clearTimeout(scrollTimer.current);
      scrollTimer.current = null;
    }
  }, []);

  const pauseAutoscroll = useCallback(() => {
    stopScrollAnimation();
    programmatic.current = false;
    setManual(true);
    if (manualTimer.current) window.clearTimeout(manualTimer.current);
    manualTimer.current = window.setTimeout(() => setManual(false), 6000);
  }, [stopScrollAnimation]);

  useEffect(() => {
    return () => {
      stopScrollAnimation();
      if (manualTimer.current) window.clearTimeout(manualTimer.current);
    };
  }, [stopScrollAnimation]);

  useEffect(() => {
    if (manual || scrollIndex < 0) return;
    const line = lines[scrollIndex];
    const node = line ? lineRefs.current.get(line.id) : null;
    const container = containerRef.current;
    if (!node || !container) return;

    const anchor = immersive ? 0.42 : 0.35;
    const maxTop = Math.max(0, container.scrollHeight - container.clientHeight);
    const target = Math.min(maxTop, Math.max(0, node.offsetTop - container.clientHeight * anchor));

    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!prefs.animate || reduceMotion) {
      stopScrollAnimation();
      programmatic.current = false;
      container.scrollTop = target;
      return;
    }

    // Retarget from wherever the column is now (an interrupted animation keeps
    // moving from its current position instead of jumping back to the start).
    stopScrollAnimation();
    const startTop = container.scrollTop;
    const delta = target - startTop;
    if (Math.abs(delta) < 1) {
      container.scrollTop = target;
      programmatic.current = false;
      return;
    }

    programmatic.current = true;
    const anim = {
      stop: () => {},
      startTop,
      target,
      startedAt: performance.now(),
      duration: scrollDurationMs(delta),
    };
    const step = (now: number) => {
      if (scrollAnim.current !== anim) return;
      const progress = Math.min(
        1,
        Math.max(0, (now - anim.startedAt) / anim.duration),
      );
      container.scrollTop = anim.startTop + delta * scrollEase(progress);
      if (progress < 1) return;
      anim.stop();
      scrollAnim.current = null;
      // Let the final scroll event land while we still own the scrollbar.
      scrollTimer.current = window.setTimeout(() => {
        programmatic.current = false;
        scrollTimer.current = null;
      }, 180);
    };
    scrollAnim.current = anim;
    anim.stop = frameScheduler.subscribe(step);
  }, [scrollIndex, manual, lines, immersive, prefs.animate, stopScrollAnimation]);

  const handleScrollKey = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End"].includes(event.key)) {
        pauseAutoscroll();
      }
    },
    [pauseAutoscroll],
  );

  if (loading) {
    return (
      <div className="space-y-3 px-1 py-2" aria-busy="true" aria-label="Cargando letra">
        {[88, 72, 94, 64, 80, 68].map((width, index) => (
          <div
            key={index}
            className="h-6 animate-pulse rounded bg-surface/70"
            style={{ width: `${width}%` }}
          />
        ))}
      </div>
    );
  }

  if (!lyrics || !lyrics.available || lines.length === 0) {
    return (
      <EmptyState
        icon={<Music4 className="h-5 w-5" aria-hidden="true" />}
        title="Todavía no hay letra"
        description={lyrics?.notice || "Elige una canción para cargar su letra."}
      />
    );
  }

  if (staticVideoLyrics) {
    return (
      <div className="scroll-area h-full px-4 pb-16 pt-4" aria-label="Letra sin sincronizar">
        <p className="mb-5 text-sm text-muted">{lyrics.notice}</p>
        <ol className="space-y-3 text-ink">
          {lines.map((line) => <li key={line.id}>{line.text}</li>)}
        </ol>
      </div>
    );
  }

  return (
    <div
      className="relative h-full"
      data-lyric-palette={immersive ? "adaptive" : "theme"}
      style={(palette ?? DEFAULT_PALETTE) as React.CSSProperties}
    >
      {manual ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center pt-1">
          <Button
            size="sm"
            variant="subtle"
            icon={<ArrowDown className="h-3.5 w-3.5" />}
            className="pointer-events-auto border border-line bg-card"
            onClick={() => setManual(false)}
          >
            Seguir la letra
          </Button>
        </div>
      ) : null}
      <div
        ref={containerRef}
        className={immersive ? "lyric-scroll lyric-scroll-immersive scroll-area scrollbar-hidden h-full" : "lyric-scroll scroll-area h-full"}
        tabIndex={0}
        onKeyDown={handleScrollKey}
        onWheel={pauseAutoscroll}
        onTouchMove={pauseAutoscroll}
        onScroll={() => {
          if (!programmatic.current) pauseAutoscroll();
        }}
        aria-label="Letra sincronizada"
      >
        <ol className={immersive ? "space-y-6 pb-40 pt-24" : "space-y-1 pb-24 pt-2"}>
          {lines.map((line, index) => {
            const isActive = index === activeIndex;
            const past = index < activeIndex;
            const distance = Math.abs(index - activeIndex);
            return (
              <div
                key={line.id}
                ref={(node) => {
                  if (node) lineRefs.current.set(line.id, node as unknown as HTMLLIElement);
                  else lineRefs.current.delete(line.id);
                }}
              >
                <LiveLyricLine
                  line={line}
                  active={isActive}
                  past={past}
                  near={distance === 1}
                  distance={distance}
                  offsetMs={offsetMs}
                  hasWords={hasWords}
                  lineEndMs={lineEndFor(index, line)}
                  showIPA={showIPA}
                  showTranslation={showTranslation}
                  translation={translations?.[line.id]}
                  lyricScale={prefs.scale}
                  lyricWeight={prefs.weight}
                  translationScale={prefs.translationScale}
                  lyricGlow={prefs.glow}
                  lyricAnimate={prefs.animate}
                  immersive={immersive}
                  onSeek={onSeek}
                />
              </div>
            );
          })}
        </ol>
      </div>
      {loading ? (
        <div className="absolute inset-x-0 top-1 flex justify-center">
          <LoaderCircle className="h-4 w-4 animate-spin text-faint" aria-hidden="true" />
        </div>
      ) : null}
    </div>
  );
}
