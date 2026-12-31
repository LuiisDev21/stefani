import { useEffect, useState } from "react";
import type { AdaptiveContext, WindowClass } from "./mobileTypes";

export function windowClassForWidth(width: number): WindowClass {
  if (width >= 840) return "expanded";
  if (width >= 600) return "medium";
  return "compact";
}

function reducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

function fontScale(): number {
  if (typeof window === "undefined") return 1;
  const declared = (window as unknown as { __stefaniFontScale?: unknown }).__stefaniFontScale;
  return typeof declared === "number" && Number.isFinite(declared) && declared > 0 ? declared : 1;
}

export function adaptiveContext(width: number, height: number, motion = false, scale = 1): AdaptiveContext {
  const windowClass = windowClassForWidth(width);
  return {
    windowClass,
    width,
    height,
    orientation: width > height ? "landscape" : "portrait",
    twoPane: windowClass !== "compact",
    fontScale: scale,
    reducedMotion: motion,
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
  };
}

/**
 * Derives the Material 3 Adaptive window class and mobile context from the
 * live viewport. The native container already applies system-bar/IME padding;
 * insets stay zero here so layout never double-counts them.
 */
export function useAdaptiveLayout(): AdaptiveContext {
  const read = () => adaptiveContext(
    typeof window === "undefined" ? 360 : window.innerWidth,
    typeof window === "undefined" ? 800 : window.innerHeight,
    reducedMotion(),
    fontScale(),
  );
  const [context, setContext] = useState<AdaptiveContext>(read);

  useEffect(() => {
    const update = () => setContext(read());
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    const media = typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
    media?.addEventListener?.("change", update);
    update();
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      media?.removeEventListener?.("change", update);
    };
  }, []);

  return context;
}
