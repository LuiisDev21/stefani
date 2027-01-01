import { useEffect, useRef, useState, type ReactNode } from "react";
import { clampPanelWidth, readPanelWidth, writePanelWidth } from "../../lib/panelWidth";

/** Shared by lyrics, About and queue so switching tabs keeps one width. The key
 * keeps its historical name so a width the listener already saved survives. */
export const SIDE_PANEL_WIDTH_KEY = "stefani.lyrics.width";
export const SIDE_PANEL_WIDTH_DEFAULT = 400;
export const SIDE_PANEL_WIDTH_MIN = 320;
export const SIDE_PANEL_WIDTH_MAX = 1100;
const WIDTH_STEP = 24;

interface SidePanelProps {
  label: string;
  resizeLabel?: string;
  className?: string;
  dataAttributes?: Record<string, string | number | undefined>;
  children: ReactNode;
}

/**
 * The one resizable right-hand panel used by lyrics, About this song and the
 * queue. Drag the left edge, use the arrow keys on the divider, or double-click
 * it to reset. The width lives in localStorage under one shared key, so every
 * tab opens with the same width and switching tabs never reflows the layout.
 */
export function SidePanel({
  label,
  resizeLabel = "Cambiar el ancho del panel lateral",
  className = "",
  dataAttributes,
  children,
}: SidePanelProps) {
  const [width, setWidth] = useState(() =>
    readPanelWidth(SIDE_PANEL_WIDTH_KEY, SIDE_PANEL_WIDTH_DEFAULT, SIDE_PANEL_WIDTH_MIN, SIDE_PANEL_WIDTH_MAX),
  );
  const widthRef = useRef(width);
  widthRef.current = width;
  const drag = useRef<{ x: number; width: number } | null>(null);

  // Keep the desktop floating transport inside the main column when this
  // panel is open, so the pill never sits on top of the reading surface.
  useEffect(() => {
    const shell = document.querySelector<HTMLElement>(".app-shell");
    if (!shell) return;
    shell.style.setProperty("--stage-sidepanel-width", `${width}px`);
    return () => {
      shell.style.removeProperty("--stage-sidepanel-width");
    };
  }, [width]);

  const commitWidth = (value: number) => {
    const next = clampPanelWidth(value, SIDE_PANEL_WIDTH_MIN, SIDE_PANEL_WIDTH_MAX, SIDE_PANEL_WIDTH_DEFAULT);
    widthRef.current = next;
    setWidth(next);
    writePanelWidth(SIDE_PANEL_WIDTH_KEY, next);
  };

  return (
    <aside
      {...dataAttributes}
      aria-label={label}
      className={`stage-side-panel relative flex h-full shrink-0 flex-col ${className}`}
      style={{ width: `${width}px`, maxWidth: "calc(100vw - 300px)" }}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={resizeLabel}
        aria-valuemin={SIDE_PANEL_WIDTH_MIN}
        aria-valuemax={SIDE_PANEL_WIDTH_MAX}
        aria-valuenow={width}
        tabIndex={0}
        title="Arrastra para cambiar el ancho. Doble clic para restablecer."
        onDoubleClick={() => commitWidth(SIDE_PANEL_WIDTH_DEFAULT)}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            commitWidth(widthRef.current + WIDTH_STEP);
          } else if (event.key === "ArrowRight") {
            event.preventDefault();
            commitWidth(widthRef.current - WIDTH_STEP);
          } else if (event.key === "Home") {
            event.preventDefault();
            commitWidth(SIDE_PANEL_WIDTH_DEFAULT);
          }
        }}
        onPointerDown={(event) => {
          event.preventDefault();
          drag.current = { x: event.clientX, width: widthRef.current };
          event.currentTarget.setPointerCapture?.(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!drag.current) return;
          const next = clampPanelWidth(
            drag.current.width + (drag.current.x - event.clientX),
            SIDE_PANEL_WIDTH_MIN,
            SIDE_PANEL_WIDTH_MAX,
            SIDE_PANEL_WIDTH_DEFAULT,
          );
          widthRef.current = next;
          setWidth(next);
        }}
        onPointerUp={(event) => {
          if (!drag.current) return;
          drag.current = null;
          if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
            event.currentTarget.releasePointerCapture?.(event.pointerId);
          }
          writePanelWidth(SIDE_PANEL_WIDTH_KEY, widthRef.current);
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        className="absolute inset-y-0 left-0 z-10 w-2 -translate-x-1/2 cursor-col-resize touch-none outline-none hover:bg-line-strong focus-visible:bg-accent/60"
      />
      {children}
    </aside>
  );
}
