import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface MobileIconActionProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  children: ReactNode;
  active?: boolean;
}

/** Icon-only action with a mandatory accessible name and 48px target. */
export function MobileIconAction({ label, children, active, className, ...rest }: MobileIconActionProps) {
  return (
    <button
      type="button"
      className={cn("m-icon-btn m-icon-action", className)}
      aria-label={label}
      aria-pressed={active}
      data-min-target="48"
      {...rest}
    >
      {children}
    </button>
  );
}
