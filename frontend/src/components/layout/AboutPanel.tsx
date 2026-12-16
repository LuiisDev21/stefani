import { ArrowLeft } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { AboutView } from "../about/AboutView";
import { IconButton } from "../ui/IconButton";

/**
 * Right panel with the "About this song" view. It opens from the info button
 * in the player bar, next to the queue and lyrics controls.
 */
export function AboutPanel() {
  const current = usePlayer((state) => state.current);
  const setSidePanel = useApp((state) => state.setSidePanel);

  return (
    <aside className="flex h-full w-[400px] shrink-0 flex-col bg-bg" aria-label="Acerca de esta canción">
      <div className="px-6 pt-5">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[17px] font-semibold tracking-[-0.02em] text-ink">Acerca de esta canción</p>
          <IconButton label="Volver a la letra" size="sm" onClick={() => setSidePanel("lyrics")}>
            <ArrowLeft className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </div>
      <div className="mt-4 min-h-0 flex-1 px-6">
        <AboutView track={current} />
      </div>
    </aside>
  );
}
