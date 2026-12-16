import { memo, type CSSProperties } from "react";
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
 * When the document carries word timings each word is filled by a gradient
 * clipped to the text, with a soft border and a decaying glow: that is the
 * only way to show progress inside a single text node, so selection and
 * screen readers still see the lyric once.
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
      className={cn(
        "group relative scroll-mt-24 py-2.5 transition-[opacity,filter,transform] ease-out",
        active ? "duration-200" : "duration-500",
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
                  "transition-transform duration-[166ms] ease-out",
                  active ? "scale-100" : "scale-95",
                )
              : null,
            sizeClass,
          )}
        >
          {hasWords ? (
            <span className="flex flex-wrap items-baseline gap-x-[0.26em] gap-y-1">
              {words.map((word, index) => {
                const low = wordSweep(word, timeMs);
                const glow = active ? wordGlow(word, timeMs) : 0;
                const isActiveWord = active && index === activeWord;
                /* One span per word: a clipped gradient fills it left to right
                   without duplicating text nodes. The gradient reads theme
                   tokens so the sweep stays visible in both light and dark
                   themes. */
                // Immersive follows the reference: the sung line is amber and
                // the upcoming words stay grey inside the same sentence.
                const base = immersive ? "var(--color-amber)" : "var(--color-ink)";
                const rest = immersive ? "#8a8a8e" : "var(--color-muted)";
                const glowRGB = immersive ? "255,192,0" : "255,255,255";
                const edge = Math.round(low * 100) / 100;
                const fillStyle = active && lyricAnimate
                  ? {
                      backgroundImage: `linear-gradient(to right, ${base} ${edge}%, ${rest} ${edge + 10}%)`,
                      WebkitBackgroundClip: "text",
                      backgroundClip: "text",
                      WebkitTextFillColor: "transparent",
                      textShadow:
                        lyricGlow && glow > 0
                          ? `0 0 0.8em rgba(${glowRGB},${(0.55 * glow).toFixed(2)})`
                          : undefined,
                    }
                  : undefined;
                return (
                  <span
                    key={`${word.text}-${index}`}
                    data-word={word.text}
                    data-active-word={isActiveWord ? "true" : undefined}
                    style={fillStyle}
                    className={cn(
                      "relative inline-block transition-[transform,color] duration-200 ease-out",
                      active && isActiveWord && lyricAnimate ? "-translate-y-[0.045em]" : "translate-y-0",
                      active
                        ? immersive
                          ? "text-amber"
                          : lyricAnimate
                            ? "text-ink"
                            : isActiveWord
                              ? "text-ink"
                              : "text-muted"
                        : immersive
                          ? "text-white/65"
                          : "text-body",
                    )}
                  >
                    {word.text}
                  </span>
                );
              })}
            </span>
          ) : (
            <span className={active ? (immersive ? "text-amber" : "text-ink") : immersive ? "text-white/65" : "text-body"}>
              {line.text || "\u00a0"}
            </span>
          )}
        </span>
      </button>

      {(annotation || translation) && (active || near) ? (
        <div
          className={cn(
            "mt-2 space-y-1 transition-opacity duration-300",
            active ? "opacity-100" : "opacity-60",
          )}
        >
          {showIPA && annotation?.spanishApprox ? (
            <p className={immersive ? "text-[16px] text-white/80" : "text-[14px] text-ink/75"}>
              {annotation.spanishApprox}
            </p>
          ) : null}
          {showTranslation && shownTranslation ? (
            <p
              style={translationStyle}
              className={immersive ? "text-[15px] leading-[1.45] text-white/55" : "text-[14px] leading-[1.43] text-muted"}
            >
              {shownTranslation}
            </p>
          ) : null}
          {annotation && (annotation.notes ?? []).length > 0 ? (
            <ul className="space-y-1 pt-0.5">
              {(annotation.notes ?? []).map((note) => (
                <li
                  key={note.text}
                  className={immersive ? "text-[13.5px] leading-[1.45] text-white/50" : "text-[12.5px] leading-[1.45] text-faint"}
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
