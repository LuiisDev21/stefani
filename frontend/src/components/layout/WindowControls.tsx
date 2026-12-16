import { Minus, Square, X } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../stores/appStore";

/**
 * Minimise, maximise and close for the frameless window. Only rendered inside
 * the desktop app; the browser build keeps the system chrome. The three
 * buttons share the title bar's wine tokens so the gear sits beside them as
 * one control cluster.
 */
export function WindowControls() {
  // The server build still gets the Wails runtime, so the runtime alone does
  // not mean there is a window: the backend reports whether it owns a frame.
  const desktop = useApp((state) => state.info?.desktop ?? true);
  if (!desktop) return null;
  return (
    <div
      className="flex items-center"
      style={{ ["--wails-draggable" as string]: "no-drag" }}
    >
      <button
        type="button"
        aria-label="Minimizar"
        title="Minimizar"
        onClick={() => void api.windowMinimise()}
        className="flex h-8 w-[42px] items-center justify-center rounded-[6px] text-titlebar-muted transition-colors hover:bg-titlebar-hover hover:text-titlebar-ink"
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Maximizar"
        title="Maximizar"
        onClick={() => void api.windowToggleMaximise()}
        className="flex h-8 w-[42px] items-center justify-center rounded-[6px] text-titlebar-muted transition-colors hover:bg-titlebar-hover hover:text-titlebar-ink"
      >
        <Square className="h-3 w-3" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Cerrar"
        title="Cerrar"
        onClick={() => void api.windowClose()}
        className="flex h-8 w-[42px] items-center justify-center rounded-[6px] text-titlebar-muted transition-colors hover:bg-titlebar-close hover:text-titlebar-on-close"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
