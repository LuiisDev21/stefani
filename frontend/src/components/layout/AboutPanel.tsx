import { ArrowLeft, Info } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { usePlayer } from "../../stores/playerStore";
import { AboutView } from "../about/AboutView";
import { IconButton } from "../ui/IconButton";
import { SidePanel } from "./SidePanel";
import { SidePanelHeading } from "./SidePanelHeading";

/**
 * Right panel with the "About this song" view. It opens from the info button
 * in the player bar, next to the queue and lyrics controls.
 */
export function AboutPanel() {
  const current = usePlayer((state) => state.current);
  const setSidePanel = useApp((state) => state.setSidePanel);
  const closePanel = useApp((state) => state.closePanel);

  return (
    <SidePanel label="Acerca de esta canción" resizeLabel="Cambiar el ancho del panel de información">
      <SidePanelHeading title="Acerca de esta canción" icon={<Info size={16} />} action={
        <IconButton label="Volver a la letra" size="sm" onClick={() => {
          setSidePanel("lyrics");
          if (window.matchMedia?.("(max-width: 1023px)").matches) closePanel();
        }}>
          <ArrowLeft className="h-3.5 w-3.5" />
        </IconButton>
      } />
      <div className="stage-panel-body mt-3 min-h-0 flex-1">
        <AboutView track={current} />
      </div>
    </SidePanel>
  );
}
