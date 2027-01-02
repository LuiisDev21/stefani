import { useCallback, useEffect, useRef, useState } from "react";
import { frameScheduler } from "../../lib/frameScheduler";
import { cn } from "../../lib/cn";
import { DEVELOPER_THEME_IDS } from "../../lib/theme";
import { useThemeStore } from "../../stores/themeStore";

interface WavyProgressProps {
  valueMs: number;
  totalMs: number;
  onSeek: (ms: number) => void;
  disabled?: boolean;
  playing?: boolean;
  seed?: string;
  tone?: "app" | "dark";
  className?: string;
}

const HEIGHT = 28;
const CENTER = HEIGHT / 2;
const STROKE = 3.5;
const TRACK_STROKE = 2;
const AMPLITUDE = 4.5;
const WAVELENGTH = 44;
const FREQUENCY = (2 * Math.PI) / WAVELENGTH;
const PLAYHEAD = 3.4;
const STOP = 3.2;
const INSET = Math.max(PLAYHEAD, STOP);
const TAIL = 20;
const HEAD = 16;

function endpoints(width: number) {
  const start = Math.min(INSET, width / 2);
  return { start, end: width - start };
}

/** Cubic segments carrying a wave whose height and slope die out at both pins. */
function wavePath(start: number, edge: number, offset: number) {
  const length = edge - start;
  const coordinate = (value: number) => value.toFixed(2);
  if (length <= 0) return `M${coordinate(start)} ${CENTER}`;
  const ease = (p: number) => p * p * (3 - 2 * p);
  const easeSlope = (p: number) => 6 * p * (1 - p);
  const sample = (x: number) => {
    const a = Math.min(1, x / TAIL);
    const b = Math.min(1, (length - x) / HEAD);
    const rise = ease(a), fall = ease(b);
    const envelope = rise * fall;
    const slope = easeSlope(a) * fall / TAIL - rise * easeSlope(b) / HEAD;
    const angle = FREQUENCY * (x - offset);
    const sin = Math.sin(angle);
    return {
      y: CENTER + AMPLITUDE * envelope * sin,
      slope: AMPLITUDE * (slope * sin + envelope * FREQUENCY * Math.cos(angle)),
    };
  };

  let path = `M${coordinate(start)} ${CENTER}`;
  let previous = sample(0);
  const segments = Math.max(1, Math.ceil(length / (WAVELENGTH / 4)));
  for (let i = 1; i <= segments; i++) {
    const left = length * (i - 1) / segments;
    const right = length * i / segments;
    const third = (right - left) / 3;
    const next = sample(right);
    path += `C${coordinate(start + left + third)} ${coordinate(previous.y + previous.slope * third)} ` +
      `${coordinate(start + right - third)} ${coordinate(next.y - next.slope * third)} ` +
      `${coordinate(start + right)} ${coordinate(next.y)}`;
    previous = next;
  }
  return path;
}

/**
 * Wavy progress bar. Under the drawing it is still a slider: pointer, keyboard
 * and screen readers behave exactly like with a range input.
 */
