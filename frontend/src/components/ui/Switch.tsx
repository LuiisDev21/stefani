import { cn } from "../../lib/cn";

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  id?: string;
  disabled?: boolean;
}

/**
 * Pill switch, the system's control for a binary setting. The track is a
 * hairline capsule; the thumb follows the contrast of the active theme.
 * Native checkboxes stay for lists and forms.
 */
export function Switch({ checked, onChange, label, description, id, disabled }: SwitchProps) {
  const switchId = id ?? label.replace(/\s+/g, "-").toLowerCase();
  return (
    <div className="flex items-start justify-between gap-6">
      <div className="min-w-0">
        <label htmlFor={switchId} className={cn("block text-[14px] text-ink", disabled ? "cursor-default opacity-50" : "cursor-pointer")}>
          {label}
        </label>
        {description ? <p className="mt-1 max-w-[52ch] text-[13px] leading-[1.43] text-muted">{description}</p> : null}
      </div>
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 h-[26px] w-[44px] shrink-0 rounded-full transition-colors duration-200",
          checked ? "bg-accent" : "bg-line-strong",
          disabled && "cursor-default opacity-40",
        )}
      >
        <span
          className={cn(
            "absolute left-[3px] top-[3px] h-5 w-5 rounded-full transition-[transform,background-color] duration-200",
            checked ? "translate-x-[18px] bg-on-accent" : "translate-x-0 bg-ink",
          )}
        />
      </button>
    </div>
  );
}
