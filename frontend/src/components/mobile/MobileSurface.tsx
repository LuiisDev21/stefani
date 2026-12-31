import type { HTMLAttributes } from "react";
import { cn } from "../../lib/cn";

export interface MobileSurfaceProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "plain" | "card" | "sheet";
  selected?: boolean;
}

/** Token-driven mobile surface; never takes raw colour values. */
export function MobileSurface({ variant = "plain", selected, className, ...rest }: MobileSurfaceProps) {
  return (
    <div
      className={cn("m-surface", `m-surface-${variant}`, className)}
      data-mobile-surface={variant}
      data-selected={selected || undefined}
      {...rest}
    />
  );
}
