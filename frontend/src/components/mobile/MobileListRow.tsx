import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface MobileListRowProps {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
}

/** Generic token-driven row used by new mobile compositions and previews. */
export function MobileListRow({
  title,
  subtitle,
  leading,
  trailing,
  selected = false,
  onClick,
  className,
}: MobileListRowProps) {
  const content = (
    <>
      {leading ? <span className="m-row-leading">{leading}</span> : null}
      <span className="m-row-text">
        <span className="m-row-title">{title}</span>
        {subtitle ? <span className="m-row-sub">{subtitle}</span> : null}
      </span>
      {trailing ? <span className="m-row-trailing">{trailing}</span> : null}
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        className={cn("m-row", className)}
        data-selected={selected || undefined}
        data-min-target="48"
        onClick={onClick}
      >
        {content}
      </button>
    );
  }
  return (
    <div className={cn("m-row", className)} data-selected={selected || undefined}>
      {content}
    </div>
  );
}
