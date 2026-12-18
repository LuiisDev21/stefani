import type { ReactNode } from "react";

interface SidePanelHeadingProps {
  title: string;
  icon: ReactNode;
  hint?: string;
  status?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}

/** Same visual rail for lyrics, the queue and the song's notes. */
export function SidePanelHeading({ title, icon, hint, status, action, children }: SidePanelHeadingProps) {
  return (
    <header className="stage-panel-heading">
      <div className="stage-panel-kicker">
        <span className="stage-panel-icon" aria-hidden="true">{icon}</span>
        <h2 title={hint}>{title}</h2>
        {status}
        {action && <div className="stage-panel-action">{action}</div>}
      </div>
      {children && <div className="stage-panel-meta">{children}</div>}
    </header>
  );
}