export function WavyProgress({
  valueMs,
  totalMs,
  onSeek,
  disabled,
  playing = true,
  tone = "app",
  className,
}: WavyProgressProps) {
  const customTransport = useThemeStore((state) => DEVELOPER_THEME_IDS.some((id) => id === state.themeId));
  const coverTint = useThemeStore((state) => state.accentMode === "cover" ? state.coverAccent : null);
  const [canAnimate, setCanAnimate] = useState(false);
  useEffect(() => {
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const sync = () => setCanAnimate(!document.hidden && !motion?.matches);
    sync();
    document.addEventListener("visibilitychange", sync);
    motion?.addEventListener?.("change", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      motion?.removeEventListener?.("change", sync);
    };
  }, []);
  const ref = useRef<SVGSVGElement>(null);
  const waveRef = useRef<SVGPathElement>(null);
  const [width, setWidth] = useState(0);
  const ratio = totalMs > 0 ? Math.min(1, Math.max(0, valueMs / totalMs)) : 0;

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(node);
    setWidth(Math.round(node.getBoundingClientRect().width));
    return () => observer.disconnect();
  }, []);

  const { start, end } = endpoints(width);
  const edge = start + ratio * (end - start);
  const moving = canAnimate && playing && !disabled && edge > start && ratio < 1;

  const seekAt = useCallback(
    (clientX: number) => {
      const node = ref.current;
      if (!node || disabled || totalMs <= 0) return;
      const rect = node.getBoundingClientRect();
      const { start, end } = endpoints(rect.width);
      if (end <= start) return;
      const pct = Math.min(1, Math.max(0, (clientX - rect.left - start) / (end - start)));
      onSeek(Math.round(pct * totalMs));
    },
    [disabled, onSeek, totalMs],
  );

  // Read inside the loop without restarting it on every progress tick.
  const live = useRef({ start, edge });
  live.current = { start, edge };
  const phase = useRef(0);

  useEffect(() => {
    if (!moving) return;
    const speed = WAVELENGTH / 1375;
    let previous = performance.now();
    let lastPath = "";
    const draw = (now: number) => {
      phase.current = (phase.current + Math.min(40, Math.max(0, now - previous)) * speed) % WAVELENGTH;
      previous = now;
      const { start, edge } = live.current;
      const path = wavePath(start, edge, phase.current);
      if (path !== lastPath) {
        lastPath = path;
        waveRef.current?.setAttribute("d", path);
      }
    };
    draw(previous);
    return frameScheduler.subscribe(draw);
  }, [moving]);

  const track = tone === "dark" ? "rgba(255,255,255,0.26)" : "var(--color-line-strong)";
  // Keep album-derived color first, then the theme transport tint or neutral ink.
  const fill = coverTint || (customTransport ? "var(--transport-pigment)" : tone === "dark" ? "rgba(255,255,255,0.95)" : "var(--color-ink)");

  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${Math.max(width, 1)} ${HEIGHT}`}
      preserveAspectRatio="none"
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Progreso de la canción"
      aria-valuemin={0}
      aria-valuemax={Math.round(totalMs)}
      aria-valuenow={Math.round(valueMs)}
      aria-disabled={disabled || undefined}
      className={cn(
        "h-7 w-full touch-none rounded-[4px] outline-none",
        disabled ? "cursor-default opacity-50" : "cursor-pointer",
        "focus-visible:ring-2 focus-visible:ring-accent/70",
        className,
      )}
      onPointerDown={(event) => {
        if (disabled) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        seekAt(event.clientX);
      }}
      onPointerMove={(event) => {
        if (disabled || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        seekAt(event.clientX);
      }}
      onKeyDown={(event) => {
        if (disabled) return;
        const step = 5000;
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          onSeek(Math.max(0, valueMs - step));
        } else if (event.key === "ArrowRight") {
          event.preventDefault();
          onSeek(Math.min(totalMs, valueMs + step));
        } else if (event.key === "Home") {
          event.preventDefault();
          onSeek(0);
        } else if (event.key === "End") {
          event.preventDefault();
          onSeek(totalMs);
        }
      }}
    >
      <line
        x1={edge}
        y1={HEIGHT / 2}
        x2={end}
        y2={HEIGHT / 2}
        stroke={track}
        strokeWidth={TRACK_STROKE}
        strokeLinecap="round"
      />

      <path
        ref={waveRef}
        className="wave-pigment"
        d={moving ? undefined : `M${start} ${CENTER} H${edge.toFixed(2)}`}
        visibility={ratio > 0 ? undefined : "hidden"}
        fill="none"
        stroke={fill}
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <circle data-wave-end cx={end} cy={CENTER} r={STOP} fill={track} />
      <circle data-wave-start className="wave-pigment" cx={start} cy={CENTER} r={STOP}
        fill={ratio > 0 ? fill : track} />
      {ratio > 0 ? <circle data-wave-head className="wave-pigment" cx={edge} cy={CENTER} r={PLAYHEAD} fill={fill} /> : null}
    </svg>
  );
}
