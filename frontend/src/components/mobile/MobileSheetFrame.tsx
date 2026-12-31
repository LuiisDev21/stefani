import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../../lib/cn";
import { MobileIconAction } from "./MobileIconAction";

export interface MobileSheetFrameProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  headerExtra?: ReactNode;
}

/** Full-height mobile sheet frame with an accessible close action. */
export function MobileSheetFrame({ title, onClose, children, className, headerExtra }: MobileSheetFrameProps) {
  return (
    <div className={cn("m-sheet-frame", className)} role="dialog" aria-modal="true" aria-label={title}>
      <header className="m-sheet-head">
        <MobileIconAction label={`Cerrar ${title}`} onClick={onClose}>
          <ChevronDown size={24} aria-hidden="true" />
        </MobileIconAction>
        <h2>{title}</h2>
        {headerExtra ?? <span className="m-now-head-spacer" aria-hidden="true" />}
      </header>
      <div className="m-sheet-body">{children}</div>
    </div>
  );
}
