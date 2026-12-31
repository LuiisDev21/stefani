import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface MobileSplitPaneProps {
  primary: ReactNode;
  secondary: ReactNode;
  className?: string;
  secondaryLabel?: string;
}

/** Two-pane mobile layout; CSS collapses it to one column in compact windows. */
export function MobileSplitPane({ primary, secondary, className, secondaryLabel = "Panel secundario" }: MobileSplitPaneProps) {
  return (
    <div className={cn("m-split", className)} data-mobile-split="true">
      <div className="m-split-primary">{primary}</div>
      <aside className="m-split-secondary" aria-label={secondaryLabel}>{secondary}</aside>
    </div>
  );
}
