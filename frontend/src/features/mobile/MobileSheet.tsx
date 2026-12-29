import { ChevronDown } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { StudyPanel } from "../../components/layout/StudyPanel";
import { QueuePanel } from "../../components/layout/QueuePanel";
import { AboutPanel } from "../../components/layout/AboutPanel";

const TITLES = { lyrics: "Letra", queue: "Cola de reproducción", about: "Acerca de esta canción" } as const;

/** Full-screen sheet for lyrics, queue and song info. */
export function MobileSheet() {
  const open = useApp((state) => state.panelOpen);
  const sidePanel = useApp((state) => state.sidePanel);
  const closePanel = useApp((state) => state.closePanel);

  if (!open) return null;

  return (
    <div className="m-sheet" role="dialog" aria-modal="true" aria-label={TITLES[sidePanel]}>
      <header className="m-sheet-head">
        <button type="button" className="m-icon-btn" onClick={closePanel} aria-label="Cerrar panel">
          <ChevronDown size={24} aria-hidden="true" />
        </button>
        <h2>{TITLES[sidePanel]}</h2>
        <span className="m-now-head-spacer" aria-hidden="true" />
      </header>
      <div className="m-sheet-body">
        {sidePanel === "queue" ? <QueuePanel /> : sidePanel === "about" ? <AboutPanel /> : <StudyPanel />}
      </div>
    </div>
  );
}
