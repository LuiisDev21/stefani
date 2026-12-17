import { memo, useRef, type CSSProperties } from "react";
import { cn } from "../../lib/cn";
import { activeWordIndex, displayWords, wordGlow, wordSweep } from "../../lib/timeline";
import type { Line } from "../../lib/types";

interface LyricLineProps {
  line: Line;
  active: boolean;
  past: boolean;
  /** The line right before or after the active one, which also shows its gloss. */
  near?: boolean;
  /** Playback time, passed only to the active line so idle lines stay static. */
  timeMs?: number;
  /** Start of the next line (or the track duration) used when word timings are missing. */
  lineEndMs?: number;
  /** How many lines away from the active one this line sits (0 when active). */
  distance?: number;
  showIPA: boolean;
  showTranslation: boolean;
  /** Machine translation of this line, used when the AI annotation has none. */
  translation?: string;
  /** Text scale percentage (90..130); 100 leaves the sizes untouched. */
  lyricScale?: number;
  /** Font weight of the lyric text (400..700). */
  lyricWeight?: number;
  /** Translation size percentage (80..140), applied on top of the lyric scale. */
  translationScale?: number;
  /** Whether the sung word emits a glow; off keeps the gradient only. */
  lyricGlow?: boolean;
  /** Whether the karaoke sweep and line scale animate; off renders static text. */
  lyricAnimate?: boolean;
  immersive?: boolean;
  onSeek: (ms: number) => void;
}

/**
 * One lyric line.
 *
 * Base text stays muted grey (words without emphasis). While the line is active
 * an overlay copy, clipped to a moving soft-edged gradient of the emphasis
 * colour, sweeps each word left to right. The overlay fades out over 420 ms
 * when the line stops being active; `lastActiveTime` keeps its final sweep
 * position during that fade so emphasis leaves smoothly instead of snapping to
 * grey. The overlay is a CSS pseudo-element, so each word exists once in the
 * DOM and in the accessibility tree.
 */
