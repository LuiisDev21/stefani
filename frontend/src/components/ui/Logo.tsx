/**
 * The mark: a wave resting on a line — the music and the lyric that is read
 * while it plays. The accent lives only on the line; painting the wave with it
 * takes away the ground the symbol stands on.
 */

const WAVE = "M 40 116 C 52 78, 64 78, 76 116 S 100 154, 112 116 S 136 78, 148 116 S 172 154, 184 116 S 208 78, 220 116";
const ACCENT = "#F2A65A";

interface MarkProps {
  /** Height in pixels; the mark is square. */
  size?: number;
  className?: string;
  /** Draw the line in the accent. Off for single-colour surfaces. */
  accent?: boolean;
}

export function LogoMark({ size = 22, className, accent = true }: MarkProps) {
  return (
    <svg
      viewBox="0 0 256 256"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g transform="translate(0 -9)">
        <path d={WAVE} fill="none" stroke="currentColor" strokeWidth={19} strokeLinecap="round" />
        <rect x={32} y={174} width={192} height={13} rx={6.5} fill={accent ? ACCENT : "currentColor"} />
      </g>
    </svg>
  );
}

/** The mark with the name set beside it, for the places that show both. */
export function LogoLockup({ size = 22, className }: MarkProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ""}`}>
      <LogoMark size={size} />
      <span className="font-display text-[15px] font-semibold tracking-[-0.03em] text-ink">STEFANI</span>
    </span>
  );
}
