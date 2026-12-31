import { cn } from "../../lib/cn";

export interface MobileProgressProps {
  value: number;
  max?: number;
  label: string;
  className?: string;
}

/** Accessible linear progress; the wavy seek control stays in WavyProgress. */
export function MobileProgress({ value, max = 100, label, className }: MobileProgressProps) {
  const safeMax = max > 0 ? max : 100;
  const clamped = Math.min(safeMax, Math.max(0, value));
  const percent = Math.round((clamped / safeMax) * 100);
  return (
    <div
      className={cn("m-progress", className)}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
    >
      <span className="m-progress-fill" style={{ width: `${percent}%` }} />
    </div>
  );
}
