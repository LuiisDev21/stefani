import { ChevronDown } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { StudyPanel } from "../../components/layout/StudyPanel";
import { QueuePanel } from "../../components/layout/QueuePanel";
import { AboutPanel } from "../../components/layout/AboutPanel";
import { haptic } from "../../lib/haptics";
import { useSwipeGesture } from "./useSwipeGesture";

const TITLES = { lyrics: "Letra", queue: "Cola de reproducción", about: "Acerca de esta canción" } as const;

/** Full-screen sheet for lyrics, queue and song info. */
export function MobileSheet() {
  const open = useApp((state) => state.panelOpen);
  const sidePanel = useApp((state) => state.sidePanel);
  const closePanel = useApp((state) => state.closePanel);
  const swipe = useSwipeGesture({
    onSwipe: (direction) => {
      if (direction === "down") {
        haptic("selection");
        closePanel();
      }
    },
  });

  if (!open) return null;

  const close = () => {
    haptic("selection");
    closePanel();
  };

  return (
    <div
      className="m-sheet"
      role="dialog"
      aria-modal="true"
      aria-label={TITLES[sidePanel]}
      {...swipe.handlers}
      style={swipe.offset > 0 ? { transform: `translateY(${swipe.offset}px)` } : undefined}
    >
      <header className="m-sheet-head">
        <button type="button" className="m-icon-btn" onClick={close} aria-label="Cerrar panel">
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