export const LyricLine = memo(function LyricLine({
  line,
  active,
  past,
  near,
  timeMs = 0,
  lineEndMs,
  distance = 0,
  showIPA,
  showTranslation,
  translation,
  lyricScale = 100,
  lyricWeight = 500,
  translationScale = 100,
  lyricGlow = true,
  lyricAnimate = true,
  immersive,
  onSeek,
}: LyricLineProps) {
  const lastActiveTime = useRef(timeMs);
  if (active) lastActiveTime.current = timeMs;
  const renderTime = active ? timeMs : lastActiveTime.current;

  const words = displayWords(line, lineEndMs);
  const hasWords = words.length > 0;
  const annotation = line.annotation;
  const shownTranslation = annotation?.translation || translation || "";
  const sizeClass = immersive
    ? "text-[clamp(24px,2.7vw,39px)] font-semibold leading-[1.32] tracking-[-0.4px]"
    : active
      ? "text-[21px] leading-[1.35] font-semibold tracking-[-0.3px]"
      : "text-[16px] leading-[1.45]";
  const scaleBase = immersive ? "clamp(24px, 2.7vw, 39px)" : active ? "21px" : "16px";
  const textStyle: CSSProperties = {
    fontWeight: lyricWeight,
    ...(lyricScale !== 100 ? { fontSize: `calc(${scaleBase} * ${lyricScale / 100})` } : {}),
  };
  const translationBase = immersive ? 15 : 14;
  const translationSize = Number(
    (translationBase * (lyricScale / 100) * (translationScale / 100)).toFixed(2),
  );
  const translationStyle: CSSProperties | undefined =
    lyricScale === 100 && translationScale === 100 ? undefined : { fontSize: `${translationSize}px` };
  const activeWord = active && timeMs >= line.startMs ? activeWordIndex(words, timeMs) : -1;

  // [opacity, blur] by distance from the line being sung: readable, softly
  // out of focus. Only the two neighbours pay for a blur.
  const blurred = active || distance <= 0;
  const ladder = blurred
    ? ""
    : distance === 1
      ? "blur-[0.7px] opacity-70"
      : distance === 2
        ? "blur-[1.5px] opacity-45"
        : "opacity-35";

  return (
    <li
      data-active={active ? "true" : "false"}
      className={cn(
        "group relative scroll-mt-24 py-2.5 transition-[opacity,filter,transform] ease-[cubic-bezier(0.22,0.61,0.36,1)]",
        active ? "duration-300" : "duration-[560ms]",
        active ? "translate-y-0 opacity-100" : past ? "-translate-y-[1px]" : "translate-y-[2px]",
        ladder || (past ? "opacity-55" : "opacity-80"),
      )}
      data-line-id={line.id}
    >
      <button
        type="button"
        onClick={() => onSeek(line.startMs)}
        aria-label={`Ir a: ${line.text}`}
        className="block w-full cursor-pointer text-left"
      >
        <span
          data-line-scale={lyricAnimate ? (active ? "1" : "0.95") : "1"}
          style={textStyle}
          className={cn(
            "block origin-left",
            lyricAnimate
              ? cn(
                  "transition-transform duration-[280ms] ease-[cubic-bezier(0.22,0.61,0.36,1)]",
                  active ? "scale-100" : "scale-95",
                )
              : null,
            sizeClass,
          )}
        >
          {hasWords ? (
            <span className="flex flex-wrap items-baseline gap-x-[0.26em] gap-y-1">
              {words.map((word, index) => {
                const sweep = wordSweep(word, renderTime);
                const glow = active && lyricGlow && lyricAnimate ? wordGlow(word, timeMs) : 0;
                const isActiveWord = active && index === activeWord;
                const sweepOn = active && lyricAnimate;
                const wordStyle = {
                  "--sweep-edge": `${sweep.toFixed(2)}%`,
                  ...(glow > 0
                    ? { "--lyric-glow": glow.toFixed(3) }
                    : {}),
                  ...(active && !lyricAnimate && isActiveWord
                    ? { color: "var(--lyric-emphasis, var(--color-ink))" }
                    : {}),
                } as CSSProperties;
                return (
                  <span
                    key={`${word.text}-${index}`}
                    data-word={word.text}
                    data-active-word={isActiveWord ? "true" : undefined}
                    data-sweep={sweepOn ? "on" : "off"}
                    data-halo={glow > 0 ? "" : undefined}
                    style={wordStyle}
                    className="lyric-word"
                  >
                    {word.text}
                  </span>
                );
              })}
            </span>
          ) : (
            <span
              style={{
                color: active
                  ? "var(--lyric-emphasis, var(--color-ink))"
                  : "var(--lyric-dim, var(--color-muted))",
              }}
            >
              {line.text || "\u00a0"}
            </span>
          )}
        </span>
      </button>

      {(annotation || translation) && (active || near) ? (
        <div
          className={cn(
            "mt-2 space-y-1 transition-opacity duration-500 ease-[cubic-bezier(0.22,0.61,0.36,1)]",
            active ? "opacity-100" : "opacity-60",
          )}
        >
          {showIPA && annotation?.spanishApprox ? (
            <p
              className={immersive ? "text-[16px]" : "text-[14px] text-ink/75"}
              style={immersive ? { color: "var(--lyric-dim, var(--color-muted))" } : undefined}
            >
              {annotation.spanishApprox}
            </p>
          ) : null}
          {showTranslation && shownTranslation ? (
            <p
              style={{
                ...translationStyle,
                ...(immersive ? { color: "var(--lyric-dim, var(--color-muted))" } : {}),
              }}
              className={
                immersive ? "text-[15px] leading-[1.45]" : "text-[14px] leading-[1.43] text-muted"
              }
            >
              {shownTranslation}
            </p>
          ) : null}
          {annotation && (annotation.notes ?? []).length > 0 ? (
            <ul className="space-y-1 pt-0.5">
              {(annotation.notes ?? []).map((note) => (
                <li
                  key={note.text}
                  style={immersive ? { color: "var(--lyric-faint, var(--color-faint))" } : undefined}
                  className={
                    immersive
                      ? "text-[13.5px] leading-[1.45]"
                      : "text-[12.5px] leading-[1.45] text-faint"
                  }
                >
                  {note.text}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </li>
  );
});
