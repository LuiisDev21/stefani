import { Events } from "@wailsio/runtime";
import { Copy, Minus, Square, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import { useApp } from "../../stores/appStore";

/** The icon follows actual native window state, including changes outside these buttons. */
export function WindowControls() {
  const desktop = useApp((state) => state.info?.desktop ?? true);
  const [maximised, setMaximised] = useState(false);
  const [toggling, setToggling] = useState(false);
  const query = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++query.current;
    try {
      const state = await api.windowIsMaximised();
      if (id === query.current) setMaximised(state);
    } catch {
      // The native window may be closing or not yet attached.
    }
  }, []);

  useEffect(() => {
    if (!desktop) return;
    let timer: number | undefined;
    const resized = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void refresh(), 90);
    };
    const off = [
      Events.On("common:WindowMaximise", () => void refresh()),
      Events.On("common:WindowUnMaximise", () => void refresh()),
      Events.On("common:WindowRestore", () => void refresh()),
    ];
    window.addEventListener("resize", resized);
    window.addEventListener("focus", resized);
    void refresh();
    return () => {
      ++query.current;
      window.clearTimeout(timer);
      window.removeEventListener("resize", resized);
      window.removeEventListener("focus", resized);
      off.forEach((stop) => stop());
    };
  }, [desktop, refresh]);

  if (!desktop) return null;

  const label = maximised ? "Restaurar ventana" : "Maximizar";
  const toggle = async () => {
    if (toggling) return;
    setToggling(true);
    try {
      await api.windowToggleMaximise();
      await refresh();
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="window-controls" role="group" aria-label="Controles de ventana">
      <button type="button" aria-label="Minimizar" title="Minimizar"
        onClick={() => void api.windowMinimise().catch(() => undefined)}>
        <Minus size={15} aria-hidden="true" />
      </button>
      <button type="button" aria-label={label} title={label} disabled={toggling}
        onClick={() => void toggle().catch(() => undefined)}>
        {maximised ? <Copy size={13} aria-hidden="true" /> : <Square size={12} aria-hidden="true" />}
      </button>
      <button type="button" aria-label="Cerrar" title="Cerrar" className="window-close"
        onClick={() => void api.windowClose().catch(() => undefined)}>
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
