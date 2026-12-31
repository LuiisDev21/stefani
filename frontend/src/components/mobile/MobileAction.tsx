import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface MobileActionProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "subtle" | "ghost" | "danger";
  loading?: boolean;
  icon?: ReactNode;
}

/** Text action with the mobile touch target and token-only states. */
export function MobileAction({
  variant = "subtle",
  loading = false,
  icon,
  className,
  children,
  disabled,
  ...rest
}: MobileActionProps) {
  return (
    <button
      type="button"
      className={cn("m-action", `m-action-${variant}`, className)}
      data-min-target="48"
      data-loading={loading || undefined}
      disabled={disabled || loading}
      {...rest}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}
