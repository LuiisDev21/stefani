import { ArrowLeft } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { AboutView } from "../about/AboutView";
import { IconButton } from "../ui/IconButton";
import { SidePanel } from "./SidePanel";

/**
 * Right panel with the "About this song" view. It opens from the info button
 * in the player bar, next to the queue and lyrics controls.
 */
export function AboutPanel() {
  const current = usePlayer((state) => state.current);
  const setSidePanel = useApp((state) => state.setSidePanel);

  return (
    <SidePanel label="Acerca de esta canción" resizeLabel="Cambiar el ancho del panel de información">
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
    </SidePanel>
  );
}
