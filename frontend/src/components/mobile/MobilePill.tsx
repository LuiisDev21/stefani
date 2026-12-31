import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

export interface MobilePillProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

export function MobilePill({ active = false, className, children, ...rest }: MobilePillProps) {
  return (
    <button
      type="button"
      className={cn("m-pill", className)}
      aria-pressed={active}
      data-min-target="48"
      {...rest}
    >
      {children}
    </button>
  );
}
